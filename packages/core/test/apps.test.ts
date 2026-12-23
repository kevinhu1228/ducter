// D405: 小应用 / Apps on the home: the store (a folder per app, versions kept, data private, a
// restart keeps them) and the socket (the list after the welcome, an app opened as a composed
// document under its policy, a key written on one device reaching every other, an ask logged as
// the person's message from the app and held to one at a time, Made for you listing it).
import { afterEach, expect, test } from "bun:test";
import { statSync } from "node:fs";
import { join } from "node:path";
import { APP_ASKS_PER_HOUR, APP_VERSIONS_KEPT, appDocument, type AppOpen, type AppTaskRow, type Bodies, type ServerFrame } from "@ducter/protocol";
import { startCore, type Core } from "../src/core.ts";
import { openApps } from "../src/apps.ts";
import { openTask, tempDir } from "./helpers.ts";

let stops: (() => Promise<void> | void)[] = [];
afterEach(async () => {
  for (const s of stops.reverse()) await s();
  stops = [];
});

const TRIP = `<h1>北京出差花销</h1><script>document.body.dataset.n=(ducter.get("expenses")||[]).length</script>`;

function boot(): { core: Core; dir: string } {
  const t = tempDir();
  const core = startCore({ dataDir: t.dir, port: 0, batchMs: 5 });
  stops.push(t.cleanup, () => core.stop());
  core.setPartner({ onTrigger: () => {} });
  return { core, dir: t.dir };
}

async function client(core: Core) {
  const frames: ServerFrame[] = [];
  const ws = new WebSocket(core.url);
  ws.onmessage = (m) => frames.push(JSON.parse(String(m.data)));
  await new Promise<void>((res, rej) => ((ws.onopen = () => res()), (ws.onerror = rej)));
  stops.push(() => ws.close());
  ws.send(JSON.stringify({ t: "hello" }));
  const next = async (pred: (f: ServerFrame) => boolean, from = 0): Promise<ServerFrame> => {
    for (let i = 0; i < 300; i++) {
      const hit = frames.slice(from).find(pred);
      if (hit) return hit;
      await Bun.sleep(10);
    }
    throw new Error(`timeout; got ${frames.map((f) => f.t)}`);
  };
  await next((f) => f.t === "apps");
  return { send: (f: object) => ws.send(JSON.stringify(f)), frames, next };
}

test("the store: made, changed, versions kept to the limit, back, data private, a restart keeps them", () => {
  const { dir } = tempDir();
  let clock = Date.parse("2026-11-20T08:00:00Z");
  const apps = openApps({ dataDir: dir, now: () => new Date((clock += 1000)) });
  const r = apps.make("p1", { name: "  北京出差花销\n", html: TRIP, ask: "做个记花销的小应用" });
  if (!r.ok) throw new Error(r.error);
  expect(r.app).toMatchObject({ name: "北京出差花销", version: 1, persona: "p1" });
  expect(apps.make("p1", { name: "x", html: " " })).toMatchObject({ ok: false });
  for (let i = 0; i < APP_VERSIONS_KEPT + 3; i++) expect(apps.change(r.app.id, { html: `${TRIP}<!--${i}-->` }).ok).toBe(true);
  expect(apps.get(r.app.id)!.version).toBe(APP_VERSIONS_KEPT + 4);
  expect(apps.change(r.app.id, { edits: [{ find: "<h1>", replace: "<h2>" }, { find: "nope", replace: "" }] })).toMatchObject({ ok: false });
  expect(apps.put(r.app.id, "expenses", [{ what: "午饭", yuan: 48 }], "app")).toEqual({ ok: true });
  expect(apps.put(r.app.id, "", 1, "app").ok).toBe(false);
  expect(statSync(join(dir, "apps", r.app.id, "data.json")).mode & 0o777).toBe(0o600);
  // Back as far as kept, then no further.
  let backs = 0;
  while (apps.back(r.app.id).ok) backs++;
  expect(backs).toBe(APP_VERSIONS_KEPT);
  expect(apps.get(r.app.id)!.back).toBeUndefined();
  const again = openApps({ dataDir: dir });
  expect(again.list("p1").map((m) => m.name)).toEqual(["北京出差花销"]);
  expect(again.list("p2")).toEqual([]);
  expect(again.data(r.app.id)).toEqual({ expenses: [{ what: "午饭", yuan: 48 }] });
  expect(again.remove(r.app.id)).toBe(true);
  expect(again.list("p1")).toEqual([]);
});

test("the document: the policy before anything, the bridge, the app's file after it", () => {
  const doc = appDocument({ id: "a1", name: "x</script>", html: "<p>hi</p>", data: { k: "</script><script>alert(1)" } }, { transport: "message", dark: true, lang: "zh-CN" });
  expect(doc.indexOf("Content-Security-Policy")).toBeLessThan(doc.indexOf("<script>"));
  expect(doc).toContain("connect-src 'none'");
  expect(doc).toContain("default-src 'none'");
  // Data can't close the bridge's script element.
  expect(doc.split("</script>").length).toBe(3); // the bridge, and D421: the kit's select
  expect(doc.endsWith("<body><p>hi</p></body></html>")).toBe(true);
  expect(appDocument({ id: "a1", name: "x", html: "", data: {} }, { transport: "fetch" })).toContain("connect-src 'self'");
});

test("the socket: the list after the welcome, open, a key reaching the other device, an ask held to one at a time, Made for you", async () => {
  const { core } = boot();
  const r = core.apps.make(core.persona.id, { name: "北京出差花销", html: TRIP });
  if (!r.ok) throw new Error(r.error);
  core.log.append({ stream: "channel", origin: "partner", kind: "ai_msg", body: { text: "做好了。", app: { id: r.app.id, name: r.app.name, version: 1, change: "made" } } });
  const a = await client(core);
  const b = await client(core);
  const list = (await a.next((f) => f.t === "apps")) as Extract<ServerFrame, { t: "apps" }>;
  expect(list.apps.map((x) => x.id)).toEqual([r.app.id]);

  a.send({ t: "app_open", id: r.app.id, dark: true, lang: "zh-CN" });
  const open = (await a.next((f) => f.t === "app_open")) as { app: AppOpen };
  expect(open.app.doc).toContain(`<h1>北京出差花销</h1>`);
  expect(open.app.doc).toContain(`"dark":true`);
  a.send({ t: "app_open", id: "nope" });
  expect(await a.next((f) => f.t === "app_open" && (f as { id: string }).id === "nope")).toMatchObject({ gone: true });

  const from = b.frames.length;
  a.send({ t: "app_put", id: r.app.id, key: "expenses", value: [{ what: "打车", yuan: 36 }] });
  expect(await b.next((f) => f.t === "app_data", from)).toMatchObject({ id: r.app.id, key: "expenses", by: "app" });
  expect(core.apps.data(r.app.id)).toEqual({ expenses: [{ what: "打车", yuan: 36 }] });

  a.send({ t: "app_ask", id: r.app.id, text: "今天汇率多少？", ref: "q1" });
  for (let i = 0; i < 100 && !core.log.read({ stream: "channel", kinds: ["user_msg"], limit: 5 }).length; i++) await Bun.sleep(10);
  const asked = core.log.read({ stream: "channel", kinds: ["user_msg"], limit: 5 }).at(-1)!.body as Bodies["user_msg"];
  expect(asked).toMatchObject({ text: "今天汇率多少？", app: { id: r.app.id, name: "北京出差花销", ask: "q1" } });
  a.send({ t: "app_ask", id: r.app.id, text: "again", ref: "q2" });
  expect(await a.next((f) => f.t === "app_ask_refused")).toMatchObject({ ref: "q2", why: "busy" });
  core.apps.answered(r.app.id, "q1");
  for (let i = 1; i < APP_ASKS_PER_HOUR; i++) core.apps.asked(r.app.id, `x${i}`), core.apps.answered(r.app.id);
  a.send({ t: "app_ask", id: r.app.id, text: "one more", ref: "q3" });
  expect(await a.next((f) => f.t === "app_ask_refused" && (f as { ref: string }).ref === "q3")).toMatchObject({ why: "limit" });

  // Typed in its sheet: the person's own words, about it.
  a.send({ t: "send", text: "加个合计", clientId: "c1", app: r.app.id });
  for (let i = 0; i < 100 && (core.log.read({ stream: "channel", kinds: ["user_msg"], limit: 5 }).at(-1)!.body as Bodies["user_msg"]).text !== "加个合计"; i++) await Bun.sleep(10);
  expect(core.log.read({ stream: "channel", kinds: ["user_msg"], limit: 5 }).at(-1)!.body).toMatchObject({ text: "加个合计", app: { id: r.app.id, name: "北京出差花销" } });

  // D704 (#294): the pins pointed at in the app ride with the send, cleaned by the home.
  a.send({
    t: "send", text: "按这些改", clientId: "c1b", app: r.app.id,
    points: [
      { id: "p1", selector: "section.k-sum", role: "region", name: "这个月的花销", attrs: { "aria-label": "这个月的花销", style: "x" }, text: "¥1,698", html: "<section>…</section>", note: "放大" },
      { id: "p2", selector: " ", text: "" }, // no anchor: dropped
      { id: "p3", selector: "li", note: "删掉" },
      { id: "p1", selector: "dup" }, // same id: dropped
    ],
  });
  for (let i = 0; i < 100 && (core.log.read({ stream: "channel", kinds: ["user_msg"], limit: 5 }).at(-1)!.body as Bodies["user_msg"]).text !== "按这些改"; i++) await Bun.sleep(10);
  const withPoints = core.log.read({ stream: "channel", kinds: ["user_msg"], limit: 5 }).at(-1)!.body as Bodies["user_msg"];
  expect(withPoints.points).toHaveLength(2);
  expect(withPoints.points![0]).toMatchObject({ id: "p1", selector: "section.k-sum", name: "这个月的花销", note: "放大" });
  expect(withPoints.points![0]!.attrs).toEqual({ "aria-label": "这个月的花销" }); // allowlist only
  expect(withPoints.points![1]).toMatchObject({ id: "p3", selector: "li", note: "删掉" });
  // Pins outside an app's own sheet never ride (nothing to point at there).
  a.send({ t: "send", text: "你好", clientId: "c1c", points: [{ id: "p9", selector: "div" }] });
  for (let i = 0; i < 100 && (core.log.read({ stream: "channel", kinds: ["user_msg"], limit: 5 }).at(-1)!.body as Bodies["user_msg"]).text !== "你好"; i++) await Bun.sleep(10);
  expect((core.log.read({ stream: "channel", kinds: ["user_msg"], limit: 5 }).at(-1)!.body as Bodies["user_msg"]).points).toBeUndefined();

  const made = core.made.query(core.persona.id, { q: "小应用" });
  expect(made.items.map((i) => [i.kind, i.title, i.app?.id])).toEqual([["app", "北京出差花销", r.app.id]]);
  core.apps.remove(r.app.id);
  expect(core.made.query(core.persona.id, {}).items).toEqual([]);
});

test("D1032 (#739): one Your apps for the home; another partner's app, its ask and words typed in it go to that partner", async () => {
  const t = tempDir();
  const core = startCore({ dataDir: t.dir, port: 0, batchMs: 5, partners: true });
  stops.push(t.cleanup, () => core.stop());
  core.setPartner({ onTrigger: () => {} });
  const home = core.partners.add({ name: "小家" });
  if (!home.ok) throw new Error(home.error);
  const pid = home.partner.id;
  const mine = core.apps.make(core.persona.id, { name: "北京出差花销", html: TRIP });
  const theirs = core.apps.make(pid, { name: "家里的账单", html: "<h1>家里的账单</h1>" });
  if (!mine.ok || !theirs.ok) throw new Error("make");
  const a = await client(core);
  const list = (await a.next((f) => f.t === "apps" && (f as { apps: unknown[] }).apps.length === 2)) as Extract<ServerFrame, { t: "apps" }>;
  expect(list.apps.map((x) => x.persona).sort()).toEqual([core.persona.id, pid].sort());
  a.send({ t: "app_open", id: theirs.app.id });
  expect(((await a.next((f) => f.t === "app_open")) as { app: AppOpen }).app.doc).toContain("<h1>家里的账单</h1>");

  const conv = `channel:${pid}`;
  const last = (s: string) => core.log.read({ stream: s, kinds: ["user_msg"], limit: 5 }).at(-1)?.body as Bodies["user_msg"] | undefined;
  a.send({ t: "app_ask", id: theirs.app.id, text: "这个月电费多少？", ref: "q1" });
  for (let i = 0; i < 100 && !last(conv); i++) await Bun.sleep(10);
  expect(last(conv)).toMatchObject({ text: "这个月电费多少？", app: { id: theirs.app.id, ask: "q1" } });
  a.send({ t: "send", text: "加一列水费", clientId: "c1", app: theirs.app.id });
  for (let i = 0; i < 100 && last(conv)?.text !== "加一列水费"; i++) await Bun.sleep(10);
  expect(last(conv)).toMatchObject({ text: "加一列水费", app: { id: theirs.app.id, name: "家里的账单" } });
  expect(last("channel")).toBeUndefined();

  // Its partner removed: its apps stay on the shelf, the default's now (as its tasks are).
  expect(core.removePartner(pid).ok).toBe(true);
  expect(core.apps.get(theirs.app.id)?.persona).toBe(core.persona.id);
  core.apps.answered(theirs.app.id, "q1");
  a.send({ t: "app_ask", id: theirs.app.id, text: "还在吗", ref: "q9" });
  for (let i = 0; i < 100 && last("channel")?.text !== "还在吗"; i++) await Bun.sleep(10);
  expect(last("channel")).toMatchObject({ text: "还在吗", app: { id: theirs.app.id } });
});

test("D1105: a board on the socket: it shows the tasks at once, hears when one changes, and changes one only after the Go, undone in one tap", async () => {
  const t = tempDir();
  const core = startCore({ dataDir: t.dir, port: 0, batchMs: 5 });
  stops.push(t.cleanup, () => core.stop());
  core.setPartner({ onTrigger: () => {} });
  const task = { taskId: "t13964" };
  openTask(core.log, task.taskId, "修 #13964");
  core.tasks.setState(task.taskId, "working", "hot");
  const r = core.apps.make(core.persona.id, { name: "任务看板", html: '<main class="k-app wide"><div id="b"></div></main><script>ducter.taskBoard("#b")</script>' });
  if (!r.ok) throw new Error(r.error);
  core.apps.set(r.app.id, { reads: [{ name: "tasks", kind: "ducter", what: "tasks", change: true }] });
  const a = await client(core);
  expect(((await a.next((f) => f.t === "apps")) as Extract<ServerFrame, { t: "apps" }>).apps[0]!.wide).toBe(true);
  type Read = Extract<ServerFrame, { t: "app_read_result" }>;
  const answer = async (ref: string) => (await a.next((f) => f.t === "app_read_result" && f.ref === ref)) as Read;
  const read = async (ref: string) => (a.send({ t: "app_read", id: r.app.id, name: "tasks", ref }), (await answer(ref)).value as AppTaskRow[]);
  const act = (ref: string, o: object) => (a.send({ t: "app_act", id: r.app.id, ref, ...o }), answer(ref));
  expect(await read("r1")).toMatchObject([{ id: task.taskId, title: "修 #13964", stage: "working" }]);
  expect(await act("a1", { act: "pin", task: task.taskId })).toMatchObject({ ok: false, why: "waiting" });
  core.appReads.consider(r.app.id);
  const card = (await a.next((f) => f.t === "events" && f.events.some((e) => e.kind === "decision"))) as Extract<ServerFrame, { t: "events" }>;
  a.send({ t: "decide", decisionId: (card.events.find((e) => e.kind === "decision")!.body as Bodies["decision"]).decisionId, option: "go" });
  for (let i = 0; i < 100 && !core.apps.get(r.app.id)!.readsOk; i++) await Bun.sleep(10);
  const pinned = await act("a2", { act: "pin", task: task.taskId });
  expect(pinned.ok).toBe(true);
  await a.next((f) => f.t === "app_stale" && f.names[0] === "tasks"); // it is told, and reads again
  expect((await read("r2"))[0]!.pinned).toBe(true);
  const seen = a.frames.length;
  expect((await act("a3", { undo: (pinned.value as { undo: string }).undo })).ok).toBe(true);
  await a.next((f) => f.t === "app_stale", seen);
  expect((await read("r3"))[0]!.pinned).toBeUndefined();
  expect(await act("a4", { act: "delete", task: task.taskId })).toMatchObject({ ok: false, why: "unknown" });
  expect(await act("a5", { act: "finish", task: "not-one" })).toMatchObject({ ok: false, why: "unknown" });
  // Asked to finish while it works: it says later, and shows as ending.
  expect(await act("a6", { act: "finish", task: task.taskId })).toMatchObject({ ok: true, value: { later: true } });
  expect((await read("r4"))[0]).toMatchObject({ stage: "working", ending: true });
});

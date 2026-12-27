// D1189: the person's own words as the yes for one loan, through the real core with a fake phone and a
// fake reading of the words. What code must hold whatever the model answers: whose words count, that each
// message lends once, that a "no" said later is read, and that everything unclear is the card as before.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { join } from "node:path";
import type { Bodies, HandsetState, ServerFrame } from "@ducter/protocol";
import { reportMayWake } from "@ducter/protocol/src/report-wake.ts";
import { startCore, type Core } from "../src/core.ts";
import { loanVerdict, type LoanLine } from "../src/handset/said.ts";
import { stubRunner } from "../src/main.ts";
import { tempDir } from "./helpers.ts";

const XML = `<?xml version='1.0' encoding='UTF-8' standalone='yes' ?><hierarchy rotation="0"><node index="0" text="" resource-id="" class="android.widget.FrameLayout" package="com.android.chrome" content-desc="" clickable="false" password="false" bounds="[0,0][1080,2400]" /></hierarchy>`;

let td: ReturnType<typeof tempDir>;
let core: Core;
let ws: WebSocket;
let phoneToken = "";
let session: string | undefined;
let waiting: string | undefined;
let locked = false;
/** What the model is asked, and what it says (default: yes, quoting the newest line that may lend). */
let prompts: string[] = [];
let answer: ((prompt: string) => string | Promise<string>) | undefined;
const told: [string, string][] = [];
const events: { kind: string; body: any }[] = [];

const state = (): HandsetState => ({ bridge: 4, sdk: 36, model: "Pixel Fold", service: true, restricted: false, pictures: true, awake: !locked, locked, link: "native", ...(session ? { session } : {}), ...(waiting ? { waiting } : {}) });
const hello = () => ws.send(JSON.stringify({ t: "handset_hello", state: state() }));
function run(m: string, a: any): { ok: boolean; result?: unknown; error?: string } {
  if (m === "start") {
    if (locked) return (waiting = a.session), { ok: false, error: "locked: this phone is locked" };
    return (waiting = undefined), (session = a.session), { ok: true, result: { session } };
  }
  if (m === "stop") return (session = waiting = undefined), { ok: true };
  if (m === "front") return { ok: true, result: { app: "com.android.chrome" } };
  if (m === "screen") return { ok: true, result: { xml: XML } };
  if (m === "size") return { ok: true, result: { width: 1080, height: 2400 } };
  return { ok: true };
}
const yes = (p: string) => {
  const l = [...p.matchAll(/^(W\d+) may \S+ (.+)$/gm)].at(-1)!;
  return JSON.stringify({ lend: true, line: l[1], quote: l[2]!.slice(0, 12) });
};
const until = async (ok: () => unknown, ms = 4000) => {
  const end = Date.now() + ms;
  while (!ok() && Date.now() < end) await Bun.sleep(5);
  return !!ok();
};
const look = (taskId: string) =>
  (core.mcp.call({ role: "task", taskId }, "phone_look", {}) as Promise<unknown>).then(
    () => "looked",
    (e: Error) => e.message,
  );
const say = (text: string, more: object = {}, stream = "channel") => core.log.append({ stream, origin: "user", kind: "user_msg", body: { text, ...more } } as any).seq;
let n = 0;
/** A task the partner opened from these messages of the person's. */
function openFrom(seqs: number[], more: object = {}) {
  const taskId = `t${++n}`;
  const goal = seqs.length ? core.goalFor!(taskId, { brief: "", goalFrom: { turn: seqs } } as any) : undefined;
  core.log.append({ stream: `task:${taskId}`, origin: "partner", kind: "task_open", body: { taskId, title: "看一下订单", project: "", place: { kind: "none" }, harness: "claude-code", brief: "On the user's phone, check the order. 用我手上这台手机", needs: { phone: "mine" }, ...(goal ? { goal } : {}), ...more } } as any);
  core.tasks.setState(taskId, "working", "hot");
  return taskId;
}
const typed = (taskId: string, text: string, from = "user") => core.log.append({ stream: `task:${taskId}`, origin: from === "user" ? "user" : "partner", kind: "task_event", body: { taskId, role: "user", from, text } } as any).seq;
const cards = (taskId: string) => events.filter((e) => e.kind === "decision" && e.body.taskId === taskId && e.body.handset).map((e) => e.body as Bodies["decision"]);
const answered = (id: string) => events.find((e) => e.kind === "decision_resolved" && e.body.decisionId === id)?.body as Bodies["decision_resolved"] | undefined;
const end = async (taskId: string) => {
  core.tasks.setState(taskId, "done", "parked");
  await until(() => !session && !waiting);
};
const ASKED = /Asked the user whether you may use Pixel Fold/;
const ON = /^You may use Pixel Fold now/;

beforeAll(async () => {
  td = tempDir();
  core = startCore({
    dataDir: join(td.dir, "home"),
    port: 0,
    batchMs: 5,
    sweepMs: 50,
    push: false,
    platform: "linux",
    loanAsk: async (p) => (prompts.push(p), { text: await (answer ?? yes)(p) }),
    handset: { callMs: 2_000, beatMs: 1_000, quietMs: 5_000, lostMs: 10_000 },
    deviceProbes: { cua: async () => ({ missing: "no" }), native: async () => undefined, harnesses: async () => [{ harness: "claude-code", installed: true, loggedIn: true }], kind: async () => "server" },
  });
  const r = stubRunner(core);
  r.send = async (taskId, text) => (told.push([taskId, text]), { delivered: "prompted" });
  r.interrupt = async () => {};
  core.setRunner(r);
  core.setPartner({ onTrigger: () => {} });
  core.log.subscribe((e) => void events.push(e as any));
  const { token } = core.devices.redeem(core.devices.createCode({ kind: "client" }).code, { name: "Pixel Fold", platform: "android-app" }) as { token: string };
  phoneToken = token;
  ws = new WebSocket(`ws://127.0.0.1:${core.port}/ws`, { headers: { authorization: `Bearer ${token}` } } as any);
  ws.onmessage = (m) => {
    const f = JSON.parse(String(m.data)) as ServerFrame & { id?: string; m?: string; a?: unknown };
    if ((f as any).t === "handset_req") ws.send(JSON.stringify({ t: "handset_res", id: f.id, ...run(f.m!, f.a) }));
  };
  await new Promise<void>((res, rej) => ((ws.onopen = () => res()), (ws.onerror = rej)));
  ws.send(JSON.stringify({ t: "hello", client: "handset" }));
  hello();
  let linked = false;
  await until(() => (void core.devicesView.frame().then((f) => (linked = !!f.reach.clients.some((c) => c.handset?.linked))), linked));
});
afterAll(async () => {
  ws?.close();
  await core?.stop();
  td?.cleanup();
});

describe("their own words lend the phone once", () => {
  test("no card is left open: the yes is recorded with their words, the partner isn't woken, and the tool says it is on", async () => {
    const seq = say("用我手上这台手机看一下订单到哪了");
    const t = openFrom([seq]);
    // Two tools at once share one reading.
    const both = await Promise.all([look(t), look(t)]);
    expect(both.every((x) => ON.test(x))).toBe(true);
    expect(prompts.length).toBe(1);
    expect(prompts[0]).toContain("用我手上这台手机看一下订单到哪了");
    expect(prompts[0]).not.toContain("On the user's phone"); // the brief is the partner's writing
    expect(cards(t).length).toBe(1);
    expect(cards(t)[0]!.handset!.said).toEqual({ seq, text: "用我手上这台手机看一下订单" .slice(0, 12) });
    expect(answered(cards(t)[0]!.decisionId)).toMatchObject({ option: "go", by: "said" });
    expect(events.some((e) => e.kind === "task_state" && e.body.taskId === t && e.body.attention === "needs_you")).toBe(false);
    const report = events.find((e) => e.kind === "report" && e.body.taskId === t)!;
    expect(reportMayWake(report.body)).toBe(false);
    expect(told.filter(([id]) => id === t)).toEqual([]); // said by the tool, never a second turn
    expect(await look(t)).toBe("looked");

    // Another task from the same message, and the same task's next loan: the card.
    await end(t);
    const t2 = openFrom([seq]);
    expect(await look(t2)).toMatch(ASKED);
    expect(prompts.length).toBe(1);
    await end(t2);
  });

  test("a message really sent from that phone says so to the reader", async () => {
    // The phone's own link may not send words: its page does.
    const page = new WebSocket(`ws://127.0.0.1:${core.port}/ws`, { headers: { authorization: `Bearer ${phoneToken}` } } as any);
    await new Promise<void>((res) => (page.onopen = () => res()));
    page.send(JSON.stringify({ t: "hello", client: "web" }));
    page.send(JSON.stringify({ t: "send", text: "用我手上这台手机看天气", clientId: "c1" }));
    await until(() => events.some((e) => e.kind === "user_msg" && e.body.clientId === "c1"));
    const seq = (events.find((e) => e.kind === "user_msg" && e.body.clientId === "c1") as any).seq as number;
    page.close();
    const t = openFrom([seq]);
    answer = (p) => (expect(p).toMatch(/W1 may \(typed on this phone\) \S+ 用我手上/), `{"lend":true,"line":"W1","quote":"用我手上这台手机"}`);
    expect(await look(t)).toMatch(ON);
    answer = undefined;
    await end(t);
  });

  test("a locked phone still waits for the unlock", async () => {
    locked = true;
    hello();
    const t = openFrom([say("在我手机上打开订单看看")]);
    expect(await look(t)).toMatch(/locked: the loan starts by itself when they unlock it/);
    locked = false;
    hello();
    expect(await until(() => told.some(([id, s]) => id === t && ON.test(s)))).toBe(true);
    await end(t);
  });

  test("after Stop only newer words lend, and their words in the task count", async () => {
    const t = openFrom([say("用我的手机看一下")]);
    expect(await look(t)).toMatch(ON);
    await core.handsets.stop(t);
    expect(await look(t)).not.toMatch(ON);
    await Bun.sleep(2);
    typed(t, "继续吧，用我手机");
    expect(await look(t)).toMatch(ON);
    expect(cards(t).at(-1)!.handset!.said!.text).toContain("继续吧");
    await end(t);
  });
});

describe("everything else is the card", () => {
  const asks = async (t: string, read: boolean) => {
    const before = prompts.length;
    expect(await look(t)).toMatch(ASKED);
    expect(prompts.length - before).toBe(read ? 1 : 0);
    expect(cards(t).length).toBe(1);
    expect(cards(t)[0]!.handset!.said).toBeUndefined();
    expect(answered(cards(t)[0]!.decisionId)).toBeUndefined();
    await end(t);
  };
  test("words that aren't theirs are never read: relayed, passed on, forwarded, shared, a thread, untrusted, a brief the partner wrote", async () => {
    await asks(openFrom([say("用我的手机", { relayed: true })]), false);
    await asks(openFrom([say("用我的手机", { passed: { from: "p2" } })]), false);
    await asks(openFrom([say("用我的手机", { forwarded: { from: "Li" } })]), false);
    await asks(openFrom([say("用我的手机", { shared: { at: 0 } })]), false);
    await asks(openFrom([say("用我的手机", { thread: { messages: [] } })]), false);
    await asks(openFrom([say("用我的手机")], { untrusted: { from: "a mail" } }), false);
    await asks(openFrom([]), false);
    const t = openFrom([]);
    typed(t, "用我的手机", "partner");
    await asks(t, false);
  });
  test("the model says no, says nonsense, fails, or quotes words that aren't there", async () => {
    for (const a of [() => `{"lend":false}`, () => "sure", () => Promise.reject(new Error("no agent")), () => `{"lend":true,"line":"W1","quote":"随便用我所有手机"}`]) {
      answer = a;
      await asks(openFrom([say("用我的手机")]), true);
    }
    answer = undefined;
  });
  test("a later line in the conversation is shown to the reader and can't be the yes itself", async () => {
    const seq = say("查一下订单");
    const t = openFrom([seq]);
    say("算了，别用我手机");
    answer = (p) => (expect(p).toMatch(/W2 \S+ 算了，别用我手机/), `{"lend":true,"line":"W2","quote":"用我手机"}`);
    await asks(t, true);
    answer = undefined;
  });
  test("Stop while the words are read: nothing starts", async () => {
    let go!: (s: string) => void;
    answer = () => new Promise((r) => (go = r));
    const t = openFrom([say("用我的手机")]);
    const first = look(t);
    await until(() => go);
    await core.handsets.stop(t);
    go(yes("W1 may 2026-12-27T10:00 用我的手机"));
    expect(await first).not.toMatch(ON);
    expect(session).toBeUndefined();
    answer = undefined;
    await end(t);
  });
});

test("the verdict stands on the words: only a line that may lend, only an exact quote", () => {
  const lines: LoanLine[] = [{ seq: 5, at: "2026-12-27T10:00:00Z", text: "use  my phone\nfor this", may: true }, { seq: 9, at: "2026-12-27T10:01:00Z", text: "use my phone", may: false }];
  expect(loanVerdict(`{"lend":true,"line":"W1","quote":"use my phone for"}`, lines)).toEqual({ seq: 5, text: "use my phone for" });
  expect(loanVerdict(`{"lend":true,"line":"W2","quote":"use my phone"}`, lines)).toBeUndefined();
  expect(loanVerdict(`{"lend":true,"line":"W1","quote":"use"}`, lines)).toEqual({ seq: 5, text: "use" });
  expect(loanVerdict(`{"lend":true,"line":"W1","quote":""}`, lines)).toBeUndefined();
  expect(loanVerdict(`{"lend":"true","line":"W1","quote":"use my phone"}`, lines)).toBeUndefined();
});

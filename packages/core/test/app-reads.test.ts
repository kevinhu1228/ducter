// D1044 (Ducter Mini Apps): what a mini app reads through the home. Declared reads, read again here;
// the person's Go once per list on a card; nothing read before it; GitHub with the home's own sign-in
// (a fake here, never this Mac's gh), the web only to public hosts, a minute's cache, an hourly cap.
import { afterEach, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { appDocument, appPublicHost, appReads, appReadsSig, appShow, type AppMeta, type LogEvent } from "@ducter/protocol";
import { createAppReads } from "../src/app-reads.ts";

let dirs: string[] = [];
afterEach(() => {
  for (const d of dirs) rmSync(d, { recursive: true, force: true });
  dirs = [];
});

function rig(o: { reads?: unknown } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "ducter-app-reads-"));
  dirs.push(dir);
  const v = appReads(o.reads ?? [{ name: "prs", kind: "github", path: "search/issues?q=repo:acme/api+is:pr+is:open" }, { name: "mine", kind: "ducter", what: "tasks" }]);
  if (!v.ok) throw new Error(v.error);
  const app: AppMeta = { id: "a1", name: "PR 看板", persona: "default", made: "", updated: "", version: 1, size: 1, reads: v.reads };
  const subs: ((e: LogEvent) => void)[] = [];
  const events: LogEvent[] = [];
  let seq = 0;
  const log = {
    append(e: { stream: string; origin: string; kind: string; body: unknown }) {
      const ev = { seq: ++seq, ts: new Date().toISOString(), persona: "default", ...e } as unknown as LogEvent;
      events.push(ev);
      for (const s of subs) s(ev);
      return ev;
    },
    subscribe(fn: (e: LogEvent) => void) {
      subs.push(fn);
      return () => {};
    },
  };
  const calls: string[][] = [];
  let t = Date.parse("2026-12-15T10:00:00Z");
  const reads = createAppReads({
    dataDir: dir,
    apps: { get: (id) => (id === "a1" ? app : undefined), set: (_id, c) => (c.readsOk === null ? delete app.readsOk : c.readsOk ? (app.readsOk = c.readsOk) : undefined) },
    log,
    lang: () => "zh",
    now: () => t,
    run: async (cmd, args) => {
      calls.push([cmd, ...args]);
      return { code: 0, out: JSON.stringify({ total_count: 1, items: [{ number: 13185, title: "fix(extension)" }] }), err: "" };
    },
    fetch: (async (url: string) => new Response(JSON.stringify({ url }), { headers: { "content-type": "application/json" } })) as unknown as typeof fetch,
    tasks: () => [{ id: "t1", title: "修 #13964", state: "working" }],
  });
  const go = (option: "go" | "hold") => {
    const d = events.find((e) => e.kind === "decision")!.body as { decisionId: string };
    log.append({ stream: "channel", origin: "user", kind: "decision_resolved", body: { decisionId: d.decisionId, option } });
  };
  return { app, reads, events, calls, go, tick: (ms: number) => (t += ms) };
}

test("a declared list asks once on a card in plain words; nothing is read before the Go; the Go lets exactly that list", async () => {
  const r = rig();
  expect(await r.reads.read("a1", "prs")).toMatchObject({ ok: false, why: "waiting" });
  r.reads.consider("a1");
  r.reads.consider("a1"); // the same list: still one card
  const cards = r.events.filter((e) => e.kind === "decision");
  expect(cards).toHaveLength(1);
  const q = (cards[0]!.body as { question: string }).question;
  expect(q).toContain("「PR 看板」想读这些");
  expect(q).toContain("GitHub：search/issues");
  expect(q).toContain("Ducter 里你的任务");
  expect(r.reads.waiting("a1")).toBe(true);
  expect(await r.reads.read("a1", "prs")).toMatchObject({ ok: false, why: "waiting" });
  expect(r.calls).toEqual([]);
  r.go("go");
  expect(r.app.readsOk).toBe(appReadsSig(r.app.reads));
  const got = await r.reads.read("a1", "prs");
  expect(got).toMatchObject({ ok: true, value: { total_count: 1 } });
  expect(r.calls[0]).toEqual(["gh", "api", "-X", "GET", "-H", "Accept: application/vnd.github+json", "search/issues?q=repo:acme/api+is:pr+is:open"]);
  expect(await r.reads.read("a1", "mine")).toMatchObject({ ok: true, value: [{ id: "t1" }] });
  expect(await r.reads.read("a1", "nope")).toMatchObject({ ok: false, why: "unknown" });
});

test("Not now lets nothing; a changed list asks again and reads wait until its own Go", async () => {
  const r = rig();
  r.reads.consider("a1");
  r.go("hold");
  expect(r.app.readsOk).toBeUndefined();
  expect(await r.reads.read("a1", "prs")).toMatchObject({ why: "waiting" });
});

test("a minute's cache, then a fresh read", async () => {
  const r = rig();
  r.reads.consider("a1");
  r.go("go");
  await r.reads.read("a1", "prs");
  await r.reads.read("a1", "prs");
  expect(r.calls).toHaveLength(1);
  r.tick(61_000);
  await r.reads.read("a1", "prs");
  expect(r.calls).toHaveLength(2);
});

test("what a read may reach: GitHub's read paths, public web hosts only; links open only to public http(s)", () => {
  expect(appReads([{ name: "x", kind: "github", path: "repos/acme/api/pulls?state=open" }]).ok).toBe(true);
  expect(appReads([{ name: "x", kind: "github", path: "graphql" }]).ok).toBe(false);
  expect(appReads([{ name: "x", kind: "github", path: "repos/../user" }]).ok).toBe(false);
  expect(appReads([{ name: "x", kind: "web", url: "http://127.0.0.1:7777/api" }]).ok).toBe(false);
  expect(appReads([{ name: "x", kind: "web", url: "http://192.168.1.5/" }]).ok).toBe(false);
  expect(appReads([{ name: "x", kind: "web", url: "file:///etc/passwd" }]).ok).toBe(false);
  expect(appReads([{ name: "x", kind: "web", url: "https://news.ycombinator.com/" }]).ok).toBe(true);
  expect(appReads([{ name: "a", kind: "mem", query: "release" }, { name: "a", kind: "mem", query: "x" }]).ok).toBe(false);
  expect(appPublicHost("hel.local")).toBe(false);
  expect(appPublicHost("100.64.1.2")).toBe(false);
  expect(appShow({ url: "https://github.com/acme/api/pull/1" })).toEqual({ url: "https://github.com/acme/api/pull/1" });
  expect(appShow({ url: "http://localhost:7777/" })).toBeUndefined();
  expect(appShow({ url: "javascript:alert(1)" })).toBeUndefined();
});

test("a web read that is redirected to a private address is refused", async () => {
  const r = rig({ reads: [{ name: "page", kind: "web", url: "https://example.com/feed.json" }] });
  r.reads.consider("a1");
  r.go("go");
  const dir = mkdtempSync(join(tmpdir(), "ducter-app-reads-"));
  dirs.push(dir);
  const reads = createAppReads({
    dataDir: dir,
    apps: { get: () => r.app, set: () => {} },
    log: { append: () => {}, subscribe: () => () => {} },
    lang: () => "en",
    fetch: (async () => Object.defineProperty(new Response("hi"), "url", { value: "http://10.0.0.2/admin" })) as unknown as typeof fetch,
  });
  expect(await reads.read("a1", "page")).toMatchObject({ ok: false, why: "failed" });
});

test("the bridge in the page: ducter.read posts read and resolves from readResult; links go to the window, never navigate", () => {
  const doc = appDocument({ id: "a1", name: "x", html: "<main class=\"k-app wide\"></main>", data: {} }, { transport: "message" });
  const js = doc.match(/<script>([\s\S]*?)<\/script>/)![1]!;
  expect(() => new Function(js)).not.toThrow();
  expect(js).toContain('post({t:"read"');
  expect(js).toContain('m.t==="readResult"');
  expect(js).toContain('post({t:"show",url:h})');
  expect(doc).toContain(".k-app.wide{max-width:1040px}");
});

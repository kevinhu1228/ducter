// D1100 (design/link.md): a computer's side of the numbered link, and its door to Ducter's tools.
import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openLinkStore, type LinkStore } from "@ducter/protocol/src/link-store.ts";
import { createSessionLink } from "../src/session-link.ts";
import { openToolsDoor } from "../src/tools-door.ts";

let dir: string;
let store: LinkStore;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "ducter-slink-"));
  store = openLinkStore(join(dir, "link.db"), { boot: "one" });
});
afterEach(() => (store.close(), rmSync(dir, { recursive: true, force: true })));
const ev = (key: string, text: string) => ({ t: "ev", key, ev: { role: "assistant", text }, busy: true });
const ns = (sent: any[]) => sent.filter((f) => f.key).map((f) => f.n);

test("nothing goes up before the home asks; a cut replays from the home's number, and an ended session is forgotten once read", () => {
  const link = createSessionLink({ store, overflow() {} });
  let sent: any[] = [];
  link.say(ev("a", "1"));
  link.up((f) => sent.push(f));
  link.say(ev("a", "2"));
  expect(sent).toEqual([]);
  link.heard({ t: "from", key: "a", n: 0 });
  link.say(ev("a", "3"));
  expect(ns(sent)).toEqual([1, 2, 3]);
  link.down();
  link.say(ev("a", "4"));
  link.say({ t: "end", key: "a" });
  expect(link.held([])).toEqual(["a"]);
  sent = [];
  link.up((f) => sent.push(f));
  link.heard({ t: "from", key: "a", n: 2 }); // 3 was written into a socket that was already dead
  expect(ns(sent)).toEqual([3, 4, 5]);
  link.heard({ t: "ack", key: "a", n: 5 });
  expect(link.held([])).toEqual([]);
});

test("a request with an effect runs once: asked again it is waited for, then answered; one cut by a restart says so", async () => {
  const link = createSessionLink({ store, overflow() {} });
  const sent: any[] = [];
  link.up((f) => sent.push(f));
  let runs = 0;
  let finish!: () => void;
  const run = async (f: any) => {
    runs++;
    await new Promise<void>((r) => (finish = r));
    link.say({ t: "res", id: f.id, ok: true, result: "merged" });
  };
  const req = { t: "req", id: "h:1", op: "merge", args: {} };
  const first = link.request(req, run);
  link.down(); // the link goes while it runs
  link.up((f) => sent.push(f));
  await link.request(req, run);
  finish();
  await first;
  await link.request(req, run);
  expect(runs).toBe(1);
  expect(sent).toEqual([{ t: "res", id: "h:1", ok: true, result: "merged" }, { t: "res", id: "h:1", ok: true, result: "merged" }]);

  void link.request({ ...req, id: "h:2" }, run);
  const again = openLinkStore(join(dir, "link.db"), { boot: "two" });
  const after = createSessionLink({ store: again, overflow() {} });
  const said: any[] = [];
  after.up((f) => said.push(f));
  await after.request({ ...req, id: "h:2" }, run);
  expect(runs).toBe(2);
  expect(said[0]).toMatchObject({ id: "h:2", ok: false, interrupted: true });
  again.close();
});

test("a restarted computer gives an earlier process's last words, then its end; a session the home gave up leaves nothing", async () => {
  createSessionLink({ store, overflow() {} }).say(ev("a", "last words"));
  const link = createSessionLink({ store, overflow() {} });
  const sent: any[] = [];
  link.up((f) => sent.push(f));
  link.heard({ t: "from", key: "a", n: 0 });
  expect(sent.map((f) => f.t)).toEqual(["ev", "end"]);
  expect(sent[1]).toMatchObject({ offline: true, n: 2 });

  link.say(ev("b", "1"));
  await link.request({ t: "req", id: "h:9", op: "close", args: { key: "b" } }, async () => {});
  link.say({ t: "end", key: "b" }); // it closes a moment later
  expect(link.held([])).toEqual(["a"]);
});

test("a session that kept too much for a home that is away is closed, once", () => {
  const closed: string[] = [];
  const link = createSessionLink({ store, overflow: (k) => void closed.push(k), maxBytes: 300 });
  for (let i = 0; i < 20; i++) link.say(ev("a", "x".repeat(40)));
  expect(closed).toEqual(["a"]);
});

test("the tools' door waits for a home that is away, asks again under one id, adds the device key, and answers the call itself in the end", async () => {
  const seen: Headers[] = [];
  let fails = 2;
  const home = Bun.serve({ port: 0, fetch: async (r) => (seen.push(r.headers), fails-- > 0 ? new Response("", { status: 502 }) : Response.json({ got: (await r.json()).id })) });
  let base = `http://127.0.0.1:${home.port}`;
  const door = openToolsDoor({ home: () => base, deviceToken: () => "dvc.key", holdMs: 300, retryMs: 10 });
  const call = (method: string) => fetch(`${door.base}/mcp`, { method: "POST", headers: { Authorization: "Bearer t", "Content-Type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 7, method, params: {} }) });
  try {
    expect(await (await call("tools/call")).json()).toEqual({ got: 7 });
    expect(new Set(seen.map((h) => h.get("x-ducter-call"))).size).toBe(1);
    expect(seen[0]!.get("x-ducter-device")).toBe("dvc.key");
    expect(seen[0]!.get("authorization")).toBe("Bearer t");
    home.stop(true);
    base = "http://127.0.0.1:1";
    const r = (await (await call("tools/call")).json()) as any;
    expect(r).toMatchObject({ id: 7, result: { isError: true } });
    expect(r.result.content[0].text).toContain("nothing was recorded");
    expect((await call("tools/list")).status).toBe(503);
    expect((await fetch(`${door.base}/other`)).status).toBe(404);
  } finally {
    door.stop();
    home.stop(true);
  }
});

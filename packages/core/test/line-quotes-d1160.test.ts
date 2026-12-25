// D1160: task_send with quoted lines through the real home: read again where the files are, one
// fence after the words, chips alone are a message, and a computer that doesn't answer holds nothing up.
import { afterEach, expect, test } from "bun:test";
import { splitLineQuotes, type ServerFrame } from "@ducter/protocol";
import { stubRunner } from "../src/main.ts";
import { startCore } from "../src/core.ts";
import { openTask, tempDir } from "./helpers.ts";

let stops: (() => Promise<void> | void)[] = [];
afterEach(async () => {
  for (const s of stops.reverse()) await s();
  stops = [];
});

async function home(text: () => string | Promise<string>) {
  const t = tempDir();
  stops.push(t.cleanup);
  const core = startCore({ dataDir: t.dir, port: 0, batchMs: 5 });
  stops.push(() => core.stop());
  core.setPartner({ onTrigger: () => {} });
  const sent: string[] = [];
  const runner = stubRunner(core);
  runner.send = async (_id, words) => (sent.push(words), { delivered: "prompted" });
  runner.workbench = (async (_id: string, req: { op: string; path: string }) => ({ op: "read", path: req.path, size: 1, version: "v", text: await text() })) as never;
  core.setRunner(runner);
  openTask(core.log, "t1");
  openTask(core.log, "t2");
  const frames: ServerFrame[] = [];
  const ws = new WebSocket(core.url);
  ws.onmessage = (m) => frames.push(JSON.parse(String(m.data)));
  stops.push(() => ws.close());
  await new Promise<void>((res, rej) => ((ws.onopen = () => res()), (ws.onerror = rej)));
  ws.send(JSON.stringify({ t: "hello" }));
  const until = async (f: () => unknown) => {
    for (let i = 0; i < 800 && !f(); i++) await Bun.sleep(10);
  };
  await until(() => frames.some((f) => f.t === "on_hand"));
  return { send: (f: object) => ws.send(JSON.stringify({ t: "task_send", taskId: "t1", text: "", ...f })), sent, until };
}
const quote = (over: object = {}) => ({ id: "a", lines: { path: "src/pay.ts", side: "new", from: 2, to: 2 }, part: "const total = 1;", note: "round this", ...over });

test("the lines are read again as it goes: moved ones take their new numbers, changed ones say so", async () => {
  const h = await home(() => "a\nb\nc\nconst total = 1;\nd");
  h.send({ text: "two things", quotes: [quote(), quote({ id: "b", part: "const gone = 1;", note: "why?" })] });
  await h.until(() => h.sent.length);
  expect(h.sent[0]!.startsWith("two things\n\n<ducter-refs>\n")).toBe(true);
  expect(splitLineQuotes(h.sent[0]!)).toEqual([
    { lines: { path: "src/pay.ts", side: "new", from: 4, to: 4 }, note: "round this" },
    { lines: { path: "src/pay.ts", side: "new", from: 2, to: 2 }, note: "why?", changed: true },
  ]);
  expect(h.sent[0]).toContain("4| const total = 1;");
});

test("chips alone are a message; nothing at all still isn't; a bad one is dropped", async () => {
  const h = await home(() => "a\nconst total = 1;");
  h.send({ quotes: [quote({ lines: { path: "../x", side: "new", from: 1, to: 1 } })] });
  h.send({ quotes: [quote()] });
  await h.until(() => h.sent.length);
  expect(h.sent).toHaveLength(1);
  expect(h.sent[0]!.startsWith("<ducter-refs>")).toBe(true);
});

test("a computer that doesn't answer holds the message a moment, never for good", async () => {
  const h = await home(() => new Promise<string>(() => {}));
  h.send({ text: "go", clientId: "c1", quotes: [quote()] });
  h.send({ text: "go", clientId: "c1", quotes: [quote()] }); // a resend while it waits
  await h.until(() => h.sent.length);
  await Bun.sleep(50);
  expect(h.sent).toHaveLength(1);
  expect(splitLineQuotes(h.sent[0]!)[0]).toEqual({ lines: { path: "src/pay.ts", side: "new", from: 2, to: 2 }, note: "round this" });
}, 15_000);

test("a message whose lines are still being read holds the one after it", async () => {
  const h = await home(async () => (await Bun.sleep(80), "a\nconst total = 1;"));
  h.send({ text: "FIRST", clientId: "1", quotes: [quote()] });
  h.send({ text: "SECOND", clientId: "2" });
  h.send({ text: "SECOND", clientId: "2" });
  await h.until(() => h.sent.length >= 2);
  await Bun.sleep(20);
  expect(h.sent.map((s) => s.slice(0, 6).trim())).toEqual(["FIRST", "SECOND"]);
});

test("a reference that never resolves holds the message no longer than the lines do", async () => {
  const h = await home(() => new Promise<string>(() => {}));
  h.send({ text: "see @T2", refs: [{ kind: "task", id: "t2", label: "T2" }] });
  h.send({ text: "NEXT" });
  await Bun.sleep(1000);
  expect(h.sent).toHaveLength(0); // still looked for
  await h.until(() => h.sent.length === 2);
  expect(h.sent[1]).toBe("NEXT");
}, 12_000);

// D1099: a finished round is not a finished piece of work. A task the person keeps answering stays
// on the board between rounds, for as long as they are in it or say so.
import { afterEach, expect, test } from "bun:test";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import type { LogEvent } from "@ducter/protocol";
import { startCore } from "../src/core.ts";
import { createGoing, GOING_MS } from "../src/going.ts";
import { realClock } from "../src/clock.ts";
import { tempDir } from "./helpers.ts";

let stops: (() => Promise<void> | void)[] = [];
afterEach(async () => {
  for (const s of stops.reverse()) await s();
  stops = [];
});

const T0 = Date.parse("2026-12-22T00:00:00Z");
let seq = 0;
const done = (at: number, state = "done") => ({ seq: ++seq, ts: new Date(at).toISOString(), kind: "report", body: { taskId: "t1", state, summary: "", questions: [], evidence: [] } }) as unknown as LogEvent;
const says = (at: number, from = "user") => ({ seq: ++seq, ts: new Date(at).toISOString(), kind: "task_event", body: { taskId: "t1", role: "user", from, text: "more" } }) as unknown as LogEvent;

function make() {
  const t = tempDir();
  stops.push(t.cleanup);
  let now = T0;
  const events: LogEvent[] = [];
  const log = { read: (o: { kinds?: string[] }) => events.filter((e) => o.kinds!.includes(e.kind)) } as never;
  const mk = () => createGoing({ dataDir: t.dir, now: () => now, log });
  return { mk, events, dir: t.dir, at: (ms: number) => (now = ms) };
}

test("two dones answered in the task keep it going; steering it mid-work, or Ducter's own words, never do", () => {
  const { mk } = make();
  const g = mk();
  for (const e of [says(T0), says(T0 + 1), done(T0 + 2), says(T0 + 3, "runner"), says(T0 + 4, "partner")]) g.event(e);
  expect(g.is("t1")).toBe(false);
  g.event(says(T0 + 5));
  g.event(says(T0 + 6)); // the same done, answered in two messages: one round
  expect(g.is("t1")).toBe(false);
  g.event(done(T0 + 7));
  g.event(says(T0 + 8));
  expect(g.is("t1")).toBe(true);
  expect(mk().is("t1")).toBe(true); // a restart keeps it
});

test("three quiet days let a counted one go; one the person set stays until they say it is finished", () => {
  const { mk, at } = make();
  const g = mk();
  for (const e of [done(T0), says(T0 + 1), done(T0 + 2), says(T0 + 3)]) g.event(e);
  at(T0 + GOING_MS + 10);
  expect(g.is("t1")).toBe(false);
  g.set("t1", true);
  at(T0 + 40 * GOING_MS);
  g.event(done(T0 + 40 * GOING_MS));
  expect(g.is("t1")).toBe(true);
  g.set("t1", false);
  expect(g.is("t1")).toBe(false);
});

test("finished by the person, the count starts again", () => {
  const { mk } = make();
  const g = mk();
  for (const e of [done(T0), says(T0 + 1), done(T0 + 2), says(T0 + 3)]) g.event(e);
  g.set("t1", false);
  g.event(done(T0 + 4));
  g.event(says(T0 + 5));
  expect(g.is("t1")).toBe(false);
});

test("a home that never counted reads the Log once", async () => {
  const { mk, events, dir } = make();
  events.push(done(T0), says(T0 + 1), done(T0 + 2), says(T0 + 3), done(T0 + 4));
  const card = { taskId: "t1", updatedAt: new Date(T0).toISOString() } as never;
  const g = mk();
  await g.backfill([card]);
  expect(g.is("t1")).toBe(true);
  writeFileSync(join(dir, "going.json"), JSON.stringify({ version: 1, tasks: {} }));
  const again = mk();
  await again.backfill([card]);
  expect(again.is("t1")).toBe(false);
});

test("the board: a going task keeps its place past the day its round ended, and its card says so", async () => {
  const t = tempDir();
  stops.push(t.cleanup);
  const core = startCore({ dataDir: t.dir, port: 0, batchMs: 5, deviceProbes: { cua: async () => ({ missing: "test" }), harnesses: async () => [], kind: async () => "laptop" as const } });
  stops.push(() => core.stop());
  core.setPartner({ onTrigger: () => {} });
  const open = (id: string) => core.log.append({ stream: `task:${id}`, origin: "partner", kind: "task_open", body: { taskId: id, title: id, project: "", place: { kind: "none" }, harness: "claude-code", brief: id } } as never);
  open("t1");
  open("t2");
  const ws = new WebSocket(`ws://127.0.0.1:${core.port}/ws`);
  stops.push(() => ws.close());
  await new Promise((r) => (ws.onopen = r));
  ws.send(JSON.stringify({ t: "hello", client: "web" }));
  for (const id of ["t1", "t2"]) core.tasks.setState(id, "done", "parked");
  ws.send(JSON.stringify({ t: "past_mark", taskId: "t1", patch: { going: true } }));
  const card = () => core.tasks.onHand().tasks.find((c) => c.taskId === "t1");
  for (let i = 0; i < 100 && !card()?.going; i++) await Bun.sleep(10);
  expect(card()?.going).toBe(true);
  expect(core.tasks.onHand().tasks.find((c) => c.taskId === "t2")?.going).toBeUndefined();
  expect(core.tidyHold("t1")).toBe("pinned");
  ws.send(JSON.stringify({ t: "past_mark", taskId: "t1", patch: { going: false } }));
  for (let i = 0; i < 100 && card()?.going; i++) await Bun.sleep(10);
  expect(card()?.going).toBeUndefined();
});

test("a pinned task is told to the clients however long ago it finished", async () => {
  const t = tempDir();
  stops.push(t.cleanup);
  let skew = -3 * 86_400_000;
  const core = startCore({ dataDir: t.dir, port: 0, batchMs: 5, clock: { ...realClock, now: () => Date.now() + skew }, deviceProbes: { cua: async () => ({ missing: "test" }), harnesses: async () => [], kind: async () => "laptop" as const } });
  stops.push(() => core.stop());
  core.setPartner({ onTrigger: () => {} });
  for (const id of ["t1", "t2"]) {
    core.log.append({ stream: `task:${id}`, origin: "partner", kind: "task_open", body: { taskId: id, title: id, project: "", place: { kind: "none" }, harness: "claude-code", brief: id } } as never);
    core.tasks.setState(id, "done", "parked");
  }
  skew = 0;
  const ws = new WebSocket(`ws://127.0.0.1:${core.port}/ws`);
  stops.push(() => ws.close());
  await new Promise((r) => (ws.onopen = r));
  ws.send(JSON.stringify({ t: "hello", client: "web" }));
  ws.send(JSON.stringify({ t: "sidebar", op: "pin", ref: { kind: "task", id: "t1" } }));
  const ids = () => core.tasks.onHand().tasks.map((c) => c.taskId);
  for (let i = 0; i < 100 && !ids().length; i++) await Bun.sleep(10);
  expect(ids()).toEqual(["t1"]);
  expect(core.tasks.onHand().tasks[0]!.aside).toBe(true); // for its pinned row, never the board
});

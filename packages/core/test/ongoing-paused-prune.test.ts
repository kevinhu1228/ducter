// D-PENDING-ROUNDSLOT (issue #580): paused.json follows the Log. Before, an entry stayed forever
// when its task finished any way but resume/run now/End, so a `pausedUntil` entry was re-armed by
// sweep for a task that already finished, and a routine ended for good kept its until. Now a task
// missing or finished (done, failed, dropped, superseded), a task whose loop ended, and a routine
// missing, ended or dismissed are pruned, once when anything was dropped; a resume never re-arms
// waits for a finished task.
import { afterEach, expect, test } from "bun:test";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Bodies, RoutineTrigger, TaskCard } from "@ducter/protocol";
import type { Runner } from "@ducter/protocol/src/internal.ts";
import { FakeClock } from "../src/clock.ts";
import { openLog } from "../src/log.ts";
import { createMcpHub } from "../src/mcp.ts";
import { createOngoing } from "../src/ongoing.ts";
import { createRegistry } from "../src/registry.ts";
import { createWork } from "../src/work.ts";
import { openTask, tempDir, tick } from "./helpers.ts";

let cleanups: (() => void)[] = [];
afterEach(() => {
  for (const c of cleanups.reverse()) c();
  cleanups = [];
});
const flush = async () => {
  for (let i = 0; i < 20; i++) await tick();
};

function setup() {
  const t = tempDir();
  const clock = new FakeClock(Date.parse("2026-11-09T02:00:00Z"));
  const log = openLog({ path: join(t.dir, "ducter.db"), persona: "default", clock });
  const tasks = createRegistry(log, clock);
  let n = 0;
  const runner = {
    async openTask(input: { title: string }) {
      const taskId = `pp${Math.random().toString(36).slice(2, 6)}_${++n}`;
      openTask(log, taskId, input.title);
      tasks.setState(taskId, "working", "hot");
      return tasks.get(taskId) as TaskCard;
    },
    async send() {
      return { delivered: "prompted" as const };
    },
    async interrupt() {},
  } as unknown as Runner;
  const work = createWork({ log, tasks, mcp: createMcpHub({ secret: "s" }), runner: () => runner, clock, persona: "default", minEveryMs: 1000, restartLookMs: 10, defaultZone: "Asia/Shanghai" });
  cleanups.push(() => {
    work.stop();
    log.close();
    t.cleanup();
  });
  const pausedFile = join(t.dir, "paused.json");
  const writePaused = (tasksIn: Record<string, { waiters: Bodies["waiter"][]; until?: string; at: string }>, routines: Record<string, string> = {}) =>
    writeFileSync(pausedFile, JSON.stringify({ version: 1, tasks: tasksIn, routines }, null, 2));
  const readPaused = () => JSON.parse(readFileSync(pausedFile, "utf8")) as { tasks: Record<string, unknown>; routines: Record<string, string> };
  const wait = (taskId: string): Bodies["waiter"] => ({ waiterId: `w_${taskId}`, reason: "check the build", state: "armed", taskId, everyMs: 3_600_000, at: "2026-11-09T05:00:00.000Z" });
  const makeOngoing = () => {
    const ongoing = createOngoing({ dataDir: t.dir, log, tasks, waiters: work.waiters, routines: work.routines, loops: work.loops, clock });
    cleanups.push(() => ongoing.stop());
    return ongoing;
  };
  const waiterEvents = () => log.read({ kinds: ["waiter"], limit: 100 });
  return { dir: t.dir, clock, log, tasks, work, pausedFile, writePaused, readPaused, wait, makeOngoing, waiterEvents };
}

/** A task in the Log that is already over, the way a Keep's end condition, endByLook or a drop leaves it. */
function finishedTask(s: ReturnType<typeof setup>, id: string, attention: "done" | "failed" | "dropped" | "superseded") {
  openTask(s.log, id, id);
  s.tasks.setState(id, attention, "parked");
}

test("a wait of a finished task is pruned at start: gone from the file, no waiter armed", () => {
  const s = setup();
  finishedTask(s, "t_done", "done");
  s.writePaused({ t_done: { waiters: [s.wait("t_done")], at: "2026-11-09T02:00:00.000Z" } });
  const before = s.waiterEvents().length;
  const ongoing = s.makeOngoing();
  ongoing.sweep();
  expect(s.readPaused().tasks).toEqual({});
  expect(s.waiterEvents().length).toBe(before);
  expect(existsSync(s.pausedFile)).toBe(true);
});

test("an entry until a past time for a finished task is not re-armed by sweep", () => {
  const s = setup();
  finishedTask(s, "t_done", "done");
  s.writePaused({ t_done: { waiters: [s.wait("t_done")], until: "2026-11-08T00:00:00.000Z", at: "2026-11-09T02:00:00.000Z" } });
  const before = s.waiterEvents().length;
  const ongoing = s.makeOngoing();
  ongoing.sweep();
  expect(s.readPaused().tasks).toEqual({});
  expect(s.waiterEvents().length).toBe(before);
});

test("a live paused task's entry stays", () => {
  const s = setup();
  openTask(s.log, "t_live", "Live task");
  s.tasks.setState("t_live", "working", "hot");
  s.writePaused({ t_live: { waiters: [s.wait("t_live")], at: "2026-11-09T02:00:00.000Z" } });
  const ongoing = s.makeOngoing();
  ongoing.sweep();
  expect(s.readPaused().tasks.t_live).toBeDefined();
  expect(s.waiterEvents()).toHaveLength(0);
});

test("a routineUntil entry whose routine ended (or is gone) is pruned, and never resumed", async () => {
  const s = setup();
  const trigger: RoutineTrigger = { kind: "time", every: "day", time: "09:00", zone: "world", tz: "Asia/Shanghai" };
  const v = await s.work.routines.make({ name: "巡检", trigger, brief: "Check the queue.", reports: "on_change", effect: "read_only" });
  await flush();
  s.work.routines.end(v.routineId);
  await flush();
  s.writePaused({}, { [v.routineId]: "2026-11-10T01:00:00.000Z", rt_gone: "2026-11-10T01:00:00.000Z" });
  const ongoing = s.makeOngoing();
  ongoing.sweep();
  expect(s.readPaused().routines).toEqual({});
  expect(s.work.routines.get(v.routineId)!.state).toBe("ended");
});

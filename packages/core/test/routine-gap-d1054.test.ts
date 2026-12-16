// D1054: an Auto whose rounds come a gap after each one ends ("一轮做完隔 30 分钟开下一轮").
import { afterEach, expect, test } from "bun:test";
import { join } from "node:path";
import type { Bodies, LogEvent, RoutineTrigger, TaskCard } from "@ducter/protocol";
import type { Runner } from "@ducter/protocol/src/internal.ts";
import { FakeClock } from "../src/clock.ts";
import { openLog } from "../src/log.ts";
import { createMcpHub } from "../src/mcp.ts";
import { createRegistry } from "../src/registry.ts";
import { createWork } from "../src/work.ts";
import { openTask, report, tempDir, tick } from "./helpers.ts";

const MIN = 60_000;
const HOUR = 60 * MIN;
let cleanups: (() => void)[] = [];
afterEach(() => {
  for (const c of cleanups.reverse()) c();
  cleanups = [];
});
const flush = async () => {
  for (let i = 0; i < 20; i++) await tick();
};
/** Firings must settle one at a time: a firing during the same clock advance sees a run still opening. */
const hours = async (s: ReturnType<typeof setup>, n: number) => {
  for (let i = 0; i < n; i++) {
    s.clock.advance(HOUR);
    await flush();
  }
};

function setup() {
  const t = tempDir();
  const clock = new FakeClock(Date.parse("2026-11-09T02:00:00Z")); // Mon 10:00 in Shanghai
  const log = openLog({ path: join(t.dir, "ducter.db"), persona: "default", clock });
  const tasks = createRegistry(log, clock);
  let n = 0;
  const prefix = `gp${Math.random().toString(36).slice(2, 6)}_`;
  const runner = {
    async openTask(input: { title: string; brief: string }) {
      const taskId = `${prefix}${++n}`;
      openTask(log, taskId, input.title);
      tasks.setState(taskId, "working", "hot"); // it starts and stays working, never reports
      log.append({ stream: `task:${taskId}`, origin: "task", kind: "task_event", body: { taskId, role: "assistant", text: "reading the queue" } });
      return tasks.get(taskId) as TaskCard;
    },
    async send() {
      return { delivered: "prompted" as const };
    },
    async interrupt() {},
  } as unknown as Runner;
  const work = createWork({ log, tasks, mcp: createMcpHub({ secret: "s" }), runner: () => runner, clock, persona: "default", minEveryMs: 1000, restartLookMs: 10, defaultZone: "Asia/Shanghai" });
  tasks.setDecorator((x) => work.decorate(x));
  cleanups.push(() => {
    work.stop();
    log.close();
    t.cleanup();
  });
  const runs = () => log.read({ kinds: ["routine_run"], limit: 1000 }).map((e) => e.body as Bodies["routine_run"]);
  const started = () => runs().filter((r) => r.state === "started");
  const mends = (taskId: string) => log.read({ stream: `task:${taskId}`, kinds: ["mend"], limit: 100 }).map((e) => e.body as Bodies["mend"]);
  const startEvent = (routineId: string): LogEvent | undefined =>
    log.read({ stream: `routine:${routineId}`, kinds: ["routine_run"], limit: 100 }).find((e) => (e.body as Bodies["routine_run"]).state === "started");
  const task = (i: number) => `${prefix}${i}`;
  return { clock, log, tasks, work, runs, started, mends, startEvent, task };
}


const turnEnd = (s: ReturnType<typeof setup>, taskId: string) =>
  s.log.append({ stream: `task:${taskId}`, origin: "task", kind: "task_event", body: { taskId, role: "system", raw: { turnEnd: true } } });
const mins = async (s: ReturnType<typeof setup>, n: number) => {
  for (let i = 0; i < n; i++) {
    s.clock.advance(MIN);
    await flush();
  }
};
const finish = async (s: ReturnType<typeof setup>, i: number) => {
  report(s.log, s.task(i), { state: "done", summary: "这一项验完了。" });
  turnEnd(s, s.task(i));
  await flush();
};

const GAP30: RoutineTrigger = { kind: "time", every: "minutes", minutes: 30, after: true, time: "00:00", zone: "world", tz: "Asia/Shanghai" };

test("D1054: a gap after each round: the next round starts 30 minutes after the last one ended, never while one runs", { timeout: 30_000 }, async () => {
  const s = setup();
  await s.work.routines.make({ name: "本周维护", trigger: GAP30, brief: "Next assigned issue.", reports: "on_change", effect: "read_only" });
  await flush();
  await mins(s, 29);
  expect(s.started()).toHaveLength(0);
  await mins(s, 1); // 30 min after it was made
  expect(s.started()).toHaveLength(1);
  // A long round (it asks the person, it waits): 3 h with no second round and no skip.
  await mins(s, 180);
  expect(s.started()).toHaveLength(1);
  expect(s.runs().filter((r) => r.state === "skipped")).toHaveLength(0);
  await finish(s, 1);
  await mins(s, 29);
  expect(s.started()).toHaveLength(1);
  await mins(s, 1); // 30 min after that round ended
  expect(s.started()).toHaveLength(2);
  await mins(s, 5);
  await finish(s, 2);
  await mins(s, 30);
  expect(s.started()).toHaveLength(3);
});

test("D1054: its words say the gap, with no clock time and no zone", async () => {
  const { describeTrigger } = await import("../src/schedule.ts");
  expect(describeTrigger(GAP30, "zh")).toBe("每轮结束隔 30 分钟");
  expect(describeTrigger({ ...GAP30, every: "hours", hours: 2 }, "en")).toBe("2 h after each round ends");
  const { validateTimeTrigger } = await import("../src/schedule.ts");
  expect(validateTimeTrigger({ ...GAP30, minutes: 90 })).toBeUndefined();
  expect(validateTimeTrigger({ ...GAP30, minutes: 2 })).toBeDefined();
  expect(validateTimeTrigger({ ...GAP30, every: "day" })).toBeDefined();
});

test("D1054: a daily routine retimed to a gap after each round runs on the gap, and back to a clock drops it", async () => {
  const s = setup();
  const v = await s.work.routines.make({ name: "本周维护", trigger: { kind: "time", every: "day", time: "08:00", zone: "world", tz: "Asia/Shanghai" }, brief: "Next assigned issue.", reports: "on_change", effect: "read_only" });
  await flush();
  expect(s.work.routines.retime(v.routineId, GAP30)).toBe(true);
  await mins(s, 30);
  expect(s.started()).toHaveLength(1);
  await finish(s, 1);
  expect(s.work.routines.retime(v.routineId, { kind: "time", every: "day", time: "08:00", zone: "world", tz: "Asia/Shanghai" })).toBe(true);
  const t = s.work.routines.get(v.routineId)!.trigger;
  expect(t.kind === "time" && t.after).toBeFalsy();
  await mins(s, 60);
  expect(s.started()).toHaveLength(1);
});

test("D1054: a round that rests its Auto after a report: no round until the person's word, then one at once", { timeout: 30_000 }, async () => {
  const s = setup();
  const v = await s.work.routines.make({ name: "本周维护", trigger: GAP30, brief: "Next assigned issue; after the 8:00 report wait for 继续.", reports: "on_change", effect: "read_only" });
  await flush();
  await mins(s, 30);
  expect(s.started()).toHaveLength(1);
  // The round wrote its morning report and rests the Auto (keep_rest), then ends.
  expect(s.work.routines.ofTask(s.task(1))).toBe(v.routineId);
  expect(s.work.routines.pause(v.routineId, "system", "rest")).toBe(true);
  await finish(s, 1);
  await mins(s, 240);
  expect(s.started()).toHaveLength(1);
  expect(s.work.routines.get(v.routineId)).toMatchObject({ state: "paused", pausedBy: "system", pauseReason: "rest" });
  // 继续: the partner resumes it, and the next round starts now, not 30 minutes later.
  expect(s.work.routines.resume(v.routineId)).toBe(true);
  await flush();
  expect(s.started()).toHaveLength(2);
  await finish(s, 2);
  await mins(s, 30);
  expect(s.started()).toHaveLength(3);
});

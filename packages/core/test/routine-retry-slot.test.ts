// D-PENDING-ROUNDSLOT (issue #580): one slot, one run. A routine's safe retry carries `replaces` =
// the try it repeats. If that try comes back and reports done (a lost worker, not lost work), the
// retry must not open a second task: the report cancels it and records the slot done. If the
// replaced try is active again at retry time, it is adopted, never replaced. And a place-less
// routine's retry opens on the computer its first try ran on, not wherever the ranking lands.
import { afterEach, expect, test } from "bun:test";
import { join } from "node:path";
import type { Bodies, Place, RoutineTrigger, TaskCard } from "@ducter/protocol";
import type { Runner } from "@ducter/protocol/src/internal.ts";
import { FakeClock } from "../src/clock.ts";
import { openLog } from "../src/log.ts";
import { createMcpHub } from "../src/mcp.ts";
import { createOnHandAway } from "../src/onhand-away.ts";
import { createRegistry } from "../src/registry.ts";
import { retireOnOpen } from "../src/replaces.ts";
import { createWork } from "../src/work.ts";
import { report, tempDir, tick } from "./helpers.ts";

const MIN = 60_000;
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
  const clock = new FakeClock(Date.parse("2026-11-09T02:00:00Z")); // Mon 10:00 in Shanghai
  const log = openLog({ path: join(t.dir, "ducter.db"), persona: "default", clock });
  const tasks = createRegistry(log, clock);
  const away = createOnHandAway({ dataDir: t.dir, now: () => clock.now() });
  const stopRetire = retireOnOpen({ log, tasks, away });
  const inputs: { title: string; place: Place; replaces?: string }[] = [];
  let n = 0;
  const runner = {
    // As the real runner writes it: the input's place (or the ranking's pick for a place-less
    // open) and replaces on the task's own open.
    async openTask(input: { persona?: string; title: string; brief: string; place?: Place; replaces?: string }) {
      const taskId = `rt580_${++n}`;
      // D157: a place-less open lands on the computer the ranking picks; the ranking moves (here
      // computer-a, then computer-b). A place that names its computer is kept.
      const place: Place = input.place ?? { kind: "none", device: n === 1 ? "computer-a" : "computer-b" };
      inputs.push({ title: input.title, place, ...(input.replaces ? { replaces: input.replaces } : {}) });
      log.append({ persona: input.persona, stream: `task:${taskId}`, origin: "system", kind: "task_open", body: { taskId, title: input.title, project: "", place, harness: "claude-code", brief: input.brief, ...(input.replaces ? { replaces: input.replaces } : {}) } });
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
    stopRetire();
    work.stop();
    log.close();
    t.cleanup();
  });
  const runs = () => log.read({ kinds: ["routine_run"], limit: 1000 }).map((e) => e.body as Bodies["routine_run"]);
  const started = () => runs().filter((r) => r.state === "started");
  const go = (decisionId: string) => log.append({ stream: "channel", origin: "user", kind: "decision_resolved", body: { decisionId, option: "go", by: "user" } });
  const task = (i: number) => `rt580_${i}`;
  return { clock, log, tasks, work, inputs, runs, started, go, task };
}

const daily9: RoutineTrigger = { kind: "time", every: "day", time: "09:00", zone: "world", tz: "Asia/Shanghai" };
const turnEnd = (log: ReturnType<typeof openLog>, taskId: string) => log.append({ stream: `task:${taskId}`, origin: "task", kind: "task_event", body: { taskId, role: "system", raw: { turnEnd: true } } });

/** An hourly routine whose first run opens at 11:00 Shanghai. */
const hourly: RoutineTrigger = { kind: "time", every: "hours", hours: 1, time: "10:00", zone: "world", tz: "Asia/Shanghai" };

async function failedFirstTry(s: ReturnType<typeof setup>, trigger: RoutineTrigger = daily9) {
  const v = await s.work.routines.propose({ name: "日报", trigger, brief: "Daily notes." });
  s.go(v.decisionId!);
  await flush();
  s.clock.advance(trigger.kind === "time" && trigger.every === "hours" ? 60 * MIN : 23 * 60 * MIN);
  await flush();
  expect(s.inputs).toHaveLength(1);
  s.tasks.setState(s.task(1), "failed", "parked", "harness exited: model overloaded");
  await flush();
  expect(s.runs().at(-1)).toMatchObject({ state: "failed", retryAt: expect.any(String) });
  return v;
}

test("a done report from the task a pending retry replaces cancels the retry: the slot ran once", async () => {
  const s = setup();
  await failedFirstTry(s);
  // The same worker comes back and reports done (INFERRED: a lost worker, not lost work).
  report(s.log, s.task(1), { state: "done", summary: "notes written" });
  await flush();
  // The slot is done, with the task that ran it: no second task is ever opened for it.
  expect(s.runs().at(-1)).toMatchObject({ state: "done", taskId: s.task(1) });
  s.clock.advance(12 * MIN);
  await flush();
  expect(s.inputs).toHaveLength(1);
  expect(s.started()).toHaveLength(1);
  // And the next firing is a fresh round of its own.
  s.clock.advance(24 * 60 * MIN);
  await flush();
  expect(s.inputs).toHaveLength(2);
  expect(s.inputs[1]!.replaces).toBeUndefined();
});

test("a replaced try that is active again at retry time is adopted, never a second task", async () => {
  const s = setup();
  const v = await failedFirstTry(s);
  // The try comes back to work before the retry's slot (a lost worker reattached).
  s.tasks.setState(s.task(1), "working", "hot");
  await flush();
  s.clock.advance(12 * MIN);
  await flush();
  expect(s.inputs).toHaveLength(1);
  expect(s.runs().at(-1)).toMatchObject({ state: "skipped", reason: "recovered" });
  expect(s.work.routines.get(v.routineId)!.running).toBe(s.task(1));
  // Its report finishes the adopted slot, done.
  report(s.log, s.task(1), { state: "done", summary: "notes written" });
  turnEnd(s.log, s.task(1));
  await flush();
  expect(s.runs().at(-1)).toMatchObject({ state: "done", taskId: s.task(1) });
});

test("a replaced try already done at retry time records the slot done and opens nothing", async () => {
  const s = setup();
  await failedFirstTry(s);
  // Its report was never seen by the routine (a restart, a lost worker): the card is done.
  s.tasks.setState(s.task(1), "done", "parked");
  await flush();
  s.clock.advance(12 * MIN);
  await flush();
  expect(s.inputs).toHaveLength(1);
  expect(s.runs().at(-1)).toMatchObject({ state: "done", taskId: s.task(1) });
  expect(s.started()).toHaveLength(1);
});

test("a place-less routine's retry opens on the computer its first try ran on", async () => {
  const s = setup();
  await failedFirstTry(s, hourly);
  expect(s.inputs[0]!.place.device).toBe("computer-a"); // the runner's own pick
  s.clock.advance(12 * MIN);
  await flush();
  expect(s.inputs).toHaveLength(2);
  expect(s.inputs[1]!.replaces).toBe(s.task(1));
  expect(s.inputs[1]!.place).toMatchObject({ device: "computer-a" });
});

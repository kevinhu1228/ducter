// #581: a round that reaches the per-run cap is spend, never a reliability failure. The automatic
// cap is a runaway guard (a tenth of the month, or twice the first round if more), and a cap stop
// says so once on its task instead of pausing a healthy Auto after three busy rounds.
import { afterEach, expect, test } from "bun:test";
import { join } from "node:path";
import type { Bodies, RoutineTrigger } from "@ducter/protocol";
import type { Runner } from "@ducter/protocol/src/internal.ts";
import { FakeClock } from "../src/clock.ts";
import { openLog } from "../src/log.ts";
import { createMcpHub } from "../src/mcp.ts";
import { createRegistry } from "../src/registry.ts";
import { createWork } from "../src/work.ts";
import { openTask, report, tempDir, tick } from "./helpers.ts";

const MIN = 60_000;
let cleanups: (() => void)[] = [];
afterEach(() => {
  for (const c of cleanups.reverse()) c();
  cleanups = [];
});
const flush = async () => {
  for (let i = 0; i < 20; i++) await tick();
};

const hourly: RoutineTrigger = { kind: "time", every: "hours", hours: 1, time: "00:00", zone: "world", tz: "UTC" };

function setup(o: { start?: number; dir?: string; log?: ReturnType<typeof openLog> } = {}) {
  const t = o.dir ? { dir: o.dir, cleanup: () => {} } : tempDir();
  const clock = new FakeClock(o.start ?? Date.parse("2026-11-09T02:00:00Z"));
  const log = o.log ?? openLog({ path: join(t.dir, "ducter.db"), persona: "default", clock });
  const tasks = createRegistry(log, clock);
  const briefs: string[] = [];
  let n = 0;
  const prefix = `r${Math.random().toString(36).slice(2, 6)}_`;
  const runner = {
    async openTask(input: { title: string; brief: string }) {
      const taskId = `${prefix}${++n}`;
      openTask(log, taskId, input.title);
      tasks.setState(taskId, "working", "hot");
      briefs.push(input.brief);
      return tasks.get(taskId)!;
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
    if (!o.log) log.close();
    t.cleanup();
  });
  const task = (i: number) => `${prefix}${i}`;
  const runs = () => log.read({ kinds: ["routine_run"], limit: 1000 }).map((e) => e.body as Bodies["routine_run"]);
  const started = () => runs().filter((r) => r.state === "started");
  const go = (decisionId: string) => log.append({ stream: "channel", origin: "user", kind: "decision_resolved", body: { decisionId, option: "go", by: "user" } });
  const latest = () => log.read({ kinds: ["routine"], limit: 1000 }).at(-1)!;
  const info = (taskId: string) =>
    log.read({ stream: `task:${taskId}`, kinds: ["subject_info"], limit: 50 }).map((e) => String((e.body as Bodies["subject_info"]).text));
  return { dir: t.dir, clock, log, tasks, work, briefs, task, runs, started, go, latest, info };
}

async function active(s: ReturnType<typeof setup>, input: Parameters<ReturnType<typeof setup>["work"]["routines"]["propose"]>[0]) {
  const v = await s.work.routines.propose(input);
  s.go(v.decisionId!);
  await flush();
  return v;
}

const turnEnd = (log: ReturnType<typeof openLog>, taskId: string, usage?: { inputTokens: number; outputTokens: number; cacheRead?: number }) =>
  log.append({ stream: `task:${taskId}`, origin: "task", kind: "task_event", body: { taskId, role: "system", ...(usage ? { usage } : {}), raw: { turnEnd: true } } });
const tool = (log: ReturnType<typeof openLog>, taskId: string, name: string) =>
  log.append({ stream: `task:${taskId}`, origin: "task", kind: "task_event", body: { taskId, role: "tool", tool: { name, input: {} } } });

test("#581: the first round stores twice its cost, but the effective cap is at least a tenth of the month", async () => {
  const s = setup();
  const v = await active(s, { name: "PR watch", trigger: hourly, brief: "Check the PRs.", monthTokens: 20_000_000 });
  s.clock.advance(60 * MIN);
  await flush();
  expect(s.started()).toHaveLength(1);
  report(s.log, s.task(1), { state: "done", summary: "No change" });
  turnEnd(s.log, s.task(1), { inputTokens: 39_000, outputTokens: 1_000 });
  await flush();
  expect(s.runs().at(-1)).toMatchObject({ state: "done", tokens: 40_000 });
  expect(s.work.routines.get(v.routineId)!.budget.perRunTokens).toBe(80_000);

  // The first-run line names the cap the check really uses (20M / 10 = 2M), and says only the
  // month can be changed: the page has no per-run field.
  const first = s.info(s.task(1)).join("\n");
  expect(first).toContain("40K");
  expect(first).toContain("2M");
  expect(first).toContain("month can be changed on its page");
  expect(first).not.toContain("both can be changed");

  // A 200K round is far under the 2M floor: it is not interrupted, even before its report.
  s.clock.advance(60 * MIN);
  await flush();
  expect(s.started()).toHaveLength(2);
  turnEnd(s.log, s.task(2), { inputTokens: 180_000, outputTokens: 20_000 });
  await flush();
  expect(s.runs().at(-1)).toMatchObject({ state: "started" });
  report(s.log, s.task(2), { state: "done", summary: "Fixed one PR." });
  turnEnd(s.log, s.task(2));
  await flush();
  expect(s.runs().at(-1)).toMatchObject({ state: "done", tokens: 200_000 });
  expect(s.work.routines.get(v.routineId)!.budget.perRunTokens).toBe(80_000);
});

test("#581: a round stopped at the cap spends, is said once, and never pauses its Auto", async () => {
  const s = setup();
  const v = await active(s, { name: "PR watch", trigger: hourly, brief: "Check the PRs.", monthTokens: 1_000_000 });
  // Its first round is quiet: 40K, so 80K is stored while the effective cap is the 100K floor.
  s.clock.advance(60 * MIN);
  await flush();
  report(s.log, s.task(1), { state: "done", summary: "No change" });
  turnEnd(s.log, s.task(1), { inputTokens: 39_000, outputTokens: 1_000 });
  await flush();
  expect(s.work.routines.get(v.routineId)!.budget.perRunTokens).toBe(80_000);
  expect(s.info(s.task(1)).join("\n")).toContain("100K");

  // Three real repair rounds at 300K each are over the 100K floor, never over the month.
  for (let i = 2; i <= 4; i++) {
    s.clock.advance(60 * MIN);
    await flush();
    expect(s.started()).toHaveLength(i);
    turnEnd(s.log, s.task(i), { inputTokens: 290_000, outputTokens: 10_000 });
    await flush();
    expect(s.runs().at(-1)).toMatchObject({ state: "failed", reason: "budget", tokens: 300_000 });
    const said = s.info(s.task(i));
    expect(said).toHaveLength(1);
    expect(said[0]).toContain("100K");
    expect(said[0]).toContain("next round runs as usual");
    const r = s.work.routines.get(v.routineId)!;
    expect(r.state).toBe("active");
    expect(r.pauseReason).toBeUndefined();
  }

  // The same Log rebuilt: a budget stop is still spend, not a reliability failure.
  s.work.stop();
  const back = setup({ dir: s.dir, log: s.log, start: s.clock.now() });
  await flush();
  const r = back.work.routines.get(v.routineId)!;
  expect(r.state).toBe("active");
  expect(r.pauseReason).toBeUndefined();
});

test("#581: three ordinary failures in a row still pause the routine for failures", async () => {
  const s = setup();
  const v = await active(s, { name: "PR watch", trigger: hourly, brief: "Check the PRs." });
  for (let i = 1; i <= 3; i++) {
    s.clock.advance(60 * MIN);
    await flush();
    expect(s.started()).toHaveLength(i);
    tool(s.log, s.task(i), "Bash");
    s.tasks.setState(s.task(i), "failed", "parked", "harness exited");
    await flush();
    expect(s.runs().at(-1)).toMatchObject({ state: "failed", reason: "harness exited" });
  }
  const r = s.work.routines.get(v.routineId)!;
  expect(r.state).toBe("paused");
  expect(r.pausedBy).toBe("system");
  expect(r.pauseReason).toBe("failures");
});

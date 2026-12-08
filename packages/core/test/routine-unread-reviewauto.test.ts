// D-PENDING-REVIEWAUTO (A): hel's 「nowledge-co 自动 PR 评审」 (rt_01ae95a83d, hourly) paused itself
// after about three hours of the author not opening Ducter, because every done report counted as
// unread, the quiet "nothing new, sent nothing" rounds too, and it stayed paused when the author read
// everything eight minutes later. Now only rounds that told or asked the person something count,
// unread is measured in time (3 such reports unseen for 72 h), a read from a chat app or opening the
// Auto counts, and an unread pause lifts by itself, said once, when they are read.
// Fake clock, fake runner, no model.
import { afterEach, expect, test } from "bun:test";
import { join } from "node:path";
import type { Bodies, RoutineTrigger, TaskCard } from "@ducter/protocol";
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

function setup() {
  const t = tempDir();
  const clock = new FakeClock(Date.parse("2026-12-07T02:00:00Z")); // 10:00 in Shanghai
  const log = openLog({ path: join(t.dir, "ducter.db"), persona: "default", clock });
  const tasks = createRegistry(log, clock);
  let n = 0;
  const prefix = `u${Math.random().toString(36).slice(2, 6)}_`;
  const runner = {
    async openTask(input: { title: string }) {
      const taskId = `${prefix}${++n}`;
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
  const runs = () => log.read({ kinds: ["routine_run"], limit: 1000 }).map((e) => e.body as Bodies["routine_run"]);
  const started = () => runs().filter((r) => r.state === "started");
  const latest = () => log.read({ kinds: ["routine"], limit: 1000 }).at(-1)!.body as Bodies["routine"];
  /** The round under way reports done and its turn ends; `tell`: the partner says something about it after. */
  const finish = async (o: { summary?: string; tell?: boolean } = {}) => {
    const taskId = started().at(-1)!.taskId!;
    report(log, taskId, { state: "done", summary: o.summary ?? "No change: no new review requests." });
    log.append({ stream: `task:${taskId}`, origin: "task", kind: "task_event", body: { taskId, role: "system", usage: { inputTokens: 1000, outputTokens: 100 }, raw: { turnEnd: true } } });
    await flush();
    if (o.tell) log.append({ stream: "channel", origin: "partner", kind: "ai_msg", body: { text: "mem#12223 的评审发出去了。" } });
    await flush();
  };
  return { clock, log, work, runs, started, latest, finish };
}

const hourly: RoutineTrigger = { kind: "time", every: "hours", hours: 1, time: "10:00", zone: "world", tz: "Asia/Shanghai" };
const daily9: RoutineTrigger = { kind: "time", every: "day", time: "09:00", zone: "world", tz: "Asia/Shanghai" };

test("an hourly routine whose quiet rounds nobody opens is never paused (hel: paused after ~3 hours)", async () => {
  const s = setup();
  const v = await s.work.routines.make({ name: "nowledge-co 自动 PR 评审", trigger: hourly, brief: "看看 nowledge-co 有没有新的评审请求。" });
  for (let i = 1; i <= 8; i++) {
    s.clock.advance(HOUR);
    await flush();
    expect(s.started()).toHaveLength(i);
    await s.finish();
  }
  expect(s.runs().filter((r) => r.reason === "unread")).toEqual([]);
  expect(s.work.routines.get(v.routineId)!.state).toBe("active");
});

test("three telling reports unseen inside 72 hours never pause it", async () => {
  const s = setup();
  const v = await s.work.routines.make({ name: "nowledge-co 自动 PR 评审", trigger: hourly, brief: "评审 nowledge-co 的 PR。" });
  for (let i = 1; i <= 10; i++) {
    s.clock.advance(HOUR);
    await flush();
    await s.finish({ summary: "评审了 mem#12223。", tell: true });
  }
  expect(s.started()).toHaveLength(10);
  expect(s.work.routines.get(v.routineId)!.state).toBe("active");
});

test("three telling reports unseen for 72 hours pause it; read once, it runs again by itself, said once", async () => {
  const s = setup();
  const v = await s.work.routines.propose({ name: "日报", trigger: daily9, brief: "Daily notes." });
  s.log.append({ stream: "channel", origin: "user", kind: "decision_resolved", body: { decisionId: v.decisionId!, option: "go", by: "user" } });
  await flush();
  // Four days unread: the fourth firing comes 71 hours after the first report, so it still runs.
  for (let i = 1; i <= 4; i++) {
    s.clock.advance(24 * HOUR);
    await flush();
    await s.finish({ summary: "日报写好了。" }); // reports "every": each one tells the person
  }
  expect(s.started()).toHaveLength(4);
  s.clock.advance(24 * HOUR);
  await flush();
  expect(s.runs().at(-1)).toMatchObject({ state: "skipped", reason: "unread" });
  expect(s.work.routines.get(v.routineId)).toMatchObject({ state: "paused", pausedBy: "system", pauseReason: "unread" });
  // Eight minutes later the person reads everything.
  s.clock.advance(8 * MIN);
  s.log.append({ stream: "channel", origin: "user", kind: "read_receipt", body: { upToSeq: s.log.head() } });
  await flush();
  expect(s.work.routines.get(v.routineId)!.state).toBe("active");
  expect(s.latest()).toMatchObject({ state: "active", news: "read_again" });
  // It runs on its usual time again.
  s.clock.advance(24 * HOUR);
  await flush();
  expect(s.runs().at(-1)).toMatchObject({ state: "started" });
});

test("a word from a chat app reads what came before; opening the Auto or one of its rounds does too", async () => {
  const s = setup();
  const v = await s.work.routines.propose({ name: "日报", trigger: daily9, brief: "Daily notes." });
  s.log.append({ stream: "channel", origin: "user", kind: "decision_resolved", body: { decisionId: v.decisionId!, option: "go", by: "user" } });
  await flush();
  const days = async (n: number) => {
    for (let i = 0; i < n; i++) {
      s.clock.advance(24 * HOUR);
      await flush();
      if (s.work.routines.get(v.routineId)!.state === "active" && s.started().length && s.runs().at(-1)!.state === "started") await s.finish({ summary: "日报写好了。" });
    }
  };
  await days(5);
  expect(s.work.routines.get(v.routineId)!.state).toBe("paused");
  // The person answers in Telegram: the partner's words reach them there.
  s.log.append({ stream: "channel", origin: "user", kind: "user_msg", body: { text: "看到了", via: "telegram" } });
  await flush();
  expect(s.work.routines.get(v.routineId)!.state).toBe("active");

  // Unseen again for days, paused again; this time the person opens one of its rounds.
  await days(5);
  expect(s.work.routines.get(v.routineId)!.state).toBe("paused");
  s.work.routines.seen({ taskId: s.started().at(-1)!.taskId! });
  await flush();
  expect(s.work.routines.get(v.routineId)).toMatchObject({ state: "active", news: "read_again" });
});

test("a pause the person made never lifts by itself on a read", async () => {
  const s = setup();
  const v = await s.work.routines.make({ name: "日报", trigger: daily9, brief: "Daily notes." });
  s.work.routines.pause(v.routineId, "user");
  s.log.append({ stream: "channel", origin: "user", kind: "read_receipt", body: { upToSeq: s.log.head() } });
  await flush();
  expect(s.work.routines.get(v.routineId)!.state).toBe("paused");
});

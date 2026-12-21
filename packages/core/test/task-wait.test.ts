// D970 (research/311): a task the person started stays a task while it waits for its
// PR. hel, 2026-12-10, e3hcw6by: a Codex task fixing a bug opened #13279, rested on "#13279 的 Bazel
// 检查完成或自动合并", was woken when Bazel passed and re-armed "#13279 的 Tide 自动合并或 PR 关闭". The
// keeper read that as rounds, D511 made the loop an Auto ("Ducter 的 Auto", 第 11 轮), its row opened
// the Auto's page, and a done step asked 「…这一轮说做完了。结束它吗？」 while the PR was still open.
// On a fake clock with a stub runner and a fake gh: the same sequence, live and from an old Log.
import { afterEach, expect, test } from "bun:test";
import type { Bodies, Runner, TaskCard } from "@ducter/protocol";
import { FakeClock } from "../src/clock.ts";
import { startCore, type Core } from "../src/core.ts";
import { SETTLE_MS } from "../src/loops.ts";
import { join } from "node:path";
import { openLog } from "../src/log.ts";
import { tempDir, tick } from "./helpers.ts";

const MIN = 60_000;
const START = Date.parse("2026-12-10T07:30:00Z");
const ID = "e3hcw6by";
const BRIEF = "独立于本地连接器的云上问题。用户原话：「帮忙把这个问题梳理成一个 issue ，这是 bridge + identity 的 gap/bug」。确认后修复，开 PR 交 Babysitter 评审。";
const TITLE = "修复 Dots 的 Bridge 接入和联系人查询问题";
const STATE = (s: string) => ({ argv: ["gh", "pr", "view", "13279", "--repo", "nowledge-co/mem", "--json", "state"], succeedWhen: { path: "state", oneOf: s === "bazel" ? ["COMPLETED"] : ["MERGED", "CLOSED"] } });

let stops: (() => Promise<void> | void)[] = [];
afterEach(async () => {
  for (const s of stops.reverse()) await s();
  stops = [];
});
const flush = async () => {
  for (let i = 0; i < 30; i++) await tick();
};

function boot(o: { dir?: string; clock?: FakeClock; pr?: () => string } = {}) {
  const t = o.dir ? { dir: o.dir, cleanup: () => {} } : tempDir();
  const clock = o.clock ?? new FakeClock(START);
  const pr = o.pr ?? (() => "OPEN");
  const exec = async () => ({ exitCode: 0, stdout: JSON.stringify({ state: pr() }) });
  const core: Core = startCore({ dataDir: t.dir, port: 0, push: false, clock, defaultDelayMs: 60_000, work: { exec, minEveryMs: 1000 } });
  stops.push(t.cleanup, () => core.stop());
  core.settings.set({ language: "zh" });
  core.setPartner({ onTrigger: () => {} });
  const woke: string[] = [];
  const runner = {
    async openTask(): Promise<TaskCard> {
      throw new Error("no");
    },
    send: async (taskId: string, text: string) => {
      woke.push(text);
      core.tasks.setState(taskId, "working", "hot");
      core.log.append({ stream: `task:${taskId}`, origin: "task", kind: "task_event", body: { taskId, role: "user", from: "partner", text } });
      return { delivered: "prompted" as const };
    },
    interrupt: async () => {},
    drop: async () => {},
  };
  core.setRunner(runner as unknown as Runner);
  return { core, clock, woke };
}
type Boot = ReturnType<typeof boot>;

const open = (b: Boot) => {
  b.core.log.append({ stream: `task:${ID}`, origin: "partner", kind: "task_open", body: { taskId: ID, title: TITLE, project: "", place: { kind: "none", device: "local" }, harness: "codex", brief: BRIEF } });
  b.core.tasks.setState(ID, "working", "hot");
};
const waitFor = (b: Boot, reason: string, which: string) => b.core.mcp.call({ role: "task", taskId: ID } as never, "wait_for", { reason, check: STATE(which), everyMinutes: 5 }) as Promise<{ ok: boolean }>;
const report = (b: Boot, state: Bodies["report"]["state"], summary: string) =>
  b.core.log.append({ stream: `task:${ID}`, origin: "task", kind: "report", body: { taskId: ID, state, summary, questions: [], evidence: [] } });
const turnEnd = (b: Boot) => b.core.tasks.setState(ID, b.core.tasks.get(ID)!.attention, "warm");
const armed = (b: Boot) => b.core.work.waiters.views().filter((w) => w.taskId === ID && w.state === "armed");
const keepOf = (b: Boot) => b.core.keeps.ofTask(ID);
const keepAsks = (b: Boot) => b.core.log.read({ stream: "channel", kinds: ["decision"], limit: 200 }).map((e) => e.body as Bodies["decision"]).filter((d) => d.keep);
const sheets = (b: Boot) => [...b.core.keeps.sheets(b.core.persona.id), ...b.core.keeps.ended(b.core.persona.id)];

/** Its own first wait fires (Bazel passed): woken, it re-arms a wait for the merge, a progress, its turn ends. */
async function wokenAndRearmed(b: Boot) {
  expect((await waitFor(b, "#13279 的 Bazel 检查完成或自动合并", "bazel")).ok).toBe(true);
  turnEnd(b);
  await flush();
  const first = armed(b)[0]!;
  b.core.work.waiters.cancel(first.waiterId, { by: "system" });
  b.core.log.append({ stream: "channel", origin: "waiter", kind: "waiter", body: { ...first, state: "fired" } });
  await flush();
  b.core.tasks.setState(ID, "working", "hot");
  report(b, "progress", "#13279 的 Bazel 检查已通过。当前 9 项通过，仅剩 Tide 等待。");
  await flush();
  expect((await waitFor(b, "#13279 的 Tide 自动合并或 PR 关闭", "merge")).ok).toBe(true);
  turnEnd(b);
  await flush();
}

test("a task that re-arms its wait for its PR stays a task: no loop, no Auto, 等结果 with the wait's words", async () => {
  const b = boot();
  open(b);
  await wokenAndRearmed(b);
  b.clock.advance(SETTLE_MS + 1000);
  await flush();
  expect(b.core.work.loops.get(ID)).toBeUndefined();
  expect(keepOf(b)).toBeUndefined();
  expect(sheets(b)).toHaveLength(0);
  const card = b.core.tasks.onHand().tasks.find((c) => c.taskId === ID)!;
  expect(card.attention).toBe("blocked");
  expect(card.keep).toBeUndefined();
  expect(armed(b).map((w) => w.reason)).toEqual(["#13279 的 Tide 自动合并或 PR 关闭"]);
});

test("a done step while it still waits for its PR keeps it 等结果; no 「这一轮说做完了」 ask; merged ends it", async () => {
  let pr = "OPEN";
  const b = boot({ pr: () => pr });
  open(b);
  await wokenAndRearmed(b);
  // Woken for a Go (post the test evidence), it posts and reports done: a step, not the task.
  b.core.tasks.setState(ID, "working", "hot");
  report(b, "done", "评论已发布并读回核对为一条。");
  await flush();
  turnEnd(b);
  b.clock.advance(SETTLE_MS + 1000);
  await flush();
  expect(b.core.tasks.get(ID)!.attention).toBe("blocked");
  expect(armed(b)).toHaveLength(1);
  expect(keepAsks(b)).toHaveLength(0);
  expect(b.core.log.read({ stream: "channel", kinds: ["decision"], limit: 50 }).some((e) => String((e.body as Bodies["decision"]).question).includes("这一轮"))).toBe(false);
  // Still open for an hour: nothing is asked, it keeps waiting.
  for (let i = 0; i < 12; i++) b.clock.advance(5 * MIN), await flush();
  expect(b.core.tasks.get(ID)!.attention).toBe("blocked");
  expect(keepAsks(b)).toHaveLength(0);
  // Tide merges: its own wait holds, wakes it with the fact, and its done ends the task.
  const before = b.woke.length;
  pr = "MERGED";
  for (let i = 0; i < 3; i++) b.clock.advance(5 * MIN), await flush();
  expect(b.woke.slice(before).some((t) => t.startsWith("等到了：「#13279 的 Tide 自动合并或 PR 关闭」"))).toBe(true);
  report(b, "done", "#13279 已由 Tide 合并。");
  await flush();
  expect(["done", "done_claimed"]).toContain(b.core.tasks.get(ID)!.attention);
  expect(armed(b)).toHaveLength(0);
  expect(sheets(b)).toHaveLength(0);
});

test("hel's Log: a wait read as rounds, its Auto and its open 结束它吗 are undone on start; the wait stays and the task is the person's", async () => {
  const t = tempDir();
  stops.push(t.cleanup);
  const since = new Date(START).toISOString();
  {
    const clock = new FakeClock(START);
    const log = openLog({ path: join(t.dir, "ducter.db"), persona: "default", clock });
    log.append({ stream: `task:${ID}`, origin: "partner", kind: "task_open", body: { taskId: ID, title: TITLE, project: "", place: { kind: "none", device: "local" }, harness: "codex", brief: BRIEF } });
    log.append({ stream: `task:${ID}`, origin: "system", kind: "task_state", body: { taskId: ID, attention: "blocked", residency: "warm", reason: "#13279 的 Tide 自动合并或 PR 关闭" } });
    log.append({ stream: "channel", origin: "waiter", kind: "waiter", body: { waiterId: "w_bazel", reason: "#13279 的 Bazel 检查完成或自动合并", state: "armed", taskId: ID, check: STATE("bazel"), everyMs: 5 * MIN } });
    log.append({ stream: "channel", origin: "waiter", kind: "waiter", body: { waiterId: "w_bazel", reason: "#13279 的 Bazel 检查完成或自动合并", state: "fired", taskId: ID, check: STATE("bazel"), everyMs: 5 * MIN } });
    log.append({ stream: "channel", origin: "waiter", kind: "waiter", body: { waiterId: "w_merge", reason: "#13279 的 Tide 自动合并或 PR 关闭", state: "armed", taskId: ID, check: STATE("merge"), everyMs: 5 * MIN } });
    const loopBody = { taskId: ID, state: "on", reason: "#13279 的 Tide 自动合并或 PR 关闭", since, by: "rounds", rhythmBy: "task", look: { check: STATE("merge"), everyMs: 5 * MIN } };
    log.append({ stream: `task:${ID}`, origin: "system", kind: "task_loop", body: loopBody as never });
    const keep = { keepId: "kp_602376c267", title: TITLE, said: BRIEF, run: "same", wakes: [{ kind: "changes", words: "#13279 的 Tide 自动合并或 PR 关闭" }], life: "on", createdAt: since, persona: "default", from: { kind: "loop", taskId: ID }, made: "task_loop", end: { at: since, said: "none" } };
    log.append({ stream: "keep:kp_602376c267", origin: "system", kind: "keep", body: keep as never });
    log.append({ stream: "channel", origin: "system", kind: "decision", body: { decisionId: "d_7d7f18f636", question: `「${TITLE}」这一轮说做完了。结束它吗？`, goLabel: "结束", holdLabel: "再看 6 轮", defaultOption: "go", reversible: true, defaultAt: new Date(START + 24 * 60 * MIN).toISOString(), keep: { id: "kp_602376c267", title: TITLE, ask: "stall" } } as never });
    log.close();
  }
  const b = boot({ dir: t.dir, clock: new FakeClock(START + 10 * MIN) });
  await flush();
  b.clock.advance(SETTLE_MS + 1000);
  await flush();
  expect(b.core.work.loops.get(ID)).toMatchObject({ state: "ended", endedBy: "wait" });
  expect(keepOf(b)).toBeUndefined();
  expect(sheets(b)).toHaveLength(0);
  expect(b.core.keeps.get("kp_602376c267")).toBeUndefined();
  const closed = b.core.log.read({ stream: "channel", kinds: ["decision_resolved"], limit: 20 }).map((e) => e.body as Bodies["decision_resolved"]);
  expect(closed.find((r) => r.decisionId === "d_7d7f18f636")).toMatchObject({ by: "ended" });
  // Nothing said to the person about an Auto they never made.
  expect(b.core.log.read({ stream: "channel", kinds: ["ai_msg"], limit: 20 })).toHaveLength(0);
  // The task still waits on its own wait, as before.
  expect(b.core.tasks.get(ID)!.attention).toBe("blocked");
  expect(armed(b).map((w) => w.waiterId)).toEqual(["w_merge"]);
  // A Go to the task later never brings the loop back, and the Keep stays gone after a restart.
  b.core.log.append({ stream: `task:${ID}`, origin: "task", kind: "task_event", body: { taskId: ID, role: "user", from: "ducter", text: "User says Go: 发布评论。" } });
  b.core.tasks.setState(ID, "working", "hot");
  expect((await waitFor(b, "#13279 的 Tide 自动合并或 PR 关闭", "merge")).ok).toBe(true);
  turnEnd(b);
  await flush();
  expect(b.core.work.loops.get(ID)).toMatchObject({ state: "ended", endedBy: "wait" });
  expect(sheets(b)).toHaveLength(0);
});

test("a task whose brief says it repeats still keeps rounds on a look (an Auto the person asked for)", async () => {
  const b = boot();
  b.core.log.append({ stream: `task:${ID}`, origin: "partner", kind: "task_open", body: { taskId: ID, title: "盯着 #13279", project: "", place: { kind: "none", device: "local" }, harness: "codex", brief: "每 30 分钟看一次 #13279 的 CI，一直盯着，直到合并为止" } });
  b.core.tasks.setState(ID, "working", "hot");
  expect((await waitFor(b, "#13279 的 Tide 自动合并或 PR 关闭", "merge")).ok).toBe(true);
  turnEnd(b);
  await flush();
  expect(b.core.work.loops.get(ID)).toMatchObject({ state: "on", by: "brief" });
  expect(keepOf(b)).toBeDefined();
});

// D1059: hel, 2026-12-16, qhdumntk. A release task kept rounds on a 15-minute timer, then rested on a
// wait for its fix PR's checks. The loop kept its old rhythm beside the new look, so D970 passed it
// by; the PR merged, the look held, the task said done, and the loop re-armed the look, which held
// at once: woken every 5 minutes for six hours, each wake a turn.
const CHECKS = { argv: ["gh", "pr", "checks", "13685", "-R", "nowledge-co/mem", "--json", "bucket"], succeedWhen: { path: "[].bucket", oneOf: ["pass", "fail"] } };

test("a task in rounds that moved to a wait for its PR is done when it says done: the look is never re-armed", async () => {
  const b = boot();
  open(b);
  const timer = () => b.core.mcp.call({ role: "task", taskId: ID } as never, "wait_for", { reason: "复查修复 PR 和正式 E2E 的生产启用记录", afterMinutes: 15 }) as Promise<{ ok: boolean }>;
  // Two timer rounds: a loop read from rounds.
  for (let i = 0; i < 2; i++) {
    expect((await timer()).ok).toBe(true);
    turnEnd(b);
    await flush();
    b.clock.advance(15 * MIN + 1000);
    await flush();
    b.core.tasks.setState(ID, "working", "hot");
  }
  expect((await timer()).ok).toBe(true);
  turnEnd(b);
  await flush();
  expect(b.core.work.loops.get(ID)).toMatchObject({ state: "on", by: "rounds" });
  b.clock.advance(15 * MIN + 1000);
  await flush();
  // The round now rests on a wait for the PR's checks.
  b.core.tasks.setState(ID, "working", "hot");
  expect(((await b.core.mcp.call({ role: "task", taskId: ID } as never, "wait_for", { reason: "预检修复 PR #13685 的 Tide 检查结束", check: CHECKS, everyMinutes: 5 })) as { ok: boolean }).ok).toBe(true);
  turnEnd(b);
  await flush();
  expect(b.core.work.loops.get(ID)?.look).toBeDefined();
  // It holds; woken, the task says it is all done.
  const first = armed(b)[0]!;
  b.core.work.waiters.cancel(first.waiterId, { by: "system" });
  b.core.log.append({ stream: "channel", origin: "waiter", kind: "waiter", body: { ...first, state: "fired" } });
  await flush();
  b.core.tasks.setState(ID, "working", "hot");
  report(b, "done", "Mem 0.10.137 GA 已发布，预检修复 PR #13685 已合并。");
  await flush();
  turnEnd(b);
  const woke = b.woke.length;
  for (let i = 0; i < 12; i++) b.clock.advance(5 * MIN), await flush();
  expect(b.core.work.loops.get(ID)).toMatchObject({ state: "ended", endedBy: "wait" });
  expect(armed(b)).toHaveLength(0);
  expect(b.woke.length).toBe(woke);
  expect(["done", "done_claimed"]).toContain(b.core.tasks.get(ID)!.attention);
  expect(sheets(b)).toHaveLength(0);
});

test("hel's Log: a rounds loop that kept its old rhythm beside a look ends as the task's wait on start", async () => {
  const t = tempDir();
  stops.push(t.cleanup);
  const since = new Date(START).toISOString();
  {
    const clock = new FakeClock(START);
    const log = openLog({ path: join(t.dir, "ducter.db"), persona: "default", clock });
    log.append({ stream: `task:${ID}`, origin: "partner", kind: "task_open", body: { taskId: ID, title: TITLE, project: "", place: { kind: "none", device: "local" }, harness: "codex", brief: BRIEF } });
    log.append({ stream: `task:${ID}`, origin: "system", kind: "task_state", body: { taskId: ID, attention: "blocked", residency: "warm", reason: "预检修复 PR #13685 的 Tide 检查结束" } });
    log.append({ stream: "channel", origin: "waiter", kind: "waiter", body: { waiterId: "w_checks", reason: "预检修复 PR #13685 的 Tide 检查结束", state: "armed", taskId: ID, check: CHECKS, everyMs: 5 * MIN } });
    const loopBody = { taskId: ID, state: "on", reason: "预检修复 PR #13685 的 Tide 检查结束", since, by: "rounds", rhythmBy: "task", everyMs: 45 * MIN, look: { check: CHECKS, everyMs: 5 * MIN } };
    log.append({ stream: `task:${ID}`, origin: "system", kind: "task_loop", body: loopBody as never });
    log.close();
  }
  const b = boot({ dir: t.dir, clock: new FakeClock(START + 10 * MIN) });
  await flush();
  b.clock.advance(SETTLE_MS + 1000);
  await flush();
  expect(b.core.work.loops.get(ID)).toMatchObject({ state: "ended", endedBy: "wait" });
  expect(sheets(b)).toHaveLength(0);
  expect(armed(b).map((w) => w.waiterId)).toEqual(["w_checks"]);
});

// D1082 (hel, 2026-12-18..21): 35f7xsa4 waited 1,176 times on a workflow run that had completed long
// before; each wait came true a minute later, woke it, and it waited on the same check again.
test("a check that already came true for the task can't be waited on again; another check can (D1082)", async () => {
  const b = boot();
  open(b);
  expect((await waitFor(b, "#13279 的 Bazel 检查完成", "bazel")).ok).toBe(true);
  turnEnd(b);
  await flush();
  const first = armed(b)[0]!;
  b.core.work.waiters.cancel(first.waiterId, { by: "system" });
  b.core.log.append({ stream: "channel", origin: "waiter", kind: "waiter", body: { ...first, state: "fired", observed: "COMPLETED" } as never });
  await flush();
  // Once may be a condition that comes and goes: waiting on it again is allowed. Twice is a loop.
  expect((await waitFor(b, "#13279 的 Bazel 检查完成", "bazel")).ok).toBe(true);
  turnEnd(b);
  await flush();
  const second = armed(b)[0]!;
  b.core.work.waiters.cancel(second.waiterId, { by: "system" });
  b.core.log.append({ stream: "channel", origin: "waiter", kind: "waiter", body: { ...second, state: "fired", observed: "COMPLETED" } as never });
  await flush();
  const again = (await waitFor(b, "#13279 的 Bazel 检查完成", "bazel")) as { ok: boolean; error?: string };
  expect(again.ok).toBe(false);
  expect(again.error).toContain("came true again and again");
  expect(again.error).toContain("COMPLETED");
  expect(armed(b)).toHaveLength(0);
  expect((await waitFor(b, "#13279 合并或关闭", "merge")).ok).toBe(true);
  // A day later the same check may be waited on again (a new run of the same command).
  b.core.work.waiters.cancel(armed(b)[0]!.waiterId, { by: "system" });
  b.clock.advance(25 * 60 * MIN);
  expect((await waitFor(b, "#13279 的 Bazel 检查完成", "bazel")).ok).toBe(true);
});

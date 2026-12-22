// D1065: a wait that keeps running out asks the person. hel, 2026-12-15..17: task taihxcyi re-armed
// "等 Mem #13993 转为正式评审" for two days, a change only it or the person could make, and nobody was
// asked; ev5jd5n5's waits ran out 36 times in three days. Now the first time a wait runs out the
// task is told to ask who can make it true; the second time in a row it is told to ask the person,
// and wait_for refuses another wait until a card was raised or the person spoke to the task.
// On a fake clock with a stub runner and a fake gh.
import { afterEach, expect, test } from "bun:test";
import type { Bodies, Runner, TaskCard } from "@ducter/protocol";
import { FakeClock } from "../src/clock.ts";
import { startCore, type Core } from "../src/core.ts";
import { tempDir, tick } from "./helpers.ts";

const MIN = 60_000;
const START = Date.parse("2026-12-15T09:30:00Z");
const ID = "taihxcyi";
const REASON = "Mem #13993 转为正式评审";
const CHECK = { argv: ["gh", "pr", "view", "13993", "--repo", "nowledge-co/mem", "--json", "isDraft"], succeedWhen: { path: "isDraft", oneOf: [false] } };

let stops: (() => Promise<void> | void)[] = [];
afterEach(async () => {
  for (const s of stops.reverse()) await s();
  stops = [];
});
const flush = async () => {
  for (let i = 0; i < 30; i++) await tick();
};

function boot() {
  const t = tempDir();
  const clock = new FakeClock(START);
  const exec = async () => ({ exitCode: 0, stdout: JSON.stringify({ isDraft: true }) });
  const core: Core = startCore({ dataDir: t.dir, port: 0, push: false, clock, defaultDelayMs: 60_000, work: { exec, minEveryMs: 1000 } });
  stops.push(t.cleanup, () => core.stop());
  core.settings.set({ language: "zh" });
  core.setPartner({ onTrigger: () => {} });
  const woke: string[] = [];
  core.setRunner({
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
  } as unknown as Runner);
  core.log.append({ stream: `task:${ID}`, origin: "partner", kind: "task_open", body: { taskId: ID, title: "修复 Mem #13964", project: "", place: { kind: "none", device: "local" }, harness: "codex", brief: "修好后让 #13993 进入评审" } });
  core.tasks.setState(ID, "working", "hot");
  return { core, clock, woke };
}
type Boot = ReturnType<typeof boot>;

const waitFor = (b: Boot) =>
  b.core.mcp.call({ role: "task", taskId: ID } as never, "wait_for", { reason: REASON, check: CHECK, everyMinutes: 30, untilISO: new Date(b.clock.now() + 60 * MIN).toISOString() }) as Promise<{ ok: boolean; error?: string }>;

async function runOut(b: Boot) {
  b.core.tasks.setState(ID, b.core.tasks.get(ID)!.attention, "warm");
  b.clock.advance(61 * MIN);
  await flush();
}

test("the first wait that runs out asks who can make it true; the second in a row asks the person, and no third wait is set", async () => {
  const b = boot();
  expect((await waitFor(b)).ok).toBe(true);
  await runOut(b);
  expect(b.woke.at(-1)).toContain("想清楚谁能让它成立");
  expect(b.woke.at(-1)).not.toContain("又没等到");

  expect((await waitFor(b)).ok).toBe(true);
  await runOut(b);
  expect(b.woke.at(-1)).toContain("又没等到");
  expect(b.woke.at(-1)).toContain("连着第 2 次");

  const again = await waitFor(b);
  expect(again.ok).toBe(false);
  expect(again.error).toContain("Nothing was armed");
  expect(b.core.work.waiters.views().filter((w) => w.taskId === ID && w.state === "armed")).toHaveLength(0);
});

test("once the task asks (a card) the person's answer decides: it may wait again", async () => {
  const b = boot();
  await waitFor(b);
  await runOut(b);
  await waitFor(b);
  await runOut(b);
  expect((await waitFor(b)).ok).toBe(false);
  b.core.log.append({ stream: `task:${ID}`, origin: "task", kind: "report", body: { taskId: ID, state: "needs_input", summary: "#13993 还是草稿。", evidence: [], questions: [{ id: "q", text: "#13993 还是草稿，要接着等、换个做法，还是不等了？", blocking: true, default: "接着等", reversible: true }] } as Bodies["report"] });
  await flush();
  expect((await waitFor(b)).ok).toBe(true);
});

test("the person's own words to the task count as an answer too", async () => {
  const b = boot();
  await waitFor(b);
  await runOut(b);
  await waitFor(b);
  await runOut(b);
  expect((await waitFor(b)).ok).toBe(false);
  b.core.log.append({ stream: `task:${ID}`, origin: "task", kind: "task_event", body: { taskId: ID, role: "user", from: "user", text: "再等一天" } });
  expect((await waitFor(b)).ok).toBe(true);
});

test("a wait that came true starts the count again", async () => {
  const b = boot();
  await waitFor(b);
  await runOut(b);
  const w = (await waitFor(b)) as { ok: boolean; waiterId?: string };
  const armedW = b.core.work.waiters.views().find((v) => v.waiterId === w.waiterId)!;
  b.core.work.waiters.cancel(armedW.waiterId, { by: "system" });
  b.core.log.append({ stream: "channel", origin: "waiter", kind: "waiter", body: { ...armedW, state: "fired" } });
  await flush();
  expect((await waitFor(b)).ok).toBe(true);
  await runOut(b);
  expect(b.woke.at(-1)).not.toContain("又没等到");
});

// D1096 (hel, 2026-12-22): a release was public and its task had said done, but two waits on its old
// RC1 draft were still armed. The second to run out ordered it to ask the person, in a blocking card.
test("a wait left over from before a done report is not counted, and both wordings let finished work close itself", async () => {
  const b = boot();
  await waitFor(b);
  await runOut(b);
  expect(b.woke.at(-1)).toContain("别问用户");
  await waitFor(b);
  b.core.log.append({ stream: `task:${ID}`, origin: "task", kind: "report", body: { taskId: ID, state: "done", summary: "正式版已发布，不再等了。", evidence: [], questions: [] } as Bodies["report"] });
  await flush();
  const before = b.woke.length;
  await runOut(b);
  for (const t of b.woke.slice(before)) expect(t).not.toContain("又没等到");
  // Waits after the done report count as ever.
  b.core.tasks.setState(ID, "working", "hot");
  expect((await waitFor(b)).ok).toBe(true);
  await runOut(b);
  expect(b.woke.at(-1)).toContain("又没等到");
  expect(b.woke.at(-1)).toContain("report_to_main 报 done");
});

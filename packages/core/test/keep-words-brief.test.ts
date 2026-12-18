// #579: an Auto's changed words become its rounds' brief. The routine's brief follows the Keep's
// words (one source for a round's instructions), so a round never opens with the old routine and the
// new words as a clip at the end. Fakes only: a fake clock, a fake runner that captures each round's
// brief, and an injected brief ask (no model, no network).
import { afterEach, expect, test } from "bun:test";
import type { KeepBody, TaskCard } from "@ducter/protocol";
import type { Runner } from "@ducter/protocol/src/internal.ts";
import { FakeClock } from "../src/clock.ts";
import { startCore } from "../src/core.ts";
import type { KeepBriefAsk } from "../src/keeps.ts";
import { tempDir, tick } from "./helpers.ts";

let stops: (() => Promise<void> | void)[] = [];
afterEach(async () => {
  for (const s of stops.reverse()) await s();
  stops = [];
});
const flush = async () => {
  for (let i = 0; i < 60; i++) await tick();
};

const daily9 = () => ({ kind: "time" as const, every: "day" as const, time: "09:00", zone: "world" as const, tz: "UTC" });

function boot(dir: string, briefAsk: KeepBriefAsk) {
  const clock = new FakeClock(Date.parse("2026-12-10T02:00:00Z"));
  const briefs: string[] = [];
  const core = startCore({
    dataDir: dir,
    port: 0,
    batchMs: 5,
    clock,
    keeps: { endAsk: async () => ({ none: true }), briefAsk },
    deviceProbes: { cua: async () => ({ missing: "test" }), harnesses: async () => [{ harness: "claude-code", installed: true, loggedIn: true }], kind: async () => "laptop" },
  });
  core.setPartner({ onTrigger: () => {} });
  let n = 0;
  core.setRunner({
    harness: { start: async () => ({}) as never, available: async () => [] },
    async openTask(input: Parameters<Runner["openTask"]>[0]): Promise<TaskCard> {
      const taskId = `run${++n}`;
      briefs.push(input.brief);
      core.log.append({ stream: `task:${taskId}`, origin: "system", kind: "task_open", body: { taskId, title: input.title, project: "", place: { kind: "none" }, harness: "claude-code", brief: input.brief } });
      core.tasks.setState(taskId, "working", "hot");
      return core.tasks.get(taskId)!;
    },
    send: async () => ({ delivered: "prompted" as const }),
    interrupt: async () => {},
    drop: async () => {},
  } as unknown as Runner);
  stops.push(() => core.stop());
  return { core, briefs, clock };
}

const routineOf = (core: ReturnType<typeof boot>["core"], k: KeepBody) => (k.from.kind === "routine" ? core.work.routines.get(k.from.routineId) : undefined);

test("a clock Keep's words change: the next round's brief is the rewritten one, never the old routine", async () => {
  const t = tempDir();
  stops.push(t.cleanup);
  // The fake cheap model rewrites the brief from the old one and the new words, as the real one is told to.
  const heard: string[] = [];
  const briefAsk: KeepBriefAsk = async (w) => {
    heard.push(`${w.before}\n>>>\n${w.said}`);
    return w.brief.replaceAll("--source api", "--source browser");
  };
  const { core, briefs } = boot(t.dir, briefAsk);
  const made = await core.keeps.make({ title: "Watch the feed", said: "Check the feed with run x --source api", brief: "run x --source api", wake: { at: daily9() }, whenWords: "every day at 9" });
  expect(made.ok).toBe(true);
  const k = (made as { ok: true; keep: KeepBody }).keep;
  expect(routineOf(core, k)?.brief).toBe("run x --source api");

  const r = await core.keeps.change(k.keepId, { said: "Check the feed with run x --source browser" }, { by: "partner" });
  expect(r.ok).toBe(true);
  // The ask saw the words before and now (it is told what changed, in data).
  expect(heard).toHaveLength(1);
  expect(heard[0]).toContain("--source api");
  expect(heard[0]).toContain("--source browser");
  expect(routineOf(core, k)?.brief).toBe("run x --source browser");

  const before = briefs.length;
  core.work.routines.runNow((k.from as { routineId: string }).routineId);
  await flush();
  expect(briefs.length).toBe(before + 1);
  const run = briefs.at(-1)!;
  expect(run).toContain("--source browser");
  expect(run).not.toContain("--source api");
});

test("with no model answer the brief falls back to the new words, never the stale brief", async () => {
  const t = tempDir();
  stops.push(t.cleanup);
  const briefAsk: KeepBriefAsk = async () => {
    throw new Error("the cheap model timed out");
  };
  const { core, briefs } = boot(t.dir, briefAsk);
  const made = await core.keeps.make({ title: "Watch the feed", said: "Check the feed with run x --source api", brief: "run x --source api", wake: { at: daily9() }, whenWords: "every day at 9" });
  const k = (made as { ok: true; keep: KeepBody }).keep;
  const r = await core.keeps.change(k.keepId, { said: "Check the feed with run x --source browser" }, { by: "partner" });
  expect(r.ok).toBe(true);
  expect(routineOf(core, k)?.brief).toBe("Check the feed with run x --source browser");

  const before = briefs.length;
  core.work.routines.runNow((k.from as { routineId: string }).routineId);
  await flush();
  expect(briefs.length).toBe(before + 1);
  const run = briefs.at(-1)!;
  expect(run).toContain("--source browser");
  expect(run).not.toContain("--source api");
});

test("a paused Keep's Look now runs with its latest words and its rules block", async () => {
  const t = tempDir();
  stops.push(t.cleanup);
  const briefAsk: KeepBriefAsk = async (w) => `run x --source browser\n\nEvery round keeps the notes.`;
  const { core, briefs } = boot(t.dir, briefAsk);
  const made = await core.keeps.make({ title: "Watch the feed", said: "Check the feed with run x --source api", brief: "run x --source api", wake: { at: daily9() }, whenWords: "every day at 9" });
  const k = (made as { ok: true; keep: KeepBody }).keep;
  expect((await core.keeps.change(k.keepId, { said: "Check the feed with run x --source browser" }, { by: "partner" })).ok).toBe(true);
  expect((await core.keeps.change(k.keepId, { act: { action: "pause" } }, { by: "you" })).ok).toBe(true);
  expect(core.keeps.get(k.keepId)!.life).toBe("paused");

  const before = briefs.length;
  const looked = await core.keeps.change(k.keepId, { act: { action: "look_now" } }, { by: "you" });
  expect(looked.ok).toBe(true);
  await flush();
  expect(briefs.length).toBe(before + 1);
  const run = briefs.at(-1)!;
  expect(run).toContain("--source browser");
  expect(run).not.toContain("--source api");
  // rulesFor still answers for a paused Keep: a look now hears its rules.
  expect(run).toMatch(/The user changed how this is looked after|用户改过怎么照看/);
  // Its brief follows its words now, so the rules block never repeats them as a clip.
  expect(run).not.toMatch(/The user's words: “|用户的话：「/);
});

test("an inbox Auto's own times: a words change reaches its clock's brief, rebuilt by code", async () => {
  const t = tempDir();
  stops.push(t.cleanup);
  // The clock's brief is made from the Auto's words; it is rebuilt without a model, so this ask must never run.
  const briefAsk: KeepBriefAsk = async () => {
    throw new Error("an inbox Auto's clock brief never asks the model");
  };
  const { core } = boot(t.dir, briefAsk);
  const made = await core.keeps.make({ title: "Inbox auto", said: "Sort the mail with run x --source api", brief: "Sort the mail with run x --source api", wake: { address: true, at: daily9() }, whenWords: "every day at 9" });
  expect(made.ok).toBe(true);
  const k = (made as { ok: true; keep: KeepBody }).keep;
  const clockRoutine = core.work.routines.get(k.clock!.routineId)!;
  expect(clockRoutine.brief).toContain("--source api");

  const r = await core.keeps.change(k.keepId, { said: "Sort the mail with run x --source browser" }, { by: "partner" });
  expect(r.ok).toBe(true);
  const after = core.work.routines.get(k.clock!.routineId)!;
  expect(after.brief).toContain("--source browser");
  expect(after.brief).not.toContain("--source api");
  expect(after.brief).toContain("Inbox auto");
});

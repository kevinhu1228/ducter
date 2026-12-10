// D-PENDING-RUNLIVE: an Auto's card shows its round's live state, not its last report.
// hel 2026-12-10 (mem-release, 732hkw6y): the card said 正在做 beside the raw Slack title while the run
// wrote checkpoints and its Mac dropped; here, on hel's own Keep shapes (fixtures/keeps-old.ts), the
// held item at work carries what it is doing now, newest words first, and a computer away reads as away.
import { afterEach, expect, test } from "bun:test";
import type { TaskCard } from "@ducter/protocol";
import type { Runner } from "@ducter/protocol/src/internal.ts";
import { startCore } from "../src/core.ts";
import { tempDir } from "./helpers.ts";
import { seedOld } from "./fixtures/keeps-old.ts";

let stops: (() => Promise<void> | void)[] = [];
afterEach(async () => {
  for (const s of stops.reverse()) await s();
  stops = [];
});

test("the held item at work says its newest words, moving, resting or away", async () => {
  const t = tempDir();
  stops.push(t.cleanup);
  seedOld(t.dir);
  const core = startCore({ dataDir: t.dir, port: 0, batchMs: 5, keeps: { endAsk: async () => ({}) }, deviceProbes: { cua: async () => ({ missing: "test" }), harnesses: async () => [{ harness: "codex", installed: true, loggedIn: true }], kind: async () => "laptop" } });
  core.setPartner({ onTrigger: () => {} });
  core.setRunner({
    harness: { start: async () => ({}) as never, available: async () => [] },
    async openTask(): Promise<TaskCard> {
      throw new Error("not here");
    },
    send: async () => ({ delivered: "prompted" as const }),
    interrupt: async () => {},
    drop: async () => {},
  } as unknown as Runner);
  stops.push(() => core.stop());
  const keeps = core.keeps!;
  const h = keeps.all().find((k) => k.from.kind === "helper" && k.life === "on")!;
  const item = () => keeps.sheet(h.keepId)!.items.find((x) => x.taskId === "t_pr11030")!;

  // At work, its last words a report: that report's first sentence, moving.
  expect(item().run).toMatchObject({ state: "moving", now: "lint 挂在一个没用的 import 上；删掉，测试过了，推了上去。" });
  // Its head says a round is at work (这一轮正在做), never only that it takes work when it comes.
  expect(keeps.sheet(h.keepId)!.running).toBe(true);

  // A checkpoint after it: the checkpoint is what it is doing now (the older report never is).
  const cp = core.log.append({ stream: "task:t_pr11030", origin: "task", kind: "checkpoint", body: { taskId: "t_pr11030", text: "CI 重跑中，Bazel 还差两项。下一步看 Tide。" } });
  expect(item().run).toEqual({ state: "moving", now: "CI 重跑中，Bazel 还差两项。", at: cp.ts });

  // Resting on its own wait: what it waits on.
  core.log.append({ stream: "task:t_pr11030", origin: "system", kind: "task_state", body: { taskId: "t_pr11030", attention: "blocked", residency: "hot", reason: "等 Bazel 跑完" } });
  expect(item().run).toMatchObject({ state: "resting", now: "等 Bazel 跑完" });

  // Its computer stops answering: away, by name; its words stay the last it wrote.
  core.log.append({ stream: "task:t_pr11030", origin: "system", kind: "task_state", body: { taskId: "t_pr11030", attention: "blocked", residency: "offline", reason: "device:unreachable:Macbook Pro M3" } });
  expect(item().run).toMatchObject({ state: "away", computer: "Macbook Pro M3", now: "CI 重跑中，Bazel 还差两项。" });
  expect(keeps.sheet(h.keepId)!.running).toBeUndefined();
});

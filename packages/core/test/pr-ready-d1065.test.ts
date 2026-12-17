// D1065: every step the gate refuses has a Go that does it. On hel (2026-12-15) task taihxcyi,
// marked (from an agent's hand-off), asked "mark Mem #13993 ready for review"; the person said Go,
// but no step marked a PR ready, so nothing happened and the task waited two days for a change only
// it or the person could make. Now step pr_ready on the person's own Go marks each open PR the task
// owns ready, through Ducter's gh, and the task hears what came back. Fakes only (no model, no gh).
import { afterEach, expect, test } from "bun:test";
import { join } from "node:path";
import type { Bodies, Runner, TaskCard } from "@ducter/protocol";
import { GATED_STEPS } from "@ducter/protocol/src/untrusted.ts";
import { STANDING_ACTIONS, TASK_STEP_ACTIONS } from "@ducter/protocol/src/standing.ts";
import { startCore } from "../src/core.ts";
import { tempDir } from "./helpers.ts";

let stops: (() => Promise<void> | void)[] = [];
afterEach(async () => {
  for (const s of stops.reverse()) await s();
  stops = [];
});

const until = async (ok: () => boolean) => {
  for (let i = 0; i < 200 && !ok(); i++) await new Promise((r) => setTimeout(r, 10));
};

function boot(ready: (pr: string) => { ok: boolean; message: string; ref?: string }) {
  const t = tempDir();
  const core = startCore({ dataDir: join(t.dir, "data"), port: 0, push: false, batchMs: 5 });
  stops.push(t.cleanup, () => core.stop());
  core.settings.set({ language: "zh" });
  core.setPartner({ onTrigger: () => {} });
  const told: string[] = [];
  const marked: string[] = [];
  core.setRunner({
    harness: { start: async () => Promise.reject(new Error("no model")), available: async () => [] },
    openTask: async (): Promise<TaskCard> => Promise.reject(new Error("no")),
    send: async (_taskId: string, text: string) => (told.push(text), { delivered: "prompted" as const }),
    interrupt: async () => {},
    drop: async () => {},
    pushBranch: async () => ({ ok: false, message: "not here" }),
    openPr: async () => ({ ok: false, message: "not here" }),
    markReady: async (_taskId: string, pr: string) => (marked.push(pr), ready(pr)),
  } as unknown as Runner);
  return { core, told, marked };
}

function task(core: ReturnType<typeof startCore>, taskId: string, owns?: string[]) {
  core.log.append({ stream: `task:${taskId}`, origin: "system", kind: "task_open", body: { taskId, title: "修复 Mem #13964", project: "", place: { kind: "repo", device: "local", repoPath: "/r/mem", clone: "nowledge-co/mem", branch: "ducter/fix" }, harness: "codex", brief: "按交接修复", untrusted: { from: ["agent"] } } });
  core.tasks.setState(taskId, "working", "hot");
  if (owns) core.log.append({ stream: `task:${taskId}`, origin: "task", kind: "checkpoint", body: { taskId, text: "草稿 PR 已开", owns } });
}

function askReady(core: ReturnType<typeof startCore>, taskId: string) {
  core.log.append({ stream: `task:${taskId}`, origin: "task", kind: "report", body: { taskId, state: "needs_input", summary: "CI 全绿，可以评审了。", evidence: [], questions: [{ id: "q", text: "把 Mem #13993 标记为 Ready for review？", blocking: true, default: "标记", reversible: true, step: "pr_ready" }] } });
  return core.log.read({ stream: "channel", kinds: ["decision"], limit: 200 }).map((e) => e.body as Bodies["decision"]).at(-1)!;
}

test("pr_ready on the person's own Go: Ducter marks the task's own PR ready and the task hears the link", async () => {
  const { core, told, marked } = boot((pr) => ({ ok: true, message: `Marked ${pr} ready for review.`, ref: "https://github.com/nowledge-co/mem/pull/13993" }));
  task(core, "tr", ["nowledge-co/mem#13993"]);
  const d = askReady(core, "tr");
  // The floor still holds: a marked task's step, the person's own Go, no default.
  expect(d.untrusted).toEqual({ from: ["agent"], step: "pr_ready" });
  expect(d.defaultOption).toBe("hold");
  core.decisions.decide(d.decisionId, "go");
  await until(() => told.length === 2);
  expect(marked).toEqual(["nowledge-co/mem#13993"]);
  expect(told[0]).toContain("Ducter is marking your PR ready for review now");
  expect(told[1]).toContain("Done on the user's Go: Marked nowledge-co/mem#13993 ready for review.");
  const line = core.log.read({ stream: "channel", kinds: ["job_status"], limit: 50 }).map((e) => e.body as Bodies["job_status"]).find((b) => b.taskId === "tr");
  expect(line?.state).toBe("done");
  expect(line?.ref).toBe("https://github.com/nowledge-co/mem/pull/13993");
});

test("pr_ready with no PR the task owns: nothing is marked, and the task is told how to name it, never that it went", async () => {
  const { core, told, marked } = boot(() => ({ ok: true, message: "no" }));
  task(core, "tn");
  const d = askReady(core, "tn");
  core.decisions.decide(d.decisionId, "go");
  await until(() => told.length === 2);
  expect(marked).toEqual([]);
  expect(told[1]).toContain("Ducter knows of no open PR this task owns");
  expect(told[1]).not.toContain("Done on the user's Go");
});

test("GitHub still reads a draft: one honest failed line, never a success", async () => {
  const { core, told } = boot((pr) => ({ ok: false, message: `gh said ${pr} is ready, but GitHub still reads it as a draft.` }));
  task(core, "tf", ["nowledge-co/mem#13993"]);
  core.decisions.decide(askReady(core, "tf").decisionId, "go");
  await until(() => told.length === 2);
  expect(told[1]).toContain("Ducter couldn't mark it ready");
  const line = core.log.read({ stream: "channel", kinds: ["job_status"], limit: 50 }).map((e) => e.body as Bodies["job_status"]).find((b) => b.taskId === "tf");
  expect(line?.state).toBe("failed");
});

test("every gated step is a step a task can ask; pr_ready is never kept as a standing go", () => {
  for (const s of GATED_STEPS) expect(TASK_STEP_ACTIONS).toContain(s);
  expect(STANDING_ACTIONS).not.toContain("pr_ready");
});

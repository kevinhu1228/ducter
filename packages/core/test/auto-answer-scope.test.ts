// D939 (H): hel 2026-12-09, the owner tapped a Go card worded "continue verification" on
// mem-release's run; the task then held GA as if that card had narrowed who may approve it, even
// after the policy's second approver said ok in the thread. An answer relayed into an Auto's run
// says it answers that one question only: the Auto's file and its policy decide who approves what.
import { afterEach, expect, test } from "bun:test";
import { join } from "node:path";
import type { Bodies } from "@ducter/protocol";
import { FakeClock } from "../src/clock.ts";
import { AUTO_ANSWER_SCOPE, createDecisions } from "../src/decisions.ts";
import { openLog } from "../src/log.ts";
import { createRegistry } from "../src/registry.ts";
import { openTask, report, tempDir, tick } from "./helpers.ts";

let cleanup = () => {};
afterEach(() => cleanup());

function setup(autoRuns: string[]) {
  const t = tempDir();
  cleanup = t.cleanup;
  const clock = new FakeClock();
  const log = openLog({ path: join(t.dir, "ducter.db"), persona: "default", clock });
  const tasks = createRegistry(log, clock);
  const forwarded: [string, string][] = [];
  const decisions = createDecisions({ log, tasks, clock, autoRun: (id) => autoRuns.includes(id), onDecision: (id, text) => void forwarded.push([id, text]) });
  return { log, tasks, decisions, forwarded };
}

async function ask(s: ReturnType<typeof setup>, taskId: string) {
  openTask(s.log, taskId);
  s.tasks.setState(taskId, "working", "hot");
  report(s.log, taskId, { state: "needs_input", summary: "Continue?", questions: [{ id: "q", text: "Continue verification of the rc?", blocking: true, default: "Continue verification", reversible: true }] });
  await tick();
  return s.log.read({}).filter((e) => e.kind === "decision").at(-1)!.body as Bodies["decision"];
}

test("a Go relayed into an Auto's run says it answers that one question, never who may approve what", async () => {
  const s = setup(["t_auto"]);
  const d = await ask(s, "t_auto");
  s.decisions.decide(d.decisionId, "go");
  await tick();
  const [, text] = s.forwarded.at(-1)!;
  expect(text.startsWith(`User says Go: ${d.goLabel}.`)).toBe(true);
  expect(text.endsWith(AUTO_ANSWER_SCOPE)).toBe(true);
  expect(AUTO_ANSWER_SCOPE).toContain("never changes who may approve what");
  expect(AUTO_ANSWER_SCOPE).toContain("the Auto's file and its policy decide that");
});

test("a reply relayed into an Auto's run carries the same line", async () => {
  const s = setup(["t_auto"]);
  const d = await ask(s, "t_auto");
  s.decisions.decide(d.decisionId, "reply", "先只验 macOS");
  await tick();
  expect(s.forwarded.at(-1)![1]).toBe(`先只验 macOS\n\n${AUTO_ANSWER_SCOPE}`);
});

test("a task that isn't an Auto's run hears the answer as before", async () => {
  const s = setup([]);
  const d = await ask(s, "t_mine");
  s.decisions.decide(d.decisionId, "go");
  await tick();
  expect(s.forwarded.at(-1)![1]).toBe(`User says Go: ${d.goLabel}.`);
});

// D1161: 在你的终端里接着做 / Continue in your terminal: who is offered it, and what stands where the
// words go. The lending itself is tested through the real home in core/test/in-terminal-d1161.test.ts.
import { expect, test } from "bun:test";
import type { TaskCard } from "@ducter/protocol";
import { canTerminal, terminalShown } from "../src/in-terminal.tsx";
import { deskWords } from "../src/i18n-desk.ts";
import type { Task } from "../src/store.ts";

const task = (card: Partial<TaskCard>) =>
  ({ id: "t", events: [], reports: [], card: { taskId: "t", title: "t", attention: "done", residency: "parked", harness: "claude-code", updatedAt: new Date().toISOString(), place: { kind: "repo", device: "local", repoPath: "/w" }, ...card } }) as unknown as Task;

test("Claude Code and Codex are offered it; an agent whose session can't be opened there, or a cancelled task, is not", () => {
  expect(canTerminal(task({}))).toBe(true);
  expect(canTerminal(task({ harness: "codex" }))).toBe(true);
  expect(canTerminal(task({ harness: "pi" }))).toBe(false);
  expect(canTerminal(task({ attention: "dropped" }))).toBe(false);
});

test("while they have it, it stands where the words go and isn't offered twice", () => {
  const lent = task({ terminal: { state: "yours", at: new Date().toISOString(), command: "cd /w && claude --resume x" } });
  expect(canTerminal(lent)).toBe(false);
  expect(terminalShown(lent)).toBe(true);
  expect(terminalShown(task({}))).toBe(false);
});

test("the same words in both languages, one for every refusal", () => {
  expect(Object.keys(deskWords.zh).sort()).toEqual(Object.keys(deskWords.en).sort());
  for (const why of ["agent", "not_started", "over", "gone", "away", "old", "failed"]) expect(deskWords.en).toHaveProperty([`term.why.${why}`]);
});

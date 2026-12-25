// D1161: 在你的终端里接着做 / Continue in your terminal: who is offered it, and what stands where the
// words go. The lending itself is tested through the real home in core/test/in-terminal-d1161.test.ts.
import { expect, test } from "bun:test";
import type { TaskCard } from "@ducter/protocol";
import { canTerminal, terminalShown } from "../src/in-terminal.tsx";
import { deskWords } from "../src/i18n-desk.ts";
import { onTheWay, stoppedWait } from "../src/onhand.tsx";
import { truthState } from "../src/onhand-list.tsx";
import { signOf } from "../src/row-says.ts";
import { canIntegrate, type Task } from "../src/store.ts";
import { headVerb } from "../src/task-head.tsx";
import { outcomeActions } from "../src/views.tsx";

const task = (card: Partial<TaskCard>) =>
  ({ id: "t", events: [], reports: [], evidence: [], card: { taskId: "t", title: "t", attention: "done", residency: "parked", harness: "claude-code", updatedAt: new Date().toISOString(), place: { kind: "repo", device: "local", repoPath: "/w" }, ...card } }) as unknown as Task;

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

test("while they have it, it isn't done: a waiting mark and word wherever it stands, and nothing of it is merged or published", () => {
  const at = new Date().toISOString();
  const place = { kind: "repo", device: "local", repoPath: "/w", branch: "ducter/t", baseBranch: "main" } as TaskCard["place"];
  const pr = { pr: "a/b#1", url: "https://github.com/a/b/pull/1", state: "open", mergeable: "MERGEABLE", checks: "passing", review: "APPROVED" } as never;
  expect(canIntegrate(task({ place }))).toBe(true);
  expect(headVerb(task({ place }))).toBe("open_pr");
  for (const attention of ["done", "blocked"] as const)
    for (const prs of [undefined, [pr]]) {
      const lent = task({ place, attention, terminal: { state: "yours", at }, ...(prs ? { prs } : {}) });
      expect(canIntegrate(lent)).toBe(false);
      expect(outcomeActions(lent)).toMatchObject({ merge: false, draft: false });
      expect(headVerb(lent)).toBeUndefined();
      expect(signOf(lent)).toBe("waiting");
      expect(truthState(lent)).toBe("waiting");
      expect(onTheWay(lent)).toBe(true);
      expect(stoppedWait(lent, Date.now() + 86_400_000)).toBe(false);
    }
});

test("what Ducter's side waits for has its own words", () => {
  for (const w of ["background", "away", "open"]) expect(deskWords.zh).toHaveProperty([`term.closing.${w}`]);
});

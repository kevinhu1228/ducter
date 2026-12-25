// D1099: a task whose round is done while the person is still in it stands with the open work; Find
// looks through every task; and Focus is there before the first pin.
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { deskWords } from "../src/i18n-desk.ts";
import { agedOut, type Task } from "../src/store.ts";

const src = (f: string) => readFileSync(join(import.meta.dir, "../src", f), "utf8");
const old = new Date(Date.now() - 3 * 86_400_000).toISOString();
const task = (going?: true) => ({ id: "t", events: [], reports: [], card: { taskId: "t", title: "t", attention: "done", updatedAt: old, ...(going ? { going } : {}) } }) as unknown as Task;

test("a finished task ages off the board after a day, never one still going", () => {
  expect(agedOut(task())).toBe(true);
  expect(agedOut(task(true))).toBe(false);
});

test("Find sets the project, source and filter aside, and lists past tasks where it is", () => {
  const s = src("onhand.tsx");
  expect(s).toContain('const lens = finding ? "" : currentLens(groups);');
  expect(s).toContain("const filtered = !finding && ");
  expect(s).toContain("{finding && <FoundPast q={q} />}");
});

test("the app never loads the board to answer a past search: that order left the page blank", () => {
  expect(src("app.ts")).not.toMatch(/from "\.\/(find-past|going|desk|onhand)\.tsx"/);
});

test("the same words in both languages", () => {
  expect(Object.keys(deskWords.zh).sort()).toEqual(Object.keys(deskWords.en).sort());
});

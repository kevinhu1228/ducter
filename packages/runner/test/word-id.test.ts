import { expect, test } from "bun:test";
import { APP_TASK_ID } from "@ducter/protocol/src/apps.ts";
import { ID_WORDS, wordId } from "../src/word-id.ts";
import { fallbackBranch } from "../src/branch-name.ts";

test("D1197: a task's id is three short, different words that every reader of an id takes", () => {
  for (const l of ID_WORDS) {
    expect(new Set(l).size).toBe(l.length);
    expect(l.length).toBeGreaterThan(100); // over a million ids
    expect(l.filter((w) => !/^[a-z]{2,10}$/.test(w))).toEqual([]);
  }
  expect(ID_WORDS.reduce((n, l) => n + Math.max(...l.map((w) => w.length)), 2)).toBeLessThanOrEqual(32);
  const seen = new Set<string>();
  for (let i = 0; i < 2000; i++) {
    const id = wordId((x) => seen.has(x));
    expect(seen.has(id)).toBe(false);
    expect(id).toMatch(APP_TASK_ID);
    seen.add(id);
  }
  expect(fallbackBranch("calm-otter-lamp")).toBe("ducter/task-calm-otter-lamp");
});

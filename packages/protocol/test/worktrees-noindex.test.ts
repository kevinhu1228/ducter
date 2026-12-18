// D1002: on a Mac the working copies live in .worktrees.noindex; worktrees links to it.
import { expect, test } from "bun:test";
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readlinkSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { FOLDER_MARKER, linkWorktrees, shownPath, worktreesName, worktreesRootOf, worktreesRoots } from "../src/ducter-folder.ts";

const tmp = () => mkdtempSync(join(tmpdir(), "ducter-wtn-"));

test("a new folder: the hidden one is made, worktrees links to it; elsewhere nothing changes", () => {
  const f = tmp();
  linkWorktrees(f, "darwin");
  expect(lstatSync(join(f, "worktrees")).isSymbolicLink()).toBe(true);
  expect(readlinkSync(join(f, "worktrees"))).toBe(".worktrees.noindex");
  linkWorktrees(f, "darwin"); // again: no change, no throw
  const g = tmp();
  linkWorktrees(g, "linux");
  expect(existsSync(join(g, "worktrees"))).toBe(false);
  expect(worktreesName("darwin")).toBe(".worktrees.noindex");
  expect(worktreesName("linux")).toBe("worktrees");
  rmSync(f, { recursive: true, force: true });
  rmSync(g, { recursive: true, force: true });
});

test("an old worktrees folder keeps its tasks until it holds nothing, then becomes the link", () => {
  const f = tmp();
  mkdirSync(join(f, "worktrees", "mem", "old-task"), { recursive: true });
  writeFileSync(join(f, "worktrees", "mem", "old-task", "README.md"), "x");
  linkWorktrees(f, "darwin");
  expect(lstatSync(join(f, "worktrees")).isDirectory()).toBe(true);
  expect(existsSync(join(f, "worktrees", "mem", "old-task", "README.md"))).toBe(true);
  expect(worktreesRoots(f).map((p) => p.slice(f.length + 1)).sort()).toEqual([".worktrees.noindex", "worktrees"]);
  rmSync(join(f, "worktrees", "mem", "old-task", "README.md"));
  writeFileSync(join(f, "worktrees", ".DS_Store"), "");
  linkWorktrees(f, "darwin");
  expect(lstatSync(join(f, "worktrees")).isSymbolicLink()).toBe(true);
  expect(worktreesRoots(f).map((p) => p.slice(f.length + 1))).toEqual([".worktrees.noindex"]);
  rmSync(f, { recursive: true, force: true });
});

test("a person's own worktrees link stays theirs; paths show through ours; tidy finds the hidden root", () => {
  const f = tmp();
  writeFileSync(join(f, FOLDER_MARKER), "");
  const p = join(f, ".worktrees.noindex", "mem", "fix-x");
  mkdirSync(p, { recursive: true });
  expect(shownPath(p)).toBe(p);
  linkWorktrees(f, "darwin");
  expect(shownPath(p)).toBe(join(f, "worktrees", "mem", "fix-x"));
  expect(worktreesRootOf(p, join(f, "data"))).toBe(join(f, ".worktrees.noindex"));
  rmSync(f, { recursive: true, force: true });
});

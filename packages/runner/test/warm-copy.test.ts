// D1148: a new working copy gets what `.worktreeinclude` names, and is told what else the checkout has.
import { afterEach, expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { planPlace, provisionPlace } from "../src/places.ts";
import { warmCopy, warmWords } from "../src/warm-copy.ts";

const dirs: string[] = [];
afterEach(() => dirs.splice(0).forEach((d) => rmSync(d, { recursive: true, force: true })));

function repo(include?: string) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "warm-")));
  dirs.push(root);
  const at = join(root, "app");
  mkdirSync(join(at, "node_modules/left"), { recursive: true });
  mkdirSync(join(at, "web"));
  const sh = (...a: string[]) => {
    const p = Bun.spawnSync(["git", "-C", at, "-c", "user.name=t", "-c", "user.email=t@t", ...a]);
    if (p.exitCode) throw new Error(p.stderr.toString());
  };
  sh("init", "-q", "-b", "main");
  writeFileSync(join(at, ".gitignore"), "node_modules\n.env\n*.local\n.DS_Store\n");
  writeFileSync(join(at, "a.ts"), "1\n");
  if (include) writeFileSync(join(at, ".worktreeinclude"), include);
  sh("add", ".");
  sh("commit", "-qm", "one");
  writeFileSync(join(at, ".env"), "KEY=made-up\n");
  writeFileSync(join(at, "web/dev.local"), "x\n");
  writeFileSync(join(at, "notes.txt"), "not added yet\n");
  writeFileSync(join(at, "node_modules/left/index.js"), "1\n");
  writeFileSync(join(at, ".DS_Store"), "");
  return { root, at };
}

test("what the file names is copied, only what git ignores; the rest is said", async () => {
  const { root, at } = repo(".env\n*.local\nnotes.txt\na.ts\n");
  const r = await planPlace({ kind: "repo", repoPath: at }, "t1", "Try it", join(root, "data"));
  const got = await provisionPlace(r);
  const warm = got!.warm!;
  expect(warm.copied.sort()).toEqual([".env", "web/dev.local"]);
  expect(warm.there).toEqual(["node_modules"]);
  expect(readFileSync(join(r.cwd, ".env"), "utf8")).toBe("KEY=made-up\n");
  expect(existsSync(join(r.cwd, "notes.txt"))).toBe(false);
  writeFileSync(join(r.cwd, ".env"), "KEY=changed\n");
  expect(readFileSync(join(at, ".env"), "utf8")).toBe("KEY=made-up\n");
  const words = warmWords(warm);
  expect(words).toContain(".env, web/dev.local");
  expect(words).toContain(`checkout at ${at} has these, which git ignores: node_modules.`);
  expect(words).not.toContain("made-up");
  // Asked for again, it is there: nothing said twice.
  expect(await provisionPlace(r)).toBeUndefined();
});

test("a folder is copied whole; without the file nothing is copied and all is said", async () => {
  const a = repo("node_modules/\n");
  mkdirSync(join(a.root, "copy"));
  expect((await warmCopy(a.at, join(a.root, "copy")))!.copied).toEqual(["node_modules"]);
  expect(existsSync(join(a.root, "copy/node_modules/left/index.js"))).toBe(true);
  const b = repo();
  mkdirSync(join(b.root, "copy"));
  expect(await warmCopy(b.at, join(b.root, "copy"))).toEqual({ from: b.at, copied: [], failed: [], there: [".env", "node_modules"] });
});

test("a link is not followed, and a copy with no time left says so", async () => {
  const { root, at } = repo(".env\nother.local\n");
  symlinkSync("/etc", join(at, "other.local"));
  mkdirSync(join(root, "copy"));
  const got = (await warmCopy(at, join(root, "copy"), { ms: 0 }))!;
  expect(got.copied).toEqual([]);
  expect(got.failed).toEqual([".env"]);
  expect(existsSync(join(root, "copy/other.local"))).toBe(false);
});

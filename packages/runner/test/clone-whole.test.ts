// D1126, as it went on 2026-12-24: the home restarted for its update while a Mac was cloning for a
// task; the link came back, the home asked to make the place again (with the place alone, as a
// reconnect does), and the half clone was taken for the project: "invalid reference: main".
import { afterEach, beforeEach, expect, test } from "bun:test";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { planPlace, provisionPlace } from "../src/places.ts";

const PATH = process.env.PATH;
let dir: string;
beforeEach(() => {
  dir = realpathSync(mkdtempSync(join(tmpdir(), "ducter-whole-")));
  const src = join(dir, "origin");
  const g = (...a: string[]) => Bun.spawnSync(["git", ...a]);
  g("init", "-q", "-b", "main", src);
  writeFileSync(join(src, "README.md"), "hi\n");
  g("-C", src, "add", ".");
  g("-C", src, "-c", "user.email=t@t", "-c", "user.name=t", "commit", "-qm", "init");
  // A git whose clone does what the real one does over a slow line: the folder and its origin at
  // once, the commits only when the download ends (the gate file).
  const real = Bun.which("git")!;
  const bin = join(dir, "bin");
  mkdirSync(bin);
  writeFileSync(
    join(bin, "git"),
    `#!/bin/sh
if [ "$1" != clone ]; then exec "${real}" "$@"; fi
echo clone >> "${dir}/clones"
"${real}" init -q -b main "$5"
"${real}" -C "$5" remote add origin "$5"
n=0
while [ ! -e "${dir}/gate" ] && [ $n -lt 500 ]; do sleep 0.02; n=$((n+1)); done
GIT_ALLOW_PROTOCOL=file "${real}" -C "$5" fetch -q "${src}" main:refs/remotes/origin/main
"${real}" -C "$5" reset -q --hard refs/remotes/origin/main
`,
  );
  chmodSync(join(bin, "git"), 0o755);
  process.env.PATH = `${bin}:${PATH}`;
});
afterEach(() => {
  process.env.PATH = PATH;
  rmSync(dir, { recursive: true, force: true });
});
const cloning = async () => {
  for (let i = 0; i < 500 && !existsSync(join(dir, "clones")); i++) await Bun.sleep(10);
  await Bun.sleep(150); // its folder and origin are there by now
};
const clones = () => readFileSync(join(dir, "clones"), "utf8").trim().split("\n").length;

test("the place asked for again while its clone is running waits for that clone, and both start", async () => {
  const dataDir = join(dir, "data");
  const r = await planPlace({ kind: "repo", repoPath: "~/ducter/projects/mem", clone: "nowledge-co/mem", baseBranch: "main" }, "pi8wgj9w", "Mobile Mem", dataDir);
  const first = provisionPlace(r);
  first.catch(() => {});
  await cloning();
  // What a reconnect sends: the place and its folder, nothing else.
  const back = provisionPlace({ place: r.place, cwd: r.cwd, dataDir });
  back.catch(() => {});
  // And another task on the same repository, planned while it downloads.
  const r2 = await planPlace({ kind: "repo", repoPath: "~/ducter/projects/mem", clone: "nowledge-co/mem", baseBranch: "main" }, "fw6whrns", "Mobile Mem again", dataDir);
  const other = provisionPlace(r2);
  other.catch(() => {});
  await Bun.sleep(100);
  writeFileSync(join(dir, "gate"), "");
  await Promise.all([first, back, other]);
  expect(existsSync(join(r.cwd, "README.md"))).toBe(true);
  expect(existsSync(join(r2.cwd, "README.md"))).toBe(true);
  expect(clones()).toBe(1);
}, 20_000);

test("the program that was cloning is gone: the place alone is enough to clone again, whole", async () => {
  const dataDir = join(dir, "data");
  const r = await planPlace({ kind: "repo", repoPath: "~/ducter/projects/mem", clone: "nowledge-co/mem", baseBranch: "main" }, "pi8wgj9w", "Mobile Mem", dataDir);
  writeFileSync(join(dir, "gate"), "");
  await provisionPlace({ place: r.place, cwd: r.cwd, dataDir });
  expect(existsSync(join(r.cwd, "README.md"))).toBe(true);
}, 20_000);

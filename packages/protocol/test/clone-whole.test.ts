// D1126 (hel and a Mac, 2026-12-24): a clone still downloading was taken for the project after a
// reconnect ("invalid reference: main", three tasks in a row). A clone is made beside its place
// and takes the name only when git finished; a second ask for the same repository joins it.
import { afterEach, expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { cloneRepo, cloneTarget, type GitSpawn } from "../src/clone.ts";
import { clonesOf } from "../src/clones.ts";
import { projectRepos } from "../src/repos.ts";

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});
function world() {
  const dataDir = realpathSync(mkdtempSync(join(tmpdir(), "ducter-whole-")));
  dirs.push(dataDir);
  const projects = join(dataDir, "ducter", "projects");
  const gates: (() => void)[] = [];
  const calls: string[][] = [];
  // What git does: the folder and its config (with the origin) at once, the refs only at the end.
  const spawn: GitSpawn = async (args) => {
    calls.push(args);
    const at = args.at(-1)!;
    mkdirSync(join(at, ".git"), { recursive: true });
    writeFileSync(join(at, ".git", "HEAD"), "ref: refs/heads/main\n");
    writeFileSync(join(at, ".git", "config"), `[remote "origin"]\n\turl = ${args.at(-2)}\n`);
    await new Promise<void>((r) => gates.push(r));
    writeFileSync(join(at, ".git", "packed-refs"), `${"1".repeat(40)} refs/heads/main\n`);
    return { code: 0, err: "" };
  };
  return { dataDir, projects, calls, spawn, finish: () => gates.splice(0).forEach((g) => g()), home: join(dataDir, "nohome") };
}

test("a clone still downloading is no project anywhere; the same repository asked again joins it", async () => {
  const w = world();
  const first = cloneRepo("nowledge-co/mem", { dataDir: w.dataDir, spawn: w.spawn });
  while (!w.calls.length) await Bun.sleep(1);
  const target = join(w.projects, "mem");
  expect(existsSync(target)).toBe(false);
  expect(clonesOf("nowledge-co/mem", w.home, w.projects)).toEqual([]);
  expect(projectRepos(w.projects)).toEqual([]);
  let early = false;
  const second = cloneRepo("git@github.com:nowledge-co/mem.git", { dataDir: w.dataDir, spawn: w.spawn });
  void second.then(() => (early = true));
  await Bun.sleep(10);
  expect(early).toBe(false);
  // The name is held: another repository called mem plans the next one, the same one plans this one.
  expect(cloneTarget("nowledge-co/mem", { dataDir: w.dataDir })).toBe(target);
  expect(cloneTarget("someone/mem", { dataDir: w.dataDir })).toBe(`${target}-2`);
  w.finish();
  expect(await first).toMatchObject({ ok: true, path: target, defaultBranch: "main" });
  expect(await second).toMatchObject({ ok: true, path: target, defaultBranch: "main" });
  expect(w.calls).toHaveLength(1);
  expect(readdirSync(w.projects)).toEqual(["mem"]);
});

test("another repository of the same name, cloned at the same time, gets a folder of its own", async () => {
  const w = world();
  const a = cloneRepo("nowledge-co/mem", { dataDir: w.dataDir, spawn: w.spawn });
  const b = cloneRepo("someone/mem", { dataDir: w.dataDir, spawn: w.spawn });
  while (w.calls.length < 2) await Bun.sleep(1);
  w.finish();
  expect(await a).toMatchObject({ ok: true, path: join(w.projects, "mem") });
  expect(await b).toMatchObject({ ok: true, path: join(w.projects, "mem-2") });
});

test("what a dead Ducter left half cloned is cleared; a live one's and anything else stay", async () => {
  const w = world();
  const dead = Bun.spawnSync(["true"]).pid;
  const other = Bun.spawn(["sleep", "30"]);
  const mk = (n: string) => mkdirSync(join(w.projects, n), { recursive: true });
  mk(`.cloning-${dead}-abcdef-mem`);
  mk(`.cloning-${process.pid}-abcdef-mem`); // this process's number, from before a restart in a container
  mk(`.cloning-${other.pid}-abcdef-mem`);
  mk(".cloning-notes");
  mk("my-own");
  try {
    const c = cloneRepo("nowledge-co/mem", { dataDir: w.dataDir, spawn: w.spawn });
    while (!w.calls.length) await Bun.sleep(1);
    w.finish();
    expect(await c).toMatchObject({ ok: true });
    expect(readdirSync(w.projects).sort()).toEqual([`.cloning-${other.pid}-abcdef-mem`, ".cloning-notes", "mem", "my-own"].sort());
  } finally {
    other.kill();
  }
});

test("a clone that fails leaves nothing, and the next ask starts again", async () => {
  const w = world();
  const broken: GitSpawn = async (args) => {
    mkdirSync(join(args.at(-1)!, ".git"), { recursive: true });
    return { code: 128, err: "error: RPC failed; curl 18 transfer closed with outstanding read data remaining\nfatal: early EOF\nfatal: fetch-pack: invalid index-pack output\n" };
  };
  expect(await cloneRepo("nowledge-co/mem", { dataDir: w.dataDir, spawn: broken })).toMatchObject({ ok: false, reason: "network" });
  expect(readdirSync(w.projects)).toEqual([]);
  const again = cloneRepo("nowledge-co/mem", { dataDir: w.dataDir, spawn: w.spawn });
  while (!w.calls.length) await Bun.sleep(1);
  w.finish();
  expect(await again).toMatchObject({ ok: true });
});

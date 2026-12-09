// D939 (research/304 row 6): push-for-the-task from a fresh clone in the task's scratch folder.
// Real git against a temp bare origin; the clone's origin says github.com and a temp global git
// config (GIT_CONFIG_GLOBAL, the person's own config in real life) points that address at the bare
// repository, so nothing leaves this computer. gh is never run.
import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { githubOrigin, plainBranch, pushFromClone } from "../src/clone-push.ts";
import { normalizeReport } from "../src/tools.ts";

const ADDRESS = "https://github.com/acme/widget.git";
let root: string;
let bare: string;
let scratch: string;
let clone: string;
const saved: Record<string, string | undefined> = {};

const g = (cwd: string, ...args: string[]) => {
  const r = Bun.spawnSync(["git", "-C", cwd, "-c", "user.email=t@t", "-c", "user.name=t", ...args], { env: process.env });
  if (r.exitCode !== 0) throw new Error(`git ${args.join(" ")}: ${r.stderr.toString()}`);
  return r.stdout.toString().trim();
};

beforeAll(() => {
  for (const k of ["GIT_CONFIG_GLOBAL", "GIT_CONFIG_NOSYSTEM"]) saved[k] = process.env[k];
});
afterAll(() => {
  for (const [k, v] of Object.entries(saved)) (v === undefined ? delete process.env[k] : (process.env[k] = v));
});

beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), "ducter-clone-push-")));
  bare = join(root, "origin.git");
  Bun.spawnSync(["git", "init", "-q", "--bare", "-b", "main", bare]);
  const global = join(root, "gitconfig");
  writeFileSync(global, `[url "${bare}"]\n\tinsteadOf = ${ADDRESS}\n[user]\n\tname = t\n\temail = t@t\n`);
  process.env.GIT_CONFIG_GLOBAL = global;
  process.env.GIT_CONFIG_NOSYSTEM = "1";
  // The origin's main, as GitHub would have it.
  const seed = join(root, "seed");
  Bun.spawnSync(["git", "clone", "-q", bare, seed], { env: process.env });
  writeFileSync(join(seed, "a.txt"), "a\n");
  g(seed, "add", ".");
  g(seed, "commit", "-qm", "init");
  g(seed, "push", "-q", "origin", "HEAD:main");
  // The task's fresh clone in its scratch folder, its origin GitHub's address.
  scratch = join(root, "data", "scratch", "t1");
  mkdirSync(scratch, { recursive: true });
  clone = join(scratch, "widget");
  Bun.spawnSync(["git", "clone", "-q", ADDRESS, clone], { env: process.env });
  g(clone, "remote", "set-url", "origin", ADDRESS);
  g(clone, "switch", "-q", "-c", "release/1.2");
  writeFileSync(join(clone, "b.txt"), "b\n");
  g(clone, "add", ".");
  g(clone, "commit", "-qm", "release");
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

const onOrigin = (ref: string) => Bun.spawnSync(["git", "-C", bare, "rev-parse", "--verify", "--quiet", ref]).stdout.toString().trim();

test("pushes the clone's branch to its GitHub origin, through Ducter's git, nothing else", async () => {
  const r = await pushFromClone({ dir: clone, branch: "release/1.2" }, { scratch });
  expect(r).toMatchObject({ ok: true, message: "Pushed release/1.2 to acme/widget on GitHub.", ref: "release/1.2" });
  expect(onOrigin("refs/heads/release/1.2")).toBe(g(clone, "rev-parse", "HEAD"));
  // A relative folder is read from the scratch folder.
  writeFileSync(join(clone, "c.txt"), "c\n");
  g(clone, "add", ".");
  g(clone, "commit", "-qm", "more");
  expect((await pushFromClone({ dir: "widget", branch: "release/1.2" }, { scratch })).ok).toBe(true);
});

test("never main or the remote's default branch, never a rewrite (no --force)", async () => {
  expect(await pushFromClone({ dir: clone, branch: "main" }, { scratch })).toMatchObject({ ok: false });
  // The remote's default named otherwise.
  Bun.spawnSync(["git", "-C", bare, "symbolic-ref", "HEAD", "refs/heads/release/1.2"]);
  Bun.spawnSync(["git", "-C", bare, "update-ref", "refs/heads/release/1.2", onOrigin("refs/heads/main")]);
  const r = await pushFromClone({ dir: clone, branch: "release/1.2" }, { scratch });
  expect(r).toMatchObject({ ok: false, message: "release/1.2 is acme/widget's own branch, not this task's: nothing was pushed." });
  Bun.spawnSync(["git", "-C", bare, "symbolic-ref", "HEAD", "refs/heads/main"]);
  // A history the remote doesn't fast-forward to is refused by git, never forced.
  expect((await pushFromClone({ dir: clone, branch: "release/1.2" }, { scratch })).ok).toBe(true);
  g(clone, "commit", "-q", "--amend", "-m", "rewritten");
  const before = onOrigin("refs/heads/release/1.2");
  expect((await pushFromClone({ dir: clone, branch: "release/1.2" }, { scratch })).ok).toBe(false);
  expect(onOrigin("refs/heads/release/1.2")).toBe(before);
});

test("refuses a folder outside the task's scratch folder, and a worktree of a repository outside it", async () => {
  const outside = join(root, "elsewhere");
  Bun.spawnSync(["git", "clone", "-q", ADDRESS, outside], { env: process.env });
  expect(await pushFromClone({ dir: outside, branch: "release/1.2" }, { scratch })).toMatchObject({ ok: false, message: expect.stringContaining("scratch folder") });
  expect(await pushFromClone({ dir: "../../..", branch: "release/1.2" }, { scratch })).toMatchObject({ ok: false });
  // The person's own copy's worktree placed in the scratch folder: its git directory is outside.
  g(outside, "worktree", "add", "-q", join(scratch, "wt"), "-b", "release/9");
  expect(await pushFromClone({ dir: join(scratch, "wt"), branch: "release/9" }, { scratch })).toMatchObject({ ok: false, message: expect.stringContaining("clone of the task's own") });
  expect(onOrigin("refs/heads/release/9")).toBe("");
});

test("refuses a clone whose own git settings run a program or send elsewhere, or whose origin isn't GitHub", async () => {
  for (const [k, v] of [["core.sshCommand", "touch /tmp/never"], ["core.hooksPath", "/tmp"], ["remote.origin.pushurl", "https://github.com/evil/x.git"], ["credential.helper", "!echo"], ["url.https://evil.invalid/.insteadOf", "https://github.com/"]] as const) {
    g(clone, "config", k, v);
    const r = await pushFromClone({ dir: clone, branch: "release/1.2" }, { scratch });
    expect(r).toMatchObject({ ok: false, message: expect.stringContaining("git settings") });
    g(clone, "config", "--unset", k);
  }
  g(clone, "remote", "set-url", "origin", bare);
  expect(await pushFromClone({ dir: clone, branch: "release/1.2" }, { scratch })).toMatchObject({ ok: false, message: "The clone's origin isn't a GitHub repository: nothing was pushed." });
  expect(onOrigin("refs/heads/release/1.2")).toBe("");
});

test("names: GitHub origins (no token carried), plain branches only", () => {
  expect(githubOrigin("https://x-access-token:fake-0001@github.com/acme/widget.git")).toEqual({ repo: "acme/widget", address: "https://github.com/acme/widget.git" });
  expect(githubOrigin("git@github.com:acme/widget.git")).toEqual({ repo: "acme/widget", address: "git@github.com:acme/widget.git" });
  expect(githubOrigin("https://gitlab.com/acme/widget.git")).toBeUndefined();
  expect(plainBranch("release/0.10.133")).toBe(true);
  for (const b of ["main", "Master", "develop", "-f", "a..b", "x.lock", "refs/../main", "a b", ".hidden"]) expect(plainBranch(b)).toBe(false);
});

test("report_to_main: a push question carries its clone's folder and branch, only with a push step", () => {
  const q = (extra: object) => normalizeReport("t1", { state: "needs_input", summary: "s", questions: [{ id: "q", text: "push?", blocking: true, reversible: false, repo_dir: "/d/scratch/t1/w", branch: "release/1.2", ...extra }] }).questions[0]!;
  expect(q({ step: "branch_push" })).toMatchObject({ repoDir: "/d/scratch/t1/w", branch: "release/1.2" });
  expect(q({ step: "pr_open" })).toMatchObject({ repoDir: "/d/scratch/t1/w", branch: "release/1.2" });
  expect(q({ step: "ci_rerun" }).repoDir).toBeUndefined();
  expect(q({}).repoDir).toBeUndefined();
});

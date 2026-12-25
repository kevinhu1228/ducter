// D1127 (a Mac with three copies of mem, 2026-12-24): a computer that has the code never downloads
// it again. The task started from a local main nine days old, whose files a partial copy did not
// have; the line broke; then a whole clone was tried beside the copies, four times. Real git, scratch
// repositories, no network: a "server" on the disk that can be taken away.
import { afterEach, beforeEach, expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createWorkerHost } from "../src/index.ts";
import { git, planPlace, provisionPlace, startProblem } from "../src/places.ts";

let dir: string;
let server: string;
const g = (cwd: string, ...a: string[]) => {
  const r = Bun.spawnSync(["git", "-C", cwd, "-c", "user.email=t@t", "-c", "user.name=t", "-c", "protocol.file.allow=always", ...a]);
  if (r.exitCode !== 0) throw new Error(`git ${a.join(" ")}: ${r.stderr}`);
  return r.stdout.toString().trim();
};
const commit = (repo: string, file: string, text: string, date?: string) => {
  writeFileSync(join(repo, file), text);
  g(repo, "add", ".");
  const env = date ? { ...process.env, GIT_COMMITTER_DATE: date, GIT_AUTHOR_DATE: date } : process.env;
  Bun.spawnSync(["git", "-C", repo, "-c", "user.email=t@t", "-c", "user.name=t", "commit", "-qm", `${file} ${text}`], { env });
  return g(repo, "rev-parse", "HEAD");
};
beforeEach(() => {
  dir = realpathSync(mkdtempSync(join(tmpdir(), "ducter-onecopy-")));
  server = join(dir, "server");
  mkdirSync(server);
  g(server, "init", "-q", "-b", "main");
  g(server, "config", "uploadpack.allowFilter", "true");
  g(server, "config", "uploadpack.allowAnySHA1InWant", "true");
  commit(server, "app.txt", "one", "2026-12-15T00:00:00Z");
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));
const copy = (name: string, ...o: string[]) => {
  const at = join(dir, name);
  mkdirSync(join(at, ".."), { recursive: true });
  g(dir, "clone", "-q", ...o, `file://${server}`, at);
  return at;
};
const make = async (repo: string, place: object = {}, id = "t1") => {
  const r = await planPlace({ kind: "repo", repoPath: repo, ...place }, id, "Look", join(dir, "data"));
  await provisionPlace(r);
  return r;
};
const read = (r: { cwd: string }, f = "app.txt") => readFileSync(join(r.cwd, f), "utf8");

test("new work starts from origin's base when the local one is behind it, and tracks nothing", async () => {
  const c = copy("c");
  commit(server, "app.txt", "two");
  g(c, "fetch", "-q");
  const r = await make(c);
  expect(read(r)).toBe("two");
  expect(r.place).toMatchObject({ baseBranch: "main" });
  expect((await git(r.cwd, ["rev-parse", "--abbrev-ref", "@{u}"])).ok).toBe(false);
  // The person's own checkout and branch stay as they were.
  expect(readFileSync(join(c, "app.txt"), "utf8")).toBe("one");
  // Never worked on, its branch is used again by a start again, not left beside a -2.
  g(c, "worktree", "remove", r.cwd);
  const again = await make(c);
  expect((again.place as { branch?: string }).branch).toBe((r.place as { branch?: string }).branch);
});

test("commits origin lacks, a commit or another branch said as the base: kept", async () => {
  const c = copy("c");
  const first = g(c, "rev-parse", "HEAD");
  commit(server, "app.txt", "two");
  g(c, "branch", "side");
  g(c, "fetch", "-q");
  expect(read(await make(c, { baseBranch: first }, "t1"))).toBe("one");
  expect(read(await make(c, { baseBranch: "side" }, "t2"))).toBe("one");
  expect(read(await make(c, { baseBranch: "origin/main" }, "t3"))).toBe("two");
  commit(c, "mine.txt", "not pushed");
  expect(read(await make(c, { baseBranch: "main" }, "t4"), "mine.txt")).toBe("not pushed");
});

test("a shallow copy, whose history can't say which holds which: the later one", async () => {
  const c = copy("c", "--depth", "1");
  for (const n of ["two", "three"]) commit(server, "app.txt", n, "2026-12-24T00:00:00Z");
  g(c, "fetch", "-q", "--depth", "1", "origin", "+refs/heads/main:refs/remotes/origin/main");
  expect(read(await make(c))).toBe("three");
});

test("the stale main of a partial copy, its server gone: it starts, from the complete newer base", async () => {
  // As on the Mac: main is behind and its files were never here; origin/main is complete.
  commit(server, "app.txt", "two");
  commit(server, "app.txt", "three");
  const c = copy("c", "--filter=blob:none");
  g(c, "update-ref", "refs/heads/main", "HEAD~1");
  renameSync(server, `${server}.gone`);
  expect(read(await make(c))).toBe("three");
});

test("what a partial copy still lacks is downloaded first, and it says it is getting somewhere", async () => {
  const c = copy("c", "--filter=blob:none");
  commit(server, "app.txt", "two");
  g(c, "fetch", "-q");
  const r = await planPlace({ kind: "repo", repoPath: c }, "t1", "Look", join(dir, "data"));
  let heard = 0;
  await provisionPlace(r, () => heard++);
  expect(read(r)).toBe("two");
  expect(heard).toBeGreaterThan(0);
});

test("the download breaks off: said as that, never the agent's failure", async () => {
  const c = copy("c", "--filter=blob:none");
  commit(server, "app.txt", "two");
  g(c, "fetch", "-q");
  g(c, "remote", "set-url", "origin", "http://127.0.0.1:9/mem.git");
  const err = await make(c).then(() => undefined, (e: Error) => e);
  expect(err!.message).toContain("couldn't download");
  expect(startProblem(err!.message)).toMatchObject({ why: "clone_failed", download: true });
});

test("startProblem: a working copy git couldn't make is the place's failure; an agent's words are not", () => {
  expect(startProblem("git worktree add failed: fatal: bad object")).toMatchObject({ why: "other", copy: true });
  expect(startProblem("git worktree add failed: error: RPC failed; curl 18 transfer closed\nfatal: early EOF")).toMatchObject({ why: "clone_failed", download: true });
  expect(startProblem("couldn't clone a/b: Nothing arrived for 5 minutes, so the download was stopped.")).toMatchObject({ why: "clone_failed", download: true });
  // An older worker's own limit.
  expect(startProblem("couldn't clone a/b: Cloning took longer than 10 minutes and was stopped.")).toMatchObject({ why: "clone_failed", download: true });
  expect(startProblem("couldn't clone a/b: Repository not found.").download).toBeUndefined();
  expect(startProblem("stream error: unexpected disconnect").download).toBeUndefined();
});

/** A worker's own ops over a scratch home folder whose copies say they are GitHub's nowledge-co/mem. */
function worker() {
  const sent: any[] = [];
  const h = createWorkerHost({ dataDir: join(dir, ".ducter"), harness: {} as never, mainBase: "http://main", deviceToken: "d", send: (f) => sent.push(f), home: dir, platform: "linux" });
  const ask = async (id: number, op: string, args: object) => (await h.handle({ t: "req", id, op, args }), sent.find((f) => f.id === id && f.t === "res"));
  return { ask, sent };
}
const named = (at: string) => (g(at, "remote", "set-url", "origin", "https://github.com/nowledge-co/mem.git"), at);

test("among a computer's copies: complete first, then the later one; far behind is not worth a download saved", async () => {
  const old = copy("dev/old");
  commit(server, "app.txt", "two", "2026-12-20T00:00:00Z");
  const behind = copy("dev/behind");
  commit(server, "app.txt", "three", "2026-12-22T00:00:00Z");
  const whole = copy("dev/whole");
  commit(server, "app.txt", "four", "2026-12-24T00:00:00Z");
  const partial = copy("dev/partial", "--filter=blob:none", "--no-checkout");
  for (const c of [old, behind, whole, partial]) named(c);
  const names = async () => (await worker().ask(1, "clones", { remote: "nowledge-co/mem" })).result.clones.map((c: any) => c.path.split("/").pop());
  expect(await names()).toEqual(["whole", "behind", "old", "partial"]);
  // A month on, only the partial copy has been fetched: the complete ones are old code now.
  commit(server, "app.txt", "five", "2027-01-24T00:00:00Z");
  g(partial, "fetch", "-q", `file://${server}`, "+refs/heads/main:refs/remotes/origin/main");
  expect((await names())[0]).toBe("partial");
}, 20_000);

test("asked to clone what it has, a computer uses its own copy, from the project's default branch", async () => {
  const mine = named(copy("dev/mem"));
  g(mine, "checkout", "-q", "-b", "half-done");
  commit(mine, "app.txt", "half");
  const w = worker();
  const r = await w.ask(1, "plan", { place: { kind: "repo", repoPath: "~/ducter/projects/mem", clone: "nowledge-co/mem" }, taskId: "t1", title: "Look" });
  expect(r.result.place).toMatchObject({ repoPath: mine, baseBranch: "main" });
  expect(r.result.place.clone).toBeUndefined();
  expect(r.result.clone).toBeUndefined();
  expect((await w.ask(2, "provision", { resolved: r.result })).ok).toBe(true);
  expect(readFileSync(join(r.result.cwd, "app.txt"), "utf8")).toBe("one");
  expect(existsSync(join(dir, "ducter", "projects", "mem"))).toBe(false);
});

test("a start again whose branch an earlier failed start left empty at an old commit: from today's base", async () => {
  const c = copy("c");
  g(c, "branch", "ducter/look");
  commit(server, "app.txt", "two");
  g(c, "fetch", "-q");
  const r = await make(c, { branch: "ducter/look" });
  expect((r.place as { branch?: string }).branch).toBe("ducter/look");
  expect(read(r)).toBe("two");
});

test("a branch that isn't Ducter's, carries work, was pushed or is checked out stays; the new work takes a free name", async () => {
  const c = copy("c");
  const old = g(c, "rev-parse", "HEAD");
  for (const b of ["theirs", "ducter/pushed", "ducter/open", "ducter/work"]) g(c, "branch", b);
  g(c, "update-ref", "refs/remotes/origin/ducter/pushed", old);
  g(c, "worktree", "add", "-q", join(dir, "open"), "ducter/open");
  g(c, "worktree", "add", "-q", join(dir, "work"), "ducter/work");
  const mine = commit(join(dir, "work"), "mine.txt", "work");
  g(c, "worktree", "remove", join(dir, "work"));
  commit(server, "app.txt", "two");
  g(c, "fetch", "-q");
  for (const b of ["theirs", "ducter/pushed", "ducter/open", "ducter/work"]) {
    const r = await make(c, { branch: b }, b);
    expect((r.place as { branch?: string }).branch).toBe(`${b}-2`);
    expect(read(r)).toBe("two");
    expect(g(c, "rev-parse", b)).toBe(b === "ducter/work" ? mine : old);
  }
});

test("work that lands on the branch between the plan and the start is never moved or built on", async () => {
  const c = copy("c");
  g(c, "branch", "ducter/look");
  commit(server, "app.txt", "two");
  g(c, "fetch", "-q");
  const r = await planPlace({ kind: "repo", repoPath: c, branch: "ducter/look" }, "t1", "Look", join(dir, "data"));
  g(c, "worktree", "add", "-q", join(dir, "work"), "ducter/look");
  const mine = commit(join(dir, "work"), "mine.txt", "work");
  g(c, "worktree", "remove", join(dir, "work"));
  const err = await provisionPlace(r).then(() => undefined, (e: Error) => e);
  expect(startProblem(err?.message ?? "")).toMatchObject({ copy: true });
  expect(g(c, "rev-parse", "ducter/look")).toBe(mine);
  expect((await make(c, { branch: "ducter/look" })).place).toMatchObject({ branch: "ducter/look-2" });
});

test("projects/<name> that holds another repository of the same name is never the clone's", async () => {
  const other = copy(".ducter/ducter/projects/mem");
  g(other, "remote", "set-url", "origin", "https://github.com/someone-else/mem.git");
  const before = g(other, "for-each-ref");
  const w = worker();
  const place = { kind: "repo", repoPath: other, clone: "nowledge-co/mem", baseBranch: "main" };
  const r = await w.ask(1, "plan", { place, taskId: "t1", title: "Look" });
  expect(r.result.place.repoPath).toBe(`${other}-2`);
  expect(r.result.clone).toMatchObject({ address: "nowledge-co/mem" });
  const moved = await w.ask(2, "plan", { place: { ...place, branch: "ducter/look" }, taskId: "t2", title: "Look", move: {} });
  expect(moved.result.place.repoPath).toBe(`${other}-2`);
  // The person's own copy elsewhere still comes before any download.
  const mine = named(copy("dev/mem"));
  expect((await worker().ask(3, "plan", { place, taskId: "t3", title: "Look" })).result.place.repoPath).toBe(mine);
  // Taken by the other repository after the plan: said, not used.
  g(dir, "clone", "-q", other, `${other}-2`);
  g(`${other}-2`, "remote", "set-url", "origin", "https://github.com/someone-else/mem.git");
  expect(await w.ask(4, "provision", { resolved: r.result })).toMatchObject({ ok: false });
  expect(g(other, "for-each-ref")).toBe(before);
});

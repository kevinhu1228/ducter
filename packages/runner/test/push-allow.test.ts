// D939 (A): an Auto's file may name the pushes its own tasks make by themselves (`ducter: push`).
// The runner hands a marked Auto task its applied list (DUCTER_PUSH_ALLOW); the pre-push hook lets
// exactly those refs through and refuses everything else as before. The hook is run here with
// /bin/sh against crafted stdin, arguments and environment in a temp folder: nothing is pushed.
import { afterAll, afterEach, beforeEach, expect, test } from "bun:test";
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRunner, registerTaskTools } from "../src/index.ts";
import { ensureGate } from "../src/push-gate.ts";
import { createFakeCore, type FakeCore } from "./fake-core.ts";

const root = mkdtempSync(join(tmpdir(), "ducter-push-allow-"));
afterAll(() => rmSync(root, { recursive: true, force: true }));

// ---------- the runner's env ----------

let dir = "";
let core: FakeCore;
beforeEach(() => {
  dir = mkdtempSync(join(root, "runner-"));
  core = createFakeCore(join(dir, "main"));
  registerTaskTools(core);
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

function port(specs: any[]) {
  return {
    async start(spec: any) {
      specs.push(spec);
      return { id: `s${specs.length}`, canSteer: false, busy: () => false, send: async () => {}, interrupt: async () => {}, close: async () => {}, events: () => ({ [Symbol.asyncIterator]: () => ({ next: () => new Promise<any>(() => {}) }) }) };
    },
  } as any;
}

const ALLOW = ["nowledge-co/mem refs/heads/release/*", "nowledge-co/mem refs/tags/v*-rc*"];

test("DUCTER_PUSH_ALLOW is set only for a marked task whose Auto names pushes", async () => {
  const specs: any[] = [];
  const ids = ["tskauto1", "tskauto2", "tskplain", "tsknone1"];
  // The Auto's own tasks are tskauto1 (marked) and tskauto2 (not marked); tsknone1 is another Auto's with no list.
  (core as any).pushAllowFor = (taskId: string) => (taskId === "tskauto1" || taskId === "tskauto2" ? [...ALLOW] : taskId === "tsknone1" ? [] : undefined);
  const runner = createRunner(core, { harness: port(specs), newId: () => ids.shift()! });
  const chat = { from: ["chat" as const] };
  const a = await runner.openTask({ persona: "p1", title: "Mem rc", brief: "cut an rc", harness: "codex", untrusted: chat });
  await runner.whenStarted(a.taskId);
  expect(specs[0].env.DUCTER_UNTRUSTED).toBe("chat");
  expect(specs[0].env.DUCTER_PUSH_ALLOW).toBe(ALLOW.join("\n"));
  // Its brief says the exception, with the refs; a marked task without a list doesn't.
  expect(JSON.stringify(specs[0])).toContain("One exception: the Auto this task works for names pushes it may make by itself");
  expect(JSON.stringify(specs[0])).toContain("`nowledge-co/mem refs/tags/v*-rc*`");

  // Not marked: not gated at all, so nothing to allow.
  const b = await runner.openTask({ persona: "p1", title: "Mem rc", brief: "cut an rc", harness: "codex" });
  await runner.whenStarted(b.taskId);
  expect(specs[1].env?.DUCTER_UNTRUSTED).toBeUndefined();
  expect(specs[1].env?.DUCTER_PUSH_ALLOW).toBeUndefined();

  // Marked, but no Auto's list: refused as before.
  const c = await runner.openTask({ persona: "p1", title: "From a mail", brief: "fix", harness: "codex", untrusted: { from: ["account"] } });
  await runner.whenStarted(c.taskId);
  expect(specs[2].env.DUCTER_UNTRUSTED).toBe("account");
  expect(specs[2].env.DUCTER_PUSH_ALLOW).toBeUndefined();
  expect(JSON.stringify(specs[2])).toContain("Started from untrusted content");
  expect(JSON.stringify(specs[2])).not.toContain("One exception");

  // Marked, an Auto with an empty list: nothing set.
  const d = await runner.openTask({ persona: "p1", title: "Other Auto", brief: "x", harness: "codex", untrusted: chat });
  await runner.whenStarted(d.taskId);
  expect(specs[3].env.DUCTER_PUSH_ALLOW).toBeUndefined();
  await runner.dispose();
});

// ---------- the hook itself ----------

const gate = ensureGate(join(root, "data"));
const hook = join(gate.hooks, "pre-push");
// The chain passes to the repository's own hook; outside a repository there is none, so it exits 0.
// A stand-in records that the chain ran and what it read on stdin.
const chainLog = join(root, "chain.log");
writeFileSync(join(gate.hooks, "_chain"), `#!/bin/sh\necho "chain $*" > "${chainLog}"\ncat >> "${chainLog}"\nexit 0\n`);
chmodSync(join(gate.hooks, "_chain"), 0o755);
const cwd = mkdtempSync(join(root, "cwd-"));

const SHA = "1".repeat(40);
const OLD = "2".repeat(40);
const ZERO = "0".repeat(40);
const URL = "git@github.com:nowledge-co/mem.git";

function pre(lines: string[], o: { url?: string; allow?: string } = {}) {
  rmSync(chainLog, { force: true });
  const env: Record<string, string> = { PATH: "/usr/bin:/bin", DUCTER_UNTRUSTED: "chat" };
  if (o.allow !== "") env.DUCTER_PUSH_ALLOW = o.allow ?? ALLOW.join("\n");
  const p = Bun.spawnSync(["/bin/sh", hook, "origin", o.url ?? URL], { cwd, env, stdin: new TextEncoder().encode(lines.map((l) => `${l}\n`).join("")), stdout: "pipe", stderr: "pipe" });
  let chain = "";
  try {
    chain = readFileSync(chainLog, "utf8");
  } catch {}
  return { code: p.exitCode, err: p.stderr.toString(), chain };
}

const line = (ref: string, local = SHA, remote = ZERO) => `refs/heads/x ${local} ${ref} ${remote}`;

test("an allowed branch goes through, and the repository's own hook still runs with the same input", () => {
  const r = pre([line("refs/heads/release/0.7", SHA, OLD)]);
  expect(r.code).toBe(0);
  expect(r.chain).toContain(`chain pre-push origin ${URL}`);
  expect(r.chain).toContain(`refs/heads/release/0.7 ${OLD}`);
});

test("an allowed new tag goes through, on each GitHub URL form and in any case", () => {
  for (const url of [URL, "https://github.com/nowledge-co/mem.git", "https://github.com/Nowledge-Co/Mem", "ssh://git@github.com/nowledge-co/mem.git"]) {
    const r = pre([`refs/tags/v0.7.0-rc1 ${SHA} refs/tags/v0.7.0-rc1 ${ZERO}`], { url });
    expect({ url, code: r.code, err: r.err }).toEqual({ url, code: 0, err: "" });
  }
});

test("a tag that already exists on the remote is never rewritten", () => {
  const r = pre([`refs/tags/v0.7.0-rc1 ${SHA} refs/tags/v0.7.0-rc1 ${OLD}`]);
  expect(r.code).toBe(1);
  expect(r.err).toContain("refs/tags/v0.7.0-rc1");
  expect(r.err).toContain("rewrite a tag");
  expect(r.err).toContain("step branch_push");
  expect(r.chain).toBe("");
});

test("a deletion is refused, even of an allowed ref", () => {
  const r = pre([`(delete) ${ZERO} refs/heads/release/0.7 ${OLD}`]);
  expect(r.code).toBe(1);
  expect(r.err).toContain("refs/heads/release/0.7");
  expect(r.err).toContain("delete");
});

test("another repository is refused", () => {
  const r = pre([line("refs/heads/release/0.7")], { url: "git@github.com:nowledge-co/other.git" });
  expect(r.code).toBe(1);
  expect(r.err).toContain("refs/heads/release/0.7 on nowledge-co/other isn't among the pushes this Auto's file allows");
});

test("a ref no entry matches is refused, and one bad ref refuses the whole push", () => {
  const r = pre([line("refs/heads/release/0.7"), line("refs/heads/main", SHA, OLD)]);
  expect(r.code).toBe(1);
  expect(r.err).toContain("refs/heads/main on nowledge-co/mem isn't among");
  expect(r.chain).toBe("");
  expect(pre([line("refs/heads/feature/x")]).code).toBe(1);
  expect(pre([line("refs/tags/v0.7.0")]).code).toBe(1);
});

test("* never crosses a /: release/a/b is refused against release/*", () => {
  const r = pre([line("refs/heads/release/a/b")]);
  expect(r.code).toBe(1);
  expect(r.err).toContain("refs/heads/release/a/b");
});

test("with no list the push is refused exactly as before", () => {
  const r = pre([line("refs/heads/release/0.7")], { allow: "" });
  expect(r.code).toBe(1);
  expect(r.err).toContain("doesn't push by itself");
  expect(r.err).not.toContain("isn't among");
});

test("a remote that isn't GitHub, or can't be read, is refused", () => {
  for (const url of ["git@gitlab.com:nowledge-co/mem.git", "https://example.com/nowledge-co/mem.git", "/tmp/mem.git", "https://github.com/nowledge-co/mem/extra", "https://token@github.com/nowledge-co/mem.git", ""]) {
    const r = pre([line("refs/heads/release/0.7")], { url });
    expect({ url, code: r.code }).toEqual({ url, code: 1 });
    expect(r.err).toContain("isn't a GitHub repository");
  }
});

// A list set by hand in the shell (not from the Auto's file) still can't reach main or a bare `*`.
test("the hook holds the file's bans even for a list set by hand", () => {
  const cases: [string, string][] = [
    ["nowledge-co/mem refs/heads/main", "refs/heads/main"],
    ["nowledge-co/mem refs/heads/ma*", "refs/heads/main"],
    ["nowledge-co/mem refs/heads/*", "refs/heads/x"],
    ["nowledge-co/mem refs/tags/*", "refs/tags/x"],
  ];
  for (const [allow, ref] of cases) expect(pre([line(ref)], { allow }).code).toBe(1);
  // An ordinary allowed one still goes.
  expect(pre([line("refs/heads/release/0.7")], { allow: "nowledge-co/mem refs/heads/release/*" }).code).toBe(0);
});

// ---------- gh: the API's way around the hook ----------
// The same rule holds when a ref is written through gh instead of git. The shim is run with /bin/sh
// in front of a fake real gh that records its arguments (and names the current repository for
// `gh repo view`, as the real one would). Nothing reaches GitHub.

const realBin = mkdtempSync(join(root, "realgh-"));
const ghLog = join(root, "gh.log");
writeFileSync(join(realBin, "gh"), `#!/bin/sh\nif [ "$1 $2" = "repo view" ]; then printf '%s\\n' "$FAKE_REPO"; exit 0; fi\necho "$*" > "${ghLog}"\n`);
chmodSync(join(realBin, "gh"), 0o755);
const shim = join(gate.bin, "gh");

function gh(args: string[], o: { allow?: string; here?: string } = {}) {
  rmSync(ghLog, { force: true });
  const env: Record<string, string> = { PATH: `${gate.bin}:${realBin}:/usr/bin:/bin`, DUCTER_UNTRUSTED: "chat", FAKE_REPO: o.here ?? "nowledge-co/mem" };
  if (o.allow !== "") env.DUCTER_PUSH_ALLOW = o.allow ?? ALLOW.join("\n");
  const p = Bun.spawnSync(["/bin/sh", shim, ...args], { cwd, env, stdout: "pipe", stderr: "pipe" });
  let ran = "";
  try {
    ran = readFileSync(ghLog, "utf8");
  } catch {}
  return { code: p.exitCode, err: p.stderr.toString(), ran };
}

function refused(cases: [string[], string, string?][], step = "step branch_push") {
  for (const [args, why, here] of cases) {
    const r = gh(args, here === undefined ? {} : { here });
    expect({ args, code: r.code }).toEqual({ args, code: 1 });
    expect(r.err).toContain(why);
    expect(r.err).toContain(why.includes("pr_open") ? "pr_open" : step);
    expect(r.ran).toBe("");
  }
}

function passed(cases: string[][], o: { allow?: string; here?: string } = {}) {
  for (const args of cases) {
    const r = gh(args, o);
    expect({ args, code: r.code, err: r.err }).toEqual({ args, code: 0, err: "" });
    expect(r.ran).toBe(`${args.join(" ")}\n`);
  }
}

const REFS = "repos/nowledge-co/mem/git/refs";

test("gh api: creating an allowed ref goes to the real gh, in every flag form", () => {
  passed([
    ["api", REFS, "-f", "ref=refs/tags/v0.7.0-rc1", "-f", `sha=${SHA}`],
    ["api", "-X", "POST", `/${REFS}`, "--raw-field", "ref=refs/heads/release/0.7", "-F", `sha=${SHA}`],
    ["api", "--method=post", `https://api.github.com/${REFS}`, "--field=ref=refs/heads/release/0.7", `-fsha=${SHA}`],
    ["api", "repos/{owner}/{repo}/git/refs", "-fref=refs/tags/v0.8.0-rc2", "-f", `sha=${SHA}`],
  ]);
});

test("gh api: a ref the file doesn't allow, another repository, or anything unreadable is refused with the way to ask", () => {
  refused([
    [["api", REFS, "-f", "ref=refs/tags/x", "-f", `sha=${SHA}`], "refs/tags/x on nowledge-co/mem isn't among"],
    [["api", REFS, "-f", "ref=refs/heads/main", "-f", `sha=${SHA}`], "refs/heads/main on nowledge-co/mem isn't among"],
    [["api", REFS, "-f", "ref=refs/heads/release/a/b", "-f", `sha=${SHA}`], "refs/heads/release/a/b"],
    [["api", "repos/nowledge-co/other/git/refs", "-f", "ref=refs/heads/release/0.7", "-f", `sha=${SHA}`], "on nowledge-co/other isn't among"],
    [["api", REFS, "-f", "ref=refs/heads/release/0.7", "-f", "ref=refs/heads/feature", "-f", `sha=${SHA}`], "refs/heads/feature"],
    [["api", REFS, "-f", `sha=${SHA}`], "names no ref"],
    [["api", REFS, "-F", "ref=@ref.txt"], "can't be checked"],
    [["api", REFS, "--input", "body.json"], "--input"],
    [["api", REFS, "--hostname", "ghe.example.com", "-f", "ref=refs/heads/release/0.7"], "isn't on github.com"],
    // A placeholder gh can't fill (no current repository) names no repository the file allows.
    [["api", "repos/{owner}/{repo}/git/refs", "-f", "ref=refs/tags/v0.7.0-rc1"], "isn't among", ""],
  ]);
  // A list set by hand still can't reach main or a bare refs/heads/*.
  expect(gh(["api", REFS, "-f", "ref=refs/heads/main"], { allow: "nowledge-co/mem refs/heads/ma*" }).code).toBe(1);
  expect(gh(["api", REFS, "-f", "ref=refs/heads/x"], { allow: "nowledge-co/mem refs/heads/*" }).code).toBe(1);
  // With no list at all, every ref write is refused.
  expect(gh(["api", REFS, "-f", "ref=refs/heads/release/0.7"], { allow: "" }).code).toBe(1);
});

test("gh api: PATCH and DELETE on a ref are always refused, even an allowed one", () => {
  refused([
    [["api", "-X", "PATCH", `${REFS}/heads/release/0.7`, "-f", `sha=${SHA}`, "-F", "force=true"], "never lets a task rewrite or delete a ref"],
    [["api", "--method", "DELETE", `${REFS}/tags/v0.7.0-rc1`], "never lets a task rewrite or delete a ref"],
    [["api", "-XDELETE", `${REFS}/heads/release/0.7`], "never lets a task rewrite or delete a ref"],
    [["api", "-X", "POST", `${REFS}/heads/release/0.7`, "-f", `sha=${SHA}`], "never lets a task rewrite or delete a ref"],
  ]);
});

test("gh: a release creates its tag only when the file allows that tag", () => {
  const rel = "repos/nowledge-co/mem/releases";
  passed([
    ["api", rel, "-f", "tag_name=v0.7.0-rc1", "-f", "target_commitish=release/0.7"],
    ["api", "-X", "PATCH", `${rel}/42`, "-f", "tag_name=v0.7.0-rc1"],
    ["api", "-X", "PATCH", `${rel}/42`, "-f", "body=notes"],
    ["release", "create", "v0.7.0-rc1", "--target", "release/0.7", "-t", "rc1"],
    ["release", "create", "-R", "nowledge-co/mem", "--notes", "x", "v0.7.0-rc1", "dist.tgz"],
    ["release", "delete", "v0.7.0-rc1", "-y"],
  ]);
  refused([
    [["api", rel, "-f", "tag_name=v0.7.0", "-f", "target_commitish=main"], "refs/tags/v0.7.0 on nowledge-co/mem isn't among"],
    [["api", rel, "-f", "name=x"], "can't be checked"],
    [["api", rel, "--input", "-"], "--input"],
    [["api", "-X", "PATCH", `${rel}/42`, "-f", "tag_name=v1.0.0"], "refs/tags/v1.0.0"],
    [["release", "create", "v0.7.0", "--target", "main"], "refs/tags/v0.7.0 on nowledge-co/mem isn't among"],
    [["release", "create", "--repo", "nowledge-co/other", "v0.7.0-rc1"], "on nowledge-co/other isn't among"],
    [["release", "create", "v0.7.0-rc1"], "on nowledge-co/other isn't among", "nowledge-co/other"],
    [["release", "edit", "v0.7.0-rc1", "--tag=v1.0.0"], "refs/tags/v1.0.0"],
    [["release", "delete", "v0.7.0-rc1", "--cleanup-tag", "-y"], "never lets a task delete a ref"],
  ]);
});

test("gh: the API's other branch writes, PR create and merge, and ref mutations in GraphQL are refused", () => {
  const m = "repos/nowledge-co/mem";
  refused([
    [["api", "-X", "PUT", `${m}/contents/a.txt`, "-f", "message=x", "-f", "branch=release/0.7"], "writes a branch"],
    [["api", `${m}/merges`, "-f", "base=release/0.7", "-f", "head=x"], "writes a branch"],
    [["api", "-X", "POST", `${m}/branches/release/rename`, "-f", "new_name=main"], "writes a branch"],
    [["api", "graphql", "-f", "query=mutation { createRef(input: {}) { ref { name } } }"], "GraphQL mutation moves a ref"],
    [["repo", "sync"], "writes a branch"],
    [["pr", "update-branch", "7"], "writes a branch"],
    [["alias", "set", "mk", "api repos/x/y/git/refs"], "alias"],
    [["api", `${m}/pulls`, "-f", "head=x", "-f", "base=main"], "step pr_open"],
    [["api", "-X", "PUT", `${m}/pulls/7/merge`], "step pr_open"],
    [["api", "graphql", "-f", "query=mutation { mergePullRequest(input: {}) { clientMutationId } }"], "step pr_open"],
  ]);
});

test("gh api: reads and other endpoints pass as before; an unmarked task isn't gated", () => {
  passed([
    ["api", `${REFS}/heads/main`],
    ["api", "--method", "GET", "repos/nowledge-co/mem/git/matching-refs/tags/v", "-f", "per_page=100"],
    ["api", "repos/nowledge-co/mem/issues/3/comments", "-f", "body=hi"],
    // A tag object alone moves no ref.
    ["api", "repos/nowledge-co/mem/git/tags", "-f", "tag=v0.7.0", "-f", "message=x", "-f", `object=${SHA}`, "-f", "type=commit"],
    ["api", "graphql", "-f", "query=query { viewer { login } }"],
    ["api", "-X", "PATCH", "repos/nowledge-co/mem/releases/42", "-f", "draft=false"],
    ["pr", "view", "7"],
  ]);
  rmSync(ghLog, { force: true });
  const p = Bun.spawnSync(["/bin/sh", shim, "api", "-X", "DELETE", `${REFS}/heads/main`], { cwd, env: { PATH: `${gate.bin}:${realBin}:/usr/bin:/bin` }, stdout: "pipe", stderr: "pipe" });
  expect(p.exitCode).toBe(0);
  expect(readFileSync(ghLog, "utf8")).toBe(`api -X DELETE ${REFS}/heads/main\n`);
});

// ---------- gh: a PR for an allowed branch (live 2026-12-09, mem-release) ----------
// A PR only asks for review: an Auto that pushed its release branch opens its PR itself, without a
// Go. Merging stays refused, and so does a PR for any branch the file doesn't allow.

test("gh pr create: a head branch the file allows opens without asking; any other still asks", () => {
  passed([
    ["pr", "create", "--head", "release/0.10.134-version-bump", "--base", "main", "--title", "Release 0.10.134", "--body", "x"],
    ["pr", "create", "-R", "nowledge-co/mem", "-H", "release/0.10.134", "-B", "main", "-t", "t", "-b", "b"],
    ["pr", "new", "--repo=nowledge-co/mem", "--head=release/0.10.134", "--fill", "--draft"],
    ["pr", "create", "--head", "nowledge-co:release/0.10.134", "--fill"],
  ]);
  refused([
    [["pr", "create", "--head", "feature/x", "--fill"], "step pr_open"],
    [["pr", "create", "--head", "main", "--fill"], "step pr_open"],
    [["pr", "create", "--head", "release/a/b", "--fill"], "step pr_open"],
    [["pr", "create", "-R", "nowledge-co/other", "--head", "release/0.10.134", "--fill"], "step pr_open"],
    // The repository gh would use is another one.
    [["pr", "create", "--head", "release/0.10.134", "--fill"], "step pr_open", "nowledge-co/other"],
    // A head on someone else's copy.
    [["pr", "create", "--head", "someone:release/0.10.134", "--fill"], "step pr_open"],
    // A value that only looks like the flag is a title, not the head.
    [["pr", "create", "--title", "-Hrelease/0.10.134", "--fill"], "step pr_open"],
    // Merging, and marking ready, stay the user's.
    [["pr", "merge", "7", "--squash"], "step pr_open"],
    [["pr", "ready", "7"], "step pr_open"],
  ]);
  // With no list, every PR asks, as before.
  expect(gh(["pr", "create", "--head", "release/0.10.134", "--fill"], { allow: "" }).code).toBe(1);
});

test("gh pr create with no --head reads the current branch", () => {
  const repo = mkdtempSync(join(root, "clone-"));
  Bun.spawnSync(["git", "init", "-q", "-b", "release/0.10.134", repo]);
  const run = (branch: string) => {
    Bun.spawnSync(["git", "-C", repo, "symbolic-ref", "HEAD", `refs/heads/${branch}`]);
    rmSync(ghLog, { force: true });
    const env: Record<string, string> = { PATH: `${gate.bin}:${realBin}:/usr/bin:/bin`, DUCTER_UNTRUSTED: "chat", FAKE_REPO: "nowledge-co/mem", DUCTER_PUSH_ALLOW: ALLOW.join("\n") };
    return Bun.spawnSync(["/bin/sh", shim, "pr", "create", "--fill"], { cwd: repo, env, stdout: "pipe", stderr: "pipe" }).exitCode;
  };
  expect(run("release/0.10.134")).toBe(0);
  expect(readFileSync(ghLog, "utf8")).toBe("pr create --fill\n");
  expect(run("feature/x")).toBe(1);
});

test("gh api: POST pulls with an allowed head goes; any other head, none, or --input asks", () => {
  const pulls = "repos/nowledge-co/mem/pulls";
  passed([
    ["api", pulls, "-f", "head=release/0.10.134", "-f", "base=main", "-f", "title=Release"],
    ["api", "-X", "POST", pulls, "-f", "head=nowledge-co:release/0.10.134", "-f", "base=main"],
  ]);
  refused([
    [["api", pulls, "-f", "head=feature/x", "-f", "base=main"], "step pr_open"],
    [["api", pulls, "-f", "head=", "-f", "base=main"], "step pr_open"],
    [["api", pulls, "-f", "base=main", "-f", "title=x"], "step pr_open"],
    [["api", pulls, "-F", "head=@head.txt"], "step pr_open"],
    [["api", pulls, "--input", "body.json"], "step pr_open"],
    [["api", "repos/nowledge-co/other/pulls", "-f", "head=release/0.10.134", "-f", "base=main"], "step pr_open"],
    [["api", "-X", "PUT", `${pulls}/7/merge`], "step pr_open"],
  ]);
});

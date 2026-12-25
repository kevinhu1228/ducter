// D1159 through the real core, the real runner and a real client socket, with git remotes on this
// disk and a gh that is a script (opening a PR) or a small GitHub in memory (merging one): the same
// taps for a task here and for one on a worker. Nothing here reaches GitHub.
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Place, ServerFrame } from "@ducter/protocol";
import type { HarnessEvent, HarnessPort, HarnessSession, WorkerLink } from "@ducter/protocol/src/internal.ts";
import type { GhRun } from "@ducter/protocol/src/git-login.ts";
import { startCore, type Core } from "../../core/src/core.ts";
import { FakeClock } from "../../core/src/clock.ts";
import { createRunner, createWorkerHost, registerTaskTools } from "../src/index.ts";
import { mergeTaskBranch, openDraftPr } from "../src/integrate.ts";

type Res = Extract<ServerFrame, { t: "action_result" }>;
type Repo = Extract<Place, { kind: "repo" }>;

let dir: string;
let stops: (() => unknown)[] = [];
beforeEach(() => void (dir = mkdtempSync(join(tmpdir(), "ducter-refusals-"))));
afterEach(async () => {
  for (const s of stops.splice(0).reverse()) await s();
  rmSync(dir, { recursive: true, force: true });
});

const sh = (cwd: string, ...args: string[]) => {
  const r = Bun.spawnSync(["git", "-C", cwd, "-c", "user.email=t@t", "-c", "user.name=t", ...args]);
  return r.stdout.toString().trim();
};
const put = (cwd: string, name: string, text: string) => writeFileSync(join(cwd, name), text);

/** A repository with an origin on this disk, and a task's branch with one commit in its worktree. */
function repo(): Repo & { worktree: string; origin: string } {
  const at = join(dir, "repo");
  const origin = join(dir, "origin.git");
  Bun.spawnSync(["git", "init", "-q", "--bare", "-b", "main", origin]);
  Bun.spawnSync(["git", "init", "-q", "-b", "main", at]);
  sh(at, "config", "user.name", "t");
  sh(at, "config", "user.email", "t@t");
  put(at, "a.txt", "a\n");
  put(at, "c.txt", "c\n");
  sh(at, "add", ".");
  sh(at, "commit", "-qm", "init");
  sh(at, "remote", "add", "origin", origin);
  sh(at, "push", "-q", "origin", "main");
  const worktree = join(dir, "wt");
  sh(at, "worktree", "add", "-q", worktree, "-b", "ducter/fix", "main");
  put(worktree, "b.txt", "b\n");
  sh(worktree, "add", ".");
  sh(worktree, "commit", "-qm", "fix");
  return { kind: "repo", device: "local", repoPath: at, worktree, branch: "ducter/fix", baseBranch: "main", origin };
}

/** A gh that is signed in and opens PR 7; `create` replaces what `pr create` does. */
function ghScript(create = "echo https://github.com/me/repo/pull/7"): string {
  const gh = join(dir, "gh");
  writeFileSync(gh, `#!/bin/sh\necho "$@" >> ${join(dir, "gh.log")}\nif [ "$1" = auth ]; then exit 0; fi\nif [ "$1" = api ]; then printf 'Wey\\twey\\t42\\n'; exit 0; fi\n${create}\n`);
  chmodSync(gh, 0o755);
  return gh;
}
const ghLog = () => (existsSync(join(dir, "gh.log")) ? readFileSync(join(dir, "gh.log"), "utf8") : "");

function idle(): HarnessPort {
  return {
    async start(): Promise<HarnessSession> {
      let wake: (() => void) | undefined;
      let done = false;
      return {
        id: "s1", canSteer: true, busy: () => false, send: async () => {}, interrupt: async () => {},
        close: async () => void ((done = true), wake?.()),
        events: () => ({ async *[Symbol.asyncIterator](): AsyncGenerator<HarnessEvent> { while (!done) await new Promise<void>((r) => (wake = r)); } }),
      };
    },
    available: async () => [],
  };
}

interface Boot { on?: "home" | "worker"; gh?: string; homeGh?: GhRun; workerGh?: GhRun; clock?: FakeClock; report?: boolean; old?: string[] }

/** The real core and runner with one task on `place`, here or on a worker, and a client that taps. */
async function boot(place: Place, o: Boot = {}) {
  const core: Core = startCore({
    dataDir: join(dir, "data"), port: 0, batchMs: 5,
    ...(o.clock ? { clock: o.clock } : {}),
    prMergeGh: { ...(o.homeGh ? { run: o.homeGh } : { run: async () => ({ code: 127, out: "", err: "", missing: true as const }) }), sleep: async () => {} },
    deviceProbes: { cua: async () => ({ missing: "test" }), harnesses: async () => [{ harness: "claude-code", installed: true, loggedIn: true, canBePartner: true }], kind: async () => "laptop" },
  });
  stops.push(() => core.stop());
  core.setPartner({ onTrigger: () => {} });
  registerTaskTools(core);
  let online = true;
  if (o.on === "worker") {
    const pending = new Map<number, { ok(v: unknown): void; no(e: Error): void }>();
    let n = 0;
    const host = createWorkerHost({ dataDir: join(dir, "worker"), harness: idle(), mainBase: "https://ducter.example.com", deviceToken: "t", gh: o.gh, ...(o.workerGh ? { ghRun: o.workerGh } : {}), send: (f: any) => {
      if (f.t !== "res") return;
      f.ok ? pending.get(f.id)?.ok(f.result) : pending.get(f.id)?.no(new Error(f.error));
    } });
    const link: WorkerLink = {
      id: "w1", name: "vps-2", online: () => online, onSession: () => () => {}, onOnline: () => () => {},
      call: (op, args) => !online ? Promise.reject(Object.assign(new Error("vps-2 is not connected"), { offline: true })) : o.old?.includes(op) ? Promise.reject(new Error(`unknown op ${op}`)) : new Promise((ok, no) => (pending.set(++n, { ok: ok as never, no }), void host.handle({ t: "req", id: n, op, args: JSON.parse(JSON.stringify(args)) }))),
    };
    Object.assign(core.workers!, { link: (d) => (d === "w1" || d === "vps-2" ? link : undefined), list: () => [] }); // the one object core and the runner both read
  }
  const runner = createRunner(core, { harness: idle(), gh: o.gh, newId: () => "t1", archiveSweepMs: 0 });
  core.setRunner(runner);
  await runner.openTask({ persona: "default", title: "Fix the thing", brief: "b", harness: "claude-code", place: { ...place, device: o.on === "worker" ? "w1" : "local" } as Place });
  await runner.whenStarted("t1");
  if (o.report !== false) await core.mcp.call({ role: "task", taskId: "t1" }, "report_to_main", { state: "done", summary: "Done." });
  const frames: ServerFrame[] = [];
  const ws = new WebSocket(core.url);
  ws.onmessage = (m) => frames.push(JSON.parse(String(m.data)));
  await new Promise<void>((ok) => (ws.onopen = () => ok()));
  stops.push(() => ws.close());
  ws.send(JSON.stringify({ t: "hello" }));
  let n = 0;
  const until = async <T,>(find: () => T | undefined): Promise<T> => {
    for (let i = 0; i < 1000; i++) {
      const hit = find();
      if (hit) return hit;
      await Bun.sleep(10);
    }
    throw new Error("timeout");
  };
  const tap = async (action: string, more: object = {}): Promise<Res> => {
    const clientId = `c${++n}`;
    ws.send(JSON.stringify({ t: "task_action", taskId: "t1", action, clientId, ...more }));
    return until(() => frames.find((f): f is Res => f.t === "action_result" && f.clientId === clientId));
  };
  return { core, runner, tap, frames, until, ws, away: () => (online = false) };
}

describe.each(["home", "worker"] as const)("a task on the %s", (on) => {
  test("Open draft PR with work nobody committed: committed under the task's title, new files too, pushed, opened", async () => {
    const p = repo();
    put(p.worktree, "b.txt", "b2\n");
    put(p.worktree, "new.txt", "new\n");
    const { core, tap } = await boot(p, { on, gh: ghScript() });
    expect(await tap("open_pr")).toMatchObject({ ok: true, ref: "https://github.com/me/repo/pull/7" });
    expect(sh(p.origin, "log", "-1", "--format=%s", "ducter/fix")).toBe("Fix the thing");
    expect(sh(p.origin, "show", "ducter/fix:new.txt")).toBe("new");
    expect(sh(p.origin, "show", "ducter/fix:b.txt")).toBe("b2");
    expect(ghLog()).toContain("pr create --draft");
    expect(core.tasks.get("t1")!.integrated).toMatchObject({ act: "open_pr", ref: "https://github.com/me/repo/pull/7" });
  });

  test("a new file that looks like a key stops it with nothing committed or pushed; without it, the rest goes", async () => {
    const p = repo();
    put(p.worktree, ".env", "A=1\n");
    put(p.worktree, "new.txt", "new\n");
    const { tap } = await boot(p, { on, gh: ghScript() });
    const head = sh(p.worktree, "rev-parse", "HEAD");
    const no = await tap("open_pr");
    expect(no).toMatchObject({ ok: false, message: "Some new files look like keys: .env. Nothing was committed or pushed.", refusal: { code: "key_files", facts: { files: [".env"] } } });
    expect(no.refusal!.ways).toContainEqual({ do: "act", action: "open_pr", how: "without" });
    expect(sh(p.worktree, "rev-parse", "HEAD")).toBe(head);
    expect(sh(p.origin, "branch", "--list", "ducter/*")).toBe("");
    expect(await tap("open_pr", { how: "without" })).toMatchObject({ ok: true });
    expect(sh(p.origin, "ls-tree", "--name-only", "ducter/fix").split("\n")).toEqual(["a.txt", "b.txt", "c.txt", "new.txt"]);
    expect(sh(p.worktree, "status", "--porcelain")).toBe("?? .env");
  });

  test("GitHub's branch has commits this copy doesn't: merged in and pushed, never forced; the same lines are refused", async () => {
    const p = repo();
    sh(p.worktree, "push", "-q", "origin", "ducter/fix");
    const other = join(dir, "other");
    Bun.spawnSync(["git", "clone", "-q", "-b", "ducter/fix", p.origin, other]);
    const theirs = (name: string, text: string) => (put(other, name, text), sh(other, "add", "."), sh(other, "commit", "-qm", `theirs ${name}`), sh(other, "push", "-q", "origin", "ducter/fix"), sh(other, "rev-parse", "HEAD"));
    const first = theirs("d.txt", "d\n");
    put(p.worktree, "b.txt", "mine\n");
    const { tap } = await boot(p, { on, gh: ghScript() });
    expect(await tap("open_pr")).toMatchObject({ ok: true });
    expect(sh(p.origin, "merge-base", first, "ducter/fix")).toBe(first); // theirs is still in it
    expect(sh(p.origin, "show", "ducter/fix:b.txt")).toBe("mine");
    sh(other, "pull", "-q");
    const second = theirs("b.txt", "theirs\n");
    put(p.worktree, "b.txt", "mine again\n");
    expect(await tap("open_pr")).toMatchObject({ ok: false, refusal: { code: "push_conflict", ways: [{ do: "ask" }] } });
    expect(sh(p.origin, "rev-parse", "ducter/fix")).toBe(second);
    expect(sh(p.worktree, "status", "--porcelain")).toBe(""); // the merge that didn't fit is taken back
    expect(readFileSync(join(p.worktree, "b.txt"), "utf8")).toBe("mine again\n");
  });

  test("a repository without draft PRs offers an ordinary one", async () => {
    const p = repo();
    const gh = ghScript('case "$*" in *--draft*) echo "GraphQL: Draft pull requests are not supported in this repository. (createPullRequest)" >&2; exit 1;; esac\necho https://github.com/me/repo/pull/8');
    const { tap } = await boot(p, { on, gh });
    expect(await tap("open_pr")).toMatchObject({ ok: false, refusal: { code: "no_drafts", ways: [{ do: "act", action: "open_pr", how: "not_draft" }] } });
    expect(await tap("open_pr", { how: "not_draft" })).toMatchObject({ ok: true, ref: "https://github.com/me/repo/pull/8" });
  });

  test("no gh sign-in: which computer, and its own sign-in as the way on; nothing is committed", async () => {
    const p = repo();
    put(p.worktree, "new.txt", "new\n");
    const gh = join(dir, "gh");
    writeFileSync(gh, "#!/bin/sh\necho 'You are not logged into any GitHub hosts.' >&2\nexit 1\n", { mode: 0o755 });
    const { tap } = await boot(p, { on, gh });
    expect((await tap("open_pr")).refusal).toEqual(
      on === "home"
        ? { code: "gh_signed_out_here", ways: [{ do: "sign_in" }, { do: "act", action: "open_pr" }] }
        : { code: "gh_signed_out", facts: { device: "vps-2" }, ways: [{ do: "sign_in", device: "w1" }, { do: "act", action: "open_pr" }] },
    );
    expect(sh(p.worktree, "status", "--porcelain")).toBe("?? new.txt");
  });

  test("Merge into the person's checkout: their other edits stay, the task's leftovers go in, theirs in the way are named", async () => {
    const p = repo();
    put(p.worktree, "b.txt", "left over\n");
    put(p.repoPath, "c.txt", "the person's edit\n");
    const { tap } = await boot(p, { on });
    expect(await tap("merge")).toMatchObject({ ok: true });
    expect(sh(p.repoPath, "show", "main:b.txt")).toBe("left over");
    expect(readFileSync(join(p.repoPath, "c.txt"), "utf8")).toBe("the person's edit\n");
    expect(sh(p.repoPath, "status", "--porcelain")).toBe("M c.txt");
  });

  test("Merge with the person on another branch: the base moves by itself, their branch and files don't", async () => {
    const p = repo();
    sh(p.repoPath, "switch", "-q", "-c", "mine");
    const { tap } = await boot(p, { on });
    const r = await tap("merge");
    expect(r).toMatchObject({ ok: true });
    expect(sh(p.repoPath, "rev-parse", "main")).toBe(r.ref!);
    expect(sh(p.repoPath, "log", "-1", "--format=%P", "main").split(" ")).toHaveLength(2);
    expect(sh(p.repoPath, "branch", "--show-current")).toBe("mine");
    expect(existsSync(join(p.repoPath, "b.txt"))).toBe(false);
  });

  test("Merge that conflicts names the files and offers the task to fix it", async () => {
    const p = repo();
    put(p.worktree, "a.txt", "theirs\n");
    sh(p.worktree, "commit", "-qam", "theirs");
    put(p.repoPath, "a.txt", "ours\n");
    sh(p.repoPath, "commit", "-qam", "ours");
    const { tap } = await boot(p, { on });
    expect(await tap("merge")).toMatchObject({ ok: false, refusal: { code: "conflict", facts: { files: ["a.txt"], base: "main", branch: "ducter/fix" }, ways: [{ do: "ask" }, { do: "changes" }] } });
    expect(sh(p.repoPath, "status", "--porcelain")).toBe("");
  });
});

test("a task whose computer is away, or runs an older Ducter, says which and what to do", async () => {
  const p = repo();
  const a = await boot(p, { on: "worker", gh: ghScript(), old: ["openPr"] });
  expect((await a.tap("open_pr")).refusal).toEqual({ code: "device_old", facts: { device: "vps-2" }, ways: [{ do: "update", device: "w1" }] });
  a.away();
  expect((await a.tap("open_pr")).refusal).toEqual({ code: "device_away", facts: { device: "vps-2" } });
});

test("while the task works, or once it is put down, a merge and a PR wait; so does a message to one put down", async () => {
  const p = repo();
  const { core, tap, ws, frames, until } = await boot(p, { gh: ghScript(), report: false });
  core.tasks.setState("t1", "working", "hot");
  expect((await tap("open_pr")).refusal).toEqual({ code: "still_working" });
  expect((await tap("merge")).refusal).toEqual({ code: "still_working" });
  await tap("drop");
  const back = { code: "task_dropped", ways: [{ do: "act", action: "undrop" }] };
  expect((await tap("open_pr")).refusal as unknown).toEqual(back);
  ws.send(JSON.stringify({ t: "task_send", taskId: "t1", text: "hi", clientId: "m1" }));
  const e = await until(() => frames.find((f): f is Extract<ServerFrame, { t: "error" }> => f.t === "error"));
  expect(e as unknown).toEqual({ t: "error", message: "task_send: That task was put down. Put it back first.", taskId: "t1", clientId: "m1", refusal: back });
});

test("a merge of the person's own, halfway, is never touched", async () => {
  const p = repo();
  sh(p.repoPath, "switch", "-q", "-c", "side");
  put(p.repoPath, "a.txt", "side\n");
  sh(p.repoPath, "commit", "-qam", "side");
  sh(p.repoPath, "switch", "-q", "main");
  put(p.repoPath, "a.txt", "main\n");
  sh(p.repoPath, "commit", "-qam", "main");
  sh(p.repoPath, "merge", "side");
  expect(sh(p.repoPath, "rev-parse", "-q", "--verify", "MERGE_HEAD")).not.toBe("");
  expect(await mergeTaskBranch(p)).toMatchObject({ ok: false, refusal: { code: "git_busy" } });
  expect(sh(p.repoPath, "rev-parse", "-q", "--verify", "MERGE_HEAD")).not.toBe("");
});

test("an agent's own PR (no commit asked for) still leaves uncommitted work to the task; a hook that says no is heard", async () => {
  const p = repo();
  put(p.worktree, "b.txt", "b2\n");
  expect(await openDraftPr(p, { gh: ghScript() })).toMatchObject({ ok: false, message: "The task still has uncommitted changes on ducter/fix. Ask it to commit first.", refusal: { code: "uncommitted" } });
  writeFileSync(join(p.repoPath, ".git/hooks/pre-commit"), "#!/bin/sh\necho 'error: lint failed in b.txt' >&2\nexit 1\n", { mode: 0o755 });
  expect(await openDraftPr(p, { gh: ghScript(), commit: "x" })).toMatchObject({ ok: false, refusal: { code: "commit_failed", facts: { said: "lint failed in b.txt" }, ways: [{ do: "ask" }] } });
  expect(sh(p.origin, "branch", "--list", "ducter/*")).toBe("");
});

// ---------- merging a PR on GitHub ----------

/** One PR in memory, answering the gh calls pr-merge.ts makes. */
function gitHub(over: Record<string, any> = {}) {
  const g = {
    state: "OPEN", draft: false, head: "h1", mergeable: "MERGEABLE", status: "CLEAN", review: null as string | null,
    checks: [] as { name: string; status: string; conclusion?: string }[],
    autoAllowed: false, auto: false, queue: false, queued: false, permission: "WRITE", canUpdate: true, method: "SQUASH", ...over,
  };
  const calls: string[] = [];
  const ok = (out = "") => ({ code: 0, out, err: "" });
  const merge = () => ((g.state = "MERGED"), (g.auto = g.queued = false));
  const run: GhRun = async (args) => {
    const a = args.join(" ");
    if (!a.startsWith("api graphql -f query=query")) calls.push(a);
    if (a.startsWith("api graphql -f query=query"))
      return ok(JSON.stringify({ data: { repository: {
        mergeCommitAllowed: true, squashMergeAllowed: true, rebaseMergeAllowed: false, autoMergeAllowed: g.autoAllowed, viewerDefaultMergeMethod: g.method, viewerPermission: g.permission,
        pullRequest: { id: "PR_1", url: "https://github.com/me/repo/pull/7", state: g.state, isDraft: g.draft, headRefOid: g.head, baseRefName: "main", mergeable: g.mergeable, mergeStateStatus: g.status, reviewDecision: g.review, viewerCanUpdateBranch: g.canUpdate, viewerCanEnableAutoMerge: g.autoAllowed, isInMergeQueue: g.queued, isMergeQueueEnabled: g.queue, autoMergeRequest: g.auto ? { enabledAt: "x" } : null, mergeCommit: g.state === "MERGED" ? { oid: "c".repeat(40) } : null,
          commits: { nodes: [{ commit: { statusCheckRollup: g.checks.length ? { state: "PENDING_IS_PER_CHECK", contexts: { totalCount: g.checks.length, nodes: g.checks.map((c) => ({ __typename: "CheckRun", ...c })) } } : null } }] } } } } }));
    if (a.startsWith("api graphql")) return (g.queued = false), ok("{}");
    if (a.startsWith("pr ready")) return (g.draft = false), ok();
    if (a.startsWith("pr update-branch")) return (g.head = "h2"), (g.status = "BLOCKED"), (g.checks = [{ name: "test", status: "QUEUED" }]), ok();
    if (a.startsWith("api repos/me/repo/commits/")) return ok(g.head === "h2" ? "h1 m1" : "m0");
    if (a.includes("--disable-auto")) return (g.auto = false), ok();
    if (a.startsWith("pr merge")) {
      if (!a.includes(`--match-head-commit ${g.head}`)) return { code: 1, out: "", err: "GraphQL: Head branch was modified. Review and try the merge again." };
      if (a.includes("--auto")) return (g.queue ? (g.queued = true) : (g.auto = true)), ok();
      if (g.queue) return (g.queued = true), ok();
      if (g.status !== "CLEAN" && g.status !== "HAS_HOOKS") return { code: 1, out: "", err: "X Pull request me/repo#7 is not mergeable: the base branch policy prohibits the merge." };
      return merge(), ok();
    }
    return { code: 1, out: "", err: `unexpected ${a}` };
  };
  return { g, run, calls, merge };
}

const seen = (core: Core) =>
  core.log.append({ stream: "task:t1", origin: "system", kind: "owned_news", body: { taskId: "t1", pr: "me/repo#7", quiet: true, facts: [], seen: { state: "open" }, at: new Date().toISOString() } as never });
const card = (core: Core) => core.tasks.get("t1")!.prs!.find((x) => x.pr === "me/repo#7")!;

describe.each(["home", "worker"] as const)("Merge on a PR, with the gh of the %s", (on) => {
  const start = async (over: Record<string, any> = {}, o: Partial<Boot> = {}) => {
    const hub = gitHub(over);
    const clock = new FakeClock(Date.now());
    const b = await boot(repo(), { on, clock, ...(on === "home" ? { homeGh: hub.run } : { workerGh: hub.run }), ...o });
    seen(b.core);
    return { ...b, ...hub, clock };
  };

  test("a PR that can merge is merged at the commit it had, the repository's own way, and read back", async () => {
    const { core, tap, calls } = await start();
    expect(await tap("merge_pr")).toMatchObject({ ok: true, ref: "c".repeat(40) });
    expect(calls).toEqual(["pr merge 7 -R me/repo --squash --match-head-commit h1"]);
    expect(card(core)).toMatchObject({ state: "merged" });
    expect(core.tasks.get("t1")!.integrated).toMatchObject({ act: "merge" });
  });

  test("what only a person can clear is refused with its way on, and nothing is asked of GitHub", async () => {
    const { tap, g, calls } = await start();
    const says = async (over: object) => {
      const was = { ...g };
      Object.assign(g, over);
      const r = (await tap("merge_pr")).refusal!;
      Object.assign(g, was);
      return [r.code, r.ways?.map((w) => w.how ?? w.do)];
    };
    expect(await says({ mergeable: "CONFLICTING", status: "DIRTY" })).toEqual(["pr_conflict", ["ask", "open"]]);
    expect(await says({ draft: true, status: "DRAFT" })).toEqual(["pr_draft", ["ready", "open"]]);
    expect(await says({ review: "CHANGES_REQUESTED", status: "BLOCKED" })).toEqual(["pr_changes", ["ask", "open"]]);
    expect(await says({ status: "UNSTABLE", checks: [{ name: "lint", status: "COMPLETED", conclusion: "FAILURE" }] })).toEqual(["pr_failing", ["ask", "open"]]);
    expect(await says({ status: "BLOCKED", review: "REVIEW_REQUIRED" })).toEqual(["pr_review", ["when_ready", "open"]]);
    expect(await says({ status: "BLOCKED", checks: [{ name: "t", status: "IN_PROGRESS" }, { name: "l", status: "COMPLETED", conclusion: "SUCCESS" }] })).toEqual(["pr_checks", ["when_ready", "open"]]);
    expect(await says({ status: "BLOCKED" })).toEqual(["pr_blocked", ["when_ready", "open"]]);
    expect(await says({ permission: "READ" })).toEqual(["pr_denied", ["open"]]);
    expect(await says({ state: "CLOSED" })).toEqual(["pr_closed", ["open"]]);
    expect(calls).toEqual([]);
  });

  test("a draft: marked ready and merged on one tap", async () => {
    const { tap, calls } = await start({ draft: true });
    expect(await tap("merge_pr", { how: "ready" })).toMatchObject({ ok: true, ref: "c".repeat(40) });
    expect(calls).toEqual(["pr ready 7 -R me/repo", "pr merge 7 -R me/repo --squash --match-head-commit h1"]);
  });

  test("checks running, no auto-merge there: Ducter waits, survives a look with nothing new, and merges the same commit", async () => {
    const { core, tap, g, calls, clock, until } = await start({ status: "BLOCKED", checks: [{ name: "t", status: "IN_PROGRESS" }] });
    expect(await tap("merge_pr", { how: "when_ready" })).toMatchObject({ ok: true, waiting: true });
    expect(card(core).merge).toMatchObject({ state: "waiting" });
    clock.advance(60_000);
    await Bun.sleep(50);
    expect(calls).toEqual([]);
    Object.assign(g, { status: "CLEAN", checks: [{ name: "t", status: "COMPLETED", conclusion: "SUCCESS" }] });
    clock.advance(60_000);
    await until(() => card(core).state === "merged" || undefined);
    expect(calls).toEqual(["pr merge 7 -R me/repo --squash --match-head-commit h1"]);
    expect(card(core).merge).toBeUndefined();
  });

  test("a commit pushed after the tap ends the wait and is not merged; so does a failed check", async () => {
    const { core, tap, g, calls, clock, until } = await start({ status: "BLOCKED", checks: [{ name: "t", status: "IN_PROGRESS" }] });
    await tap("merge_pr", { how: "when_ready" });
    Object.assign(g, { head: "h9", status: "CLEAN", checks: [] });
    clock.advance(60_000);
    await until(() => card(core).merge?.state === "stopped" || undefined);
    expect(card(core).merge).toMatchObject({ refusal: { code: "pr_moved" } });
    Object.assign(g, { status: "BLOCKED", checks: [{ name: "t", status: "IN_PROGRESS" }] });
    await tap("merge_pr", { how: "when_ready" });
    Object.assign(g, { checks: [{ name: "t", status: "COMPLETED", conclusion: "FAILURE" }] });
    clock.advance(60_000);
    await until(() => (card(core).merge as { refusal?: { code: string } })?.refusal?.code === "pr_failing" || undefined);
    expect(calls).toEqual([]);
  });

  test("auto-merge allowed: GitHub waits; the person takes it back there; a new commit takes it back too", async () => {
    const { core, tap, g, calls, clock, until } = await start({ status: "BLOCKED", autoAllowed: true, checks: [{ name: "t", status: "IN_PROGRESS" }] });
    expect(await tap("merge_pr", { how: "when_ready" })).toMatchObject({ ok: true, waiting: true });
    expect(calls).toEqual(["pr merge 7 -R me/repo --auto --squash --match-head-commit h1"]);
    expect(await tap("merge_pr", { how: "stop" })).toMatchObject({ ok: true });
    expect(g.auto).toBe(false);
    expect(card(core).merge).toBeUndefined();
    await tap("merge_pr", { how: "when_ready" });
    g.head = "h9";
    clock.advance(60_000);
    await until(() => card(core).merge?.state === "stopped" || undefined);
    expect(g.auto).toBe(false);
  });

  test("a merge queue takes it, and Ducter hears it merged", async () => {
    const { core, tap, g, clock, merge, until } = await start({ queue: true });
    expect(await tap("merge_pr")).toMatchObject({ ok: true, waiting: true });
    expect(g.queued).toBe(true);
    merge();
    clock.advance(60_000);
    await until(() => card(core).state === "merged" || undefined);
  });

  test("behind its base: brought up to date by GitHub, never merged in the same breath, and waited for on the next tap", async () => {
    const { tap, g, calls, clock, core, until } = await start({ status: "BEHIND" });
    expect(await tap("merge_pr")).toMatchObject({ ok: false, refusal: { code: "pr_updated", ways: [{ do: "act", action: "merge_pr", how: "when_ready" }, { do: "open" }] } });
    expect(await tap("merge_pr", { how: "when_ready" })).toMatchObject({ ok: true, waiting: true });
    Object.assign(g, { status: "CLEAN", checks: [{ name: "test", status: "COMPLETED", conclusion: "SUCCESS" }] });
    clock.advance(60_000);
    await until(() => card(core).state === "merged" || undefined);
    expect(calls.filter((c) => c.startsWith("pr merge"))).toEqual(["pr merge 7 -R me/repo --squash --match-head-commit h2"]);
    expect(calls.join("\n")).not.toMatch(/force|admin|rebase/);
  });

  test("a waiting merge is still waited for after Ducter restarts", async () => {
    const { core, tap, g, merge } = await start({ status: "BLOCKED", checks: [{ name: "t", status: "IN_PROGRESS" }] });
    await tap("merge_pr", { how: "when_ready" });
    const { createPrMerges } = await import("../../core/src/pr-merges.ts");
    const again = createPrMerges({ log: core.log, tasks: core.tasks as never, clock: new FakeClock(), gh: { run: gitHub({ state: g.state }).run, sleep: async () => {} } });
    stops.push(() => again.stop());
    await again.look();
    expect(card(core).state).toBe("merged");
    merge();
  });
});

test("a PR that is let go, or isn't this task's, is never merged", async () => {
  const hub = gitHub();
  const { core, tap } = await boot(repo(), { homeGh: hub.run });
  expect((await tap("merge_pr", { pr: "me/repo#7" })).refusal).toEqual({ code: "pr_none" });
  seen(core);
  expect((await tap("merge_pr", { pr: "you/other#1" })).refusal).toEqual({ code: "pr_none" });
  expect(hub.calls).toEqual([]);
});

test("no gh sign-in on the home nor on the task's computer: the task's computer is named, with its sign-in", async () => {
  const signedOut: GhRun = async () => ({ code: 4, out: "", err: "To get started with GitHub CLI, please run:  gh auth login" });
  const { core, tap } = await boot(repo(), { on: "worker", workerGh: signedOut });
  seen(core);
  expect((await tap("merge_pr")).refusal).toMatchObject({ code: "gh_signed_out", facts: { device: "vps-2" }, ways: [{ do: "sign_in", device: "w1" }, { do: "act", action: "merge_pr" }] });
});

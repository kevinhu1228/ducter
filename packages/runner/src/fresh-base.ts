// D-PENDING-MERGEDBASE: a finished task the person sends more words to, whose work is already in
// its base (its PR merged, Ducter's own merge, or the branch simply contained in the base), carries
// on from the base as it is now: fetched fresh, on a new branch when the old one's PR is done, in
// the same working copy (reset onto it only when it is clean) or a new one where the tidied copy
// was. Uncommitted changes, a git operation halfway, or another branch checked out: the copy is
// kept exactly as it is and the task is told. Nothing is ever reset, forced or deleted: the old
// branch stays where it was.
import { existsSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import type { FreshBase, Place } from "@ducter/protocol";
import { gitEnv } from "@ducter/protocol/src/tool-env.ts";
import { worktreesRootOf } from "@ducter/protocol/src/ducter-folder.ts";
import { copyGuards } from "./integrate.ts";
import { git, type ResolvedPlace } from "./places.ts";

/** How long the fetch of the base may take before the task carries on with what is here. */
export const FRESH_FETCH_MS = 60_000;

const asOption = (s: string | undefined) => s != null && s.trimStart().startsWith("-");

/** `git fetch` with a time limit (a hung remote never holds the task). */
async function fetchBase(repoPath: string, base: string, ms: number): Promise<boolean> {
  const p = Bun.spawn(["git", "-C", repoPath, "fetch", "--quiet", "--no-tags", "origin", `+refs/heads/${base}:refs/remotes/origin/${base}`], {
    env: { ...gitEnv(), GIT_OPTIONAL_LOCKS: "0", GIT_TERMINAL_PROMPT: "0" },
    stdout: "ignore",
    stderr: "ignore",
    stdin: "ignore",
  });
  const timer = setTimeout(() => p.kill(), ms);
  try {
    return (await p.exited) === 0;
  } finally {
    clearTimeout(timer);
  }
}

async function sha(repoPath: string, ref: string): Promise<string | undefined> {
  const r = await git(repoPath, ["rev-parse", "--verify", "--quiet", `${ref}^{commit}`]);
  return r.ok && r.out ? r.out : undefined;
}

const ancestor = async (repoPath: string, a: string, b: string) => (await git(repoPath, ["merge-base", "--is-ancestor", a, b])).ok;

/** The next free name after `branch` (`-2`, `-3`, …): on no branch here and no branch origin is known to have. */
export async function nextBranch(repoPath: string, branch: string): Promise<string> {
  const stem = branch.replace(/-\d+$/, "");
  const from = /-(\d+)$/.exec(branch)?.[1];
  for (let n = from ? Number(from) + 1 : 2; n < 200; n++) {
    const name = `${stem}-${n}`;
    if (!(await sha(repoPath, `refs/heads/${name}`)) && !(await sha(repoPath, `refs/remotes/origin/${name}`))) return name;
  }
  return `${stem}-${Date.now().toString(36)}`;
}

/**
 * The decision and the change, on the computer that holds the repository. `merged`: Ducter's own
 * record says the task's work was merged (a PR GitHub says merged, or Ducter's own merge); without
 * it, git decides (the branch's tip already in the base). Undefined: nothing to do here (not a
 * repo task with a branch, no base to start from, or work the base doesn't have yet), and the
 * caller carries on as before.
 */
export async function freshBase(r: ResolvedPlace, o: { merged?: boolean; fetchMs?: number } = {}): Promise<FreshBase | undefined> {
  const place = r.place as Extract<Place, { kind: "repo" }>;
  if (place.kind !== "repo" || !place.branch || asOption(place.branch) || asOption(place.baseBranch)) return undefined;
  const repo = place.repoPath;
  const branch = place.branch;
  // Only a working copy Ducter made for tasks: never the person's own checkout or a folder they gave.
  if (!r.dataDir || !worktreesRootOf(r.cwd, r.dataDir)) return undefined;
  const hasOrigin = (await git(repo, ["remote", "get-url", "origin"])).ok;
  let base = place.baseBranch;
  if (!base && hasOrigin) {
    const h = await git(repo, ["symbolic-ref", "--quiet", "--short", "refs/remotes/origin/HEAD"]);
    if (h.ok && h.out.startsWith("origin/")) base = h.out.slice("origin/".length);
  }
  if (!base || base === branch || asOption(base)) return undefined;
  const fetched = hasOrigin ? await fetchBase(repo, base, o.fetchMs ?? FRESH_FETCH_MS) : false;
  // The newer of the two: origin's when the local base is behind it (or absent); the local one when
  // it holds what origin doesn't (Ducter's own merge into it, not pushed yet).
  const localBase = await sha(repo, `refs/heads/${base}`);
  const originBase = await sha(repo, `refs/remotes/origin/${base}`);
  let target: { ref: string; sha: string } | undefined;
  if (originBase && (!localBase || (await ancestor(repo, localBase, originBase)))) target = { ref: `origin/${base}`, sha: originBase };
  else if (localBase) target = { ref: base, sha: localBase };
  if (!target) return undefined;
  const tip = (await sha(repo, `refs/heads/${branch}`)) ?? (await sha(repo, `refs/remotes/origin/${branch}`));
  const merged = !!o.merged;
  if (!merged) {
    if (!tip || tip === target.sha) return undefined; // nothing of its own, or nothing new in the base
    if (!(await ancestor(repo, tip, target.sha))) return undefined; // its work isn't in the base yet
  }
  const at = target.sha.slice(0, 7);
  // Commits made on the branch after its PR (here, never pushed, not in the base): the copy is
  // kept, so the task builds on them and decides with the person, never past them.
  const pushedTip = await sha(repo, `refs/remotes/origin/${branch}`);
  const unpushed = merged && tip && pushedTip && tip !== pushedTip && !(await ancestor(repo, tip, pushedTip)) && !(await ancestor(repo, tip, target.sha));
  const kept = (why: NonNullable<FreshBase["kept"]>["why"]): FreshBase => ({ kept: { why, branch, base: target.ref, merged, ...(fetched ? {} : hasOrigin ? { unfetched: true } : {}) } });
  // A new name once the old branch was shared (its PR merged, or pushed): never more commits on a
  // branch whose PR is done. A branch nobody else saw is simply moved up (it is inside the base).
  const shared = merged || !!pushedTip;
  const wt = r.cwd;
  if (existsSync(wt)) {
    const status = await git(wt, ["status", "--porcelain"]);
    if (!status.ok) return undefined;
    if (status.out) return kept("uncommitted");
    const g = await copyGuards(wt, branch);
    if (g.busy) return kept("busy");
    if (g.otherBranch) return kept("other_branch");
    if (!(await git(wt, ["symbolic-ref", "--quiet", "HEAD"])).ok) return kept("other_branch"); // detached: the person's own doing
    if (g.hidden) return kept("uncommitted");
    if (unpushed) return kept("unpushed");
    if (!shared) {
      const ff = await git(wt, ["merge", "--ff-only", "-q", target.sha]);
      if (!ff.ok) return undefined;
      return { started: { branch, was: branch, base: target.ref, at, merged, ...(fetched || !hasOrigin ? {} : { unfetched: true }) } };
    }
    const name = await nextBranch(repo, branch);
    const sw = await git(wt, ["checkout", "-q", "--no-track", "-b", name, target.sha]);
    if (!sw.ok) throw new Error(`couldn't start ${name} from ${target.ref}: ${sw.err.split("\n")[0]}`);
    return { started: { branch: name, was: branch, base: target.ref, at, merged, ...(fetched || !hasOrigin ? {} : { unfetched: true }) } };
  }
  // The copy was tidied (or removed by hand): a new one where it was, from the base as it is now.
  mkdirSync(dirname(wt), { recursive: true });
  let name = shared ? await nextBranch(repo, branch) : branch;
  if (name === branch && (await sha(repo, `refs/heads/${branch}`))) {
    // Unshared and inside the base: moved up to it (refused while checked out elsewhere: a new name then).
    if (!(await git(repo, ["branch", "-f", branch, target.sha])).ok) name = await nextBranch(repo, branch);
  }
  const add = name === branch && (await sha(repo, `refs/heads/${branch}`)) ? ["worktree", "add", wt, branch] : ["worktree", "add", "--no-track", "-b", name, wt, target.sha];
  const res = await git(repo, add);
  if (!res.ok) throw new Error(`git worktree add failed: ${res.err}`);
  return { started: { branch: name, was: branch, base: target.ref, at, merged, ...(fetched || !hasOrigin ? {} : { unfetched: true }) } };
}

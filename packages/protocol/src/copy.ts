// D1127 (design/where.md §18.1): what a copy of a repository on this computer holds. Where new work
// starts in it, whether every file of that is on the disk, which of several copies to use, and the
// download of what one still lacks. Everything but `bringIn` only reads, and never touches the
// network: a partial copy (`--filter=blob:none`) would otherwise fetch files just to be looked at.
import { realGitSpawn, STALL_MS, stalled, type GitSpawn } from "./clone.ts";
import type { RepoHint } from "./repos.ts";
import { gitEnv } from "./tool-env.ts";
import { killTree } from "./which.ts";

/** All of a computer's copies are looked at within this (the home waits 8 s for the whole answer). */
export const LOOK_MS = 4_000;
/** A copy further behind the freshest one there is old code: a download is the lesser cost. */
export const BEHIND_MS = 14 * 24 * 3600_000;

/** One read in `repo`, offline; undefined when git refused or `until` passed. */
async function look(repo: string, args: string[], until?: number): Promise<string | undefined> {
  const left = until === undefined ? undefined : until - Date.now();
  if (left !== undefined && left <= 0) return undefined;
  const p = Bun.spawn(["git", "-C", repo, ...args], { env: { ...gitEnv(), GIT_OPTIONAL_LOCKS: "0", GIT_NO_LAZY_FETCH: "1", GIT_TERMINAL_PROMPT: "0" }, stdout: "pipe", stderr: "ignore", stdin: "ignore" });
  const timer = left === undefined ? undefined : setTimeout(() => killTree(p), left);
  try {
    const [out, code] = await Promise.all([new Response(p.stdout).text(), p.exited]);
    return code === 0 ? out.trim() : undefined;
  } finally {
    clearTimeout(timer);
  }
}

export interface StartPoint {
  /** As git and people name it: `main`, `origin/main`, or the base as it was said. */
  ref: string;
  sha: string;
  /** The base is no branch here or on origin (a commit, a tag, `origin/x`): used as said. */
  said?: true;
}

/**
 * Where work on `base` starts: the newer of the local branch and origin's, as this computer last saw
 * it. Origin's when the local one is behind it or absent; the local one when it holds commits
 * origin's lacks. A shallow copy's cut history can't say which holds which: the later commit there.
 */
export async function startPoint(repo: string, base?: string, until?: number): Promise<StartPoint | undefined> {
  if (base?.trimStart().startsWith("-")) return undefined;
  const sha = async (ref: string) => (await look(repo, ["rev-parse", "--verify", "--quiet", `${ref}^{commit}`], until)) || undefined;
  const [local, origin] = base ? await Promise.all([sha(`refs/heads/${base}`), sha(`refs/remotes/origin/${base}`)]) : [];
  if (!local && !origin) {
    const said = await sha(base ?? "HEAD");
    return said ? { ref: base ?? "HEAD", sha: said, said: true } : undefined;
  }
  const mine = { ref: base!, sha: local! };
  const theirs = { ref: `origin/${base}`, sha: origin! };
  if (!local) return theirs;
  if (!origin || local === origin) return mine;
  const meet = await look(repo, ["merge-base", local, origin], until);
  if (meet) return meet === local ? theirs : mine;
  if ((await look(repo, ["rev-parse", "--is-shallow-repository"], until)) !== "true") return mine;
  const [a, b] = await Promise.all([at(repo, local, until), at(repo, origin, until)]);
  return (b ?? 0) > (a ?? 0) ? theirs : mine;
}

/** When a commit was made (ms). */
async function at(repo: string, sha: string, until?: number): Promise<number | undefined> {
  const s = Number(await look(repo, ["log", "-1", "--no-show-signature", "--format=%ct", sha], until));
  return s ? s * 1000 : undefined;
}

/** The remote a partial copy gets its missing files from; undefined for a full copy. */
async function promisor(repo: string, until?: number): Promise<string | undefined> {
  const names = ((await look(repo, ["config", "--get-regexp", "^remote\\..*\\.promisor$", "true"], until)) ?? "").split("\n").map((l) => /^remote\.(.+)\.promisor /.exec(l)?.[1]).filter((n): n is string => !!n);
  return names.includes("origin") ? "origin" : names[0];
}

/** What a working copy of `sha` needs that isn't on the disk; undefined when it couldn't be told. */
async function lacks(repo: string, sha: string, until?: number): Promise<string[] | undefined> {
  // A sparse copy leaves files out on purpose: what it would really need isn't this list.
  if ((await look(repo, ["config", "--type=bool", "--get", "core.sparseCheckout"], until)) === "true") return undefined;
  const out = await look(repo, ["rev-list", "--objects", "--missing=print", "--no-walk", sha], until);
  return out?.split("\n").filter((l) => l.startsWith("?")).map((l) => l.slice(1));
}

/**
 * This computer's copies of one repository, best first (§18.1): complete ones not far behind, then
 * the later start point, then the order they came in (last touched first).
 */
export async function orderCopies(copies: RepoHint[], ms = LOOK_MS): Promise<RepoHint[]> {
  if (copies.length < 2) return copies;
  const until = Date.now() + ms;
  const seen = await Promise.all(
    copies.map(async (c) => {
      const start = await startPoint(c.path, c.defaultBranch, until).catch(() => undefined);
      if (!start) return { c, at: 0, whole: false };
      const [when, partial] = await Promise.all([at(c.path, start.sha, until), promisor(c.path, until)]);
      const missing = partial ? await lacks(c.path, start.sha, until) : Date.now() < until ? [] : undefined;
      return { c, at: when ?? 0, whole: missing?.length === 0 };
    }),
  );
  const newest = Math.max(...seen.map((s) => s.at));
  const complete = (s: (typeof seen)[number]) => Number(s.whole && s.at > 0 && newest - s.at <= BEHIND_MS);
  return seen.sort((a, b) => complete(b) - complete(a) || b.at - a.at).map((s) => s.c);
}

/**
 * The files a working copy of `sha` needs and a partial copy lacks, downloaded in one go (what git
 * does by itself while it writes the files, silently): so its progress is heard, a line that stalls is
 * stopped, and a line that breaks is known as that. Nothing to do in a full or complete copy.
 */
export async function bringIn(repo: string, sha: string, o: { onProgress?: () => void; spawn?: GitSpawn; stallMs?: number } = {}): Promise<{ ok: true } | { ok: false; err: string }> {
  const from = await promisor(repo);
  if (!from) return { ok: true };
  // A copy without its folders' lists either learns what else it lacks once those are here.
  for (let round = 0, before = Infinity; round < 4; round++) {
    const missing = await lacks(repo, sha);
    if (!missing?.length || missing.length === before) return { ok: true };
    before = missing.length;
    const r = await (o.spawn ?? realGitSpawn)(
      ["-C", repo, "-c", "fetch.negotiationAlgorithm=noop", "-c", "gc.auto=0", "-c", "maintenance.auto=false", "fetch", from, "--progress", "--no-tags", "--no-write-fetch-head", "--recurse-submodules=no", "--filter=blob:none", "--stdin"],
      { env: { ...gitEnv(), GIT_OPTIONAL_LOCKS: "0", GIT_TERMINAL_PROMPT: "0" }, stdin: `${missing.join("\n")}\n`, stallMs: o.stallMs ?? STALL_MS, ...(o.onProgress ? { onProgress: o.onProgress } : {}) },
    );
    if (r.timedOut) return { ok: false, err: stalled(o.stallMs ?? STALL_MS) };
    if (r.code !== 0) return { ok: false, err: r.err };
  }
  return { ok: true };
}

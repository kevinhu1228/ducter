// D1159: merging a pull request on the person's own tap, from the state it is in. One module for
// the home and a worker (runner/src/worker-host.ts): it reads the PR as GitHub has it now, decides
// the one next step from GitHub's own facts (never from Ducter's last look), and takes it.
//
// What it never does: bypass a review, a check or a rule (`--admin`), force anything, or merge a
// commit the person's tap didn't cover (`--match-head-commit`). GitHub's own auto-merge or merge
// queue does the waiting when the repository has one; else Ducter looks again (core/src/pr-merges.ts).
import { ghRunEnv, loginWhy, realGhRun, type GhRun } from "./git-login.ts";
import { MERGE_HOWS, refuse, type Refusal, type RefusalWay } from "./refusals.ts";

export type MergeHow = (typeof MERGE_HOWS)[number];

/** A PR as GitHub has it now, as far as a merge needs. */
export interface PrFacts {
  pr: string;
  id: string;
  url: string;
  state: "OPEN" | "MERGED" | "CLOSED";
  draft: boolean;
  head: string;
  base: string;
  mergeable: string;
  /** GitHub's mergeStateStatus: CLEAN, HAS_HOOKS, UNSTABLE, BEHIND, BLOCKED, DIRTY, DRAFT, UNKNOWN. */
  status: string;
  review?: string;
  canUpdate: boolean;
  canAuto: boolean;
  queue: boolean;
  queued: boolean;
  auto: boolean;
  /** The merge commit, once merged. */
  commit?: string;
  permission?: string;
  method: "merge" | "squash" | "rebase";
  checks: { total: number; done: number; failed: string[]; pending: boolean };
}

export interface PrMerged {
  ok: boolean;
  message: string;
  /** The merge commit GitHub has. */
  ref?: string;
  refusal?: Refusal;
  /** Not merged yet: the commit the tap covers and who waits for it. */
  waiting?: { head: string; via: "github" | "ducter" };
}

const QUERY = `query($owner:String!,$name:String!,$n:Int!){repository(owner:$owner,name:$name){mergeCommitAllowed squashMergeAllowed rebaseMergeAllowed autoMergeAllowed viewerDefaultMergeMethod viewerPermission pullRequest(number:$n){id url state isDraft headRefOid baseRefName mergeable mergeStateStatus reviewDecision viewerCanUpdateBranch viewerCanEnableAutoMerge isInMergeQueue isMergeQueueEnabled autoMergeRequest{enabledAt} mergeCommit{oid} commits(last:1){nodes{commit{statusCheckRollup{state contexts(first:100){totalCount nodes{__typename ... on CheckRun{name status conclusion startedAt checkSuite{workflowRun{workflow{name}}}} ... on StatusContext{context state createdAt}}}}}}}}}}`;
const REF = /^([\w.-]+)\/([\w.-]+)#(\d+)$/;
const FAILED = new Set(["FAILURE", "TIMED_OUT", "CANCELLED", "ACTION_REQUIRED", "STARTUP_FAILURE", "ERROR"]);
const MAY_MERGE = new Set(["WRITE", "MAINTAIN", "ADMIN"]);

interface Ctx { name?: string; status?: string; conclusion?: string | null; startedAt?: string; checkSuite?: { workflowRun?: { workflow?: { name?: string } } | null } | null; context?: string; state?: string; createdAt?: string }

/** The checks on the head, a check run again counted once, by its latest run. */
function checksOf(rollup: { state?: string; contexts?: { totalCount?: number; nodes?: Ctx[] } } | null | undefined): PrFacts["checks"] {
  const nodes = rollup?.contexts?.nodes ?? [];
  const last = new Map<string, { at: string; name: string; done: boolean; bad: boolean }>();
  for (const c of nodes) {
    const name = c.context ?? c.name ?? "";
    const at = c.startedAt ?? c.createdAt ?? "";
    const k = c.context ? `s:${name}` : `r:${c.checkSuite?.workflowRun?.workflow?.name ?? ""}/${name}`;
    const was = last.get(k);
    if (was && was.at > at) continue;
    last.set(k, c.context ? { at, name, done: c.state !== "PENDING" && c.state !== "EXPECTED", bad: FAILED.has(c.state ?? "") } : { at, name, done: c.status === "COMPLETED", bad: FAILED.has(c.conclusion ?? "") });
  }
  const all = [...last.values()];
  const more = Math.max(0, (rollup?.contexts?.totalCount ?? 0) - nodes.length); // past the first hundred: only the rollup's own word
  const pending = all.some((c) => !c.done) || rollup?.state === "PENDING" || rollup?.state === "EXPECTED";
  const failed = all.filter((c) => c.bad).map((c) => c.name);
  if (!failed.length && more && (rollup?.state === "FAILURE" || rollup?.state === "ERROR")) failed.push("GitHub");
  return { total: all.length + more, done: all.filter((c) => c.done).length + more, failed, pending };
}

export interface GhHere {
  run?: GhRun;
  env?: Record<string, string>;
  /** Between two reads of GitHub (tests: none). */
  sleep?: (ms: number) => Promise<void>;
}

type Out = Awaited<ReturnType<GhRun>>;
const line = (r: Pick<Out, "out" | "err">) => (r.err || r.out).split("\n").map((l) => l.trim()).find(Boolean)?.slice(0, 200) ?? "";

/** What gh's own failure means before anything about the PR: no gh, no sign-in, no network. */
function ghRefusal(r: Pick<Out, "code" | "out" | "err" | "missing" | "timedOut">): ReturnType<typeof refuse> | undefined {
  const text = `${r.err}\n${r.out}`;
  if (r.missing) return refuse("gh_missing_here", undefined, [{ do: "sign_in" }]);
  if (/gh auth login|not logged in|authentication required|bad credentials|HTTP 401/i.test(text)) return refuse("gh_signed_out_here", undefined, [{ do: "sign_in" }]);
  if (r.timedOut || loginWhy(text) === "network") return refuse("github_unreachable");
  return undefined;
}

function calls(gh: GhHere) {
  const run = gh.run ?? realGhRun;
  return (args: string[]) => run(args, { env: gh.env ?? ghRunEnv(undefined, true), timeoutMs: 60_000 });
}

export async function readPr(pr: string, gh: GhHere = {}): Promise<{ ok: true; facts: PrFacts } | ReturnType<typeof refuse>> {
  const m = REF.exec(pr);
  if (!m) return refuse("pr_none");
  const again: RefusalWay[] = [{ do: "act", action: "merge_pr" }];
  const r = await calls(gh)(["api", "graphql", "-f", `query=${QUERY}`, "-f", `owner=${m[1]}`, "-f", `name=${m[2]}`, "-F", `n=${m[3]}`]);
  if (r.code !== 0) {
    const no = ghRefusal(r);
    return no ? { ...no, refusal: { ...no.refusal, ways: [...(no.refusal.ways ?? []), ...again] } } : refuse("pr_unread", { pr, said: line(r) }, [...again, { do: "open", url: urlOf(m) }]);
  }
  try {
    const repo = JSON.parse(r.out).data.repository;
    const p = repo.pullRequest;
    const allowed = { merge: repo.mergeCommitAllowed, squash: repo.squashMergeAllowed, rebase: repo.rebaseMergeAllowed } as Record<PrFacts["method"], boolean>;
    const usual = String(repo.viewerDefaultMergeMethod ?? "").toLowerCase() as PrFacts["method"];
    return {
      ok: true,
      facts: {
        pr, id: p.id, url: p.url, state: p.state, draft: p.isDraft === true, head: p.headRefOid, base: p.baseRefName, mergeable: p.mergeable, status: p.mergeStateStatus,
        ...(p.reviewDecision ? { review: p.reviewDecision } : {}),
        canUpdate: p.viewerCanUpdateBranch === true, canAuto: repo.autoMergeAllowed === true && p.viewerCanEnableAutoMerge === true,
        queue: p.isMergeQueueEnabled === true, queued: p.isInMergeQueue === true, auto: !!p.autoMergeRequest,
        ...(p.mergeCommit?.oid ? { commit: p.mergeCommit.oid } : {}),
        ...(repo.viewerPermission ? { permission: repo.viewerPermission } : {}),
        method: allowed[usual] ? usual : ((["squash", "merge", "rebase"] as const).find((x) => allowed[x]) ?? "merge"),
        checks: checksOf(p.commits?.nodes?.[0]?.commit?.statusCheckRollup),
      },
    };
  } catch {
    return refuse("pr_unread", { pr, said: "an answer Ducter can't read" }, again);
  }
}

const urlOf = (m: RegExpExecArray) => `https://github.com/${m[1]}/${m[2]}/pull/${m[3]}`;

/** `no`: it can't merge until someone does something; `wait`: it can by itself, later. */
export type MergeStep = { do: "merged" } | { do: "merge" } | { do: "update" } | { do: "look" } | { do: "wait" | "no"; no: ReturnType<typeof refuse> };

/** The one next step for this PR, from GitHub's facts. Pure. */
export function mergeStep(f: PrFacts): MergeStep {
  const open: RefusalWay = { do: "open", url: f.url };
  const later: RefusalWay = { do: "act", action: "merge_pr", how: "when_ready" };
  const repo = f.pr.split("#")[0]!;
  const no = (...a: Parameters<typeof refuse>): MergeStep => ({ do: "no", no: refuse(...a) });
  const wait = (...a: Parameters<typeof refuse>): MergeStep => ({ do: "wait", no: refuse(...a) });
  if (f.state === "MERGED") return { do: "merged" };
  if (f.state === "CLOSED") return no("pr_closed", { pr: f.pr }, [open]);
  if (f.permission && !MAY_MERGE.has(f.permission)) return no("pr_denied", { repo }, [open]);
  if (f.mergeable === "CONFLICTING" || f.status === "DIRTY") return no("pr_conflict", { pr: f.pr, base: f.base }, [{ do: "ask" }, open]);
  if (f.draft) return no("pr_draft", { pr: f.pr }, [{ do: "act", action: "merge_pr", how: "ready" }, open]);
  if (f.review === "CHANGES_REQUESTED") return no("pr_changes", { pr: f.pr }, [{ do: "ask" }, open]);
  if (f.checks.failed.length) return no("pr_failing", { pr: f.pr, checks: f.checks.failed }, [{ do: "ask" }, open]);
  // A merge queue brings the branch up to date itself.
  if (f.status === "BEHIND" && !f.queue) return f.canUpdate ? { do: "update" } : no("pr_blocked", { pr: f.pr, repo }, [open]);
  if (f.checks.pending) return wait("pr_checks", { pr: f.pr, done: f.checks.done, total: f.checks.total }, [later, open]);
  if (f.review === "REVIEW_REQUIRED") return wait("pr_review", { pr: f.pr }, [later, open]);
  if (f.queue) return { do: "merge" };
  if (f.status === "BLOCKED") return wait("pr_blocked", { pr: f.pr, repo }, [later, open]);
  if (f.mergeable === "UNKNOWN" || f.status === "UNKNOWN") return { do: "look" };
  return { do: "merge" };
}

/** GitHub works mergeability out after it is asked: a few looks before saying it hasn't. */
const LOOKS = 4;
const LOOK_MS = 1500;

/** `head`: the commit an earlier tap covers (a wait's own look); absent for a tap, which covers the head it finds. */
export async function mergePr(a: { pr: string; how?: MergeHow; head?: string }, gh: GhHere = {}): Promise<PrMerged> {
  const m = REF.exec(a.pr);
  if (!m) return refuse("pr_none");
  const go = calls(gh);
  const sleep = gh.sleep ?? ((ms: number) => Bun.sleep(ms));
  const at = ["-R", `${m[1]}/${m[2]}`];
  const again: RefusalWay = { do: "act", action: "merge_pr" };
  const open: RefusalWay = { do: "open", url: urlOf(m) };
  const failed = (r: Out): PrMerged => ghRefusal(r) ?? refuse("pr_failed", { pr: a.pr, said: line(r) || `gh exited ${r.code}` }, [again, open]);
  const merged = (f: PrFacts): PrMerged => (f.commit ? { ok: true, message: `Merged ${a.pr} into ${f.base}.`, ref: f.commit } : refuse("pr_unsure", { pr: a.pr }, [again, open]));

  let read = await readPr(a.pr, gh);
  if (!read.ok) return read;
  let f = read.facts;

  if (a.how === "stop") {
    if (f.state === "MERGED") return merged(f);
    const off = f.queued ? await go(["api", "graphql", "-f", "query=mutation($id:ID!){dequeuePullRequest(input:{id:$id}){clientMutationId}}", "-f", `id=${f.id}`]) : f.auto ? await go(["pr", "merge", m[3]!, ...at, "--disable-auto"]) : undefined;
    if (off && off.code !== 0) return failed(off);
    return { ok: true, message: `Ducter no longer waits to merge ${a.pr}.` };
  }
  if (a.head && f.state === "OPEN" && f.head !== a.head) return refuse("pr_moved", { pr: a.pr }, [again, open]);
  if (a.how === "ready" && f.state === "OPEN" && f.draft) {
    const r = await go(["pr", "ready", m[3]!, ...at]);
    if (r.code !== 0) return failed(r);
    read = await readPr(a.pr, gh);
    if (!read.ok) return read;
    // Never past a commit pushed in between.
    if (read.facts.head !== f.head) return refuse("pr_moved", { pr: a.pr }, [again, open]);
    f = read.facts;
  }

  const look = async (): Promise<ReturnType<typeof refuse> | undefined> => {
    const r = await readPr(a.pr, gh);
    if (!r.ok) return r;
    f = r.facts;
    return undefined;
  };
  let step = mergeStep(f);
  for (let i = 1; step.do === "look" && i < LOOKS; i++) {
    await sleep(LOOK_MS);
    const was = f.head;
    const no = await look();
    if (no) return no;
    if (f.head !== was) return refuse("pr_moved", { pr: a.pr }, [again, open]);
    step = mergeStep(f);
  }
  if (step.do === "look") return refuse("pr_unsure", { pr: a.pr }, [again, open]);
  if (step.do === "merged") return merged(f);
  if (step.do === "no") return step.no;

  let updated = false;
  if (step.do === "update") {
    // The base merged into the branch by GitHub, never a rebase or a force.
    const was = f.head;
    const r = await go(["pr", "update-branch", m[3]!, ...at]);
    if (r.code !== 0) return failed(r);
    for (let i = 0; i < LOOKS && f.head === was; i++) {
      if (i) await sleep(LOOK_MS);
      const no = await look();
      if (no) return no;
    }
    // The tap covers the new head only when it is the old one with the base merged in.
    const parents = f.head === was ? undefined : await go(["api", `repos/${m[1]}/${m[2]}/commits/${f.head}`, "--jq", "[.parents[].sha] | join(\" \")"]);
    const [first, second, third] = (parents?.out ?? "").trim().split(/\s+/);
    if (first !== was || !second || third) return refuse("pr_moved", { pr: a.pr }, [again, open]);
    updated = true;
    step = mergeStep(f);
    if (step.do === "no") return step.no;
    // Its checks start again on the new commit; GitHub may not list them yet, so it is never merged in the same breath.
    if (a.how !== "when_ready") return refuse("pr_updated", { pr: a.pr, base: f.base }, [{ do: "act", action: "merge_pr", how: "when_ready" }, open]);
  }

  const head = f.head;
  const method = f.queue ? [] : [`--${f.method}`];
  if (step.do === "merge" && !updated) {
    const r = await go(["pr", "merge", m[3]!, ...at, ...method, "--match-head-commit", head]);
    if (r.code !== 0) return /head branch was modified|head sha|expected head/i.test(`${r.err}\n${r.out}`) ? refuse("pr_moved", { pr: a.pr }, [again, open]) : failed(r);
    // Merged only when GitHub says so; a queue takes it from here.
    for (let i = 0; i < LOOKS; i++) {
      if (i) await sleep(LOOK_MS);
      const no = await look();
      if (no) continue;
      if (f.state === "MERGED" && f.commit) return merged(f);
      if (f.queued || f.auto) return { ok: true, message: `${a.pr} is in line to merge into ${f.base}.`, waiting: { head, via: "github" } };
    }
    return refuse("pr_unsure", { pr: a.pr }, [again, open]);
  }
  if (a.how !== "when_ready") return step.do === "wait" ? step.no : refuse("pr_unsure", { pr: a.pr }, [again, open]);
  const says = `${a.pr} merges into ${f.base} when it can.`;
  if (f.auto || f.queued) return { ok: true, message: says, waiting: { head, via: "github" } };
  if (f.queue || f.canAuto) {
    const r = await go(["pr", "merge", m[3]!, ...at, "--auto", ...method, "--match-head-commit", head]);
    // Asked back: an auto-merge counts only when GitHub shows it.
    if (r.code === 0 && !(await look())) {
      if (f.state === "MERGED" && f.commit) return merged(f);
      if (f.auto || f.queued) return { ok: true, message: says, waiting: { head, via: "github" } };
    }
  }
  return { ok: true, message: says, waiting: { head, via: "ducter" } };
}

// D1159: 合并 / Merge on a task's open pull request, and the merges that wait until they can.
//
// The person's tap is the only thing that starts one, and it covers the commit and base they saw. The
// step itself is protocol/src/pr-merge.ts, run with the home's gh, else with the gh of the computer
// the task works on. Ducter does the waiting itself, looking again every minute while it runs (off, it
// doesn't look; the wait goes on when it is back), and never turns on GitHub's auto-merge. A new
// commit, another base, a failed check, a conflict or a request for changes ends the wait and says so.
// 不等了 / Stop waiting is this home's own word: written down before anything is asked of GitHub, and
// read again right before a merge. A wait lives in the Log (`pr_merge`), so a restart keeps it.
import type { Bodies, LogEvent } from "@ducter/protocol";
import type { LogStore, WorkerLink } from "@ducter/protocol/src/internal.ts";
import { dequeuePr, mergePr, type GhHere, type MergeAsk, type PrMerged } from "@ducter/protocol/src/pr-merge.ts";
import { prOf } from "@ducter/protocol/src/pr-state.ts";
import { MERGE_HOWS, refuse, saidThere, type Refusal } from "@ducter/protocol/src/refusals.ts";
import type { Clock } from "./clock.ts";
import type { CoreRegistry } from "./registry.ts";

export const MERGE_LOOK_MS = 60_000;
/** A wait nobody ended is given up after this long, and says so. */
export const MERGE_WAIT_DAYS = 7;
/** Looks in a row that couldn't read GitHub before the wait says it can't. */
const BLIND_MAX = 30;
/** Nothing about the PR: the next look may be able to. */
const PASSING = new Set(["github_unreachable", "pr_unread", "pr_unsure", "pr_unread_after", "pr_lost", "gh_missing", "gh_missing_here", "gh_signed_out", "gh_signed_out_here", "device_away"]);
/** The merge may have gone through: found merged later, it was this one. */
const MAYBE = new Set(["pr_unread_after", "pr_lost"]);

type Body = Bodies["pr_merge"];
interface Wait { taskId: string; pr: string; since: string; head: string; base: string; queued?: true; blind: number; asked?: boolean }

export interface PrMerges {
  act(taskId: string, a: { pr?: string; how?: string; head?: string; base?: string }): Promise<PrMerged>;
  /** One look at every waiting merge now (tests; the timer otherwise). */
  look(): Promise<void>;
  stop(): void;
}

export function createPrMerges(o: { log: LogStore; tasks: CoreRegistry; clock: Clock; gh?: GhHere; link?: (device: string) => WorkerLink | undefined; onMerged?: () => void }): PrMerges {
  const { log, tasks, clock } = o;
  const waits = new Map<string, Wait>(); // pr -> its wait
  /** Stopped while in GitHub's merge queue and not known to be out of it: pr -> its last word. */
  const leaving = new Map<string, Body>();
  /** One thing at a time per PR: a tap during a look goes after it. */
  const turns = new Map<string, Promise<unknown>>();
  /** How many times Stop waiting was tapped on a PR: a tap from before it merges nothing. */
  const stops = new Map<string, number>();
  const iso = () => new Date(clock.now()).toISOString();
  let stopped = false;
  let timer: unknown;

  const take = (b: Body) => {
    if (b.state === "waiting" && b.head && b.base) waits.set(b.pr, { taskId: b.taskId, pr: b.pr, since: b.since ?? b.at, head: b.head, base: b.base, ...(b.queued ? { queued: true as const } : {}), blind: 0 });
    else waits.delete(b.pr);
    if (b.state === "stopped" && b.queued) leaving.set(b.pr, b);
    else leaving.delete(b.pr);
  };
  for (const e of log.read({ fromSeq: 0, limit: Number.MAX_SAFE_INTEGER, kinds: ["pr_merge"] }) as LogEvent<"pr_merge">[]) take(e.body);

  const note = (b: Omit<Body, "at">) => {
    const body: Body = { ...b, at: iso() };
    log.append({ stream: `task:${b.taskId}`, origin: "user", kind: "pr_merge", body });
    take(body);
    arm();
  };
  /** The partner and every client know what became of the tap, as they do of a local merge. */
  const merged = (taskId: string, pr: string, r: PrMerged) => {
    note({ taskId, pr, state: "merged", ref: r.ref! });
    // Merged by somebody else, or at another commit: never told as the person's own merge.
    if (!r.elsewhere) log.append({ stream: "channel", origin: "user", kind: "job_status", body: { jobId: `act_${taskId}_merge`, taskId, state: "done", text: `the user merged this task's PR ${pr} on GitHub (${r.ref!.slice(0, 7)})`, act: "merge", ref: r.ref! } });
    o.onMerged?.();
  };
  /** The task's own computer, when it is another one. */
  const linkOf = (taskId: string): { id: string; link?: WorkerLink } | undefined => {
    const id = tasks.get(taskId)?.place.device;
    return id && id !== "local" ? { id, link: o.link?.(id) } : undefined;
  };

  /** The home's gh first; where it has none or no sign-in, the gh of the computer the task works on. */
  async function run(taskId: string, a: MergeAsk, still: () => boolean): Promise<PrMerged> {
    const here = await mergePr(a, o.gh, still);
    const there = linkOf(taskId);
    if (here.ok || !/^gh_(missing|signed_out)_here$/.test(here.refusal?.code ?? "") || !there?.link?.online()) return here;
    const { id, link } = there;
    if (!still()) return { ok: true, stopped: true, message: "" };
    const r = await link.call<PrMerged>("prMerge", a, 5 * 60_000).catch((err: Error & { offline?: boolean; interrupted?: boolean }) => {
      console.warn(`[merge] ${link.name}: ${err.message}`);
      // An older worker did nothing: what the home could say stands. One lost in the middle may have merged it.
      if (/^unknown op /.test(err.message)) return here;
      return err.offline && !err.interrupted ? refuse("device_away", { device: link.name }) : refuse("pr_lost", { pr: a.pr, device: link.name }, [{ do: "open", url: `https://github.com/${a.pr.replace("#", "/pull/")}` }]);
    });
    return r !== here && r.refusal ? { ...r, refusal: saidThere(r.refusal, { id, name: link.name }) } : r;
  }

  /** After a stop: out of GitHub's merge queue too. The stop itself is written down already. */
  async function takeOut(pr: string) {
    const b = leaving.get(pr);
    if (!b) return;
    let r = await dequeuePr(pr, o.gh);
    const link = r?.refusal ? linkOf(b.taskId)?.link : undefined;
    if (link?.online()) r = (await link.call<PrMerged | null>("prMergeStop", { pr, queued: true }, 60_000).catch(() => r)) ?? undefined;
    if (stopped || leaving.get(pr) !== b) return;
    if (r?.ref) return merged(b.taskId, pr, r);
    const { at: _, queued: __, ...was } = b;
    note({ ...was, ...(r?.refusal ? { refusal: r.refusal } : {}) });
  }
  const leave = (pr: string) => void takeOut(pr).catch((err) => console.warn(`[merge] ${pr}: ${(err as Error).message}`));

  /** The end of a wait, or of a tap Stop waiting came after: written down first. */
  const end = (w: Pick<Wait, "taskId" | "pr" | "head" | "base" | "queued">, refusal?: Refusal) => {
    // Where it stood when it stopped: the commit its words are about, when they name one.
    const at = refusal?.ways?.find((x) => x.head);
    note({ taskId: w.taskId, pr: w.pr, state: "stopped", head: at?.head ?? w.head, base: at?.base ?? w.base, ...(refusal ? { refusal } : {}), ...(w.queued ? { queued: true as const } : {}) });
    if (w.queued) leave(w.pr);
  };

  /** `fn` alone on this PR, after whatever is under way on it. */
  async function alone<T>(pr: string, fn: () => Promise<T>): Promise<T> {
    const before = turns.get(pr);
    const mine = (async () => {
      await before?.catch(() => {});
      return fn();
    })();
    turns.set(pr, mine);
    try {
      return await mine;
    } finally {
      if (turns.get(pr) === mine) turns.delete(pr);
    }
  }

  function stopWaiting(taskId: string, asked?: string): PrMerged {
    const card = tasks.get(taskId);
    const pr = asked ?? [...waits.values()].find((w) => w.taskId === taskId)?.pr ?? prOf(card?.prs)?.pr;
    const w = pr ? waits.get(pr) : undefined;
    if (!pr || (w ? w.taskId !== taskId : !card?.prs?.some((p) => p.pr === pr))) return refuse("pr_none");
    stops.set(pr, (stops.get(pr) ?? 0) + 1);
    if (w) end(w);
    // A merge under way on the task's computer looks at its own word before it merges.
    const link = linkOf(taskId)?.link;
    if (link?.online()) void link.call("prMergeStop", { pr }, 60_000).catch(() => {});
    return { ok: true, message: `Ducter no longer waits to merge ${pr}.` };
  }

  async function act(taskId: string, a: { pr?: string; how?: string; head?: string; base?: string }): Promise<PrMerged> {
    const how = MERGE_HOWS.find((h) => h === a.how);
    if (how === "stop") return stopWaiting(taskId, a.pr);
    const theirs = (tasks.get(taskId)?.prs ?? []).filter((p) => p.state === "open" && !p.letGo);
    // Only a PR of this task's own, whatever a client names.
    const pr = (a.pr ? theirs.find((p) => p.pr === a.pr) : prOf(theirs))?.pr;
    if (!pr) return refuse("pr_none");
    const n = stops.get(pr) ?? 0;
    const still = () => !stopped && (stops.get(pr) ?? 0) === n;
    return alone(pr, async () => {
      // Why the last one stopped is over: this tap says its own.
      if (tasks.get(taskId)?.prs?.find((p) => p.pr === pr)?.merge?.state === "stopped") note({ taskId, pr, state: "stopped" });
      if (!still()) return { ok: true, stopped: true, message: `Ducter no longer waits to merge ${pr}.` };
      const r = await run(taskId, { pr, ...(how ? { how } : {}), ...(a.head && a.base ? { head: a.head, base: a.base } : {}) }, still);
      if (r.ok && r.ref) merged(taskId, pr, r);
      else if (r.ok && r.waiting && still()) note({ taskId, pr, state: "waiting", since: iso(), ...r.waiting });
      else if (r.ok && r.waiting) {
        // Stopped while GitHub was putting it in the queue: taken out again.
        if (r.waiting.queued) end({ taskId, pr, ...r.waiting });
        return { ok: true, stopped: true, message: `Ducter no longer waits to merge ${pr}.` };
      }
      return r;
    });
  }

  async function lookAt(w: Wait) {
    const there = () => waits.get(w.pr) === w;
    // Put down, or the PR let go: nobody waits for its merge any more.
    const over = () => {
      const card = tasks.get(w.taskId);
      return !card || card.attention === "dropped" || !!card.prs?.find((p) => p.pr === w.pr)?.letGo;
    };
    if (over()) return end(w);
    if (clock.now() - Date.parse(w.since) > MERGE_WAIT_DAYS * 86_400_000) return end(w, refuse("pr_waited", { pr: w.pr, days: MERGE_WAIT_DAYS }, [{ do: "act", action: "merge_pr", how: "when_ready", head: w.head, base: w.base }]).refusal);
    const r = await run(w.taskId, { pr: w.pr, how: "when_ready", head: w.head, base: w.base, ...(w.queued ? { queued: true } : {}), ...(w.asked ? { asked: true } : {}) }, () => !stopped && there() && !over());
    if (stopped) return;
    if (r.ok && r.ref) return merged(w.taskId, w.pr, r);
    if (!there()) {
      // Stopped while GitHub was putting it in the queue: taken out again.
      if (r.waiting?.queued && !waits.has(w.pr) && !w.queued) end({ ...w, queued: true });
      return;
    }
    if (r.ok && r.waiting) {
      w.blind = 0;
      w.asked = false;
      if (r.waiting.head !== w.head || !!r.waiting.queued !== !!w.queued) note({ taskId: w.taskId, pr: w.pr, state: "waiting", since: w.since, ...r.waiting });
      return;
    }
    if (r.stopped) return end(w);
    if (MAYBE.has(r.refusal?.code ?? "")) w.asked = true;
    if (PASSING.has(r.refusal?.code ?? "") && ++w.blind < BLIND_MAX) return;
    return end(w, r.refusal);
  }

  async function look() {
    for (const w of [...waits.values()]) {
      if (stopped) return;
      if (turns.has(w.pr) || waits.get(w.pr) !== w) continue;
      await alone(w.pr, () => lookAt(w)).catch((err) => console.warn(`[merge] ${w.pr}: ${(err as Error).message}`));
    }
  }
  function arm() {
    if (stopped || timer !== undefined || !waits.size) return;
    timer = clock.setTimeout(() => {
      void look().finally(() => ((timer = undefined), arm()));
    }, MERGE_LOOK_MS);
  }
  arm();
  // Ducter stopped before GitHub's queue let go of these.
  for (const pr of leaving.keys()) leave(pr);
  return {
    act,
    look,
    stop() {
      stopped = true;
      if (timer !== undefined) clock.clearTimeout(timer);
    },
  };
}

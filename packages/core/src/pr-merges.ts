// D1159: 合并 / Merge on a task's open pull request, and the merges that wait until they can.
//
// The person's tap is the only thing that starts one. The step itself is protocol/src/pr-merge.ts,
// run with the home's gh, else with the gh of the computer the task works on. Where the repository
// has auto-merge or a merge queue GitHub waits; else Ducter looks again every minute and merges the
// commit the tap covered. Either way a new commit, a failed check, a conflict or a request for
// changes ends the wait and says so. A wait lives in the Log (`pr_merge`), so a restart keeps it.
import type { Bodies, LogEvent } from "@ducter/protocol";
import type { LogStore, WorkerLink } from "@ducter/protocol/src/internal.ts";
import { mergePr, type GhHere, type MergeHow, type PrMerged } from "@ducter/protocol/src/pr-merge.ts";
import { prOf } from "@ducter/protocol/src/pr-state.ts";
import { MERGE_HOWS, refuse, saidThere } from "@ducter/protocol/src/refusals.ts";
import type { Clock } from "./clock.ts";
import type { CoreRegistry } from "./registry.ts";

export const MERGE_LOOK_MS = 60_000;
/** A wait nobody ended is given up after this long, and says so. */
export const MERGE_WAIT_DAYS = 7;
/** Looks in a row that couldn't read GitHub before the wait says it can't. */
const BLIND_MAX = 30;
/** Nothing about the PR: the next look may be able to. */
const PASSING = new Set(["github_unreachable", "pr_unread", "pr_unsure", "gh_missing", "gh_missing_here", "gh_signed_out", "gh_signed_out_here", "device_away"]);

type Body = Bodies["pr_merge"];
interface Wait { taskId: string; pr: string; since: string; head: string; via: "github" | "ducter"; blind: number }

export interface PrMerges {
  act(taskId: string, a: { pr?: string; how?: string }): Promise<PrMerged>;
  /** One look at every waiting merge now (tests; the timer otherwise). */
  look(): Promise<void>;
  stop(): void;
}

export function createPrMerges(o: { log: LogStore; tasks: CoreRegistry; clock: Clock; gh?: GhHere; link?: (device: string) => WorkerLink | undefined; onMerged?: () => void }): PrMerges {
  const { log, tasks, clock } = o;
  const waits = new Map<string, Wait>(); // pr -> its wait
  const busy = new Set<string>();
  const iso = () => new Date(clock.now()).toISOString();
  let stopped = false;
  let timer: unknown;

  const take = (b: Body) => {
    if (b.state === "waiting" && b.head) waits.set(b.pr, { taskId: b.taskId, pr: b.pr, since: b.since ?? b.at, head: b.head, via: b.via ?? "ducter", blind: waits.get(b.pr)?.blind ?? 0 });
    else waits.delete(b.pr);
  };
  for (const e of log.read({ fromSeq: 0, limit: Number.MAX_SAFE_INTEGER, kinds: ["pr_merge"] }) as LogEvent<"pr_merge">[]) take(e.body);

  const note = (b: Omit<Body, "at">) => {
    const body: Body = { ...b, at: iso() };
    log.append({ stream: `task:${b.taskId}`, origin: "user", kind: "pr_merge", body });
    take(body);
    arm();
  };
  /** The partner and every client know what became of the tap, as they do of a local merge. */
  const merged = (taskId: string, pr: string, ref: string) => {
    note({ taskId, pr, state: "merged", ref });
    log.append({ stream: "channel", origin: "user", kind: "job_status", body: { jobId: `act_${taskId}_merge`, taskId, state: "done", text: `the user merged this task's PR ${pr} on GitHub (${ref.slice(0, 7)})`, act: "merge", ref } });
    o.onMerged?.();
  };

  /** The home's gh first; where it has none or no sign-in, the gh of the computer the task works on. */
  async function run(taskId: string, a: { pr: string; how?: MergeHow; head?: string }): Promise<PrMerged> {
    const here = await mergePr(a, o.gh);
    const device = tasks.get(taskId)?.place.device;
    if (here.ok || !/^gh_(missing|signed_out)_here$/.test(here.refusal?.code ?? "") || !device || device === "local") return here;
    const link = o.link?.(device);
    if (!link?.online()) return here;
    const there = await link.call<PrMerged>("prMerge", a, 5 * 60_000).catch((err: Error & { offline?: boolean; interrupted?: boolean }) => {
      console.warn(`[merge] ${link.name}: ${err.message}`);
      // An older worker did nothing: what the home could say stands. One lost in the middle may have merged it.
      if (/^unknown op /.test(err.message)) return here;
      return err.offline && !err.interrupted ? refuse("device_away", { device: link.name }) : refuse("pr_unsure", { pr: a.pr }, [{ do: "act", action: "merge_pr" }]);
    });
    return there !== here && there.refusal ? { ...there, refusal: saidThere(there.refusal, { id: device, name: link.name }) } : there;
  }

  async function act(taskId: string, a: { pr?: string; how?: string }): Promise<PrMerged> {
    const card = tasks.get(taskId);
    const theirs = (card?.prs ?? []).filter((p) => p.state === "open" && !p.letGo);
    // Only a PR of this task's own, whatever a client names.
    const pr = (a.pr ? theirs.find((p) => p.pr === a.pr) : prOf(theirs))?.pr;
    if (!pr) return refuse("pr_none");
    const how = MERGE_HOWS.find((h) => h === a.how);
    if (busy.has(pr)) return refuse("pr_unsure", { pr });
    busy.add(pr);
    try {
      const wait = waits.get(pr);
      const r = await run(taskId, { pr, ...(how ? { how } : {}) });
      if (r.ok && r.ref) merged(taskId, pr, r.ref);
      else if (r.ok && r.waiting) note({ taskId, pr, state: "waiting", since: wait?.since ?? iso(), ...r.waiting });
      else if (r.ok && how === "stop") note({ taskId, pr, state: "stopped" });
      return r;
    } finally {
      busy.delete(pr);
    }
  }

  async function lookAt(w: Wait) {
    const card = tasks.get(w.taskId);
    const mine = card?.prs?.find((p) => p.pr === w.pr);
    // Put down, or the PR let go: nobody waits for its merge any more.
    const over = !card || card.attention === "dropped" || !!mine?.letGo;
    const long = clock.now() - Date.parse(w.since) > MERGE_WAIT_DAYS * 86_400_000;
    const end = async (refusal?: Body["refusal"]) => {
      // GitHub would still merge it, and with commits the tap never covered: taken back there first.
      if (w.via === "github") {
        const off = await run(w.taskId, { pr: w.pr, how: "stop" });
        if (off.ref) return merged(w.taskId, w.pr, off.ref);
        if (!off.ok) return; // still on there: looked at again
      }
      note({ taskId: w.taskId, pr: w.pr, state: "stopped", ...(refusal ? { refusal } : {}) });
    };
    if (over) return end();
    if (long) return end(refuse("pr_waited", { pr: w.pr, days: MERGE_WAIT_DAYS }, [{ do: "act", action: "merge_pr" }]).refusal);
    const r = await run(w.taskId, { pr: w.pr, how: "when_ready", head: w.head });
    if (stopped) return;
    if (r.ok && r.ref) return merged(w.taskId, w.pr, r.ref);
    if (r.ok && r.waiting) {
      w.blind = 0;
      if (r.waiting.head !== w.head || r.waiting.via !== w.via) note({ taskId: w.taskId, pr: w.pr, state: "waiting", since: w.since, ...r.waiting });
      return;
    }
    if (PASSING.has(r.refusal?.code ?? "") && ++w.blind < BLIND_MAX) return;
    return end(r.refusal);
  }

  async function look() {
    for (const w of [...waits.values()]) {
      if (stopped) return;
      if (busy.has(w.pr) || waits.get(w.pr) !== w) continue;
      busy.add(w.pr);
      try {
        await lookAt(w);
      } catch (err) {
        console.warn(`[merge] ${w.pr}: ${(err as Error).message}`);
      } finally {
        busy.delete(w.pr);
      }
    }
  }
  function arm() {
    if (stopped || timer !== undefined || !waits.size) return;
    timer = clock.setTimeout(() => {
      void look().finally(() => ((timer = undefined), arm()));
    }, MERGE_LOOK_MS);
  }
  arm();
  return {
    act,
    look,
    stop() {
      stopped = true;
      if (timer !== undefined) clock.clearTimeout(timer);
    },
  };
}

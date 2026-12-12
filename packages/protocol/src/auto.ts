// D831 (design/auto.md): the contract between the home and `ducter auto …`.
// Types only. Changed by brief e (D831 (11)–(13)): the branch and status carry no runtime's
// name, a plan row names the keeper's runtime, and `whoami` answers the exact `runs-on` value.
// The home computes every plan, pull and export; the CLI reads the checkout, sends the texts, and
// shows the answer.
import type { KeepSpecField } from "./keep-spec.ts";

/** Where a repository keeps its Autos, looked for in this order (the first that exists wins). */
export const AUTO_DIRS = ["auto/", ".ducter/auto/", ".ducter/keeps/"] as const;
/** The branch Ducter's own pull request for one Auto comes from. */
export const autoBranch = (stem: string) => `auto/${stem}`;
/** The commit status context for one Auto's file. */
export const autoContext = (stem: string) => `auto/${stem}`;
/** A file's stem: its name without the folder and `.md`. */
export const autoStem = (path: string) => {
  const parts = path.split("/");
  // D864's retired folder form: its AUTO.md is named by its folder (auto/expense-check/AUTO.md → expense-check).
  if (parts.length > 1 && parts.at(-1) === "AUTO.md") return parts.at(-2)!;
  return (parts.pop() ?? path).replace(/\.md$/i, "");
};
/** Exit codes of every `ducter auto` verb. */
export const AUTO_EXIT = { done: 0, couldNot: 1, usage: 2, waits: 3, unreadable: 4 } as const;

/** What the keeper's Ducter runs that the file doesn't say yet (on the binding, in the Log). */
export interface AutoPending {
  /** The fields changed in Ducter and not merged (`said` counts). */
  fields: KeepSpecField[];
  /** The pull request carrying them, once opened. */
  pr?: number;
  /** Ducter's own branch, autoBranch(stem). */
  branch: string;
  /** The last commit Ducter made on it; a different head means someone else pushed. */
  head?: string;
  /** open: in an open pull request; none: not written yet (no standing go); kept: its pull request
   *  closed and the person kept theirs; foreign: the pull request has commits Ducter didn't make. */
  state: "open" | "none" | "kept" | "foreign";
  /** When the last change was made in Ducter (changes within two minutes go in one commit). */
  at: string;
}

/** How one Auto stands against its file (design/auto.md §5.5). */
export type AutoStanding =
  | { kind: "asWritten" }
  | { kind: "changedHere"; pr?: number; fields: KeepSpecField[] }
  | { kind: "keptAfterClose"; pr: number; fields: KeepSpecField[] }
  | { kind: "foreign"; pr: number }
  | { kind: "fileNewer"; waits: "look" | "go" | "notNow"; commit: string }
  | { kind: "bothChanged"; pr?: number; fields: KeepSpecField[] }
  | { kind: "unreadable"; commit: string; line?: number; error: string; /** The words are too long (D891). */ long?: { n: number; max: number }; /** The commit of the version Ducter still runs (the last that read), when known. */ running?: string }
  | { kind: "paused"; why: "fileDeleted" | "repoUnread" | "renamedHome" | "person"; commit?: string }
  | { kind: "moving"; to: string }
  | { kind: "quiet"; days: number }
  | { kind: "ended" };

/** One field that differs, as a plan names it. */
export interface AutoFieldChange {
  field: KeepSpecField;
  move: "narrows" | "widens" | "moves" | "neither" | "cant";
  /** Short display values ("10", "6"); absent for the words. */
  from?: string;
  to?: string;
  /** The words: lines added and removed. */
  lines?: { added: number; removed: number };
}

/** One file in a plan or an apply. */
export interface AutoPlanRow {
  path: string;
  title?: string;
  /** The file's keeper as written ("wey-gu" or "ai-now:space/agent"); absent when the file doesn't read. */
  keeper?: string;
  /** The keeper's runtime ("ducter", "ai-now"); set for every row with a keeper. */
  runtime?: string;
  /** A bare `runs-on` login when this home knows more than one Ducter of it: write login/name. */
  ambiguous?: { login: string };
  /** The repository has no CODEOWNERS line for this file (SPEC §9 gives it one). */
  codeownersMissing?: boolean;
  /** mine: this home is its keeper; other: someone else's or another runtime's; none: it doesn't read. */
  whose: "mine" | "other" | "none";
  /** What apply does with it on this home. */
  act: "none" | "bind" | "apply" | "ask" | "new" | "cantMake" | "takeover" | "prune" | "paused" | "unreadable" | "other";
  /** Against what runs (mine) or against the default branch (other). */
  fields: AutoFieldChange[];
  standing?: AutoStanding;
  error?: { line?: number; message: string };
  /** No file by that path on the default branch (said as such, never as a file that doesn't read). */
  missing?: true;
  keepId?: string;
  /** Experiment (research/277): the keeper's examples the new file would break, as the dry replay read them. */
  breaks?: { situation: string; want: string; why: string }[];
  /** How many examples were replayed, and how many the cap left out. */
  replayed?: { n: number; capped: number };
}

/** One file `ducter auto pull` looked at. */
export interface AutoPullFile {
  path: string;
  /** same: nothing to bring; brought: `text` holds the file with the pending change; unreadable. */
  state: "same" | "brought" | "unreadable";
  text?: string;
  brought?: AutoFieldChange[];
  pr?: number;
  error?: { line?: number; message: string };
}

/** One Auto as the CLI read it, working tree and default branch (null: absent). */
export interface AutoPlanFile {
  path: string;
  text: string | null;
  base: string | null;
}

/** Client → home. Each is answered by its `_result`. */
export type AutoClientFrame =
  /** The working tree's files and the default branch's, as the CLI read them (null: absent). */
  | { t: "auto_plan"; repo: string; head: string; files: AutoPlanFile[] }
  /** Without go: the plan (reads the default branch through the home's gh; changes nothing).
   *  With go and the head the plan showed: terminal true binds, applies what narrows, prunes and files
   *  the asks; terminal false only looks now and files the asks. No frame ever applies a widening. */
  | { t: "auto_apply"; repo: string; paths?: string[]; go?: boolean; head?: string; prune?: boolean; terminal?: boolean }
  /** The working tree's clean files; the home answers each with the keeper's pending change brought in. */
  | { t: "auto_pull"; repo: string; files: { path: string; text: string }[] }
  /** Every Auto on this home that isn't bound, as its file with `runs-on` filled. */
  | { t: "auto_export_all" }
  /** The exact `runs-on` value this home writes in a file (a bare login, or login/name for a second Ducter). */
  | { t: "auto_whoami" }
  /** D928: Autos as `SKILL.md` files (D909), named or all. Writes nothing in the checkout: the CLI does. */
  | { t: "auto_skill_export"; names?: string[]; all?: boolean }
  /** D928: `SKILL.md` files brought into this home. `plan`: say what would change, change nothing.
   *  Never applies what lets an Auto do more: that waits for its owner's Go in Ducter. */
  | { t: "auto_import"; files: { path: string; text: string }[]; plan?: boolean };

/** D928: one Auto `ducter auto export` wrote, as its `SKILL.md`. */
export interface AutoSkillFile {
  /** The skill's `name`: its folder's name. */
  name: string;
  title: string;
  text: string;
}

/**
 * D928: what `ducter auto import` did (or, with --plan, would do) with one file.
 * new: asks its owner to start it (D910's one line); same: nothing changed; quiet: applied (it does no
 * more than before: narrower, or only reworded); asks: it would do more, so its owner is asked
 * (`widens`); held: it does no more than the last version imported but more than what runs (an
 * earlier Not now), so what runs stays and nothing is asked (D919); waits: this version is already
 * asked about; plain: a skill that isn't an Auto, left alone; elsewhere: an Auto of that name runs
 * from another folder; theirs: its owner is someone else, so it runs on their own runtime, never here
 * (D1011); unreadable: the file doesn't read.
 */
export interface AutoImportRow {
  path: string;
  name?: string;
  act: "new" | "same" | "quiet" | "asks" | "held" | "waits" | "plain" | "elsewhere" | "theirs" | "unreadable";
  owner?: string;
  /** What lets it do more, in the person's words (asks). */
  widens?: string[];
  /** The running Auto at the same inbox that a Start takes over (new). */
  takesOver?: string;
  error?: string;
}

/**
 * What `ducter auto apply`'s Go did, row by row (D891: told as it happened). `bound`:
 * now follow their files; `already`: followed them before; `applied`: took a change their file made;
 * `failed`: a bind that didn't go, with why; `channels`: the chat channels channels.md bound.
 */
export interface AutoApplyDone {
  bound: number;
  already?: number;
  applied: number;
  asks: number;
  ended: number;
  failed?: { path: string; error: string }[];
  channels?: string[];
}

/** Home → client. `me` is this home as a keeper, "<login>/<home>" ("" for the login when gh is signed out). */
export type AutoServerFrame =
  | { t: "auto_plan_result"; me: string; rows: AutoPlanRow[]; error?: string }
  | { t: "auto_apply_result"; me: string; head: string; rows: AutoPlanRow[]; done?: AutoApplyDone; error?: string }
  | { t: "auto_pull_result"; files: AutoPullFile[]; error?: string }
  | { t: "auto_export_all_result"; me: string; files: { stem: string; title: string; text: string }[]; error?: string }
  | { t: "auto_whoami_result"; runsOn?: string; reason?: "no_gh" | "signed_out" }
  | { t: "auto_skill_export_result"; files: AutoSkillFile[]; missing?: string[]; error?: string }
  | { t: "auto_import_result"; rows: AutoImportRow[]; error?: string };

/** D939: one later word in an Auto run's thread: who said it, whether it is the owner's own (their linked account), the words. */
export interface RunThreadWord {
  who: string;
  owner: boolean;
  text: string;
  at: string;
}

/**
 * D939 (2026-12-09): the latest words in an Auto run's thread after its first ask, oldest first:
 * the follow-ups its binding delivered to that task (`bridge_msg` in, with its taskId and binding).
 * Who and whether it is the owner come from the binding's own fields (`from.is_owner`), never from
 * the words. What the owner's partner and the second reader weigh a step against.
 */
export function runThreadWords(events: readonly { ts: string; body: unknown }[], taskId: string, max = 6): RunThreadWord[] {
  const out: RunThreadWord[] = [];
  for (const e of events) {
    const b = e.body as { direction?: string; taskId?: string; text?: string; binding?: { who?: string } };
    if (b.direction !== "in" || b.taskId !== taskId || !b.binding || typeof b.text !== "string") continue;
    let env: { text?: unknown; reaction?: unknown; removed?: unknown; from?: { is_owner?: unknown } } = {};
    const m = /```json\n([\s\S]*)\n```\s*$/.exec(b.text);
    try {
      if (m) env = JSON.parse(m[1]!);
    } catch {}
    if (env.removed) continue;
    const said = typeof env.text === "string" && env.text.trim() ? env.text.trim() : typeof env.reaction === "string" ? `:${env.reaction}:` : (b.text.split("\n")[0] ?? "").trim();
    if (!said) continue;
    out.push({ who: b.binding.who?.trim() || "someone", owner: env.from?.is_owner === true, text: said.slice(0, 600), at: e.ts });
  }
  return out.slice(-max);
}

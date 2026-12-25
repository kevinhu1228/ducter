// D1152: one row, one budget. What a task's row says is decided here, once, for the overview, the
// List, the sidebar and the phone: its one mark, its title, one time, one sentence and at most three
// facts. A new fact takes another's place or goes to `left` (the row's tooltip and the opened task);
// it never adds a line. Nothing here draws: row.tsx draws it. The Mac's views/rowsays.go
// says the same.
import { bgRunning } from "@ducter/protocol";
import { prSaid, prOf, type PrSaid } from "@ducter/protocol/src/pr-state.ts";
import { sayable } from "@ducter/protocol/src/say.ts";
import { DEFAULT_PARTNER } from "@ducter/protocol/src/partners.ts";
import { A } from "./app.ts";
import { ago, day, harnessName } from "./format.ts";
import { isGoing } from "./going.tsx";
import { echoes, firstSentence, lastStepAt, outcomeOf, QUIET_STEP_MS, stuckClause, stuckOf, turnStart } from "./onhand-brief.tsx";
import { COMPUTERS, holderFacts, lensName, lensOf, mendingOf, mendWords, onTheWay, OTHER, prTrouble, quietWait, roundsBeat, roundsLine, soon, stoppedWait, storyOf, timeOf, waitNext, waitsForYou } from "./onhand.tsx";
import { prFacts, prRowOf, prWords } from "./onhand-pr.tsx";
import { rhythm } from "./past.tsx";
import { isNewResult } from "./seen.ts";
import { attention, finished, harnessOf, placeOf, projectNameOf, reportOf, title, type Task } from "./store.ts";
import { computerName, manyComputers } from "./where.ts";
import { stateLabel } from "./views.tsx";
import { waitCaption } from "./work.tsx";

const t = (key: string, ...args: unknown[]) => A.L.t(key, ...args);

/** A row's one state: one glyph for it on every surface. `stopped`: it stopped and the person has
 *  looked; `rounds`: between two rounds; `new`: done, not seen yet, or this round done and still going. */
export type RowSign = "needs" | "stopped" | "failed" | "working" | "waiting" | "rounds" | "new" | "done";

/** Where a row is drawn: the board's sheets, the List, the sidebar, a phone's list of tasks. */
export type RowRoom = "board" | "list" | "sidebar" | "phone";

/** What is around a row: what its place already says, and what goes without saying. */
export type RowCtx = {
  room: RowRoom;
  /** The headings it stands under, never said again. */
  headings?: string[];
  /** The project (a lens key) and the computer most of the board is in ("" when none is). */
  project?: string;
  computer?: string;
  /** The partner the person is with. */
  partner?: string;
};

/** One fact beside the sentence. */
export type RowFact = { kind: "pr" | "count" | "where"; words: string; pr?: string; state?: string; tone?: "done" | "bad" | ""; url?: string };

export type RowSays = {
  mark: RowSign;
  title: string;
  time: string;
  sentence: string;
  ink: "" | "needs" | "failed" | "muted";
  facts: RowFact[];
  /** What the budget left out, for the tooltip. */
  left: string[];
  /** Whose it is, when it isn't the partner the person is with. */
  partner?: string;
};

/** The budget. */
export const ROW_FACTS = 3;
const ROOM_FACTS: Record<RowRoom, number> = { board: ROW_FACTS, list: ROW_FACTS, phone: 1, sidebar: 0 };

/** Two lines of sentence only for what needs the person or stopped. */
export const rowLines = (s: Pick<RowSays, "mark">) => (s.mark === "needs" || s.mark === "failed" ? 2 : 1);

/** What a set of rows goes without saying: the project more than half of them are in, and the
 *  computer most of them run on. */
export function usualProject(tasks: Task[]): string {
  const n = new Map<string, number>();
  let all = 0;
  for (const x of tasks) {
    const k = lensOf(x);
    if (k === OTHER || k === COMPUTERS) continue;
    n.set(k, (n.get(k) ?? 0) + 1);
    all++;
  }
  const top = [...n].sort((a, b) => b[1] - a[1])[0];
  return top && top[1] * 2 > all ? top[0] : "";
}

/** The partner the person is with. */
export const partnerHere = () => A.S.persona || A.partnerShown || DEFAULT_PARTNER;

/** A task's one state. */
export function signOf(x: Task): RowSign {
  const a = attention(x);
  if (mendingOf(x)) return "working";
  if (a === "failed") return "failed";
  if (a === "needs_you" || waitsForYou(x)) return "needs";
  if (a === "working" || a === "queued") return "working";
  if (prTrouble(x) && onTheWay(x)) return "failed"; // D1122: red at a glance, never a calm ring
  if (prRowOf(x)) return "waiting";
  if (a === "blocked") return stoppedWait(x) ? "stopped" : x.card?.rounds ? "rounds" : "waiting";
  return isNewResult(x.id, a, x.card?.updatedAt) || isGoing(x) ? "new" : "done";
}

/** What the mark moves by: how far along a wait is, and whether the work has been still for a while. */
export function signMoves(x: Task, now = Date.now()): { frac: number; still: boolean } {
  const last = Math.max(lastStepAt(x) || 0, turnStart(x) || 0);
  return { frac: waitNext(A.S.waiterFor(x.id), now).frac, still: !!last && now - last >= QUIET_STEP_MS };
}

/** Decides a task's row. */
export function rowSays(x: Task, ctx: RowCtx, now = Date.now()): RowSays {
  const mark = signOf(x);
  const s: RowSays = { mark, title: title(x) || t("task.unknown"), time: rowWhen(x, mark, ctx.room, now), ...rowSentence(x, mark), facts: [], left: [] };
  if (s.mark === "done" && !s.ink) s.ink = "muted"; // what you have seen recedes
  if (ctx.room === "sidebar" || ctx.room === "phone") {
    // The ring already says how long a wait is; the title gets the room.
    if (mark === "waiting" || mark === "rounds") s.time = "";
    // The sidebar is for finding: a second line only for what asks or why it stopped.
    if (ctx.room === "sidebar" && mark !== "needs" && mark !== "failed") (s.sentence = ""), (s.ink = "");
  }
  const own = x.card?.persona;
  if (A.manyPartners() && own && own !== (ctx.partner ?? partnerHere())) s.partner = own;

  const said = new Set((ctx.headings ?? []).filter(Boolean));
  const add = (f: RowFact | undefined) => {
    if (!f?.words || said.has(f.words)) return;
    if (s.facts.length >= ROOM_FACTS[ctx.room]) s.left.push(f.words);
    else s.facts.push(f);
  };
  add(prFact(x));
  add(countFact(x));
  // The project or the computer, whichever isn't the usual one; never both.
  const k = lensOf(x);
  const p = placeOf(x);
  const proj = k === OTHER || k === COMPUTERS ? "" : lensName(k) === k ? projectNameOf(x) || k : lensName(k);
  const comp = manyComputers() && p.kind !== "none" && p.device ? computerName(p.device) : "";
  const projSaid = !!proj && k !== ctx.project;
  const compSaid = !projSaid && !!comp && p.kind !== "none" && p.device !== ctx.computer;
  if (projSaid) add({ kind: "where", words: proj });
  else s.left.push(proj);
  if (compSaid) add({ kind: "where", words: comp });
  else s.left.push(comp);

  s.left = [...new Set([...s.left, ...rowLeft(x, mark, now)])].filter((w) => w && !said.has(w) && w !== s.sentence);
  return s;
}

/** The row's tooltip: the title, then what the row left out, each on its own line. */
export const rowTip = (s: RowSays) => [s.title, ...s.left].join("\n");

/** What it is on, what it waits for, why it stopped, or what came of it. */
function rowSentence(x: Task, mark: RowSign): Pick<RowSays, "sentence" | "ink"> {
  const says = (sentence: string, ink: RowSays["ink"] = "") => ({ sentence: sentence.trim(), ink });
  const mend = mendingOf(x);
  if (mend) return says(mendWords(mend));
  const a = attention(x);
  const story = storyOf(x);
  // D661: the raw report is the task's own words: its first line, in the muted ink, never 它说.
  const words = story.tone === "said" ? firstLine(x) : [story.words, story.code].filter(Boolean).join(" ");
  const pr = prRowOf(x);
  if (a === "needs_you") return says(words === stateLabel(a) ? "" : words, "needs");
  if (mark === "needs" && pr) return says(prFacts({ phase: pr.said.phase, by: pr.said.by } as PrSaid)[0] ?? prWords(x, pr.said), "needs");
  if (mark === "needs" || mark === "stopped" || a === "failed") {
    // D661 turn 2: its own fact when core has one; else what to do about it, never the log.
    const truth = x.card?.truth;
    const why = truth?.needs === "stopped" && truth.waitsFor?.trim() ? words : stuckClause(stuckOf(x));
    return says(why, a === "failed" ? "failed" : mark === "stopped" ? "" : "needs");
  }
  if (prTrouble(x)) {
    if (a === "working" || a === "queued") return says(words); // it is on it; the chip says what is wrong
    const said = prSaid(prOf(x.card?.prs)!);
    return says(said.phase === "failing" && said.failed?.length ? t("onhand.prs.failing.of", said.failed.join(t("onhand.prs.sep"))) : prTrouble(x), "failed");
  }
  if (pr) return says(pr.said.phase === "review" && pr.said.by?.length ? t("onhand.prs.review.by", pr.said.by.join(t("onhand.prs.sep"))) : prWords(x, pr.said));
  if (a === "working" || a === "queued" || a === "blocked") {
    // D988: a piece an Auto runs says the run's newest words, or that its computer doesn't answer.
    const run = (A.S.onHand?.keeps ?? []).flatMap((k) => (k.run === "perItem" ? (k.items ?? []) : [])).find((i) => i.taskId === x.id)?.run;
    if (run?.state === "away") return says(t("keep.beat.awayShort"));
    if (run?.now) return says(run.now);
    if (mark === "rounds") return says(roundsLine(x.card!.rounds!)[0] ?? words);
    // D467: a wait that only says the title again gives way to what the task last said, or its deadline.
    if (a === "blocked" && echoes(title(x), words)) {
      const w = A.S.waiterFor(x.id);
      return says(firstSentence(sayable(reportOf(x)?.summary ?? "", A.readerLang(x))) || (w ? waitCaption(w) : ""));
    }
  }
  // D584: a sentence that is only the state's own word is what the mark already says.
  return says(words === stateLabel(a) ? "" : words, story.tone === "said" ? "muted" : "");
}

const firstLine = (x: Task) => sayable((x.card?.lastReport?.summary ?? reportOf(x)?.summary ?? "").trim().split("\n")[0], A.readerLang(x)) ?? "";

/** A row's one time: how long this turn has run, when a wait is back, when it finished today, else
 *  how long ago it last changed. The same words on every surface. */
function rowWhen(x: Task, mark: RowSign, room: RowRoom, now: number): string {
  const c = x.card;
  if (x.acting) {
    const p = placeOf(x);
    return t(`result.acting.${x.acting}`, p.kind === "repo" ? (p.baseBranch ?? "main") : "");
  }
  if (c?.rounds && (mark === "working" || mark === "rounds")) return roundsBeat(x, c.rounds, mark === "working", now);
  if (mark === "working") return timeOf(x, now) === t("time.now") ? t("onhand.card.started") : timeOf(x, now);
  if (!c?.updatedAt) return "";
  if (mark === "waiting" && attention(x) === "blocked" && !quietWait(x, now)) {
    const w = A.S.waiterFor(x.id);
    const next = waitNext(w, now).text;
    const at = w?.check || w?.event ? w.nextLookAt : w?.at;
    // The List's time stands in its own column, and another day says itself: the hour alone, no "back at".
    if (next && at && !w?.limit && (room === "list" || day(A.L, at, now) !== day(A.L, new Date(now).toISOString(), now))) return soon(at, now);
    if (next) return next;
  }
  if ((mark === "new" || mark === "done") && day(A.L, c.updatedAt, now) === day(A.L, new Date(now).toISOString(), now)) return soon(c.updatedAt, now);
  return ago(A.L, c.updatedAt, now);
}

/** The task's PR in one chip: its number and where it stands (#15773 已合并). */
export function prFact(x: Task): RowFact | undefined {
  const o = outcomeOf(x);
  const p = prOf(x.card?.prs);
  const said = p ? prSaid(p) : undefined;
  let state = said ? (said.phase === "checks" && said.checks?.total ? t("head.pr.checks.n", said.checks.passed, said.checks.total) : t(`head.pr.${said.phase}`)) : "";
  if (!state) {
    const act = x.acted?.ok ? x.acted.action : x.card?.integrated?.act;
    state = act === "merge" ? t("onhand.pr.merged") : act === "open_pr" ? t("onhand.pr.draft") : "";
  }
  // A number an earlier report mentioned is not where the work under way stands.
  if (!state && (!o || !finished(x))) return undefined;
  const tone = !said ? "" : said.phase === "merged" || said.phase === "ready" ? "done" : ["failing", "changes", "conflict"].includes(said.phase) ? "bad" : "";
  return { kind: "pr", words: [o?.label, state].filter(Boolean).join(" "), pr: o?.label, state, tone, url: o?.url };
}

/** How much of a countable goal holds (0 of 12 done). */
function countFact(x: Task): RowFact | undefined {
  const u = A.S.untilOf(x);
  if (!u || u.state !== "on") return undefined;
  const p = [...u.tries].reverse().find((y) => y.progress)?.progress;
  return p?.total ? { kind: "count", words: t(p.unit === "items" ? "until.items" : "until.lights", p.done, p.total) } : undefined;
}

/** What the row leaves to its tooltip and the opened task. */
function rowLeft(x: Task, mark: RowSign, now: number): string[] {
  const c = x.card;
  if (!c) return [];
  const p = placeOf(x);
  const agent = harnessName(harnessOf(x));
  const ch = c.changes;
  const n = bgRunning(c.background);
  const u = A.S.untilOf(x);
  const last = lastStepAt(x);
  return [
    c.source?.label ?? "",
    c.keep?.name ?? c.helper?.name ?? "",
    p.kind !== "none" && p.device && manyComputers() ? t("onhand.holder.on", computerName(p.device), agent) : agent,
    ...holderFacts(x),
    n > 0 && !finished(x) ? t("bg.onhand", n) : "",
    [ch?.adds ? `+${ch.adds}` : "", ch?.dels ? `−${ch.dels}` : ""].filter(Boolean).join(" "),
    u?.state === "on" ? t("until.n", u.tries.length + 1) : "",
    c.rounds?.everyMs ? t("og.round.every", rhythm(c.rounds.everyMs)) : "",
    mark === "working" && Number.isFinite(last) && now - last >= QUIET_STEP_MS ? t("onhand.progress.last", ago(A.L, new Date(last).toISOString(), now)) : "",
  ];
}

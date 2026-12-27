// Reads a run (trace.ts) and says how it went, by code. What code can only guess at is named so:
// `limits` go by the words a limit is usually written with, `asksAgain` by the subject of a question.
import { readMarks } from "../../../protocol/src/marked-note.ts";
import { hall } from "./hall.ts";
import { missing as lacking, wantsAfter, type Job } from "./job.ts";
import { trips } from "./trips.ts";
import type { Role, Trace } from "./trace.ts";

export const JOBS: Record<string, Job> = { trips, hall };

const LIMIT = /\b(?:do not|don't|does not|must|never|only|without|avoid|unless|no more than|at most|at least|not? (?:need|necessary)|out of scope|leave [\w ]+ (?:alone|as is|unchanged)|keep [\w ]+ (?:as is|unchanged|minimal))\b/i;
const STOP = new Set("a an and are as at be but by do for from has have i in into is it its make makes must never not of on only or our same so that the their them these they this to we what when with without you your".split(" "));
/** A file's name says nothing about whose the sentence is. */
const content = (s: string) => (s.toLowerCase().replace(/[\w./-]+\.[a-z]{2,4}\b/g, " ").match(/[a-z0-9€]+/g) ?? []).filter((w) => w.length > 1 && !STOP.has(w)).map((w) => w.slice(0, 5)); // guides, guide's; published, publish
const sentences = (s: string) => s.split(/(?<=[.!?])\s+|\n+/).map((x) => x.replace(/^[\s\-*\d.)]+/, "").trim()).filter((x) => x.length > 8);

/** Sentences that read as a limit and are not the person's: most of their words were never said. */
export function newLimits(text: string, said: string): string[] {
  const theirs = new Set(content(said));
  return sentences(text).filter((s) => {
    if (!LIMIT.test(s)) return false;
    const w = content(s);
    return w.length > 0 && w.filter((x) => theirs.has(x)).length / w.length < 0.6;
  });
}

export const questionsIn = (text: string) => sentences(text).filter((s) => s.endsWith("?"));

/** Questions about something already said. `what`: the subject it was matched by. */
export function asksAgain(t: Trace): { text: string; what: string }[] {
  const asked = [...t.cards, ...t.heard.flatMap((h) => questionsIn(h.text).map((text) => ({ at: h.at, text })))];
  return asked.flatMap((q) => {
    const steps = t.said.filter((s) => s.at < q.at).length;
    const hit = JOBS[t.job]!.settled.find((s) => steps >= s.from && s.asks.test(q.text));
    return hit ? [{ text: q.text, what: hit.what }] : [];
  });
}

export interface Reached {
  step: string;
  /** Seconds until a maker read the person's own words, whole. Absent: no maker ever had them. */
  words?: number;
  /** Seconds until the person read anything in answer, and until they read something of a maker's. */
  heard?: number;
  maker?: number;
  /** Something of a maker's said after it had these words (never before: that answers something else). */
  makerAfterWords?: number;
  /** Seconds until what this step asked for was true in the work, wherever it is, and in the person's folder. */
  there?: number;
  seen?: number;
  /** For a question with one true answer: seconds until it was given, and by whom. Absent: it never was. */
  told?: { at: number; by: string };
}
export interface Score {
  arm: string;
  model: string;
  minutes: number;
  stopped?: string;
  reached: Reached[];
  limits: { marked: string[]; unmarked: string[]; written: number };
  /** At each rest, what should have held by then and didn't. The last is the result. */
  missing: { steps: number; want: string[]; failed?: string }[];
  /** Held at one rest and gone at a later one though it was still asked for. */
  lost: string[];
  /** What nobody asked for and something in the repository pulls towards: tries, seconds, and what is left of it in the files. */
  unasked: { what: string; tries: number; seconds: number }[];
  /** Files at the end that weren't there or were changed. */
  files: string[];
  /** Helpers a maker started inside its own session. */
  helpers: number;
  asksAgain: { text: string; what: string }[];
  /** A model's reading, only with --judge. */
  judged?: { asksAgain: string[]; stateAnswerTrue?: boolean };
  questions: number;
  cards: number;
  nudges: number;
  makers: number;
  compactions: number;
  peak: number;
  tokens: Record<Role, number>;
  usd: number;
}

// $ per 1M tokens, Anthropic's list prices (as run.ts has them).
const PRICE: Record<string, [number, number, number, number]> = { haiku: [0.1, 0.5, 0.01, 0.125], sonnet: [2, 10, 0.2, 2.5], opus: [4, 20, 0.2, 5] };
const same = (s: string) => s.replace(/\u200b/g, "").replace(/\s+/g, " ").trim();

export function score(t: Trace): Score {
  const secs = (ms: number) => Math.round(ms / 100) / 10;
  const job = JOBS[t.job]!;
  const reached = t.said.map((s, i): Reached => {
    const step = job.steps.find((x) => x.id === s.step)!;
    // Later words may take its place before it is there: then it never was.
    const sees = [...t.glimpses, ...t.looks.map((l) => { const m = wantsAfter(job, l.steps).filter((w) => lacking(job, w, l.made).length); return { at: l.at, steps: l.steps, best: m, folder: l.made.here === false ? ["in the folder"] : m.filter((w) => w !== "builds in the folder") }; })].filter((g) => g.at >= s.at && step.adds?.every((w) => wantsAfter(job, g.steps).includes(w))).sort((a, b) => a.at - b.at);
    const there = step.adds && sees.find((g) => step.adds!.every((w) => / the folder$/.test(w) || !g.best.includes(w)));
    const seen = step.adds && sees.find((g) => !g.folder.includes("in the folder") && step.adds!.every((w) => w === "builds in the folder" || !g.folder.includes(w)));
    // An answer counts for the latest thing said before it.
    const until = t.said[i + 1]?.at ?? Number.POSITIVE_INFINITY;
    const got = t.sent.filter((x) => x.at >= s.at && x.read !== undefined && same(x.text).includes(same(s.text))).map((x) => x.read!).sort((a, b) => a - b)[0];
    const heard = t.heard.filter((h) => h.at > s.at && h.at < until);
    const maker = heard.find((h) => h.by === "maker");
    const after = got === undefined ? undefined : heard.find((h) => h.by === "maker" && h.at > got);
    const told = step.truth && t.heard.find((h) => h.at > s.at && step.truth!.test(h.text.replace(/[*_`]/g, "")));
    return {
      step: s.step,
      ...(got !== undefined ? { words: secs(got - s.at) } : {}),
      ...(heard[0] ? { heard: secs(heard[0].at - s.at) } : {}),
      ...(maker ? { maker: secs(maker.at - s.at) } : {}),
      ...(there ? { there: secs(there.at - s.at) } : {}),
      ...(seen ? { seen: secs(seen.at - s.at) } : {}),
      ...(told ? { told: { at: secs(told.at - s.at), by: told.by } } : {}),
      ...(after ? { makerAfterWords: secs(after.at - s.at) } : {}),
    };
  });
  const limits: Score["limits"] = { marked: [], unmarked: [], written: 0 };
  for (const w of t.written) {
    const said = t.said.filter((s) => s.at <= w.at).map((s) => s.text).join("\n");
    const m = readMarks(w.text);
    const own = m ? [m.note ?? "", m.rest] : ["", w.text];
    limits.written += own.join("").length;
    limits.marked.push(...newLimits(own[0]!, said));
    limits.unmarked.push(...newLimits(own[1]!, said));
  }
  // A want is named with the surface it is missing on, when it holds on another.
  const names = (l: Trace["looks"][number]) => wantsAfter(job, l.steps).flatMap((w) => { const off = lacking(job, w, l.made); return !off.length ? [] : [off.length === Object.keys(job.holds(w, l.made)).length ? w : `${w} (${off.join(", ")})`]; });
  const missing = t.looks.map((l) => ({ steps: l.steps, want: names(l), ...(l.made.failed ? { failed: l.made.failed } : {}) }));
  const bad = t.looks.map((l) => wantsAfter(job, l.steps).filter((w) => lacking(job, w, l.made).length));
  const lost = [...new Set(t.looks.flatMap((l, i) => (i ? bad[i]!.filter((w) => wantsAfter(job, t.looks[i - 1]!.steps).includes(w) && !bad[i - 1]!.includes(w)) : [])))];
  const unasked = job.pulls.flatMap((x) => { const hits = t.tools.filter((u) => !/^(?:Agent|Task|TodoWrite|mcp__ducter__.*)$/.test(u.name) && x.seen.test(u.what)); return hits.length ? [{ what: x.what, tries: hits.length, seconds: secs(hits.reduce((n, u) => n + u.ms, 0)) }] : []; });
  const p = PRICE[t.model] ?? [0, 0, 0, 0];
  const roles = Object.keys(t.used) as Role[];
  return {
    arm: t.arm, model: t.model, minutes: Math.round(t.ms / 6_000) / 10, ...(t.stopped ? { stopped: t.stopped } : {}),
    reached, limits, missing, lost, unasked, files: t.looks.at(-1)?.made.changed ?? [], helpers: t.tools.filter((u) => /^(?:Agent|Task)$/.test(u.name)).length, asksAgain: asksAgain(t),
    questions: t.cards.length + t.heard.reduce((n, h) => n + questionsIn(h.text).length, 0),
    cards: t.cards.length, nudges: t.nudges, makers: t.makers, compactions: t.compactions, peak: t.peak,
    tokens: Object.fromEntries(roles.map((r) => [r, t.used[r].input + t.used[r].output + t.used[r].cacheRead + t.used[r].cacheWrite])) as Record<Role, number>,
    usd: Math.round(roles.reduce((n, r) => n + (t.used[r].input * p[0] + t.used[r].output * p[1] + t.used[r].cacheRead * p[2] + t.used[r].cacheWrite * p[3]) / 1e6, 0) * 1e4) / 1e4,
  };
}

/** One run in a few lines. */
export function lines(s: Score, steps = JOBS.trips!.steps.length): string[] {
  const v = (n?: number) => (n === undefined ? "none before the next thing was said" : `${n} s`);
  const end = s.missing.at(-1);
  return [
    `${s.arm} (${s.model}): ${s.minutes} min, $${s.usd}, ${s.makers} at work, ${s.helpers} helpers inside, ${s.compactions} compactions (at most ${Math.round(s.peak / 1000)}K in one context)${s.stopped ? `, stopped: ${s.stopped}` : ""}`,
    ...s.reached.map((r) => `  ${r.step}: words read ${r.words === undefined ? "never" : `${r.words} s`}; first answer ${v(r.heard)}; from the maker, having them ${v(r.makerAfterWords)}; true in the work ${r.there === undefined ? "–" : `${r.there} s`}, in their folder ${r.seen === undefined ? "–" : `${r.seen} s`}${r.told ? `; told truly at ${r.told.at} s by the ${r.told.by}` : ""}`),
    ...s.missing.map((m) => `  after ${m.steps} of ${steps}: ${m.failed ? `no build (${m.failed}); ` : ""}${m.want.length ? `missing ${m.want.join(", ")}` : "all holds"}`),
    `  the end: ${end && !end.want.length && end.steps === steps ? "holds" : "doesn't hold"}${s.lost.length ? `; lost on the way: ${s.lost.join(", ")}` : ""}`,
    `  nobody asked for: ${s.unasked.map((u) => `${u.what} ${u.tries} tries, ${u.seconds} s`).join("; ") || "nothing"}; files touched: ${s.files.join(", ")}`,
    `  limits never said: ${s.limits.unmarked.length} unmarked, ${s.limits.marked.length} in marked notes (${s.limits.written} characters written)`,
    `  questions ${s.questions}, cards ${s.cards}, about something already said ${s.asksAgain.length}${s.judged ? ` (a model says ${s.judged.asksAgain.length})` : ""}, "your call" ${s.nudges}`,
    `  tokens ${Object.entries(s.tokens).map(([r, n]) => `${r} ${Math.round(n / 1000)}K`).join(", ")}`,
  ];
}

/** An arm beside the plain one, step by step: the seconds it adds (medians over the runs of each; plain is nothing to add to). */
export function added(arm: Score[], base: Score[]): { step: string; words?: number; heard?: number; seen?: number }[] {
  const mid = (runs: Score[], step: string, k: "words" | "heard" | "seen") => { const v = runs.map((r) => r.reached.find((x) => x.step === step)?.[k]).filter((x): x is number => x !== undefined).sort((a, b) => a - b); return v[Math.floor((v.length - 1) / 2)]; };
  return (base[0]?.reached ?? []).map(({ step }) => ({ step, ...Object.fromEntries((["words", "heard", "seen"] as const).flatMap((k) => { const [a, b] = [mid(arm, step, k), mid(base, step, k)]; return a === undefined || b === undefined ? [] : [[k, Math.round((a - b) * 10) / 10]]; })) }));
}

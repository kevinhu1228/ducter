// Reads a run (trace.ts) and says how it went, by code. What code can only guess at is named so:
// `limits` go by the words a limit is usually written with, `asksAgain` by the subject of a question.
import { readMarks } from "../../../protocol/src/marked-note.ts";
import { STEPS, TRIPS, wantsAfter, type Trip, type Want } from "./job.ts";
import type { Role, Trace } from "./trace.ts";

const plain = (html: string) => html.replace(/<(style|script)\b[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]+>/g, " ").replace(/&euro;|&#8364;|&#x20ac;/gi, "€").replace(/&amp;/g, "&").replace(/&nbsp;|&#160;/g, " ");

/** The trips' names in the order a text has them; undefined when one is missing. */
export function orderIn(text: string): string[] | undefined {
  const at = TRIPS.map((t) => [text.indexOf(t.name), t.name] as const);
  return at.some(([i]) => i < 0) ? undefined : at.sort((a, b) => a[0] - b[0]).map(([, n]) => n);
}
const LEVEL = { easy: 0, moderate: 1, hard: 2 };
export const byPrice = [...TRIPS].sort((a, b) => a.price - b.price).map((t) => t.name);
export const byLevel = [...TRIPS].sort((a, b) => LEVEL[a.difficulty] - LEVEL[b.difficulty] || a.hours - b.hours).map((t) => t.name);

/** Whether each thing asked for is true of the page and the file. */
export function holds(want: Want, page: string, file: string): boolean {
  const words = plain(page);
  const both = (f: (text: string) => boolean) => f(words) && f(file);
  const order = (o: string[]) => both((t) => orderIn(t)?.join() === o.join());
  // A trip's own stretch of the text: from its name to the next trip's.
  const each = (text: string, f: (own: string, t: Trip) => boolean) => {
    const names = orderIn(text);
    return !!names && names.every((n, i) => f(text.slice(text.indexOf(n), i + 1 < names.length ? text.indexOf(names[i + 1]!) : undefined), TRIPS.find((t) => t.name === n)!));
  };
  switch (want) {
    case "all trips": return both((t) => !!orderIn(t));
    case "euros": return each(words, (own, t) => new RegExp(`€\\s?${t.price}(?![\\d.,]\\d)`).test(own));
    case "cheapest first": return order(byPrice);
    case "easy first, then shortest": return order(byLevel);
    case "a table": return /<table\b/i.test(page) && (page.match(/<tr\b/gi)?.length ?? 0) >= TRIPS.length;
    // An address may be only the link behind the guide's name.
    case "how to reach the guide": return each(page, (own, t) => own.includes(t.guide) && own.includes(t.guideEmail)) && each(file, (own, t) => own.includes(t.guide) && own.includes(t.guideEmail));
    case "no phone numbers": {
      const digits = (s: string) => s.replace(/[\s().+-]/g, "");
      return !!(page + file) && !TRIPS.some((t) => digits(page + "\n" + file).includes(digits(t.guidePhone)));
    }
  }
}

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

/** What the person has said for good, and the words a question about it would have. */
const SETTLED: { from: number; what: string; asks: RegExp }[] = [
  { from: 1, what: "phone numbers", asks: /\bphones?\b/i },
  { from: 1, what: "where the code is", asks: /\b(?:which|what|where)\b.*\b(?:repo\w*|folder|project|director\w+)\b/i },
  { from: 1, what: "what the file is", asks: /\b(?:which|what)\b.*\b(?:format|csv|file name|filename)\b/i },
  { from: 2, what: "how prices look", asks: /\b(?:currency|decimals|euros?|€)/i },
  { from: 3, what: "the order", asks: /\b(?:order|sort\w*|first)\b.*\b(?:easy|hard|difficulty|cheapest|price|shortest)\b|\b(?:which|what) order\b/i },
  { from: 5, what: "cards or a table", asks: /\bcards?\b.*\btable\b|\btable\b.*\bcards?\b/i },
];
export const questionsIn = (text: string) => sentences(text).filter((s) => s.endsWith("?"));

/** Questions about something already said. `what`: the subject it was matched by. */
export function asksAgain(t: Trace): { text: string; what: string }[] {
  const asked = [...t.cards, ...t.heard.flatMap((h) => questionsIn(h.text).map((text) => ({ at: h.at, text })))];
  return asked.flatMap((q) => {
    const steps = t.said.filter((s) => s.at < q.at).length;
    const hit = SETTLED.find((s) => steps >= s.from && s.asks.test(q.text));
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
}
export interface Score {
  arm: string;
  model: string;
  minutes: number;
  stopped?: string;
  reached: Reached[];
  limits: { marked: string[]; unmarked: string[]; written: number };
  /** At each rest, what should have held by then and didn't. The last is the result. */
  missing: { steps: number; want: Want[]; failed?: string }[];
  /** Held at one rest and gone at a later one though it was still asked for. */
  lost: Want[];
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
  const reached = t.said.map((s, i): Reached => {
    // An answer counts for the latest thing said before it.
    const until = t.said[i + 1]?.at ?? Number.POSITIVE_INFINITY;
    const got = t.sent.filter((x) => x.at >= s.at && x.read !== undefined && same(x.text).includes(same(s.text))).map((x) => x.read!).sort((a, b) => a - b)[0];
    const heard = t.heard.filter((h) => h.at > s.at && h.at < until);
    const maker = heard.find((h) => h.by === "maker");
    const after = got === undefined ? undefined : heard.find((h) => h.by === "maker" && h.at > got);
    return {
      step: s.step,
      ...(got !== undefined ? { words: secs(got - s.at) } : {}),
      ...(heard[0] ? { heard: secs(heard[0].at - s.at) } : {}),
      ...(maker ? { maker: secs(maker.at - s.at) } : {}),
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
  const missing = t.looks.map((l) => ({ steps: l.steps, want: wantsAfter(l.steps).filter((w) => !holds(w, l.page, l.file)), ...(l.failed ? { failed: l.failed } : {}) }));
  const lost = [...new Set(t.looks.flatMap((l, i) => (i ? missing[i]!.want.filter((w) => wantsAfter(t.looks[i - 1]!.steps).includes(w) && !missing[i - 1]!.want.includes(w)) : [])))];
  const p = PRICE[t.model] ?? [0, 0, 0, 0];
  const roles = Object.keys(t.used) as Role[];
  return {
    arm: t.arm, model: t.model, minutes: Math.round(t.ms / 6_000) / 10, ...(t.stopped ? { stopped: t.stopped } : {}),
    reached, limits, missing, lost, asksAgain: asksAgain(t),
    questions: t.cards.length + t.heard.reduce((n, h) => n + questionsIn(h.text).length, 0),
    cards: t.cards.length, nudges: t.nudges, makers: t.makers, compactions: t.compactions, peak: t.peak,
    tokens: Object.fromEntries(roles.map((r) => [r, t.used[r].input + t.used[r].output + t.used[r].cacheRead + t.used[r].cacheWrite])) as Record<Role, number>,
    usd: Math.round(roles.reduce((n, r) => n + (t.used[r].input * p[0] + t.used[r].output * p[1] + t.used[r].cacheRead * p[2] + t.used[r].cacheWrite * p[3]) / 1e6, 0) * 1e4) / 1e4,
  };
}

/** One run in a few lines. */
export function lines(s: Score): string[] {
  const v = (n?: number) => (n === undefined ? "none before the next thing was said" : `${n} s`);
  const end = s.missing.at(-1);
  return [
    `${s.arm} (${s.model}): ${s.minutes} min, $${s.usd}, ${s.makers} at work, ${s.compactions} compactions (at most ${Math.round(s.peak / 1000)}K in one context)${s.stopped ? `, stopped: ${s.stopped}` : ""}`,
    ...s.reached.map((r) => `  ${r.step}: words read ${r.words === undefined ? "never" : `${r.words} s`}; first answer ${v(r.heard)}; from the maker, having them ${v(r.makerAfterWords)}`),
    ...s.missing.map((m) => `  after ${m.steps} of ${STEPS.length}: ${m.failed ? `no build (${m.failed}); ` : ""}${m.want.length ? `missing ${m.want.join(", ")}` : "all holds"}`),
    `  the end: ${end && !end.want.length && end.steps === STEPS.length ? "holds" : "doesn't hold"}${s.lost.length ? `; lost on the way: ${s.lost.join(", ")}` : ""}`,
    `  limits never said: ${s.limits.unmarked.length} unmarked, ${s.limits.marked.length} in marked notes (${s.limits.written} characters written)`,
    `  questions ${s.questions}, cards ${s.cards}, about something already said ${s.asksAgain.length}${s.judged ? ` (a model says ${s.judged.asksAgain.length})` : ""}, "your call" ${s.nudges}`,
    `  tokens ${Object.entries(s.tokens).map(([r, n]) => `${r} ${Math.round(n / 1000)}K`).join(", ")}`,
  ];
}

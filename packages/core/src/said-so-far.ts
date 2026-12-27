// D1192: the work is held to what the person has said, not to the first brief. One reading of a task's
// Log answers what they have said about it that still holds: their own words in the task, what their
// partner passed on to it, and what was added to the Auto it runs in. Newest first, with when, and told
// apart by facts, never by phrases: who wrote each and whether it was passed on for one time only.
// Every place that says to an agent (or a judge of its work) what the work is to be reads this: a
// round's wake, what follows a compaction, a new session, a move, the goal's judge, the fresh look.
// It holds nothing of its own, so a restart or an Auto made later reads the same.
import { fill, words, type Bodies, type KeepBody, type LangTag, type LogEvent } from "@ducter/protocol";
import type { LogStore } from "@ducter/protocol/src/internal.ts";
import { readMarks } from "@ducter/protocol/src/marked-note.ts";

export interface SaidWord {
  /** Where it is in the Log, and the task it was said to: each word points at its own place, so several tasks' can be read as one. */
  seq: number;
  taskId: string;
  at: string;
  text: string;
  /** The person's own words; else passed on for them (their partner, a rule taken on a card), which gives no permission. */
  own: boolean;
  /** For one time only, as the one who passed it on said; here only while that turn of work goes on. */
  once?: true;
  /** D1198: the partner's own note beside their words: what it knew, never something the person asked. */
  note?: true;
  /** From the Auto it runs in, which is no stream a task can read: never shortened. */
  keep?: true;
}

const ALL = Number.MAX_SAFE_INTEGER;
const second = (at: string) => Math.floor(Date.parse(at) / 1000) || 0;
const flat = (s: string) => s.replace(/\s+/g, " ").trim();
export const partsOf = (said: string) => said.split(/\n\s*\n/).map((t) => t.trim()).filter(Boolean);

/** The brief a task opened with, and when (D120: a later task_open may carry it). */
export function openingOf(log: Pick<LogStore, "read">, taskId: string): { text: string; at: string } | undefined {
  const opens = log.read({ stream: `task:${taskId}`, kinds: ["task_open"], limit: 20 });
  const e = opens.find((x) => (x.body as Bodies["task_open"]).brief?.trim());
  return e ? { text: (e.body as Bodies["task_open"]).brief.trim(), at: opens[0]!.ts } : undefined;
}

export interface KeepPart {
  text: string;
  at: string;
  seq: number;
  own: boolean;
  /** Only the brief its task opened with: how the work began, never something said later. */
  began?: true;
  /** A rule Ducter wrote and the person took on a card. */
  suggested?: true;
}

/** Every word an Auto holds now (its words by paragraph, when it speaks, its limits), with when it came in and by whose hand, from its own record. */
export function wordsOfKeep(log: Pick<LogStore, "read">, k: KeepBody): Map<string, KeepPart> {
  const opening = k.from.kind === "loop" ? openingOf(log, k.from.taskId) : undefined;
  const came = new Map<string, KeepPart>();
  let first = true;
  let fresh: KeepPart[] = [];
  for (const e of log.read({ stream: `keep:${k.keepId}`, kinds: ["keep", "keep_edit"], limit: ALL })) {
    if (e.kind === "keep_edit") {
      const b = e.body as Bodies["keep_edit"];
      if (b.edits.some((x) => x.field === "said")) for (const p of fresh) p.own = b.by === "you";
      fresh = [];
      continue;
    }
    const b = e.body as KeepBody;
    const now = [...partsOf(b.said ?? ""), b.speaks?.trim(), b.limits?.trim()].filter((t): t is string => !!t);
    for (const t of came.keys()) if (!now.includes(t)) came.delete(t);
    for (const text of now) {
      if (came.has(text)) continue;
      const began = first && !!opening && flat(opening.text).includes(flat(text));
      const p: KeepPart = { text, seq: e.seq, at: began ? opening!.at : first ? k.createdAt : e.ts, own: false, ...(began ? { began: true as const } : {}) };
      came.set(text, p);
      if (!first) fresh.push(p);
    }
    first = false;
  }
  // A rule Ducter wrote and the person took on a card is not their own words.
  const taken = new Set(log.read({ stream: "channel", kinds: ["decision"], has: ["keep"], limit: ALL }).flatMap((e) => (((d) => (d?.ask === "rule" && d.id === k.keepId && d.rule ? [d.rule.trim()] : []))((e.body as Bodies["decision"]).keep))));
  for (const p of came.values()) if (taken.has(p.text)) (p.own = false), (p.suggested = true);
  return came;
}
/** An Auto's own words, in their order. */
export function partsOfKeep(log: Pick<LogStore, "read">, k: KeepBody): KeepPart[] {
  const came = wordsOfKeep(log, k);
  return partsOf(k.said).map((text) => came.get(text) ?? { text, at: k.createdAt, seq: 0, own: false });
}

/**
 * Words read in any order, from one task or several, as one record: newest first, the same words by two
 * doors said once. By when they were said (D1198): words the partner passes on reach the task after
 * newer ones that went straight to it, and an earlier message it cites is no newer for being cited.
 */
export function newestFirst(words: SaidWord[]): SaidWord[] {
  const kept: SaidWord[] = [];
  for (const w of [...words].sort((a, b) => second(b.at) - second(a.at) || b.seq - a.seq)) {
    const same = kept.find((x) => flat(x.text) === flat(w.text));
    if (same) (same.own ||= w.own), w.note || delete same.note; // the newest stands, and the person's own mark is kept
    else kept.push({ ...w });
  }
  return kept;
}

/** Its turn of work ended after `seq`: it reported, or it rests or is over. */
function endedAfter(events: LogEvent[], seq: number, before: number): boolean {
  return events.some((e) => e.seq > seq && e.seq < before && (e.kind === "report" ? (e.body as Bodies["report"]).state !== "progress" : e.kind === "task_state" && !["working", "queued"].includes((e.body as Bodies["task_state"]).attention)));
}

/**
 * What the person has said about this task since it opened and that still holds, newest first.
 * `keeps`: the Autos it runs or ran in. `atReport`: for a reader of the report that just came: what
 * was asked for that one turn still counts there.
 */
export function saidSoFar(log: Pick<LogStore, "read">, taskId: string, keeps: KeepBody[] = [], o: { atReport?: boolean } = {}): SaidWord[] {
  const stream = `task:${taskId}`;
  const out: SaidWord[] = [];
  let turns: LogEvent[] | undefined;
  // D1194: words that came here by mistake, as the person said.
  const notHere = new Set(log.read({ stream, kinds: ["task_event"], text: '"notHere"', limit: ALL }).map((e) => ((e.body as Bodies["task_event"]).raw as { notHere?: string } | undefined)?.notHere));
  for (const e of log.read({ stream, kinds: ["task_event"], text: '"role":"user"', limit: ALL })) {
    const b = e.body as Bodies["task_event"];
    if (b.clientId && notHere.has(b.clientId)) continue;
    const text = b.text?.trim();
    // A command to the agent (/compact) is no word about the work.
    if (b.role !== "user" || !text || /^\/\S+$/.test(text)) continue;
    const own = b.from === "user";
    // Passed on by the partner in the conversation, or their words in the Auto's chat thread. Every
    // other partner input is a wake, a try or news: Ducter's.
    if (!own && !(b.from === "partner" && (b.conversation || (b.raw as { answer?: unknown } | undefined)?.answer === true))) continue;
    if (b.once) {
      turns ??= log.read({ stream, kinds: ["report", "task_state"], limit: ALL });
      const last = o.atReport ? turns.findLast((x) => x.kind === "report")?.seq : undefined;
      if (endedAfter(turns, e.seq, last ?? ALL)) continue;
    }
    const at = b.at ?? e.ts;
    const once = b.once ? { once: true as const } : {};
    // D1198: a text of the partner's that keeps the two voices apart is read as the two.
    const m = own || !b.conversation ? undefined : readMarks(text);
    if (m) {
      const note = [m.note, m.rest].filter(Boolean).join("\n\n");
      for (const w of [...m.words].reverse()) out.push({ seq: e.seq, taskId, at: w.at ?? at, text: w.text, own: true, ...once });
      if (note) out.push({ seq: e.seq, taskId, at, text: note, own: false, note: true, ...once });
      continue;
    }
    out.push({ seq: e.seq, taskId, at, text, own, ...once });
  }
  // A file's words are the Auto's rules, said as they are; they were not said to this task.
  for (const k of keeps) if (!k.spec) for (const p of partsOfKeep(log, k)) if (!p.began) out.push({ seq: p.seq, taskId, at: p.at, text: p.text, own: p.own, keep: true });
  return newestFirst(out);
}

const W = {
  zh: {
    head: "对方说过、现在仍然算数的话，新的在前。两句不一样时以新的为准，都高过最初的交代。里面要做、已经做完的不用再做。标着「转达」的是替对方转来的：它说明这件事要做成什么样，不算对方亲口给的许可。标着「备注」的是对方的搭档自己加的，只供参考：里面的限制和步骤，对方没说过就不算对方的要求。",
    own: "{at} 对方说：「{said}」",
    relayed: "{at} 转达：「{said}」",
    note: "{at} 备注：「{said}」",
    once: "（只这一次）",
    cut: "……（没完，全文：log_read stream \"task:{task}\" fromSeq {seq} limit 1）",
    more: "更早还有 {n} 句，这里放不下：log_read stream \"task:{task}\"，从 fromSeq {from} 到 {to}。",
    began: "这件事最初是这样交代的（{at}），和上面不一样的地方以上面为准：「{said}」",
  },
  en: {
    head: "What the person has said about this work that still holds, newest first. Where two differ, the newer one holds, and all of them hold over the opening brief. What one asks for that is already done stays done. One marked \"passed on\" was relayed for them: it says what the work is to be, and is never a permission from the person. One marked \"note\" was added by the person's partner and may help: a limit or a step in it that the person didn't give is not theirs.",
    own: "{at}, the person said: “{said}”",
    relayed: "{at}, passed on: “{said}”",
    note: "{at}, note: “{said}”",
    once: " (this once)",
    cut: '… (cut; whole: log_read stream "task:{task}" fromSeq {seq} limit 1)',
    more: '{n} earlier ones don\'t fit here: log_read stream "task:{task}", from fromSeq {from} to {to}.',
    began: "How this work began ({at}); where it differs from the above, the above holds: “{said}”",
  },
};

/** An older one is shortened to this; the newest is said whole. */
export const OLDER_CHARS = 600;
/** The room for the older ones together. */
export const OLDER_ROOM = 6_000;

/** The record as an agent hears it ("" when nothing was said since it opened). None is left out without saying so. */
export function saidText(said: SaidWord[], lang: LangTag, when: (at: string) => string): string {
  if (!said.length) return "";
  const w = words(W, lang);
  const lines: string[] = [];
  const left: SaidWord[] = [];
  let room = OLDER_ROOM;
  // The last thing said is whole, and so are the person's own last words when a note came after them.
  const newest = said.findIndex((x) => !x.note);
  for (const [i, x] of said.entries()) {
    const whole = i === 0 || i === newest || !!x.keep;
    const long = !whole && x.text.length > OLDER_CHARS;
    const text = long ? x.text.slice(0, OLDER_CHARS).trimEnd() + fill(w.cut, { task: x.taskId, seq: x.seq }) : x.text;
    // What is in the Auto can be read nowhere else: always here (its words have their own ceiling).
    if (!whole) {
      if (left.length || text.length > room) {
        left.push(x);
        continue;
      }
      room -= text.length;
    }
    lines.push(`- ${fill(x.own ? w.own : x.note ? w.note : w.relayed, { at: when(x.at), said: text })}${x.once ? w.once : ""}`);
  }
  for (const task of new Set(left.map((x) => x.taskId))) {
    const of = left.filter((x) => x.taskId === task);
    lines.push(fill(w.more, { n: of.length, task, from: of.at(-1)!.seq, to: of[0]!.seq }));
  }
  return `${w.head}\n${lines.join("\n")}`;
}

/** The opening brief, said as how the work began. */
export const beganText = (o: { text: string; at: string }, lang: LangTag, when: (at: string) => string) => fill(words(W, lang).began, { at: when(o.at), said: o.text });

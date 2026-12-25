// D1155 (design/focus-window-states.md, "Words sent to a task"): the words a task was sent and hasn't got
// yet, as the Log says them. Words are on the Log before anything is tried with them (`owed`); each
// thing that happens to them later is one raw line naming their seq:
//   carried  the session took them (`unread`: into a turn already running, not seen by the agent yet;
//            `since`: a turn end up to there in its journal is from before)
//   read     the agent's own echo of them
//   settled  every turn since is over, so it had them (an agent that echoes nothing)
//   handedBack  its session ended, or its turn was stopped, before it read them
//   unsent   no session could be opened, so the agent never saw them (until the next one opens, `open`)
//   letGo    they won't be sent: their sender heard the error, or the task was cancelled
// So the queue is never kept anywhere else: it is what the Log says after a restart.
import type { Bodies, Delivery, LogEvent, MediaRef } from "@ducter/protocol";
import { slashKeepsFirst } from "./slash-first.ts";

export interface Owed {
  /** Where its words are in the Log: its id. */
  seq: number;
  text: string;
  from: NonNullable<Bodies["task_event"]["from"]>;
  media?: MediaRef[];
  conversation?: boolean;
  /** After the running turn, never into it. */
  queue?: boolean;
  /** Nobody hears a throw for these (or their sender was told they are taken): kept until they arrive. */
  keep: boolean;
  /** The person's answer to the task's question (#363): never given up, whatever refused it. */
  answer?: boolean;
  /** The agent may have them already: it is told so, so nothing is done twice. */
  maybe?: boolean;
  /** A session that ended had them, unread as far as anyone knows. */
  had?: boolean;
  /** Into a running turn: the input id its echo names, and whether that turn has ended since. */
  inputId?: string;
  settled?: boolean;
  /** Turn ends up to this event of its session's stream are from before it was taken: they settle nothing. */
  since?: number;
  /** What the person held (D325) when these were accepted: said before them. */
  after?: string[];
  /** What its sender hears. */
  done?: Delivery;
  err?: unknown;
}

/** What the Log's text is cut to; longer words are kept whole beside it. */
export const SAID_MAX = 16 * 1024;

export const MAYBE_HAD = "(You may have had this message already, just before your session was cut off. If you did, don't act on it a second time.)";

/** The words of several messages as one turn, in order. */
export const wordsOf = (batch: readonly Owed[]): string => batch.map((o) => (o.maybe && o.text.trim() ? slashKeepsFirst(o.text, MAYBE_HAD) : o.text)).filter((s) => s.trim()).join("\n\n");

/** The keys of the lines above: what a home that starts looks for (runner RECOVERY_KEYS). */
export const OWED_KEYS = ["owed", "carried", "handedBack", "unsent", "open", "letGo"] as const;

/** One task's accepted words from its Log lines (those with an OWED_KEYS key), oldest first. */
export function owedFrom(events: readonly LogEvent[]): { owed: Owed[]; unread: Owed[] } {
  const owed = new Map<number, Owed>();
  const unread = new Map<number, Owed>();
  const all = new Map<number, Owed>();
  for (const e of events) {
    if (e.kind !== "task_event") continue;
    const b = e.body as Bodies["task_event"];
    const raw = b.raw as { owed?: unknown; whole?: string; delivered?: string; answer?: boolean; carried?: unknown; unread?: unknown; since?: unknown; handedBack?: unknown; unsent?: unknown; open?: unknown; letGo?: unknown } | undefined;
    if (!raw || typeof raw !== "object") continue;
    if (b.role === "user" && raw.owed === true) {
      const o: Owed = {
        seq: e.seq, text: raw.whole ?? b.text ?? "", from: b.from ?? "user", keep: true, maybe: true,
        ...(b.media?.length ? { media: b.media } : {}), ...(b.conversation ? { conversation: true } : {}),
        ...(raw.delivered === "queue" ? { queue: true } : {}), ...(raw.answer ? { answer: true } : {}),
      };
      all.set(e.seq, o), owed.set(e.seq, o);
      continue;
    }
    // `carried` is also D1146's note of a record that came along, never a list.
    const seqs = (v: unknown) => (Array.isArray(v) ? (v as number[]) : []);
    for (const s of seqs(raw.carried)) {
      const o = all.get(s);
      owed.delete(s), unread.delete(s);
      if (o && typeof raw.unread === "string") (o.inputId = raw.unread), (o.since = typeof raw.since === "number" ? raw.since : undefined), unread.set(s, o);
    }
    for (const s of seqs(raw.handedBack)) if (all.has(s)) unread.delete(s), owed.set(s, Object.assign(all.get(s)!, { had: true }));
    for (const s of seqs(raw.unsent)) if (all.has(s)) all.get(s)!.maybe = false;
    if (raw.open) for (const o of owed.values()) o.maybe = true;
    for (const s of seqs(raw.letGo)) owed.delete(s), unread.delete(s);
  }
  const inOrder = (m: Map<number, Owed>) => [...m.values()].sort((a, b) => a.seq - b.seq);
  return { owed: inOrder(owed), unread: inOrder(unread) };
}

/** Of the words carried into a running turn, those the Log never says were read. */
export function stillUnread(unread: readonly Owed[], after: readonly LogEvent[]): Owed[] {
  const read = new Set<number>();
  for (const e of after) {
    const raw = (e.body as Bodies["task_event"]).raw as { read?: unknown; settled?: unknown } | undefined;
    for (const v of [raw?.read, raw?.settled]) if (Array.isArray(v)) for (const s of v as number[]) read.add(s);
  }
  return unread.filter((o) => !read.has(o.seq));
}

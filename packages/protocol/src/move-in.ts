// D869 phase 2: 从 ChatGPT 带进来 / Bring your AI along from ChatGPT, in the conversation
// (design/from-another-ai.md). A ChatGPT export the person sends (a zip, or its conversations
// file) is read on the home; what it would bring is one partner-level decision card (`moveIn`),
// and how the reading and the Go went is the `move_in` event, keyed by the message that carried
// the file. Clients draw the reading and nothing-found lines under that message, the card where
// the decision is, and the done line on the answered card.

/** One kind on the card: its line, and up to three examples under it. */
export interface MoveInSection {
  kind: "memories" | "instructions" | "projects" | "tasks" | "conversations";
  line: string;
  examples: string[];
}

/** The card's content (decision.moveIn), in the person's language when it was read. */
export interface MoveInAsk {
  /** Whose export: ChatGPT's (D869) or Claude.ai's (D-PENDING-CLAUDEAIIN). */
  from: "chatgpt" | "claude";
  /** The stored file it was read from (a media id). */
  media: string;
  /** Claude.ai's files sent one by one in the same message (memories.json, projects.json, …): read together with `media`. */
  more?: string[];
  head: string;
  sections: MoveInSection[];
  /** Said once under the sections: where it goes and what never leaves. */
  note: string;
}

/**
 * How one sent export went. The latest per `msgSeq` wins.
 * reading: being read now. empty: read, nothing to bring (no card). failed: it looked like an
 * export and couldn't be read (`line` says why; no card). ready: the card is `decisionId`.
 * bringing: Go was said and it is going in. done: what came of the Go (`line`), on the card.
 */
export interface MoveInBody {
  msgSeq: number;
  media: string;
  name?: string;
  /** Whose export it is, known from its files before it is read (absent: ChatGPT's, from an older home). */
  from?: "chatgpt" | "claude";
  state: "reading" | "empty" | "failed" | "ready" | "bringing" | "done";
  decisionId?: string;
  /** Ducter's own words for empty, failed and done, in the person's language. */
  line?: string;
  /** done: nothing was written (memory off, missing or signed out); the line says why and a new card follows. */
  noMem?: true;
  /** done: the counts behind the line. */
  kept?: { memories: number; waiting: number; instructions: boolean; drafts: number; askAgain: string[]; /** Claude.ai projects brought in, one note each. */ projects?: number };
}

/** A sent file worth reading as an export: a zip, or one of its files by its own name (Claude.ai's memories.json and projects.json too). */
export const MOVE_IN_NAME_RE = /(\.zip$)|(^(conversations(-\d+)?|memories|projects)\.json$)/i;

/**
 * The one Mem verb the Go needs: the partner's MemoryClient.add (packages/partner/src/memory.ts),
 * handed to core by the partner (core never imports the partner).
 */
export interface MoveInMemoryAdd {
  add(m: {
    title: string;
    content: string;
    importance?: number;
    provenance: { persona: string };
    id?: string;
    plain?: boolean;
    labels?: string[];
    unitType?: "fact" | "preference";
  }): Promise<({ ok: true } & { waiting?: string }) | { ok: false; reason: string; message: string; why?: string }>;
}

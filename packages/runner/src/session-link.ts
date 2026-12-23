// D1100 (design/link.md): a computer's side of the link to its home. What its sessions say goes into
// the journal first and up the socket second; the home asks for a session from a number and says
// how far it got. A request with an effect goes through the ledger, so the same one asked again
// after a cut is answered, never run twice.
import { JOURNAL_MAX_BYTES, READS, type LinkStore } from "@ducter/protocol/src/link-store.ts";

/** The version of this link both sides must say (hello, welcome) before either uses it. */
export const LINK = 2;
/** An idle session whose home stays away this long is closed (the home resumes it by id). */
export const IDLE_AWAY_MS = 30 * 60_000;

type Frame = { t?: string; key?: string; [k: string]: unknown };
type Request = { t: string; id?: number | string; op?: string; args?: any };

export interface SessionLink {
  /** A frame from the host: a session's words are kept and numbered, an answer is written down. */
  say(f: object): void;
  /** A request from the home; `run` answers through say(). */
  request(f: Request, run: (f: Request) => Promise<void>): Promise<void>;
  /** A frame of the link's own (from · ack · got). False: not one. */
  heard(f: Frame): boolean;
  up(send: (f: object) => void): void;
  down(): void;
  /** The sessions the home may ask for: running here, or ended with words it doesn't have. */
  held(alive: string[]): string[];
}

export function createSessionLink(o: {
  store: LinkStore;
  /** A session whose journal passed the limit: close it (its end is still said). */
  overflow(key: string): void;
  maxBytes?: number;
  log?(line: string): void;
}): SessionLink {
  const { journal, ledger } = o.store;
  const max = o.maxBytes ?? JOURNAL_MAX_BYTES;
  let sink: ((f: object) => void) | undefined;
  /** Sessions the home asked for on this socket, and the last number sent to it. */
  const streaming = new Map<string, number>();
  const ended = new Set<string>();
  const full = new Set<string>();
  /** Sessions the home gave up: what they still say as they close is nobody's. */
  const dropped = new Set<string>();
  /** Requests in the ledger running now. */
  const open = new Set<string>();

  // What an earlier process left behind: its sessions ended with it. The home gets their last words,
  // then an end that says why, and resumes them by id.
  for (const key of journal.keys()) {
    const last = journal.since(key, journal.last(key) - 1)[0];
    if (last?.frame.t !== "end") journal.append(key, { t: "end", key, offline: true, error: "Ducter restarted on that computer" });
    ended.add(key);
  }

  const send = (key: string, n: number, frame: object) => {
    sink!({ ...frame, n });
    streaming.set(key, n);
  };
  const forgetWhenRead = (key: string, n: number) => {
    if (ended.has(key) && n >= journal.last(key)) journal.forget(key), ended.delete(key), streaming.delete(key), full.delete(key);
  };

  return {
    say(f0) {
      const f = f0 as Frame;
      if (f.key && (f.t === "ev" || f.t === "end" || f.t === "perm")) {
        if (dropped.has(f.key)) return void (f.t === "end" && dropped.delete(f.key));
        const n = journal.append(f.key, f);
        if (f.t === "end") ended.add(f.key);
        if (sink && streaming.has(f.key)) send(f.key, n, f);
        else if (!full.has(f.key) && journal.bytes(f.key) > max) {
          full.add(f.key);
          o.log?.(`a session kept more than ${Math.round(max / 1024 / 1024)} MB for a home that is away: closed`);
          o.overflow(f.key);
        }
        return;
      }
      if (f.t === "res" && typeof f.id === "string" && open.delete(f.id)) {
        const { t: _t, id, ...answer } = f as { t: string; id: string };
        ledger.done(id, answer);
      }
      sink?.(f);
    },
    async request(f, run) {
      if (typeof f.id !== "string" || READS.has(f.op ?? "")) return run(f);
      const was = ledger.begin(f.id, f.op ?? "");
      if (was.state === "new") {
        open.add(f.id);
        const key = f.op === "close" && typeof f.args?.key === "string" ? f.args.key : undefined;
        if (key && !ended.has(key) && journal.last(key)) dropped.add(key);
        await run(f);
        if (key) journal.forget(key), ended.delete(key), streaming.delete(key);
      } else if (was.state === "done") sink?.({ t: "res", id: f.id, ...((was.answer as object | undefined) ?? { ok: true, result: null }) });
      else if (was.state === "interrupted") sink?.({ t: "res", id: f.id, ok: false, interrupted: true, error: `Ducter restarted on this computer in the middle of ${f.op}: whether it finished is unknown` });
      // running: its answer goes up when it is done.
    },
    heard(f) {
      if (f.t === "from" && typeof f.key === "string" && typeof f.n === "number") {
        const key = f.key;
        journal.ack(key, f.n);
        streaming.set(key, f.n);
        for (;;) {
          const more = journal.since(key, streaming.get(key)!);
          if (!more.length || !sink) break;
          for (const m of more) send(key, m.n, m.frame);
        }
        forgetWhenRead(key, f.n);
        return true;
      }
      if (f.t === "ack" && typeof f.key === "string" && typeof f.n === "number") {
        journal.ack(f.key, f.n);
        forgetWhenRead(f.key, f.n);
        return true;
      }
      if (f.t === "got" && typeof f.id === "string") return ledger.forget(f.id), true;
      return false;
    },
    up(s) {
      sink = s;
      streaming.clear();
    },
    down() {
      sink = undefined;
      streaming.clear();
    },
    held: (alive) => [...new Set([...alive, ...journal.keys()])],
  };
}

// D293: what keeps a worker's one socket to its home honest. Two small pieces, each driven by an
// injected clock so tests run them with a fake one:
// - the pinger: a ping every 15 s; no answer of any kind for 45 s closes the socket (a laptop that
//   changed Wi-Fi leaves it half-open), and a tick that comes much later than it should means the
//   computer slept, so the socket is redialled at once instead of waiting out the 45 s; a tick late
//   by less than the home's own 45 s (this computer busy, or a short nap) only pings and looks again
//   a few seconds later (D-PENDING-LINK, research/316: a late tick alone used to cut a live socket);
// - the hold: after a drop the worker keeps its sessions for 2 minutes and keeps what they say;
//   back in time, the home reattaches them and gets what it missed; past the grace they close and
//   the home resumes them by id later (as before D293).

import { format } from "node:util";

export const PING_MS = 15_000;
export const DEAD_MS = 45_000;
export const HOLD_MS = 120_000;
/** A tick this much later than due: the computer was asleep, or too busy to run its timers. */
const SLEPT_MS = 10_000;
/** D-PENDING-LINK: after a late tick the home has this long to prove the socket is alive. */
export const PROVE_MS = 5_000;
/** What a hold keeps while the socket is down; past it, the grace ends early (the home resumes by id). */
const HOLD_MAX_FRAMES = 5000;

export interface Clock {
  now(): number;
  setTimeout(fn: () => void, ms: number): unknown;
  clearTimeout(t: unknown): void;
}

export const realClock: Clock = {
  now: () => Date.now(),
  setTimeout: (fn, ms) => {
    const t = setTimeout(fn, ms);
    (t as any).unref?.();
    return t;
  },
  clearTimeout: (t) => clearTimeout(t as ReturnType<typeof setTimeout>),
};

/**
 * Pings while the socket is open. kill(why) when the home stopped answering ("silent") or the
 * computer just woke ("woke"); heard() on every frame from the home.
 */
export function createPinger(o: { clock: Clock; ping(): void; kill(why: "silent" | "woke"): void; pingMs?: number; deadMs?: number; proveMs?: number; stalled?(lateMs: number): void }) {
  const every = o.pingMs ?? PING_MS;
  const dead = o.deadMs ?? DEAD_MS;
  let heardAt = 0;
  let dueAt = 0;
  let timer: unknown;
  let on = false;
  const tick = () => {
    if (!on) return;
    const now = o.clock.now();
    const late = now - dueAt;
    // Late by the home's own dead time or more: it has surely let this socket go; dial again now.
    if (late >= dead) return stop(), o.kill("woke");
    // Late by less: this computer slept briefly or was too busy to run timers (its frames from the
    // home may be waiting unread). Not a verdict: ping, and look again once they could be read.
    if (late > SLEPT_MS) {
      o.stalled?.(late);
      const prove = o.proveMs ?? PROVE_MS;
      try {
        o.ping();
      } catch {}
      dueAt = now + prove;
      timer = o.clock.setTimeout(tick, prove);
      return;
    }
    if (now - heardAt > dead) return stop(), o.kill("silent");
    try {
      o.ping();
    } catch {}
    dueAt = now + every;
    timer = o.clock.setTimeout(tick, every);
  };
  const stop = () => {
    on = false;
    o.clock.clearTimeout(timer);
  };
  return {
    start() {
      on = true;
      heardAt = o.clock.now();
      dueAt = heardAt + every;
      timer = o.clock.setTimeout(tick, every);
    },
    heard: () => void (heardAt = o.clock.now()),
    stop,
  };
}

/**
 * Sessions through a drop. send() goes to the socket when it is up, else is kept (only what
 * sessions say: an answer to a request went with the socket). down() starts the grace; up(send)
 * flushes what was kept, in order. Past the grace (or too much kept), expire() closes the sessions.
 */
export function createHold(o: { clock: Clock; expire(): void | Promise<void>; graceMs?: number; maxFrames?: number }) {
  let sink: ((f: object) => void) | undefined;
  const kept: { key?: string; f: object }[] = [];
  let timer: unknown;
  let holding = false;
  const end = () => {
    o.clock.clearTimeout(timer);
    holding = false;
    kept.length = 0;
    void o.expire();
  };
  return {
    send(f: object) {
      if (sink) return sink(f);
      const t = (f as { t?: string }).t;
      if (!holding || (t !== "ev" && t !== "end" && t !== "cdp")) return;
      kept.push({ key: (f as { key?: string }).key, f });
      if (kept.length > (o.maxFrames ?? HOLD_MAX_FRAMES)) end();
    },
    /** The socket is gone: hold the sessions (if there are any) for the grace. */
    down(sessions: number) {
      sink = undefined;
      if (holding || !sessions) return;
      holding = true;
      timer = o.clock.setTimeout(end, o.graceMs ?? HOLD_MS);
    },
    /** Keys the home should keep: the sessions alive here plus any whose last words are still kept. */
    held(alive: string[]): string[] {
      return [...new Set([...alive, ...kept.map((k) => k.key).filter((k): k is string => !!k)])];
    },
    holding: () => holding,
    /** The home said welcome: flush, in order, and send straight on from now. */
    up(send: (f: object) => void) {
      o.clock.clearTimeout(timer);
      holding = false;
      sink = send;
      for (const k of kept.splice(0)) send(k.f);
    },
  };
}

/**
 * D-PENDING-LINK: the wait before the next dial: the backoff with "equal jitter" (half fixed, half
 * random), so the workers of a home that just restarted don't all dial in the same second.
 */
export function jittered(ms: number, rand: () => number = Math.random): number {
  return Math.round(ms / 2 + rand() * (ms / 2));
}

/** "3 h 2 m", "1 m 32 s", "4 s": how long, for a log line. */
export function spanOf(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return `${s} s`;
  if (s < 3600) return `${Math.floor(s / 60)} m ${s % 60} s`;
  return `${Math.floor(s / 3600)} h ${Math.floor((s % 3600) / 60)} m`;
}

/** Why a socket closed, from its close event and what this side meant by closing it. */
export function closeCause(e: { code?: number; reason?: string } | undefined, ours?: string): string {
  if (ours) return ours;
  const code = e?.code;
  const reason = (e?.reason ?? "").trim();
  return `close ${code ?? "?"}${reason ? ` ${reason}` : ""}`;
}

/**
 * D-PENDING-LINK: one outage, said twice: once when the link goes (its cause and how long it had
 * been up) and once when it is back (how long it was down and how many dials it took), never a line
 * per retry (research/316: 2,039 of a worker log's 2,241 lines were retries, none with a time).
 */
export function createOutage(o: { clock: Pick<Clock, "now">; down(cause: string, upFor: string | undefined): void; back(after: string, tries: number, cause: string): void }) {
  let upSince: number | undefined;
  let open: { since: number; tries: number; cause: string } | undefined;
  return {
    /** The home said welcome on a new socket. */
    up() {
      const now = o.clock.now();
      if (open) o.back(spanOf(now - open.since), open.tries, open.cause);
      open = undefined;
      upSince = now;
    },
    /** A socket closed (or a dial failed): the outage starts, or one more dial failed in it. */
    closed(cause: string) {
      const now = o.clock.now();
      if (open) {
        open.tries++;
        return;
      }
      open = { since: now, tries: 1, cause };
      o.down(cause, upSince === undefined ? undefined : spanOf(now - upSince));
      upSince = undefined;
    },
    outage: () => (open ? { ...open } : undefined),
  };
}

/**
 * D-PENDING-LINK: every line this process writes to a log file starts with its ISO time (a worker's
 * stdout and stderr under launchd or systemd go to a file that had none). Wraps `write` in place.
 */
export function stampLines(stream: { write(c: unknown, ...rest: unknown[]): boolean }, now: () => Date = () => new Date()): void {
  const original = stream.write.bind(stream) as (c: unknown, ...rest: unknown[]) => boolean;
  let atStart = true;
  stream.write = (chunk: unknown, ...rest: unknown[]) => {
    const text = typeof chunk === "string" ? chunk : chunk instanceof Uint8Array ? new TextDecoder().decode(chunk) : undefined;
    if (text === undefined || !text) return original(chunk, ...rest);
    const stamp = `${now().toISOString()} `;
    let out = "";
    for (const part of text.split(/(?<=\n)/)) {
      out += (atStart ? stamp : "") + part;
      atStart = part.endsWith("\n");
    }
    return original(out, ...rest);
  };
}

/**
 * Bun's console writes past process.stdout.write, so a stamped stream alone leaves console lines
 * bare: the console's four writers go through the (stamped) streams instead, formatted as before.
 */
export function stampConsole(c: Pick<Console, "log" | "info" | "warn" | "error"> = console, out: { write(c: unknown): boolean } = process.stdout, err: { write(c: unknown): boolean } = process.stderr): void {
  c.log = (...a: unknown[]) => void out.write(`${format(...a)}\n`);
  c.info = (...a: unknown[]) => void out.write(`${format(...a)}\n`);
  c.warn = (...a: unknown[]) => void err.write(`${format(...a)}\n`);
  c.error = (...a: unknown[]) => void err.write(`${format(...a)}\n`);
}

/**
 * D-PENDING-LINK: how long a dial may take to open. Bun's WebSocket has no deadline of its own: a
 * proxy or middlebox that takes the TCP connection and never answers the upgrade left the worker
 * "connecting" with nothing in its log (research/316, measured: still CONNECTING after 3 s, no error).
 */
export const DIAL_MS = 30_000;

/** Calls give_up() unless opened() comes within ms; returns opened (call it on open, or on close). */
export function dialDeadline(o: { clock: Pick<Clock, "setTimeout" | "clearTimeout">; giveUp(): void; ms?: number }): () => void {
  let done = false;
  const timer = o.clock.setTimeout(() => {
    if (done) return;
    done = true;
    o.giveUp();
  }, o.ms ?? DIAL_MS);
  return () => {
    done = true;
    o.clock.clearTimeout(timer);
  };
}

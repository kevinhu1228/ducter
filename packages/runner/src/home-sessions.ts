// D1100 phase 2 (design/link.md, "The holder"): the home's own sessions through the holder on its own
// computer, as a worker's reach the home: the same frames, numbers and requests, with no network
// between. So a home that restarts or is updated takes its sessions up again where the Log stopped.
import { heardError, UnansweredError, type HarnessPort, type WorkerLink, type WorkerSessionFrame } from "@ducter/protocol/src/internal.ts";
import { unpackSkills } from "./skill-ship.ts";
import type { Holders } from "./holders.ts";
import { remoteHarness } from "./remote.ts";

/** The name the home's own computer has in session_links. */
export const HOME = "home";

/** Starts Ducter's side of the holders; `lost` is told when one of them died. */
export type OpenHolders = (o: { lost(): void }) => Holders;

export interface HomeSessions {
  /** start and attach through the holder, everything else the local port's own. */
  harness: HarnessPort;
  /** The holders already here are reached; their sessions not in `known` are nobody's and close. */
  find(known: ReadonlySet<string>): Promise<void>;
  sessions: Holders["sessions"];
  /** This home leaves; its sessions stay. */
  close(): void;
}

export function createHomeSessions(o: { open: OpenHolders; local: HarnessPort; dataDir: string }): HomeSessions {
  const subs = new Map<string, { fn: (f: WorkerSessionFrame) => void; n: number }>();
  const waiting = new Map<string, { resolve(v: unknown): void; reject(e: Error): void; timer: ReturnType<typeof setTimeout> }>();
  const boot = crypto.randomUUID();
  let next = 0;

  const holders = o.open({
    // A new holder has the last words of the sessions that ended with the old one: ask for them on.
    lost: () => {
      for (const [key, s] of subs) if (!holders.heard({ t: "from", key, n: s.n } as never)) s.fn({ t: "end", key, offline: true } as WorkerSessionFrame);
    },
  });
  holders.up((f0) => {
    const f = f0 as { t?: string; id?: string; key?: string; n?: number; ok?: boolean; result?: unknown; error?: string; gone?: true };
    if (f.t === "res" && f.id) {
      const w = waiting.get(f.id);
      holders.heard({ t: "got", id: f.id } as never);
      if (!w) return;
      waiting.delete(f.id);
      clearTimeout(w.timer);
      if (f.ok) w.resolve(f.result);
      else w.reject(heardError(f));
      return;
    }
    const s = f.key ? subs.get(f.key) : undefined;
    if (!s || (f.n !== undefined && f.n <= s.n)) return;
    if (f.n !== undefined) s.n = f.n;
    s.fn(f as unknown as WorkerSessionFrame);
  });

  const link: WorkerLink = {
    id: HOME,
    name: "this computer",
    online: () => true,
    numbered: () => true,
    onOnline: () => () => {},
    call<T>(op: string, args: unknown, ms = 120_000, once?: string): Promise<T> {
      // The skill folders are already here; a copy by their hash, as a worker makes.
      if (op === "skills_put") return Promise.resolve({ paths: unpackSkills(o.dataDir, (args as { items: never }).items) } as T);
      const id = once ?? `${boot}:${++next}`;
      return new Promise<T>((resolve, reject) => {
        const timer = setTimeout(() => (waiting.delete(id), reject(new UnansweredError(`no answer to ${op} in ${Math.round(ms / 1000)} s`))), ms);
        waiting.set(id, { resolve: resolve as (v: unknown) => void, reject, timer });
        if (!holders.request({ t: "req", id, op, args })) {
          waiting.delete(id);
          clearTimeout(timer);
          reject(new Error(`unknown op ${op}`));
        }
      });
    },
    onSession(key, fn, from = 0) {
      subs.set(key, { fn, n: from });
      holders.heard({ t: "from", key, n: from } as never);
      return () => subs.get(key)?.fn === fn && subs.delete(key);
    },
    ack: (key, n) => void holders.heard({ t: "ack", key, n } as never),
  };
  const through = remoteHarness(link);

  return {
    harness: { ...o.local, start: (spec) => (holders.stays(spec.cwd) ? o.local.start(spec) : through.start(spec)), attach: through.attach! },
    async find(known) {
      await holders.find();
      for (const key of holders.held()) if (!known.has(key)) holders.request({ t: "req", id: `${boot}:nobody:${key}`, op: "close", args: { key } });
    },
    sessions: () => holders.sessions(),
    close: () => holders.close(),
  };
}

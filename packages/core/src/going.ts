// D1099: 还没完的 / Still going: a finished round is not a finished piece of work. A task the person
// keeps talking to reports done after every round, and each report used to fold it away with the
// finished, to be searched for again. It stays in front while the person is in it: they answered
// its done GOING_ROUNDS times or more and last wrote to it within GOING_MS, or they said so
// themselves (还没完，留在前面 / Keep it going). 这件做完了 / Mark as finished lets it go.
// Kept in <dataDir>/going.json: facts counted from the Log as it grows, never a guess at meaning.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import type { Bodies, LogEvent, TaskCard } from "@ducter/protocol";
import type { LogStore } from "@ducter/protocol/src/internal.ts";

/** On hel (12-12 to 12-22) 17 tasks were typed into: one had 16 of its dones answered, one 2, the rest 0 or 1. */
export const GOING_ROUNDS = 2;
export const GOING_MS = 3 * 24 * 3600_000;
/** What was only counted is forgotten after this quiet; what the person set stays. */
const FORGET_MS = 14 * 24 * 3600_000;

interface Row {
  /** Dones the person answered in the task itself. */
  rounds: number;
  /** Their last words typed into it (ms). */
  at: number;
  /** Its newest report is a done nobody answered yet. */
  done?: true;
  /** They said it is still going. */
  set?: true;
}

export interface Going {
  is(taskId: string): boolean;
  /** The person's word: still going, or finished (the count starts again). */
  set(taskId: string, on: boolean): void;
  event(e: LogEvent): void;
  /** Once, on a home that never counted: the tasks at hand that reported done more than once. */
  backfill(cards: TaskCard[]): Promise<void>;
}

export function createGoing(d: { dataDir: string; now: () => number; log: Pick<LogStore, "read">; changed?: () => void }): Going {
  const file = join(d.dataDir, "going.json");
  let rows: Record<string, Row> = {};
  let counted = existsSync(file);
  if (counted)
    try {
      const j = JSON.parse(readFileSync(file, "utf8")) as { tasks?: Record<string, Row> };
      for (const [id, r] of Object.entries(j.tasks ?? {})) if (r && Number.isFinite(r.rounds) && Number.isFinite(r.at)) rows[id] = r;
    } catch {
      rows = {};
      counted = false;
    }
  const save = () => {
    const now = d.now();
    for (const [id, r] of Object.entries(rows)) if (!r.set && now - r.at > FORGET_MS) delete rows[id];
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(`${file}.tmp`, JSON.stringify({ version: 1, tasks: rows }) + "\n", { mode: 0o600 });
    renameSync(`${file}.tmp`, file);
  };
  const row = (id: string, at: number): Row => (rows[id] ??= { rounds: 0, at });
  /** True when it changed something worth keeping. */
  const take = (e: Pick<LogEvent, "kind" | "body" | "ts">): string | undefined => {
    const at = Date.parse(e.ts);
    if (e.kind === "report") {
      const b = e.body as Bodies["report"];
      if (b.state !== "done") return;
      const r = row(b.taskId, at);
      if (r.done) return;
      r.done = true;
      return b.taskId;
    }
    if (e.kind !== "task_event") return;
    const b = e.body as Bodies["task_event"];
    if (b.role !== "user" || b.from !== "user") return;
    const r = row(b.taskId, at);
    r.at = at;
    if (r.done) r.rounds++, delete r.done;
    return b.taskId;
  };
  const is = (id: string) => {
    const r = rows[id];
    return !!r && (!!r.set || (r.rounds >= GOING_ROUNDS && d.now() - r.at < GOING_MS));
  };
  return {
    is,
    set(id, on) {
      if (on) row(id, d.now()).set = true;
      else delete rows[id];
      save();
      d.changed?.();
    },
    event(e) {
      const id = take(e);
      if (id) save(), d.changed?.();
    },
    async backfill(cards) {
      if (counted) return;
      counted = true;
      const since = d.now() - GOING_MS;
      for (const c of cards) {
        if (Date.parse(c.updatedAt) < since) continue;
        // A turn of the loop between tasks: a long task's rows are walked for the person's words.
        await new Promise((r) => setTimeout(r, 0));
        const stream = `task:${c.taskId}`;
        const dones = d.log.read({ stream, kinds: ["report"], text: '"state":"done"' });
        if (dones.length < GOING_ROUNDS) continue;
        const said = d.log.read({ stream, kinds: ["task_event"], text: '"role":"user","from":"user"' });
        if (!said.length || rows[c.taskId]?.set) continue;
        delete rows[c.taskId]; // counted live meanwhile: counted once, from the Log
        for (const e of [...dones, ...said].sort((a, b) => a.seq - b.seq)) take(e);
      }
      save();
      d.changed?.();
    },
  };
}

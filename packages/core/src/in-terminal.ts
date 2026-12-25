// D1161: 在你的终端里接着做 / Continue in your terminal (design/hand-to-ducter.md, "The other way").
// The person opens a task's own session in their terminal and goes on there. Two writers would garble
// one conversation for both, so it is lent, never shared: Ducter closes its side first (`closing`),
// says the person has it (`yours`), and what anything in Ducter would have said to it meanwhile waits
// here. 接回来 / Take it back waits until it is closed there (`returning`), puts what was said there
// on the task's record, and then says what waited. Kept in <dataDir>/in-terminal.json.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { harnessName, type Bodies, type LogEvent, type TaskCard } from "@ducter/protocol";
import { accountEnv } from "@ducter/protocol/src/accounts.ts";
import { terminalCommand, terminalOffered, type TaskTerminal, type TerminalAnswer, type TerminalState, type TerminalWhy } from "@ducter/protocol/src/in-terminal.ts";
import type { LogStore, Runner } from "@ducter/protocol/src/internal.ts";
import { createLocalAgents, LOCAL_AGENTS, OPEN_RECENT_MS, type LocalAgent, type LocalAgents } from "./local-agents/index.ts";
import { taskStream } from "./registry.ts";
import type { SessionTurn } from "./local-agents/agents.ts";

/** How often a session being given back is looked at. */
export const TERMINAL_LOOK_MS = 5_000;
/** Turns taken back at most, and the longest of each. */
const TURNS_MAX = 200;
const TEXT_MAX = 16 * 1024;

/** One look at a session on the computer it is on. `now` is that computer's own clock. */
export interface SessionLook {
  now: number;
  cwd?: string;
  /** Something has it open there. */
  open?: "running" | "recent";
  /** When its record was last written (ms). */
  written?: number;
  /** What was said in it after `since`. */
  turns: SessionTurn[];
  /** What points the agent at this session's account, when it isn't the person's usual one. */
  env?: Record<string, string>;
  windows?: true;
}
export interface LookAsk {
  agent: string;
  id: string;
  account?: number;
  since?: number;
}

/** The look itself, on the home and on a computer for tasks alike. Read only, this one session. */
export function sessionLook(dataDir: string, a: LookAsk, o: { reader?: LocalAgents; now?: () => number; home?: string } = {}): SessionLook {
  if (!(LOCAL_AGENTS as readonly string[]).includes(a.agent)) throw new Error(`unknown agent ${a.agent}`);
  const agent = a.agent as LocalAgent;
  const env = accountEnv(dataDir, agent, a.account);
  const reader = o.reader && !Object.keys(env).length ? o.reader : createLocalAgents({ home: o.home ?? process.env.DUCTER_OUTSIDE_HOME ?? homedir(), env: { ...(o.home || process.env.DUCTER_OUTSIDE_HOME ? {} : process.env), ...env } });
  const s = reader.summary(agent, a.id);
  const open = reader.openNow(agent, a.id);
  const written = s ? Date.parse(s.updatedAt) : NaN;
  return {
    now: (o.now ?? Date.now)(),
    ...(s?.cwd ? { cwd: s.cwd } : {}),
    ...(open ? { open } : {}),
    ...(Number.isFinite(written) ? { written } : {}),
    turns: a.since === undefined ? [] : reader.history(agent, a.id, { turns: TURNS_MAX }).filter((t) => t.at && Date.parse(t.at) > a.since!).map((t) => ({ ...t, text: t.text.slice(0, TEXT_MAX) })),
    ...(Object.keys(env).length ? { env } : {}),
    ...(process.platform === "win32" ? { windows: true as const } : {}),
  };
}

type SendArgs = Parameters<Runner["send"]>;
interface Row {
  at: string;
  state: TerminalState;
  agent: string;
  sessionId: string;
  account?: number;
  device: string;
  command: string;
  /** From when what is said there is new, on that computer's clock. */
  since: number;
  /** Its running turn was asked to stop. */
  stopped?: true;
  /** What was said to it meanwhile, in order, as `send` had it. */
  held: SendArgs[];
}

export interface InTerminal {
  of(taskId: string): TaskTerminal | undefined;
  /** 在你的终端里接着做 / Continue in your terminal. */
  take(taskId: string): Promise<TerminalAnswer>;
  /** 接回来 / Take it back. sure: the person says it is closed there. */
  back(taskId: string, sure?: boolean): Promise<TerminalAnswer>;
  event(e: LogEvent): void;
  /** The runner as everything else in Ducter has it: nothing reaches a lent session. */
  guard<R extends Runner>(r: R): R;
  /** Looks now at what is on its way (tests; the timer does it every few seconds). */
  lookNow(): Promise<void>;
  start(): void;
  stop(): void;
}

export const LENT = "The user has this task open in their own terminal. It has to come back first (接回来 / Take it back, on the task).";

export function createInTerminal(d: {
  dataDir: string;
  now: () => number;
  log: Pick<LogStore, "read" | "append">;
  card: (taskId: string) => TaskCard | undefined;
  /** The runner itself, unguarded. */
  runner: () => Runner | undefined;
  look: (device: string, a: LookAsk) => Promise<SessionLook>;
  changed?: () => void;
}): InTerminal {
  const file = join(d.dataDir, "in-terminal.json");
  let rows: Record<string, Row> = {};
  if (existsSync(file))
    try {
      const j = JSON.parse(readFileSync(file, "utf8")) as { tasks?: Record<string, Row> };
      for (const [id, r] of Object.entries(j.tasks ?? {})) if (r && typeof r.sessionId === "string" && typeof r.command === "string") rows[id] = { ...r, held: Array.isArray(r.held) ? r.held : [] };
    } catch (err) {
      console.warn("[terminal] what is in the person's terminal couldn't be read:", (err as Error).message);
    }
  const save = () => {
    mkdirSync(d.dataDir, { recursive: true });
    writeFileSync(`${file}.tmp`, JSON.stringify({ version: 1, tasks: rows }) + "\n", { mode: 0o600 });
    renameSync(`${file}.tmp`, file);
    d.changed?.();
  };
  const busy = new Map<string, Promise<TerminalAnswer>>();
  /** One thing at a time per task: a second tap hears the first one's answer. */
  const once = (id: string, fn: () => Promise<TerminalAnswer>) => {
    const p = busy.get(id) ?? fn().finally(() => busy.delete(id));
    busy.set(id, p);
    return p;
  };
  const no = (taskId: string, why: TerminalWhy): TerminalAnswer => ({ t: "task_terminal", taskId, ok: false, why });
  const yes = (taskId: string): TerminalAnswer => ({ t: "task_terminal", taskId, ok: true });

  /** Its newest session with the agent it is on, and the account that has it. */
  const sessionOf = (c: TaskCard) => {
    const raws = d.log.read({ stream: taskStream(c.taskId), kinds: ["task_event"], has: ["sessionId", "accountMoved"], limit: 50_000 }).map((e) => (e.body as Bodies["task_event"]).raw as { sessionId?: unknown; harness?: unknown; cwd?: unknown; accountMoved?: { to?: unknown } } | undefined);
    const s = raws.findLast((r) => typeof r?.sessionId === "string" && (r.harness ?? c.harness) === c.harness);
    if (!s) return undefined;
    const moved = raws.findLast((r) => r?.accountMoved)?.accountMoved?.to;
    const open = d.log.read({ stream: taskStream(c.taskId), kinds: ["task_open"], limit: 50 }).at(-1)?.body as Bodies["task_open"] | undefined;
    const account = typeof moved === "number" ? moved : open?.account;
    return { id: s.sessionId as string, ...(typeof s.cwd === "string" ? { cwd: s.cwd } : {}), ...(account && account > 1 ? { account } : {}) };
  };
  const look = async (device: string, a: LookAsk): Promise<SessionLook | TerminalWhy> => {
    try {
      return await d.look(device, a);
    } catch (err) {
      return /unknown op/.test((err as Error).message) ? "old" : "away";
    }
  };

  /** Ducter's side: closed yet? A session at work is stopped once; then the runner lets it go. */
  async function settle(id: string): Promise<void> {
    const row = rows[id];
    const c = d.card(id);
    if (row?.state !== "closing" || !c) return;
    const r = d.runner();
    const mine = () => {
      if (rows[id] !== row || row.state !== "closing") return;
      row.state = "yours";
      save();
    };
    if (c.residency === "parked") return mine();
    if (c.residency === "hot" && !row.stopped) {
      row.stopped = true;
      save();
      await r?.interrupt(id).catch(() => undefined);
    }
    // A runner that can let one go now does; else its session closes by itself once it has been quiet.
    if (r?.letGo && (await r.letGo(id).catch(() => ({ ok: false }))).ok) mine();
    else if (d.card(id)?.residency === "parked") mine();
  }

  async function finish(id: string, l: SessionLook) {
    const row = rows[id]!;
    delete rows[id];
    save();
    const c = d.card(id);
    const say = (body: Omit<Bodies["task_event"], "taskId">, origin: "user" | "task" | "system") => d.log.append({ ...(c?.persona ? { persona: c.persona } : {}), stream: taskStream(id), origin, kind: "task_event", body: { taskId: id, ...body } });
    if (l.turns.length) {
      say({ role: "system", from: "ducter", text: `the user went on in their own terminal (${harnessName(row.agent)}); what was said there follows`, raw: { terminal: { agent: row.agent, turns: l.turns.length } } }, "system");
      for (const t of l.turns) say({ role: t.role, ...(t.role === "user" ? { from: "user" as const } : {}), text: t.text, raw: { outside: true, terminal: true, ...(t.at ? { at: t.at } : {}) } }, t.role === "user" ? "user" : "task");
    }
    await sayHeld(id, row);
  }
  async function sayHeld(id: string, row: Row) {
    for (const a of row.held) {
      const args = a.map((x) => x ?? undefined) as SendArgs; // JSON keeps an absent argument as null
      args[6] = { ...args[6], keep: true };
      try {
        await d.runner()?.send(...args);
      } catch (err) {
        console.warn(`[terminal] what waited for ${id} couldn't be said:`, (err as Error).message);
      }
    }
  }

  async function giveBack(id: string, sure: boolean): Promise<TerminalAnswer> {
    const row = rows[id];
    if (!row) return yes(id);
    // Not theirs yet: it was never opened there.
    if (row.state === "closing") {
      delete rows[id];
      save();
      await sayHeld(id, row);
      return yes(id);
    }
    const l = await look(row.device, { agent: row.agent, id: row.sessionId, since: row.since, ...(row.account ? { account: row.account } : {}) });
    if (typeof l === "string") return no(id, l);
    // Claude Code says which sessions its processes have open. The others only leave a record written
    // lately ("recent"): Ducter's own last words to it, before it was theirs, don't count.
    const open = l.open === "running" || (row.agent !== "claude-code" && l.open === "recent" && !sure && (l.written ?? 0) > row.since && l.now - (l.written ?? 0) < OPEN_RECENT_MS);
    if (rows[id] !== row) return yes(id);
    if (open) {
      if (row.state !== "returning") (row.state = "returning"), save();
      return yes(id);
    }
    await finish(id, l);
    return yes(id);
  }

  let timer: ReturnType<typeof setInterval> | undefined;
  const guarded = new WeakMap<object, unknown>();
  const self: InTerminal = {
    of(id) {
      const r = rows[id];
      if (!r) return undefined;
      return { state: r.state, at: r.at, ...(r.state === "closing" ? {} : { command: r.command }), ...(r.agent === "claude-code" ? {} : { unsure: true as const }), ...(r.held.length ? { held: r.held.length } : {}) };
    },
    take: (id) =>
      once(id, async () => {
        if (rows[id]) return yes(id);
        const c = d.card(id);
        if (!c || ["dropped", "superseded"].includes(c.attention)) return no(id, "over");
        if (c.residency === "archived") return no(id, "gone");
        if (c.residency === "provisioning" || c.attention === "queued") return no(id, "not_started");
        if (!terminalOffered(c)) return no(id, "agent");
        const s = sessionOf(c);
        if (!s) return no(id, "not_started");
        const device = c.place.device || "local";
        const l = await look(device, { agent: c.harness, id: s.id, ...(s.account ? { account: s.account } : {}) });
        if (typeof l === "string") return no(id, l);
        const cwd = l.cwd ?? s.cwd;
        const command = cwd && terminalCommand({ harness: c.harness, sessionId: s.id, cwd, ...(l.env ? { env: l.env } : {}), ...(l.windows ? { windows: true } : {}) });
        if (!command) return no(id, "gone");
        rows[id] = { at: new Date(d.now()).toISOString(), state: "closing", agent: c.harness, sessionId: s.id, ...(s.account ? { account: s.account } : {}), device, command, since: l.now, held: [] };
        save();
        await settle(id);
        return yes(id);
      }),
    back: (id, sure = false) => once(id, () => giveBack(id, sure)),
    event(e) {
      if (e.kind !== "task_state") return;
      const b = e.body as Bodies["task_state"];
      const row = rows[b.taskId];
      if (!row) return;
      if (b.attention === "dropped" || b.attention === "superseded") {
        delete rows[b.taskId];
        return save();
      }
      if (row.state === "closing" && (b.residency === "parked" || b.residency === "warm")) setTimeout(() => void settle(b.taskId), 0);
    },
    guard(r) {
      const had = guarded.get(r);
      if (had) return had as typeof r;
      const refuse = async () => ({ ok: false, message: LENT });
      const lent = (id: unknown) => typeof id === "string" && !!rows[id];
      const over: Partial<Record<keyof Runner, (...a: never[]) => unknown>> = {
        send: ((...a: SendArgs) => {
          if (!lent(a[0])) return r.send(...a);
          // Said again on a poor link: once is enough.
          if (!a[4] || !rows[a[0]]!.held.some((h) => h[4] === a[4])) rows[a[0]]!.held.push(a), save();
          return Promise.resolve({ delivered: "queued" as const });
        }) as never,
        reopen: ((id: string) => (lent(id) ? Promise.reject(new Error(LENT)) : r.reopen!(id))) as never,
      };
      for (const k of ["restartAt", "switchBody", "switchAccount", "moveTask"] as const) over[k] = ((...a: unknown[]) => (lent(a[0]) ? refuse() : (r[k] as unknown as (...x: unknown[]) => unknown)(...a))) as never;
      const g = new Proxy(r, { get: (t, k) => (typeof (t as never)[k] === "function" && over[k as keyof Runner]) || Reflect.get(t, k) });
      guarded.set(r, g).set(g, g);
      return g;
    },
    async lookNow() {
      for (const [id, row] of Object.entries(rows)) {
        if (row.state === "returning") await self.back(id);
        else if (row.state === "closing") await settle(id);
      }
    },
    start() {
      timer ??= setInterval(() => void self.lookNow().catch(() => undefined), TERMINAL_LOOK_MS);
      timer.unref?.();
    },
    stop() {
      clearInterval(timer);
      timer = undefined;
    },
  };
  return self;
}

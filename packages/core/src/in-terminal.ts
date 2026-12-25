// D1161: 在你的终端里接着做 / Continue in your terminal (design/hand-to-ducter.md, "The other way").
// The person opens a task's own session in their terminal and goes on there. Two writers would garble
// one conversation for both, so it is lent, never shared: Ducter closes its side first (`closing`),
// says the person has it (`yours`), and what anything in Ducter would have said to it meanwhile waits
// in the task's one list of words (the runner's, D1155), which opens no session while it is lent.
// 接回来 / Take it back waits until it is closed there (`returning`), puts what was said there on the
// task's record, and then says what waited. Kept in <dataDir>/in-terminal.json.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { harnessName, type Bodies, type LogEvent, type TaskCard } from "@ducter/protocol";
import { accountEnv } from "@ducter/protocol/src/accounts.ts";
import { terminalCommand, terminalOffered, type TaskTerminal, type TerminalAnswer, type TerminalState, type TerminalWaits, type TerminalWhy } from "@ducter/protocol/src/in-terminal.ts";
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
  /** Its agent's own records say for sure whether it is open there. */
  tells?: true;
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
    ...(reader.tellsOpen(agent, a.id) ? { tells: true as const } : {}),
    ...(Number.isFinite(written) ? { written } : {}),
    turns: a.since === undefined ? [] : reader.history(agent, a.id, { turns: TURNS_MAX }).filter((t) => t.at && Date.parse(t.at) > a.since!).map((t) => ({ ...t, text: t.text.slice(0, TEXT_MAX) })),
    ...(Object.keys(env).length ? { env } : {}),
    ...(process.platform === "win32" ? { windows: true as const } : {}),
  };
}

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
  waits?: TerminalWaits;
  /** Nothing there says whether it is open: the person does, or its record's quiet. */
  unsure?: true;
}

export interface InTerminal {
  of(taskId: string): TaskTerminal | undefined;
  /** 在你的终端里接着做 / Continue in your terminal. */
  take(taskId: string): Promise<TerminalAnswer>;
  /** 接回来 / Take it back. sure: the person says it is closed there. */
  back(taskId: string, sure?: boolean): Promise<TerminalAnswer>;
  /** Lent, or on its way there or back: the runner opens no session of it (CoreApi.lent). */
  lent(taskId: string): boolean;
  event(e: LogEvent): void;
  /** Looks now at what is on its way (tests; the timer does it every few seconds). */
  lookNow(): Promise<void>;
  start(): void;
  stop(): void;
}

export function createInTerminal(d: {
  dataDir: string;
  now: () => number;
  log: Pick<LogStore, "read" | "append">;
  card: (taskId: string) => TaskCard | undefined;
  runner: () => Runner | undefined;
  look: (device: string, a: LookAsk) => Promise<SessionLook>;
  changed?: () => void;
}): InTerminal {
  const file = join(d.dataDir, "in-terminal.json");
  let rows: Record<string, Row> = {};
  if (existsSync(file))
    try {
      const j = JSON.parse(readFileSync(file, "utf8")) as { tasks?: Record<string, Row> };
      for (const [id, r] of Object.entries(j.tasks ?? {})) if (r && typeof r.sessionId === "string" && typeof r.command === "string") rows[id] = r;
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

  /** What the person needs to open it: from its computer, as it is now. */
  async function lineOf(c: TaskCard): Promise<{ line: Pick<Row, "agent" | "sessionId" | "account" | "device" | "command" | "since" | "unsure">; open: boolean } | TerminalWhy> {
    if (["dropped", "superseded"].includes(c.attention)) return "over";
    if (c.residency === "archived") return "gone";
    if (c.residency === "provisioning" || c.attention === "queued") return "not_started";
    if (!terminalOffered(c)) return "agent";
    const s = sessionOf(c);
    if (!s) return "not_started";
    const device = c.place.device || "local";
    const l = await look(device, { agent: c.harness, id: s.id, ...(s.account ? { account: s.account } : {}) });
    if (typeof l === "string") return l;
    const cwd = l.cwd ?? s.cwd;
    const command = cwd && terminalCommand({ harness: c.harness, sessionId: s.id, cwd, ...(l.env ? { env: l.env } : {}), ...(l.windows ? { windows: true } : {}) });
    return command ? { line: { agent: c.harness, sessionId: s.id, ...(s.account ? { account: s.account } : {}), device, command, since: l.now, unsure: l.tells ? undefined : true }, open: l.open === "running" } : "gone";
  }
  /** Its running turn was asked to stop: once, and again by a home that restarted meanwhile. */
  const stopped = new WeakSet<Row>();
  const settling = new Map<string, Promise<void>>();
  /** Ducter's side: closed yet? A session at work is stopped once; then the runner lets it go. */
  function settle(id: string): Promise<void> {
    const p = settling.get(id) ?? settleNow(id).finally(() => settling.delete(id));
    settling.set(id, p);
    return p;
  }
  async function settleNow(id: string): Promise<void> {
    const row = rows[id];
    const c = d.card(id);
    if (row?.state !== "closing" || !c) return;
    const r = d.runner();
    const still = () => rows[id] === row && row.state === "closing";
    const wait = (why: TerminalWaits) => {
      if (still() && row.waits !== why) (row.waits = why), save();
    };
    if (c.residency === "hot" && !stopped.has(row)) {
      stopped.add(row);
      // Ducter's own stop: the words it holds are said when it is back (runner goOn).
      await r?.interrupt(id, { own: true }).catch(() => undefined);
      if (!still()) return;
    }
    const went = await r?.letGo?.(id).catch(() => undefined);
    if (!went?.ok) return wait(went?.why ?? "turn");
    // Closed: its last words are in its record, so what the person says there comes after this look.
    const l = await lineOf(d.card(id) ?? c);
    if (!still()) return;
    if (l === "away") return wait("away");
    if (typeof l === "string" && l !== "over") {
      delete rows[id];
      save();
      return r?.goOn?.(id);
    }
    // A process there still says it has it open (one a home that was killed left behind): never two.
    if (typeof l !== "string" && l.open) return wait("open");
    if (typeof l !== "string") Object.assign(row, l.line);
    row.state = "yours";
    delete row.waits;
    save();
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
    d.runner()?.goOn?.(id);
  }
  async function giveBack(id: string, sure: boolean): Promise<TerminalAnswer> {
    const row = rows[id];
    if (!row) return yes(id);
    // Not theirs yet: it was never opened there.
    if (row.state === "closing") {
      delete rows[id];
      save();
      d.runner()?.goOn?.(id);
      return yes(id);
    }
    const l = await look(row.device, { agent: row.agent, id: row.sessionId, since: row.since, ...(row.account ? { account: row.account } : {}) });
    if (typeof l === "string") return no(id, l);
    // Claude Code and Codex say which sessions their processes have open. An older Codex, or one on
    // Windows, only leaves a record written
    // lately ("recent"): Ducter's own last words to it, before it was theirs, don't count.
    const open = l.open === "running" || (row.unsure && l.open === "recent" && !sure && (l.written ?? 0) > row.since && l.now - (l.written ?? 0) < OPEN_RECENT_MS);
    if (rows[id] !== row) return yes(id);
    if (open) {
      if (row.state !== "returning") (row.state = "returning"), save();
      return yes(id);
    }
    await finish(id, l);
    return yes(id);
  }

  let timer: ReturnType<typeof setInterval> | undefined;
  const self: InTerminal = {
    of(id) {
      const r = rows[id];
      // A cancelled task shows nothing of it; it is the person's still, and says so again if that is undone.
      if (!r || ["dropped", "superseded"].includes(d.card(id)?.attention ?? "")) return undefined;
      const held = d.runner()?.waiting?.(id) ?? 0;
      return { state: r.state, at: r.at, ...(r.state === "closing" ? (r.waits ? { waits: r.waits } : {}) : { command: r.command }), ...(r.unsure ? { unsure: true as const } : {}), ...(held ? { held } : {}) };
    },
    lent: (id) => !!rows[id],
    take: (id) =>
      once(id, async () => {
        if (rows[id]) return yes(id);
        const c = d.card(id);
        const l = c ? await lineOf(c) : "over";
        if (typeof l === "string") return no(id, l);
        rows[id] = { at: new Date(d.now()).toISOString(), state: "closing", ...l.line };
        save();
        await settle(id);
        return yes(id);
      }),
    back: (id, sure = false) => once(id, () => giveBack(id, sure)),
    event(e) {
      if (e.kind === "task_event") {
        const b = e.body as Bodies["task_event"];
        // How many words wait, once the runner has counted them.
        if (rows[b.taskId] && ["owed", "carried", "letGo"].some((k) => k in ((b.raw as object | undefined) ?? {}))) setTimeout(() => d.changed?.(), 0);
        return;
      }
      if (e.kind !== "task_state") return;
      const b = e.body as Bodies["task_state"];
      const row = rows[b.taskId];
      if (row?.state === "closing" && (b.residency === "parked" || b.residency === "warm")) setTimeout(() => void settle(b.taskId), 0);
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

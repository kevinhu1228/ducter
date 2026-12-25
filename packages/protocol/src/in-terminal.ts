// D1161: 在你的终端里接着做 / Continue in your terminal: a task's own session opened by the person in
// their terminal, and taken back. What the home and its clients say to each other about it, and the
// command itself.

/** The agents whose session opens again by its id in a terminal, with the command that does it. */
export const TERMINAL_RESUME: Partial<Record<string, (id: string) => string>> = {
  // claude 2.1.358 --help: "-r, --resume [value]  Resume a conversation by session ID".
  "claude-code": (id) => `claude --resume ${id}`,
  // codex-cli 0.180.0 resume --help: "codex resume [OPTIONS] [SESSION_ID] [PROMPT]".
  codex: (id) => `codex resume ${id}`,
};

/** Where a task lent to the person's terminal stands: Ducter closing its side, theirs, or waiting for them to close it. */
export type TerminalState = "closing" | "yours" | "returning";

/** What Ducter's own side still waits for before it is theirs: a turn, background work, its computer, or a process there that still has it open. */
export type TerminalWaits = "turn" | "background" | "away" | "open";

/** What anything that would open the session, move it or publish its folder hears meanwhile. */
export const LENT = "The user has this task open in their own terminal. It has to come back first (接回来 / Take it back, on the task).";

/** Everywhere a task's work is offered on: not while someone may be typing into its working copy. */
export const isLent = (c: { terminal?: TaskTerminal } | undefined): boolean => !!c?.terminal;

/** On a task's card while the person has it. */
export interface TaskTerminal {
  state: TerminalState;
  /** When they took it. */
  at: string;
  /** What it waits for on its way there, when it isn't a moment; on its way back, "away": its computer can't be asked. */
  waits?: TerminalWaits;
  /** Once it is theirs: the line that opens it, in its folder. */
  command?: string;
  /** Ducter can't tell on its own that this agent closed there (Codex keeps no such record). */
  unsure?: true;
  /** Words that wait to be said when it comes back. */
  held?: number;
}

export type TerminalOp = "take" | "back";
/** Why it couldn't, for the client's own words. */
export type TerminalWhy = "agent" | "not_started" | "over" | "gone" | "away" | "old" | "open" | "moving" | "failed";
export interface TerminalAnswer {
  t: "task_terminal";
  taskId: string;
  ok: boolean;
  why?: TerminalWhy;
}

const ID = /^[A-Za-z0-9][A-Za-z0-9._-]{3,127}$/;
const sh = (s: string) => (/^[A-Za-z0-9_./~+@%:=-]+$/.test(s) ? s : `'${s.replaceAll("'", `'\\''`)}'`);
/** PowerShell takes the curly ones for the straight one; doubled, each is itself. */
const ps = (s: string) => `'${s.replace(/['\u2018-\u201B]/g, "$&$&")}'`;
/** A terminal acts on these as they are pasted. */
const CONTROL = /[\p{Cc}\u2028\u2029]/u;

/** The one line that opens the session: its folder, its account when it isn't the person's usual one, the agent's own resume. */
export function terminalCommand(o: { harness: string; sessionId: string; cwd: string; env?: Record<string, string>; windows?: boolean }): string | undefined {
  const resume = TERMINAL_RESUME[o.harness];
  if (!resume || !ID.test(o.sessionId) || !o.cwd || [o.cwd, ...Object.values(o.env ?? {})].some((s) => CONTROL.test(s))) return undefined;
  const env = Object.entries(o.env ?? {});
  if (o.windows) return [`cd ${ps(o.cwd)}`, ...env.map(([k, v]) => `$env:${k} = ${ps(v)}`), resume(o.sessionId)].join("; ");
  return `cd ${sh(o.cwd)} && ${env.map(([k, v]) => `${k}=${sh(v)} `).join("")}${resume(o.sessionId)}`;
}

/** Whether a task's menu offers it: an agent that can, a session begun, its folder still there. */
export function terminalOffered(c: { harness: string; residency: string; attention: string; imported?: unknown; acp?: unknown } | undefined): boolean {
  return !!c && !!TERMINAL_RESUME[c.harness] && !c.imported && !c.acp && !["archived", "provisioning"].includes(c.residency) && !["queued", "dropped", "superseded"].includes(c.attention);
}

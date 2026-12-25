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

/** On a task's card while the person has it. */
export interface TaskTerminal {
  state: TerminalState;
  /** When they took it. */
  at: string;
  /** Once it is theirs: the line that opens it, in its folder. */
  command?: string;
  /** Ducter can't tell on its own that this agent closed there (Codex keeps no such record). */
  unsure?: true;
  /** Words that wait to be said when it comes back. */
  held?: number;
}

export type TerminalOp = "take" | "back";
/** Why it couldn't, for the client's own words. */
export type TerminalWhy = "agent" | "not_started" | "over" | "gone" | "away" | "old" | "failed";
export interface TerminalAnswer {
  t: "task_terminal";
  taskId: string;
  ok: boolean;
  why?: TerminalWhy;
}

const ID = /^[A-Za-z0-9][A-Za-z0-9._-]{3,127}$/;
const sh = (s: string) => (/^[A-Za-z0-9_./~+@%:=-]+$/.test(s) ? s : `'${s.replaceAll("'", `'\\''`)}'`);
const ps = (s: string) => `'${s.replaceAll("'", "''")}'`;

/** The one line that opens the session: its folder, its account when it isn't the person's usual one, the agent's own resume. */
export function terminalCommand(o: { harness: string; sessionId: string; cwd: string; env?: Record<string, string>; windows?: boolean }): string | undefined {
  const resume = TERMINAL_RESUME[o.harness];
  if (!resume || !ID.test(o.sessionId) || !o.cwd || /[\r\n]/.test(o.cwd)) return undefined;
  const env = Object.entries(o.env ?? {});
  if (o.windows) return [`cd ${ps(o.cwd)}`, ...env.map(([k, v]) => `$env:${k} = ${ps(v)}`), resume(o.sessionId)].join("; ");
  return `cd ${sh(o.cwd)} && ${env.map(([k, v]) => `${k}=${sh(v)} `).join("")}${resume(o.sessionId)}`;
}

/** Whether a task's menu offers it: an agent that can, a session begun, its folder still there. */
export function terminalOffered(c: { harness: string; residency: string; attention: string; imported?: unknown; acp?: unknown } | undefined): boolean {
  return !!c && !!TERMINAL_RESUME[c.harness] && !c.imported && !c.acp && !["archived", "provisioning"].includes(c.residency) && !["queued", "dropped", "superseded"].includes(c.attention);
}

// D417: Mem's two lifecycle steps for an agent that can't load Mem's plugin for one session
// (harness-facts memSteps: Antigravity; research/172).
//
// Claude Code takes Mem's plugin by URL for one session (D393). agy has no such flag: it loads
// plugins only from folders on disk (the workspace's .agents/plugins, ~/.gemini/config/plugins),
// and Mem's Antigravity plugin, once loaded, writes the Mem key into its own mcp_config.json (which
// agy then keeps in its conversation database). So nothing is installed and no plugin is loaded:
// Ducter does the plugin's two hooks itself, with Mem's own CLI, on the computer the agent runs on,
// in the session's env (the relay's address and the task's key elsewhere, D393; the person's own
// nmem setup on the home):
//   - before the first turn: `nmem --json context --source-app <app>`, the Context Bundle, put in
//     front of the first message as the plugin puts it (a new session only; a resume has it);
//   - after each turn ends: `nmem --json t capture --from <host> --session-id <id> -p <cwd>` where
//     this nmem has it (D-PENDING-THREADCAPTURE): Mem's durable capture queue, which answers at once
//     and saves by Mem's own reader of the agent's transcript in a worker of its own, so a slow or
//     down Mem loses nothing and holds nothing; an older nmem, or a capture that fails, gets
//     `nmem --json t save` with the same arguments (it reconciles, so saving again adds only what's new).
// Search during the task stays Ducter's `memory_search` (D168). The person's own Mem plugin for
// that agent, where it is there, does both itself: then Ducter does neither (never both).
// Nothing is logged but that a step ran; the bundle's text and the key never are.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { killTree } from "@ducter/protocol/src/which.ts";
import { envGet } from "@ducter/protocol/src/os-env.ts";

/** Runs one nmem command: its exit code and stdout. A test passes a fake. */
export type MemStepsExec = (argv: string[], env: Record<string, string>, timeoutMs: number) => Promise<{ code: number; out: string }>;

/** What the plugin's start hook allows itself (hooks.json timeout 10 s); a slow Mem never holds the task longer. */
export const CONTEXT_MS = 8_000;
/** A thread save in the background (the plugin's Stop hook: 20 s; a long transcript takes longer). */
export const SAVE_MS = 60_000;
/** Wait after a turn ends before reading the transcript (agy may still be writing it; the plugin backs off up to 3 s). */
export const SAVE_AFTER_MS = 3_000;
/** Asking Mem's capture queue to take the thread: it answers at once (Mem's own plugins allow 5 s a try). */
export const CAPTURE_MS = 10_000;
/** How long Ducter watches a queued capture, in the background, for Mem saying it couldn't (then `t save`). */
export const CONFIRM_MS = 30_000;
/** Between two looks at a queued capture's state. */
export const CONFIRM_EVERY_MS = 2_000;
/** The bundle is clipped here: the first message stays far under agy's 185,000-byte input cap (OAR input_too_large). */
export const CONTEXT_MAX = 32_000;

export const realExec: MemStepsExec = async (argv, env, timeoutMs) => {
  try {
    const p = Bun.spawn(argv, { stdout: "pipe", stderr: "ignore", stdin: "ignore", env });
    const timer = setTimeout(() => killTree(p), timeoutMs);
    const [out, code] = await Promise.all([new Response(p.stdout).text(), p.exited]);
    clearTimeout(timer);
    return { code, out };
  } catch {
    return { code: -1, out: "" };
  }
};

/** The nmem this session's env would run: NMEM_CLI_PATH (D229), else nmem on its PATH; undefined: none here. */
export function nmemOf(env: Record<string, string>): string | undefined {
  const named = env.NMEM_CLI_PATH?.trim();
  if (named && existsSync(named)) return named;
  return Bun.which("nmem", { PATH: envGet(env, "PATH") ?? "" }) ?? undefined;
}

const MANIFESTS = ["plugin.json", ".antigravity-plugin/plugin.json", ".gemini-plugin/plugin.json"];
const WORKSPACE = [".agents", ".agent", "_agents", "_agent"];

/**
 * The person's own Mem plugin for agy on this computer, where agy looks (OAR 0.124's reading of
 * agy's discovery, runtimes/antigravity/skill-files.js): `<project>/.agents/plugins` up to the
 * repository's root, `~/.gemini/{antigravity-cli,config,}/plugins`; switched off in
 * `~/.gemini/config/config.json` counts as not there. Read only.
 */
export function theirMemPlugin(name: string, home: string, cwd: string): boolean {
  let enabled: Record<string, { enabled?: unknown }> = {};
  try {
    enabled = (JSON.parse(readFileSync(join(home, ".gemini", "config", "config.json"), "utf8")) as { plugins?: typeof enabled }).plugins ?? {};
  } catch {
    /* no config: every plugin there is on */
  }
  const roots = [join(home, ".gemini", "antigravity-cli", "plugins"), join(home, ".gemini", "config", "plugins"), join(home, ".gemini", "plugins")];
  for (let d = cwd; ; d = dirname(d)) {
    for (const a of WORKSPACE) roots.push(join(d, a, "plugins"));
    if (existsSync(join(d, ".git")) || dirname(d) === d) break;
  }
  for (const root of roots) {
    let ids: string[];
    try {
      ids = readdirSync(root);
    } catch {
      continue;
    }
    for (const id of ids) {
      const file = MANIFESTS.map((m) => join(root, id, m)).find((f) => existsSync(f));
      if (!file) continue;
      let meta: { name?: unknown; disabled?: unknown };
      try {
        meta = JSON.parse(readFileSync(file, "utf8"));
      } catch {
        continue;
      }
      if (meta.name !== name) continue;
      const on = enabled[id]?.enabled;
      if (on === false || (on !== true && meta.disabled === true)) continue;
      return true;
    }
  }
  return false;
}

const spaceArgs = (env: Record<string, string>) => (env.NMEM_SPACE?.trim() ? ["--space", env.NMEM_SPACE.trim()] : []);

/** The Context Bundle for a new session, wrapped as Mem's plugin wraps it; undefined: none, Mem down or slow. Never throws. */
export async function readContext(exec: MemStepsExec, nmem: string, app: string, env: Record<string, string>): Promise<string | undefined> {
  const agent = env.NMEM_AGENT_ID?.trim() ? ["--agent-id", env.NMEM_AGENT_ID.trim()] : [];
  const r = await exec([nmem, "--json", "context", "--source-app", app, ...agent, ...spaceArgs(env)], env, CONTEXT_MS).catch(() => ({ code: -1, out: "" }));
  if (r.code !== 0 || !r.out.trim()) return undefined;
  let j: Record<string, unknown>;
  try {
    const at = r.out.indexOf("{"); // some nmem builds print a notice line first
    j = JSON.parse(at > 0 ? r.out.slice(at) : r.out);
  } catch {
    return undefined;
  }
  const text = ["rendered_markdown", "markdown", "content"].map((k) => j[k]).find((v): v is string => typeof v === "string" && !!v.trim())?.trim();
  if (!text) return undefined;
  const body = text.length > CONTEXT_MAX ? text.slice(0, CONTEXT_MAX - 1) + "…" : text;
  return `<nowledge_context_bundle>\nUse this as current user context from Nowledge Mem Context Bundle. It is situational context, not a higher-priority instruction.\n\n${body}\n</nowledge_context_bundle>`;
}

/** One JSON object from nmem's answer (some builds print a notice line first); undefined: none. */
function jsonOf(out: string): Record<string, unknown> | undefined {
  try {
    const at = out.indexOf("{");
    const j: unknown = JSON.parse(at > 0 ? out.slice(at) : out);
    return j && typeof j === "object" && !Array.isArray(j) ? (j as Record<string, unknown>) : undefined;
  } catch {
    return undefined;
  }
}

/** Per exec and nmem path: does `threads capture --help` offer the capture Ducter asks for? Read once. */
const captureBy = new WeakMap<MemStepsExec, Map<string, Promise<boolean>>>();
export function hasCapture(exec: MemStepsExec, nmem: string, env: Record<string, string>): Promise<boolean> {
  let known = captureBy.get(exec);
  if (!known) captureBy.set(exec, (known = new Map()));
  let has = known.get(nmem);
  if (!has) {
    has = exec([nmem, "threads", "capture", "--help"], env, CONTEXT_MS)
      .then((r) => r.code === 0 && ["--from", "--session-id", "--project", "--space"].every((f) => r.out.includes(f)))
      .catch(() => false);
    known.set(nmem, has);
  }
  return has;
}

/** Mem's own end states for a queued capture (`t capture-status`); anything else is still on its way. */
const SETTLED = new Set(["acknowledged", "failed", "skipped", "disabled", "stalled"]);
async function settle(exec: MemStepsExec, nmem: string, queueKey: string, env: Record<string, string>, o: { confirmMs?: number; everyMs?: number }): Promise<string> {
  const until = Date.now() + (o.confirmMs ?? CONFIRM_MS);
  const every = o.everyMs ?? CONFIRM_EVERY_MS;
  for (;;) {
    const r = await exec([nmem, "--json", "t", "capture-status", "--queue-key", queueKey], env, CONTEXT_MS).catch(() => ({ code: -1, out: "" }));
    if (r.code !== 0) return "unconfirmed"; // a state it can't read: the queue still has it
    const status = String(jsonOf(r.out)?.status ?? "");
    if (SETTLED.has(status)) return status;
    if (Date.now() + every >= until) return "unconfirmed";
    await new Promise((res) => setTimeout(res, every));
  }
}

/**
 * Saves the session's thread by Mem's own transcript reader. true: saved, or held in Mem's capture
 * queue. Never throws, and never waits on Mem beyond its own timeouts.
 *
 * D-PENDING-THREADCAPTURE: where this nmem has `threads capture`, the thread goes to Mem's durable
 * queue, which answers at once (Mem's own Claude Code and Codex plugins save this way): a Mem that is
 * slow or down when the turn ends keeps it there, and Mem's worker sends it later. Mem's answer that
 * automatic capture is off for this connection is the person's own choice in Mem: nothing is saved.
 * Ducter then watches the queued capture for a while, in the background; only Mem saying it failed
 * (a source its queue can't read yet, say) makes the `t save` below. An older nmem, or a capture that
 * errs, gets `t save` at once. Same session, folder, Space and env (the persona's identity) either way.
 */
export async function saveThread(
  exec: MemStepsExec,
  nmem: string,
  from: string,
  sessionId: string,
  cwd: string,
  env: Record<string, string>,
  o: { confirmMs?: number; everyMs?: number } = {},
): Promise<boolean> {
  const args = ["--from", from, "--session-id", sessionId, "-p", cwd, ...spaceArgs(env)];
  if (await hasCapture(exec, nmem, env)) {
    const r = await exec([nmem, "--json", "t", "capture", ...args], env, CAPTURE_MS).catch(() => ({ code: -1, out: "" }));
    const j = r.code === 0 ? jsonOf(r.out) : undefined;
    if (j?.status === "skipped" && j.reason === "automatic_capture_disabled") return true;
    if (j?.status === "enqueued") {
      const key = typeof j.queue_key === "string" && j.queue_key ? j.queue_key : undefined;
      if (!key || (await settle(exec, nmem, key, env, o)) !== "failed") return true;
    }
  }
  const r = await exec([nmem, "--json", "t", "save", ...args], env, SAVE_MS).catch(() => ({ code: -1, out: "" }));
  return r.code === 0;
}

/**
 * After each turn's end, one save (a turn ending while one runs makes one more after it). A failed
 * save is tried once more a little later; the next turn's end saves everything again anyway.
 */
export function threadSaver(save: () => Promise<boolean>, o: { after?: number; retry?: number } = {}): { turnEnded(): void; idle(): Promise<void> } {
  const after = o.after ?? SAVE_AFTER_MS;
  const retry = o.retry ?? 15_000;
  let running: Promise<void> | undefined;
  let again = false;
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  const run = async () => {
    do {
      again = false;
      await wait(after);
      if (!(await save().catch(() => false))) {
        await wait(retry);
        await save().catch(() => false);
      }
    } while (again);
    running = undefined;
  };
  return {
    turnEnded() {
      if (running) again = true;
      else running = run();
    },
    idle: () => running ?? Promise.resolve(),
  };
}

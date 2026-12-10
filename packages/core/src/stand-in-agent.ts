// D967 (design/stand-in.md "The agent and its harness adapter"): the stand-in's own session. One
// fresh session per question on the person's harness and the partner's model (never the cheap one,
// research/307), through the adapter contract (principle 15):
//   - the person's own config left out (isolateUserConfig), so no plugin of theirs loads and the
//     session is never captured into their Mem (research/307 §6);
//   - no tool of the harness's own that reads files, writes, runs or browses (readOnly, noWeb, and
//     the built-ins denied by name), and only one MCP server: Ducter's stand-in role, its token bound
//     to this question (core/src/mcp.ts);
//   - nothing kept: no session to resume, nothing it learns lives in it.
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import type { HarnessId, Usage } from "@ducter/protocol";
import type { HarnessPort } from "@ducter/protocol/src/internal.ts";
import type { LookUsed } from "./judge.ts";
import type { CoreMcpHub } from "./mcp.ts";
import type { StandInAsk } from "./stand-in.ts";

/** The harness's own tools, denied by name where the harness takes names (the judge's list). */
const OWN_TOOLS_OFF = ["Bash", "Edit", "Write", "MultiEdit", "Read", "Glob", "Grep", "WebFetch", "WebSearch", "Task", "NotebookEdit", "TodoWrite"];

export function createStandInAgent(opts: { harness: () => HarnessPort | undefined; pick: () => { harness: HarnessId; model?: string }; mcp: CoreMcpHub; dataDir: string; timeoutMs?: number; onUsed?: LookUsed }): StandInAsk {
  const cwd = join(opts.dataDir, "stand-in");
  return async (system, prompt, call) => {
    const port = opts.harness();
    if (!port) throw new Error("no AI agent to ask yet");
    if (!call?.questionId) throw new Error("a stand-in session decides one question");
    mkdirSync(cwd, { recursive: true, mode: 0o700 });
    const { harness, model } = opts.pick();
    const session = await port.start({
      harness,
      ...(model ? { model } : {}),
      cwd,
      systemPrompt: system,
      mcp: [opts.mcp.configForStandIn(call.questionId)],
      permissionMode: "bypass",
      isolateUserConfig: true,
      readOnly: true,
      noWeb: true,
      disallowedTools: OWN_TOOLS_OFF,
    });
    let text = "";
    let used: Usage | undefined;
    const timer = setTimeout(() => void session.interrupt().catch(() => {}), opts.timeoutMs ?? 90_000);
    try {
      const reading = (async () => {
        for await (const ev of session.events()) {
          if (ev.role === "assistant" && ev.text) text += ev.text;
          if (ev.usage) used = ev.usage;
          if (ev.turnEnd) break;
        }
      })();
      reading.catch(() => {});
      await session.send(prompt, "turn");
      await reading;
    } finally {
      clearTimeout(timer);
      await session.close().catch(() => {});
      const turn = used ? (used.turn ?? (used.inputTokens !== undefined || used.outputTokens !== undefined ? { input: used.inputTokens ?? 0, output: used.outputTokens ?? 0, ...(used.cacheRead !== undefined ? { cached: used.cacheRead } : {}) } : undefined)) : undefined;
      if (turn && (turn.input > 0 || turn.output > 0)) {
        try {
          opts.onUsed?.({ harness, ...(model ? { model } : {}), turn, what: "stand-in" });
        } catch {
          // Counting never fails an answer.
        }
      }
    }
    return { text, ...(model ? { model } : {}), harness };
  };
}

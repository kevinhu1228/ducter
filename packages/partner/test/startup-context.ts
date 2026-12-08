// D-PENDING-TASKCTXBUDGET: what Ducter itself adds to a task's starting context, per harness, rendered
// from the real code (taskBrief → withBrowser → adaptSpec, the task's tools/list over Ducter's MCP
// endpoint, the first turn's memory block at its cap). Used by startup-budget.test.ts (the ceiling)
// and scripts/task-context.ts (the table in design/focus-window.md). It lives beside tool-budget.test.ts
// because the task's tool list needs the partner wired (memory_search is the partner's).
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { HarnessId, SessionSpec, TaskMemoryNote } from "@ducter/protocol/src/internal.ts";
import { startCore } from "../../core/src/core.ts";
import { adaptSpec } from "../../runner/src/oar.ts";
import { withBrowser } from "../../runner/src/runner.ts";
import { registerTaskTools } from "../../runner/src/tools.ts";
import { createPartner } from "../src/partner.ts";
import { estTokens } from "../src/spine/digest.ts";
import { fakeRunner } from "./fakes.ts";
import {
  FRUGAL_BRIEF,
  agentsBrief,
  appsBrief,
  docBrief,
  goesBrief,
  kickoff,
  knownTurn,
  KNOWN_MAX,
  othersTurn,
  OTHERS_MAX,
  phoneBrief,
  showNotHandBrief,
  taskBrief,
  untrustedBrief,
  type BriefInput,
} from "../../runner/src/brief.ts";

export const HARNESSES = ["claude-code", "codex", "pi"] as const satisfies readonly HarnessId[];
export type Harness = (typeof HARNESSES)[number];

/** The partner's brief and the task's title are not Ducter's words: they render as these and are taken out of every count. */
const BRIEF = "{BRIEF}";
const TITLE = "{TITLE}";

/** A typical repo task on the home: every field a real task carries, no optional section. */
const base: BriefInput = {
  partnerName: "Ducter",
  taskId: "t_m4k2x9qa",
  title: TITLE,
  brief: BRIEF,
  place: { kind: "repo", device: "local", repoPath: "/Users/someone/dev/ducter", branch: "ducter/fix-login-redirect", baseBranch: "main" },
  cwd: "/Users/someone/.ducter/worktrees/ducter-fix-login-redirect",
  project: "ducter",
  mcpServerName: "ducter",
  language: "zh-CN",
  zone: "Asia/Shanghai",
  folders: { scratch: "/Users/someone/.ducter/scratch/t_m4k2x9qa", evidence: "/Users/someone/.ducter/evidence/t_m4k2x9qa" },
};

const strip = (s: string) => s.split(BRIEF).join("").split(TITLE).join("");

/** What the harness is handed as appended system prompt, after Ducter's own per-harness steps (codex's computer rules; pi's project files are the person's, not counted). */
function systemPrompt(h: Harness, memory: BriefInput["memory"], dir: string): string {
  const spec: SessionSpec = { harness: h, cwd: base.cwd, appendSystemPrompt: taskBrief({ ...base, ...(memory ? { memory } : {}) }), mcp: [], permissionMode: "bypass" };
  const o = adaptSpec(withBrowser(spec, undefined, base.partnerName), { dataDir: dir, env: { CODEX_HOME: dir, HOME: dir } }).options;
  return strip([o.systemPrompt, o.appendSystemPrompt].filter(Boolean).join("\n\n"));
}

/** Memories at Ducter's own cap (KNOWN_MAX / OTHERS_MAX), each field at its longest. */
const fullNote = (i: number): TaskMemoryNote => ({ id: `mem_${"x".repeat(KNOWN_MAX.id - 4)}${i}`.slice(0, KNOWN_MAX.id), title: "t".repeat(KNOWN_MAX.title), content: "c".repeat(KNOWN_MAX.content), date: "2026-12-01T09:00:00Z", from: "Claude Code" });

/**
 * The task's tools as its harness lists them (tools/list over Ducter's MCP endpoint), with the
 * partner wired as in a real home (it adds memory_search). bridge: Bridge on, so agent_message too.
 */
async function taskTools(bridge = false): Promise<{ json: string; names: string[] }> {
  const d = mkdtempSync(join(tmpdir(), "ducter-startup-"));
  const core = startCore({ dataDir: d, port: 0, push: false, platform: "darwin" });
  const no = { ok: false as const, reason: "refused" as const, message: "" };
  const stub = { check: async () => ({ ok: true as const, messages: [] }), reply: async () => no, send: async () => no, contacts: async () => ({ ok: true as const, contacts: [], more: false }) };
  registerTaskTools(core as never, {});
  const partner = createPartner(core as never, fakeRunner(() => {}).runner, { prewarm: false, spine: false, persistState: false, onError: () => {}, ...(bridge ? { bridge: stub, bridgeIntervalMs: 0, bridgeStartMark: false } : {}) });
  try {
    core.log.append({ stream: "task:t1", origin: "partner", kind: "task_open", body: { taskId: "t1", title: "x", project: "", place: { kind: "none" }, harness: "codex", brief: "x" } });
    const cfg = core.mcp.configFor({ taskId: "t1" });
    const req = new Request("http://127.0.0.1/mcp", { method: "POST", headers: { ...cfg.headers, "content-type": "application/json", accept: "application/json, text/event-stream" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} }) });
    const tools = ((await (await core.mcp.handle(req)).json()) as { result: { tools: { name: string; description?: string }[] } }).result.tools;
    return { json: JSON.stringify(tools), names: tools.map((t) => `${t.name} ${JSON.stringify(t).length}`) };
  } finally {
    await partner.close();
    await core.stop();
    rmSync(d, { recursive: true, force: true });
  }
}

export interface Item {
  chars: number;
  tokens: number;
}
const item = (s: string): Item => ({ chars: s.length, tokens: estTokens(s) });

export interface Measured {
  /** Per harness: what every task there starts with. */
  harness: Record<Harness, { systemPrompt: Item; tools: Item; firstTurn: Item; total: Item }>;
  /** Sections only some tasks get, harness-independent, each its own line. */
  optional: Record<string, Item>;
  /** Each task tool's JSON size, for the "what grew" message. */
  toolSizes: string[];
}

export async function measure(): Promise<Measured> {
  const dir = mkdtempSync(join(tmpdir(), "ducter-startup-spec-"));
  try {
    const tools = await taskTools();
    const relayed = await taskTools(true);
    // The larger of the two memory modes counts: Ducter's own memory (no Mem plugin there) adds
    // its section, the first turn's <what_i_know> and memory_search; the plugin's mode names at
    // most three of the person's other tools' memories.
    const firstDucter = strip(knownTurn([0, 1, 2, 3].map(fullNote), base.partnerName) + kickoff(TITLE));
    const firstPlugin = strip(othersTurn([0, 1, 2].map(fullNote).slice(0, OTHERS_MAX.notes)) + kickoff(TITLE));
    const harness = {} as Measured["harness"];
    for (const h of HARNESSES) {
      const sp = [systemPrompt(h, "ducter", dir), systemPrompt(h, "plugin", dir)].reduce((a, b) => (a.length >= b.length ? a : b));
      const first = firstDucter.length >= firstPlugin.length ? firstDucter : firstPlugin;
      const parts = [item(sp), item(tools.json), item(first)];
      harness[h] = {
        systemPrompt: parts[0]!,
        tools: parts[1]!,
        firstTurn: parts[2]!,
        total: { chars: parts.reduce((n, p) => n + p.chars, 0), tokens: parts.reduce((n, p) => n + p.tokens, 0) },
      };
    }
    const optional: Measured["optional"] = {
      "memory section (Ducter's own memory)": item(diff(taskBrief({ ...base, memory: "ducter" }), taskBrief(base))),
      "memory section (Mem plugin)": item(diff(taskBrief({ ...base, memory: "plugin" }), taskBrief(base))),
      "Mem context bundle note (memSteps)": item(diff(taskBrief({ ...base, memory: "ducter", memSteps: true }), taskBrief({ ...base, memory: "ducter" }))),
      "goes (one kept go, pr_open)": item(goesBrief([{ action: "pr_open", words: "开发做完验证好直接开 PR 交给 babysitter" }])),
      "untrusted (one source)": item(untrustedBrief({ from: ["web"] }, "ducter")),
      "agents (Bridge relayed): brief section": item(agentsBrief(base.partnerName, "ducter")),
      "agents (Bridge relayed): agent_message tool": { chars: relayed.json.length - tools.json.length, tokens: estTokens(relayed.json) - estTokens(tools.json) },
      "doc (a document to send)": item(docBrief({ formats: ["pdf"], maxPages: 2 })),
      "phone": item(phoneBrief(base.partnerName)),
      "apps (Use the computer)": item(appsBrief(base.partnerName)),
      "a picture, not the user's turn (phone or apps)": item(showNotHandBrief()),
      "frugal (free key)": item(FRUGAL_BRIEF),
    };
    return { harness, optional, toolSizes: tools.names };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** What `withMore` adds over `without` (the brief is built in one order, so the extra text is a contiguous run). */
function diff(withMore: string, without: string): string {
  let i = 0;
  while (i < without.length && withMore[i] === without[i]) i++;
  let j = 0;
  while (j < without.length - i && withMore[withMore.length - 1 - j] === without[without.length - 1 - j]) j++;
  return withMore.slice(i, withMore.length - j);
}

/** The table design/focus-window.md carries, from a measurement. */
export function table(m: Measured): string {
  const k = (n: number) => `${(n / 1000).toFixed(1)}K`;
  const rows = HARNESSES.map((h) => {
    const r = m.harness[h];
    return `| ${h} | ${k(r.systemPrompt.chars)} (${k(r.systemPrompt.tokens)}) | ${k(r.tools.chars)} (${k(r.tools.tokens)}) | ${k(r.firstTurn.chars)} (${k(r.firstTurn.tokens)}) | ${k(r.total.chars)} (${k(r.total.tokens)}) |`;
  });
  const opt = Object.entries(m.optional).map(([n, i]) => `| ${n} | ${k(i.chars)} (${k(i.tokens)}) |`);
  return [
    "| Harness | System prompt | Task tools (tools/list) | First turn | Total |",
    "|---|---|---|---|---|",
    ...rows,
    "",
    "| Section only some tasks get | Adds |",
    "|---|---|",
    ...opt,
  ].join("\n");
}

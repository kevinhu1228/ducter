// D-PENDING-TASKCTXBUDGET: what Ducter itself adds to every task's starting context, per harness, has a
// ceiling, as the partner's tool list has (tool-budget.test.ts). A task's window is for its work: the
// brief Ducter appends to the harness's system prompt, the task tools it lists, and the first turn's
// memory block sit in every task's prefix, so growing them costs every task. Growing is fine; doing it
// without noticing is what this stops. Each ceiling is today's size + ~10%; it moves only with a
// reason written next to it. `bun scripts/task-context.ts` prints the table design/focus-window.md
// carries (its "What Ducter adds to a task's start" section).
import { expect, test } from "bun:test";
import { HARNESSES, measure, type Harness } from "./startup-context.ts";

/** Characters (estimated tokens ≈ chars / 4, a CJK character one). */
const CEILING: Record<Harness, { systemPrompt: number; tools: number; firstTurn: number; total: number }> = {
  // D-PENDING-TASKCTXBUDGET: 10.30K system prompt, 13.22K tools, 1.78K first turn, 25.30K in all (2026-12-08,
  // after the brief's `show` bullet left what report_to_main.show already says to the tool, -0.32K; 10.62K before)
  "claude-code": { systemPrompt: 11_350, tools: 14_500, firstTurn: 1_950, total: 27_850 },
  // the same, plus Codex's Computer Use rules (codexComputerBrief, 0.70K): 11.00K system prompt, 25.99K in all
  codex: { systemPrompt: 12_100, tools: 14_500, firstTurn: 1_950, total: 28_600 },
  // the same as Claude Code (pi's project files are the person's own, not counted)
  pi: { systemPrompt: 11_350, tools: 14_500, firstTurn: 1_950, total: 27_850 },
};

/** Sections only some tasks get (harness-independent); each its own ceiling. */
const OPTIONAL_CEILING: Record<string, number> = {
  "memory section (Ducter's own memory)": 1_000, // 0.89K
  "memory section (Mem plugin)": 850, // 0.76K
  "Mem context bundle note (memSteps)": 300, // 0.26K
  "goes (one kept go, pr_open)": 1_100, // 0.98K
  "untrusted (one source)": 850, // 0.74K
  "agents (Bridge relayed): brief section": 1_850, // 1.67K
  "agents (Bridge relayed): agent_message tool": 1_000, // 0.90K
  "doc (a document to send)": 2_100, // 1.90K
  phone: 6_050, // 5.49K
  "apps (Use the computer)": 2_200, // 1.99K
  "a picture, not the user's turn (phone or apps)": 800, // 0.69K
  "frugal (free key)": 600, // 0.53K
};

test("what Ducter adds to a task's start stays under its ceiling, per harness and per section", async () => {
  const m = await measure();
  const over: string[] = [];
  const k = (n: number) => `${(n / 1000).toFixed(2)}K`;
  for (const h of HARNESSES)
    for (const part of ["systemPrompt", "tools", "firstTurn", "total"] as const) {
      const got = m.harness[h][part];
      if (got.chars >= CEILING[h][part]) over.push(`${h} ${part}: ${k(got.chars)} chars (≈${k(got.tokens)} tokens), ceiling ${k(CEILING[h][part])}`);
    }
  for (const [name, got] of Object.entries(m.optional)) {
    const cap = OPTIONAL_CEILING[name];
    if (cap === undefined) over.push(`${name}: a new section with no ceiling yet (${k(got.chars)} chars); add one to OPTIONAL_CEILING`);
    else if (got.chars >= cap) over.push(`${name}: ${k(got.chars)} chars (≈${k(got.tokens)} tokens), ceiling ${k(cap)}`);
  }
  if (over.length)
    throw new Error(
      `What Ducter adds to every task's starting context grew past its ceiling:\n  ${over.join("\n  ")}\n` +
        `Each task tool's size: ${m.toolSizes.join(", ")}.\n` +
        "Trim what grew, or raise the ceiling in packages/partner/test/task-startup-budget.test.ts with the reason next to it, " +
        "and update the table in design/focus-window.md (bun scripts/task-context.ts prints it).",
    );
  expect(Object.keys(OPTIONAL_CEILING).sort()).toEqual(Object.keys(m.optional).sort());
}, 60_000); // two cores with a partner each (~11 s here)

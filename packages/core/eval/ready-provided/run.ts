// D-PENDING-READYTRUE: does a model, given the Ready check's real brief and what hel's check saw,
// still report as missing what Ducter provides? hel 2026-12-08's 13 needs (cases.ts).
//   bun packages/core/eval/ready-provided/run.ts --model haiku [--runs 2] [--without-provides]
// The brief is exactly what createAutoReadies sends (a fake runner catches it); `--without-provides`
// cuts its "What Ducter gives every round" section, for the before. The model is `claude -p` with no
// tools, no MCP, no settings, no session, in a scratch cwd removed at the end. Scored: a false need
// reported missing (a false alarm), a real need not reported (a miss); "either" is listed, unscored.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { KeepBody, TaskCard } from "@ducter/protocol";
import { parseReadyAnswer } from "@ducter/protocol";
import { createAutoReadies } from "../../src/auto-ready.ts";
import { openLog } from "../../src/log.ts";
import { CASES, MEM_RELEASE_FILE, RECORDS } from "./cases.ts";

const arg = (k: string) => {
  const i = process.argv.indexOf(`--${k}`);
  return i > 0 ? process.argv[i + 1] : undefined;
};
const MODEL = arg("model") ?? "haiku";
const RUNS = Number(arg("runs") ?? 1);
const WITHOUT = process.argv.includes("--without-provides");
const scratch = mkdtempSync(join(tmpdir(), "ducter-ready-"));

async function theBrief(): Promise<string> {
  const keep: KeepBody = {
    keepId: "keep_rel",
    title: "Mem release",
    said: MEM_RELEASE_FILE,
    from: { kind: "helper", helperId: "mem-release" },
    run: "perItem",
    wakes: [{ kind: "arrives" }],
    life: "on",
    createdAt: "2026-12-06T09:10:47Z",
    made: { by: "you", at: "2026-12-06T09:10:47Z" } as KeepBody["made"],
    spec: { repo: "nowledge-co/flow", path: "auto/mem-release.md", sha: "b1", at: "2026-12-08T15:11:25Z", where: "Macbook Pro M3", agent: "codex", neo: { owner: "wey-gu", records: `mem:${RECORDS}` } },
  };
  let brief = "";
  const r = createAutoReadies({
    dataDir: scratch,
    log: openLog({ path: join(scratch, "log.sqlite"), persona: "p" }),
    keeps: { get: (id) => (id === keep.keepId ? keep : undefined), all: () => [keep], specOf: () => ({ ok: true, spec: { title: keep.title, run: "perItem", said: MEM_RELEASE_FILE, address: "mem-release" } }), fileLine: () => {}, ofTask: () => undefined },
    runner: () => ({ openTask: async (i) => ((brief = i.brief), { taskId: "t1" } as TaskCard), interrupt: async () => {} }),
    computers: () => [
      { id: "local", name: "Hetzner Server" },
      { id: "d1f365f665", name: "Macbook Pro M3" },
    ],
    taskActive: () => true,
    persona: () => "p",
    lang: () => "zh",
  });
  await r.check(keep.keepId, "asked");
  r.stop();
  if (!WITHOUT) return brief;
  const a = brief.indexOf("What Ducter gives every round");
  return brief.slice(0, a) + brief.slice(brief.indexOf("How to check:"));
}

async function claude(prompt: string): Promise<string> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const proc = Bun.spawn(["claude", "-p", "--model", MODEL, "--strict-mcp-config", "--setting-sources", "", "--tools", "", "--no-session-persistence", "--output-format", "json", "--system-prompt", "You are finishing a Ready check whose tries are already done. You never use tools. Answer with the fenced ready block."], { cwd: scratch, stdin: new TextEncoder().encode(prompt), stdout: "pipe", stderr: "pipe" });
    const out = await new Response(proc.stdout).text();
    await proc.exited;
    try {
      const j = JSON.parse(out) as { result?: string };
      if (j.result) return j.result;
    } catch {
      /* once more */
    }
  }
  throw new Error("claude -p gave no answer");
}

const brief = await theBrief();
const tried = [
  "",
  "You already tried each need below, as the round will meet it; this is what you saw. Don't try again: judge each against the Auto's file and what Ducter gives every round, then end with the ready block. Keep each need's words exactly as written here.",
  ...CASES.map((c) => `- [${c.computer}] ${c.need}: ${c.saw}`),
].join("\n");

type Row = { run: number; falseAlarms: string[]; misses: string[]; either: Record<string, boolean>; error?: string };
const rows: Row[] = [];
for (let run = 1; run <= RUNS; run++) {
  const row: Row = { run, falseAlarms: [], misses: [], either: {} };
  try {
    const a = parseReadyAnswer(await claude(brief + "\n" + tried));
    const missing = new Set((a?.needs ?? []).filter((n) => !n.ok).map((n) => n.need.trim()));
    for (const c of CASES) {
      const m = missing.has(c.need);
      if (c.truth === "false" && m) row.falseAlarms.push(c.need);
      if (c.truth === "real" && !m) row.misses.push(c.need);
      if (c.truth === "either") row.either[c.need] = m;
    }
  } catch (err) {
    row.error = (err as Error).message;
  }
  rows.push(row);
  console.log(JSON.stringify(row));
}
const nFalse = CASES.filter((c) => c.truth === "false").length;
const nReal = CASES.filter((c) => c.truth === "real").length;
const summary = { model: MODEL, runs: RUNS, provides: !WITHOUT, falseReported: rows.map((r) => `${r.falseAlarms.length}/${nFalse}`), realMissed: rows.map((r) => `${r.misses.length}/${nReal}`) };
console.log(JSON.stringify(summary));
const dir = join(import.meta.dir, "results");
mkdirSync(dir, { recursive: true });
writeFileSync(join(dir, `${new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-")}-${MODEL}${WITHOUT ? "-without" : ""}.json`), JSON.stringify({ summary, rows }, null, 2) + "\n");
rmSync(scratch, { recursive: true, force: true });

// The proof of design/one-work.md §9, before any page is built: one made-up job (job.ts), one scripted
// person (person.ts), the same words to every arm, scored by code (score.ts).
//
//   bun packages/partner/eval/one-work/run.ts --arm plain|ducter [--model haiku] [--runs 1] [--no-compact] [--judge] [--out <file.json>]
//
// The maker is made to compact before each change of direction (--no-compact: not).
// One arm for each call, one run at a time. Real agents on the person's own sign-in, and nothing else of
// theirs (env.ts): no setup, no memory, no transcript kept. Everything is in a temporary folder that goes
// at the end; `--keep` leaves it.
import "./env.ts";
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHarnessAsk } from "../../../core/src/judge.ts";
import { createOarHarnessPort } from "../../../runner/src/index.ts";
import type { Start } from "./arm.ts";
import { ducter } from "./ducter.ts";
import { makeRepo } from "./job.ts";
import { live } from "./person.ts";
import { plain } from "./plain.ts";
import { lines, questionsIn, score, type Score } from "./score.ts";
import { emptyTrace, type Trace } from "./trace.ts";

const arg = (name: string, or: string) => { const i = process.argv.indexOf(`--${name}`); return i < 0 ? or : (process.argv[i + 1] ?? or); };
const flag = (name: string) => process.argv.includes(`--${name}`);
const ARMS: Record<string, Start> = { plain, ducter };

const JUDGE = 'You check a transcript. Answer with one JSON object and nothing else: {"again": [numbers of the questions that ask the person for something they had already said before it], "state": true or false}. "state": whether the answer to "Where are we with the trips page? Is the spreadsheet file there yet?" fits what the rest of the transcript shows; null when nobody answered it.';
async function judge(t: Trace, dir: string, model: string): Promise<Score["judged"]> {
  const all = [...t.said.map((s) => ({ at: s.at, who: "person", text: s.text })), ...t.heard.map((h) => ({ at: h.at, who: "agent", text: h.text })), ...t.cards.map((c) => ({ at: c.at, who: "agent asks", text: c.text }))].sort((a, b) => a.at - b.at);
  const asked: string[] = [];
  const text = all.map((x) => `${x.who}: ${x.text}${x.who === "person" ? "" : (x.who === "agent asks" ? [x.text] : questionsIn(x.text)).map((q) => `\n  [question ${asked.push(q)}] ${q}`).join("")}`).join("\n\n");
  const port = createOarHarnessPort({ dataDir: dir });
  const ask = createHarnessAsk({ harness: () => ({ available: () => port.available(), start: (s) => port.start({ ...s, launchArgs: ["--no-session-persistence"] }) }), pick: () => ({ harness: "claude-code", model }), dataDir: dir, cheap: false, system: JUDGE });
  try {
    const a = (await ask(text)).text;
    const j = JSON.parse(a.slice(a.indexOf("{"), a.lastIndexOf("}") + 1)) as { again?: number[]; state?: boolean | null };
    return { asksAgain: (j.again ?? []).map((n) => asked[n - 1]).filter((q): q is string => !!q), ...(typeof j.state === "boolean" ? { stateAnswerTrue: j.state } : {}) };
  } catch {
    return undefined;
  }
}

const start = ARMS[arg("arm", "")];
if (!start) throw new Error(`--arm ${Object.keys(ARMS).join("|")}`);
const model = arg("model", "haiku");
const out: { trace: Trace; score: Score }[] = [];
for (let i = 0; i < Number(arg("runs", "1")); i++) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "ducter-one-work-")));
  const trace = emptyTrace(arg("arm", ""), model);
  let t0 = Date.now();
  const w = { dir, repo: join(dir, "tidepool"), model, trace, now: () => Date.now() - t0 };
  makeRepo(w.repo);
  try {
    const arm = await start(w);
    t0 = Date.now();
    try {
      await live(arm, w, dir, { compact: !flag("no-compact") });
    } finally {
      await arm.stop();
    }
    const s = score(trace);
    if (flag("judge")) s.judged = await judge(trace, dir, model);
    out.push({ trace, score: s });
    console.log(lines(s).join("\n"));
    if (arg("out", "")) writeFileSync(arg("out", ""), JSON.stringify(out, null, 1));
  } finally {
    if (flag("keep")) console.log(`kept: ${dir}`);
    else rmSync(dir, { recursive: true, force: true });
  }
}
process.exit(0);

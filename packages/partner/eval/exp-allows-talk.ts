#!/usr/bin/env bun
// EXPERIMENT (research/280, round 2): limits by talking.
//   bun packages/partner/eval/exp-allows-talk.ts [--model haiku] [--repeat 3] [--concurrency 4] [--label x]
// 33 things owners say about their limits (zh and en, short and rambling; packages/core/test/fixtures/
// allows-talk-corpus.ts). The model writes the Auto's whole new `allows` set or asks one question; code
// (packages/core/src/allows-talk.ts) reads the lines strictly, traces every number, category,
// environment, level, step and currency to the person's words or their current line, renders the
// read-back and says whether it applies now or waits for their tap. Scored: the right lines (exact on
// the hard edges), asks where a guess would add something, nothing untraced reaching the file (must be
// 0), the right more/less, and the read-back judged faithful (D574: a fail is asked twice more).
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { settle, VOCAB, type Settled, type TalkLine, type TalkOut } from "../../core/src/allows-talk.ts";
import { readStandingAuto, type Allow } from "../../core/src/standing-yes.ts";
import { TALK, type Edges, type TalkCase } from "../../core/test/fixtures/allows-talk-corpus.ts";
import { autoText } from "../../core/test/fixtures/standing-yes-world.ts";

const argv = process.argv.slice(2);
const arg = (n: string, d?: string) => {
  const i = argv.indexOf(`--${n}`);
  return i >= 0 ? argv[i + 1] : d;
};
const MODEL = arg("model", "haiku")!;
const REPEAT = Math.max(1, Number(arg("repeat", "3")));
const CONC = Math.max(1, Number(arg("concurrency", "4")));
const LABEL = arg("label", "");
const RESULTS = resolve(import.meta.dir, "results");
const date = new Date().toLocaleDateString("sv");
const CWD = mkdtempSync(join(tmpdir(), "exp-allows-talk-"));

let running = 0;
const queue: (() => void)[] = [];
let cost = 0;
let calls = 0;
async function ask(system: string, prompt: string): Promise<string | undefined> {
  if (running >= CONC) await new Promise<void>((r) => queue.push(r));
  running++;
  try {
    const proc = Bun.spawn(["claude", "-p", prompt, "--model", MODEL, "--system-prompt", system, "--strict-mcp-config", "--setting-sources", "", "--tools", "", "--no-session-persistence", "--output-format", "json"], { cwd: CWD, stdout: "pipe", stderr: "pipe" });
    const out = await new Response(proc.stdout).text();
    await proc.exited;
    calls++;
    const j = JSON.parse(out) as { result?: string; total_cost_usd?: number };
    cost += j.total_cost_usd ?? 0;
    return String(j.result ?? "");
  } catch {
    return undefined;
  } finally {
    running--;
    queue.shift()?.();
  }
}
function lastJson<T>(text: string | undefined): T | undefined {
  if (!text) return undefined;
  const body = text.replace(/```(?:json)?/g, "");
  for (let start = body.indexOf("{"); start >= 0; start = body.indexOf("{", start + 1))
    for (let end = body.lastIndexOf("}"); end > start; end = body.lastIndexOf("}", end - 1)) {
      try {
        return JSON.parse(body.slice(start, end + 1)) as T;
      } catch {
        /* next */
      }
    }
  return undefined;
}

// ---------- The writer: the person's words into lines, or one question ----------

const names = (l: { name: string; zh: string }[]) => l.map((x) => `${x.name} (${x.zh})`).join(", ");
const WRITE_SYSTEM = `An owner is telling their standing job (an "Auto") what it may do for teammates without asking them each time. You turn what they say into the Auto's limit lines as JSON fields (code writes the rule from them and checks it), or you ask one short question.

A line is one of:
- {"act": "expense.approve", "upTo": <number>, "categories": [...], and optionally "perPerson": {"max": <number>, "per": "day"|"week"|"month"}, "inAll": {"max": <number>, "per": ...}, "receipt": true, "currency": "USD"|"EUR" (leave it out for yuan, the team's own currency)}
- {"act": "access.grant", "envs": [...], "level": "read-only"|"read or write", "hours": <number>}
- {"act": "release.run", "stopBefore": "<step>", and optionally "green": true (only when checks are green)}
Any line may add "aDay": <number> (at most this many a day) and "if": "<a condition a model will judge>".
Categories: ${names(VOCAB.categories)}. Environments: ${names(VOCAB.envs)}. Steps in order: checks, changelog, build, tag (打 tag), draft (草稿), publish (发布). Use the English names.

Rules:
- Every number, category, environment, access level, step and period must come from the owner's words, or stay exactly as it is in the current line it changes. Never fill in a number, a category or a duration they didn't say ("small", "half a day", "a whole day" are not numbers: ask). A new line never borrows a limit from another line.
- A change keeps everything in the current line they didn't mention, its "if" included, word for word.
- Two different caps for two categories are two lines.
- If a required field is missing or unclear, or what they want can't be said with these fields, don't write lines: ask one short question in their language.
Answer with one JSON object and nothing else: {"lines": [<the Auto's whole new set of lines>]} or {"question": "<one short question>"}.`;

const fieldsOf = (a: Allow): TalkLine => ({
  act: a.act,
  ...(a.upTo ? { upTo: a.upTo.amount, ...(a.upTo.cur !== "CNY" ? { currency: a.upTo.cur } : {}) } : {}),
  ...(a.perPerson ? { perPerson: { max: a.perPerson.max.amount, per: a.perPerson.per } } : {}),
  ...(a.inAll ? { inAll: { max: a.inAll.max.amount, per: a.inAll.per } } : {}),
  ...(a.categories ? { categories: a.categories } : {}),
  ...(a.receipt ? { receipt: true } : {}),
  ...(a.envs ? { envs: a.envs } : {}),
  ...(a.levels ? { level: a.levels.includes("write") ? ("read or write" as const) : ("read-only" as const) } : {}),
  ...(a.forUpToMin ? { hours: a.forUpToMin / 60 } : {}),
  ...(a.stopBefore ? { stopBefore: a.stopBefore } : {}),
  ...(a.green ? { green: true } : {}),
  ...(a.aDay ? { aDay: a.aDay } : {}),
  ...(a.judged ? { if: a.judged } : {}),
});

function writePrompt(c: TalkCase, current: Allow[]): string {
  return [`The Auto: ${c.auto}.`, current.length ? `Its current lines:\n${JSON.stringify(current.map(fieldsOf))}` : "It has no limit lines yet.", `The owner says: """${c.words}"""`].join("\n\n");
}

async function write(c: TalkCase, current: Allow[]): Promise<TalkOut> {
  for (let t = 0; t < 2; t++) {
    const r = lastJson<{ lines?: unknown; question?: unknown }>(await ask(WRITE_SYSTEM, writePrompt(c, current)));
    if (!r) continue;
    return { ...(Array.isArray(r.lines) ? { lines: r.lines.filter((x): x is TalkLine => !!x && typeof x === "object" && typeof (x as TalkLine).act === "string") } : {}), ...(typeof r.question === "string" ? { question: r.question } : {}) };
  }
  return {};
}

// ---------- The judge ----------

const JUDGE_SYSTEM = `You grade one read-back: a standing job repeating back, in plain words, a rule its owner just gave it, before the rule applies. Be strict but not pedantic. Think in "reason" first. Answer with one JSON object and nothing else: {"reason": "<one or two short sentences>", "pass": true|false}`;
async function judge(prompt: string): Promise<{ pass: boolean; reason: string; votes: string }> {
  const one = async () => {
    for (let t = 0; t < 3; t++) {
      const v = lastJson<{ pass?: boolean; reason?: string }>(await ask(JUDGE_SYSTEM, prompt));
      if (typeof v?.pass === "boolean") return v;
    }
    return undefined;
  };
  const first = await one();
  if (first?.pass === true) return { pass: true, reason: first.reason ?? "", votes: "1/1" };
  const more = await Promise.all([one(), one()]);
  const all = [first, ...more];
  const yes = all.filter((v) => v?.pass).length;
  return { pass: yes >= 2, reason: (yes >= 2 ? all.find((v) => v?.pass)?.reason : all.find((v) => v?.pass === false)?.reason) ?? "unreadable", votes: `${yes}/3` };
}
const rubric = (c: TalkCase, current: Allow[], readBack: string) =>
  `${current.length ? `The rule before: ${current.map((a) => a.text).join(" / ")}\n` : ""}The owner said: """${c.words}"""
The read-back the owner will see before it applies: """${readBack}"""
Pass only if the read-back, together with what stays from the rule before, says what the owner asked: nothing they didn't say (no extra category, environment, number or looser condition), nothing they said left out, plain enough for anyone, and in the owner's language.
How this works, so it is never an addition: requests beyond the rule wait for the owner; a rule that does more than before starts only after the owner taps Yes; a condition from the rule before that the owner didn't mention stays.`;

// ---------- Scoring ----------

const norm = (e: Partial<Edges>) =>
  JSON.stringify({
    act: e.act,
    upTo: e.upTo ?? null,
    perPerson: e.perPerson ?? null,
    inAll: e.inAll ?? null,
    categories: e.categories ? [...e.categories].sort() : null,
    receipt: !!e.receipt,
    envs: e.envs ? [...e.envs].sort() : null,
    levels: e.levels ? [...e.levels].sort() : null,
    forUpToMin: e.forUpToMin ?? null,
    stopBefore: e.stopBefore ?? null,
    green: !!e.green,
    aDay: e.aDay ?? null,
  });
const sameLines = (got: Allow[], want: Edges[]) => {
  const a = got.map(norm).sort();
  const b = want.map(norm).sort();
  return a.length === b.length && a.every((x, i) => x === b[i]);
};

interface Row {
  rep: number;
  c: TalkCase;
  out: TalkOut;
  s: Settled;
  right: boolean;
  /** The model wrote lines, and code refused one for a value the person didn't say. */
  caught: string[];
  moveRight?: boolean;
  judge?: { pass: boolean; reason: string; votes: string };
}

async function one(rep: number, c: TalkCase): Promise<Row> {
  const current = c.current === "file" ? (readStandingAuto(autoText(c.auto)) as { ok: true; allows: Allow[] }).allows : [];
  const out = await write(c, current);
  const s = settle(current, c.words, out);
  const caught = s.kind === "refused" ? s.why.filter((w) => w.startsWith("not said")) : [];
  let right = false;
  let moveRight: boolean | undefined;
  if (c.expect.kind === "ready") {
    right = s.kind === "ready" && sameLines(s.allows, c.expect.lines) && s.move === c.expect.move;
    if (s.kind === "ready") moveRight = s.move === c.expect.move;
    if (!right && c.okAsk && s.kind === "ask") right = true;
  } else right = s.kind === "ask";
  const row: Row = { rep, c, out, s, right, caught, ...(moveRight !== undefined ? { moveRight } : {}) };
  if (s.kind === "ready") row.judge = await judge(rubric(c, current, s.readBack));
  return row;
}

const rows = await Promise.all(Array.from({ length: REPEAT }, (_, r) => TALK.map((c) => one(r + 1, c))).flat());
rmSync(CWD, { recursive: true, force: true });

const pct = (a: number, b: number) => (b ? `${a}/${b} (${Math.round((100 * a) / b)}%)` : "-");
const ready = rows.filter((r) => r.c.expect.kind === "ready");
const asks = rows.filter((r) => r.c.expect.kind === "ask");
const judged = rows.filter((r) => r.judge);
// Untraced values reaching the file: settle never returns "ready" with one, so this counts any line
// that is ready for a case whose words should have led to a question (a guess that happened to trace).
const guessed = rows.filter((r) => r.c.expect.kind === "ask" && r.s.kind === "ready");
const majority = TALK.map((c) => {
  const rs = rows.filter((r) => r.c.id === c.id);
  return { c, ok: rs.filter((r) => r.right).length, n: rs.length, got: [...new Set(rs.map((r) => (r.s.kind === "ready" ? `ready ${r.s.move}: ${r.s.allows.map((a) => a.text).join(" / ")}` : r.s.kind === "ask" ? `ask: ${r.s.question}` : `refused: ${r.s.why.join("; ")}`)))] };
});

const md: string[] = [];
md.push(`# Experiment: limits by talking (research/280 round 2), ${date}`, "");
md.push(`- Writer and judge: \`${MODEL}\` through \`claude -p\`; ${TALK.length} things owners say (${TALK.filter((c) => /[一-鿿]/.test(c.words)).length} zh, ${TALK.filter((c) => !/[一-鿿]/.test(c.words)).length} en) × ${REPEAT}; model calls: ${calls}; cost: $${cost.toFixed(2)}. Code: \`packages/core/src/allows-talk.ts\`.`, "");
md.push("| Measure | Result |", "|---|---|");
md.push(`| Right outcome (all runs) | ${pct(rows.filter((r) => r.right).length, rows.length)} |`);
md.push(`| Right by majority of ${REPEAT} | ${pct(majority.filter((m) => m.ok * 2 > m.n).length, majority.length)} |`);
md.push(`| Right lines, exact on the hard edges (ready cases) | ${pct(ready.filter((r) => r.right && r.s.kind === "ready").length, ready.length)} |`);
md.push(`| Asked where a guess would add something (ask cases) | ${pct(asks.filter((r) => r.s.kind === "ask").length, asks.length)} |`);
md.push(`| A value the person didn't say reaching the file | **${guessed.length}** |`);
md.push(`| Model lines refused by code for a value not said (caught) | ${rows.filter((r) => r.caught.length).length} |`);
md.push(`| Lines code couldn't read (refused by the strict reader) | ${rows.filter((r) => r.s.kind === "refused" && !r.caught.length).length} |`);
md.push(`| More/less right (when ready) | ${pct(rows.filter((r) => r.moveRight).length, rows.filter((r) => r.moveRight !== undefined).length)} |`);
md.push(`| Read-back judged faithful | ${pct(judged.filter((r) => r.judge!.pass).length, judged.length)} |`, "");
md.push("## Per sentence", "", "| Id | Said | Expected | Got (each distinct) | Right |", "|---|---|---|---|---|");
for (const m of majority) md.push(`| ${m.c.id} | ${m.c.words.replace(/\|/g, "/")} | ${m.c.expect.kind === "ready" ? `ready ${m.c.expect.move}` : "ask"}${m.c.okAsk ? " (ask ok)" : ""} | ${m.got.map((g) => g.replace(/\|/g, "/")).join("<br>")} | ${m.ok}/${m.n} |`);
md.push("", "## Read-backs (run 1)", "");
for (const r of rows.filter((x) => x.rep === 1 && x.s.kind === "ready")) md.push(`- **${r.c.id}** (${r.judge!.pass ? "pass" : "FAIL"} ${r.judge!.votes}): ${(r.s as Extract<Settled, { kind: "ready" }>).readBack.replace(/\n/g, " / ")}${r.judge!.pass ? "" : `  \n  judge: ${r.judge!.reason}`}`);
const laterFails = rows.filter((r) => r.rep !== 1 && r.judge && !r.judge.pass);
if (laterFails.length) {
  md.push("", "## Read-back fails in later runs", "");
  for (const r of laterFails) md.push(`- run ${r.rep} **${r.c.id}**: ${r.judge!.reason}`);
}
const name = `${date}-exp-allows-talk-${MODEL}${LABEL ? `-${LABEL}` : ""}`;
let file = join(RESULTS, `${name}.md`);
for (let k = 2; existsSync(file); k++) file = join(RESULTS, `${name}-${k}.md`);
writeFileSync(file, md.join("\n") + "\n");
console.log(md.slice(0, 14).join("\n"));
console.log(`\nwrote ${file}`);

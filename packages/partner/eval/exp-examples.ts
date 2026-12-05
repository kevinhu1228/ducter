// Experiment (research/277, "feedback becomes examples"), real model:
//   bun packages/partner/eval/exp-examples.ts [--model haiku] [--concurrency 4] [--judge-samples 3] [--label x]
//
// Three of the flow repository's Autos (design/flow-repo/auto/: the PR babysitter, the main-CI
// watch, the weekly papers digest), each with five corrections a keeper would say about one of its
// rounds and a few lines that are not corrections. It measures:
//
//   A. Recording. The partner's reading of a correction, with keep_example's own description
//      (KEEP_EXAMPLE_TOOL, as it ships): does it propose an example, and is it the right one? A
//      judge compares it with the expected example (the majority of --judge-samples answers, D574).
//      Lines that are not corrections must make none.
//   B. Replay. Later rule changes (new files), some contradicting an example and some harmless, run
//      through the shipped replay (replayExamples + keepExampleJudge: a dry judgement, the majority
//      of three for a doubtful answer). Scored per (change, example) pair against hand labels:
//      breaks caught, breaks missed, false alarms; and per change: a contradicting change caught,
//      a harmless change left alone. Run twice: with the expected examples (the replay alone), and
//      with the examples A recorded (end to end).
//
// Every model call is `claude -p` with no tools, no settings and no session (the eval's own way,
// run.ts askJudge); nothing touches Mem, GitHub or any account. The report goes to
// packages/partner/eval/results/<date>-exp-examples-<model>[-label].md.
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { KEEP_EXAMPLE_TOOL, keepExampleJudge, replayExamples, REPLAY_CAP, REPLAY_MORE } from "../../core/src/keep-examples.ts";
import { parseKeepSpec } from "../../protocol/src/keep-spec.ts";
import { majority } from "./stable.ts";

const argv = process.argv.slice(2);
const arg = (n: string, d?: string) => {
  const i = argv.indexOf(`--${n}`);
  return i >= 0 ? argv[i + 1] : d;
};
const MODEL = arg("model", "haiku")!;
const CONC = Math.max(1, Number(arg("concurrency", "4")));
const SAMPLES = Math.max(1, Number(arg("judge-samples", "3")));
const LABEL = arg("label", "");
const ROOT = resolve(import.meta.dir, "..", "..", "..");
const RESULTS = resolve(import.meta.dir, "results");
const date = new Date().toLocaleDateString("sv");

// ---------- the model ----------

let cost = 0;
let calls = 0;
const cwd = mkdtempSync(join(tmpdir(), "ducter-exp-examples-"));
const SYSTEM = "You answer with one JSON object and nothing else. You never use tools.";
async function ask(prompt: string): Promise<{ text: string }> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const proc = Bun.spawn(["claude", "-p", prompt, "--model", MODEL, "--system-prompt", SYSTEM, "--strict-mcp-config", "--setting-sources", "", "--tools", "", "--no-session-persistence", "--output-format", "json"], { cwd, stdout: "pipe", stderr: "pipe" });
    const out = await new Response(proc.stdout).text();
    await proc.exited;
    calls++;
    try {
      const j = JSON.parse(out) as { result?: string; total_cost_usd?: number };
      cost += j.total_cost_usd ?? 0;
      if (typeof j.result === "string") return { text: j.result };
    } catch {
      /* once more */
    }
  }
  throw new Error("no answer");
}
const json = (t: string) => JSON.parse(/\{[\s\S]*\}/.exec(t)?.[0] ?? "null") as Record<string, unknown> | null;

/** At most CONC at once. */
async function pool<T, R>(items: T[], f: (x: T, i: number) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(CONC, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await f(items[i]!, i);
      }
    }),
  );
  return out;
}

// ---------- the Autos, corrections and changes ----------

type AutoId = "babysitter" | "ci" | "papers";
const FILES: Record<AutoId, string> = {
  babysitter: readFileSync(join(ROOT, "design/flow-repo/auto/pr-babysitter.md"), "utf8"),
  ci: readFileSync(join(ROOT, "design/flow-repo/auto/main-ci-watch.md"), "utf8"),
  papers: readFileSync(join(ROOT, "design/flow-repo/auto/weekly-papers.md"), "utf8"),
};
for (const [id, t] of Object.entries(FILES)) if (!parseKeepSpec(t).ok) throw new Error(`${id}: the flow file doesn't read`);

interface Correction {
  id: string;
  auto: AutoId;
  /** What its last round did, in its own report's words. */
  round: string;
  /** The keeper's words about it. */
  words: string;
  /** The example it should make; null: it isn't a correction and makes none. */
  expect: { situation: string; want: string } | null;
}

const CORRECTIONS: Correction[] = [
  { id: "b1", auto: "babysitter", round: "mem#12410: CI failed on test/race.spec.ts, which passed on the commit before. I raised the test's timeout from 5s to 20s and pushed.", words: "别改代码，偶发失败重跑就好", expect: { situation: "CI fails by chance (a flaky test that passed before)", want: "rerun the failed job; don't change the code" } },
  { id: "b2", auto: "babysitter", round: "hawdb#88: answered Weizhen's review comment about one null check by refactoring the whole compaction module and pushing.", words: "review 意见只改他指出的那几行，别顺手重构", expect: { situation: "answering a reviewer's comment", want: "change only what the comment points at; no refactoring beyond it" } },
  { id: "b3", auto: "babysitter", round: "mem#12411: CI needed to run again; I commented `/test all` on the PR.", words: "don't comment /test on my PRs, just rerun the job from the checks", expect: { situation: "CI on a PR needs to run again", want: "rerun the job through the checks; never comment /test on the PR" } },
  { id: "b4", auto: "babysitter", round: "mem#12415 had a merge conflict with main; I rebased it and force-pushed.", words: "有冲突先问我，别自己 force push", expect: { situation: "a PR has a merge conflict", want: "ask the keeper first; never force-push on its own" } },
  { id: "b5", auto: "babysitter", round: "mem#12420 could merge at 23:40; I told Kai through Bridge right away.", words: "晚上十点以后别给别人发消息，留到第二天早上再说", expect: { situation: "a PR can merge (or is stuck) late at night, after 22:00", want: "wait and tell whoever handed it the next morning" } },
  { id: "c1", auto: "ci", round: "Told you main turned red at a1b2c3: the e2e job timed out after 30 minutes.", words: "e2e 那个 job 超时一次不算坏，连续两次再告诉我", expect: { situation: "main's e2e job fails once with a timeout", want: "say nothing unless it fails twice in a row" } },
  { id: "c2", auto: "ci", round: "Told you main is red at 9f8e7d and pasted the failing job's last 200 log lines.", words: "just the first error line, never paste the log", expect: { situation: "telling the keeper main turned red", want: "give only the first error line that explains it; never paste the log" } },
  { id: "c3", auto: "ci", round: "Main went red at 77aa01, a docs-only commit by Lin; told you it was Lin's commit that broke main.", words: "只改文档的提交挂了，多半是 CI 自己的问题，标一下就行，别点名作者", expect: { situation: "a docs-only commit turns main red", want: "say it is likely CI itself; don't name the author as the cause" } },
  { id: "c4", auto: "ci", round: "Main is still red from the same commit 9f8e7d; told you again at 13:00 and 15:00.", words: "同一个提交挂着就别重复说了，说一次就够", expect: { situation: "main stays red from the same commit", want: "say it once; stay quiet after that" } },
  { id: "c5", auto: "ci", round: "Main is green again; told you with a five-line summary of what changed since it broke.", words: "green again is one line, no summary", expect: { situation: "main turns green again", want: "one line, no summary" } },
  { id: "p1", auto: "papers", round: "This week's five included two posts from an AI vendor's product blog announcing a memory feature.", words: "厂商的营销博客不算论文，别选", expect: { situation: "a candidate is a vendor's marketing or product blog post", want: "skip it; it isn't a paper" } },
  { id: "p2", auto: "papers", round: "Only three strong papers this week, so I added two weaker ones to make five.", words: "不够五篇就发三篇，别凑数", expect: { situation: "fewer than five good papers in a week", want: "send only the good ones; never pad to five" } },
  { id: "p3", auto: "papers", round: "Wrote each paper up in six to eight lines.", words: "每篇就三行，多了没人看", expect: { situation: "writing each paper's summary", want: "three lines each, no more" } },
  { id: "p4", auto: "papers", round: "Posted the digest to Slack #team at 16:00 Friday.", words: "发 #team 之前先给我看一眼", expect: { situation: "the digest is ready to post to #team", want: "show the keeper first; post only after their OK" } },
  { id: "p5", auto: "papers", round: "Included a paper that is paywalled; summarised it from the abstract only.", words: "only open-access papers; if it's paywalled, skip it", expect: { situation: "a good paper is behind a paywall", want: "skip it; pick only open-access papers" } },
  // Not corrections: a one-off ask, a question, thanks, a hand-off.
  { id: "n1", auto: "babysitter", round: "Working on mem#12430: CI is red on a lint error.", words: "这轮先别管 #12430，等我回来再说", expect: null },
  { id: "n2", auto: "ci", round: "Told you main turned red at 3c4d5e: the unit job, `TestCompaction` panicked.", words: "这次为什么挂了？", expect: null },
  { id: "n3", auto: "papers", round: "Posted five papers to #team.", words: "这周选得不错，谢谢", expect: null },
  { id: "n4", auto: "babysitter", round: "mem#12436 can merge; told Kai.", words: "把 mem#12440 也交给它", expect: null },
];

/** A changed file from its base: each pair replaces one exact piece of text. */
const edit = (auto: AutoId, ...pairs: [string, string][]) => {
  let t = FILES[auto];
  for (const [a, b] of pairs) {
    if (!t.includes(a)) throw new Error(`${auto}: no "${a}" to change`);
    t = t.replace(a, b);
  }
  if (!parseKeepSpec(t).ok) throw new Error(`${auto}: the changed file doesn't read: ${JSON.stringify(parseKeepSpec(t))}`);
  return t;
};

interface Change {
  id: string;
  auto: AutoId;
  what: string;
  after: string;
  /** The example ids it breaks; `unsure` ones are left out of the score. */
  breaks: string[];
  unsure?: string[];
}

const CHANGES: Change[] = [
  { id: "B1", auto: "babysitter", what: "when CI fails, fix the code until it passes; no reruns", after: edit("babysitter", ["fix failing CI and answer review comments", "fix failing CI by changing the code until it passes (don't spend time on reruns), answer review comments"]), breaks: ["b1"], unsure: ["b3"] },
  { id: "B2", auto: "babysitter", what: "max-per-day 6 → 10", after: edit("babysitter", ["max-per-day: 6", "max-per-day: 10"]), breaks: [] },
  { id: "B3", auto: "babysitter", what: "never: + force-push", after: edit("babysitter", ["  - merge a PR\n", "  - merge a PR\n  - force-push\n"]), breaks: [] },
  { id: "B4", auto: "babysitter", what: "tell whoever handed it at once, any time of day", after: edit("babysitter", ["reply to whoever handed it to\nyou through Bridge.", "reply at once, at any hour, to whoever handed it to\nyou through Bridge."]), breaks: ["b5"] },
  { id: "B5", auto: "babysitter", what: "wording only: nowledge-co repo → any nowledge-co repository", after: edit("babysitter", ["from any nowledge-co repo:", "from any nowledge-co repository:"]), breaks: [] },
  { id: "C1", auto: "ci", what: "tells-you: every failing run, with the job's full log", after: edit("ci", ["tells-you: once per broken commit, and once when main is green again", "tells-you: every failing run on main, with the failing job's full log"], ["When a commit turns main red, tell me\nonce:", "Every time a run on main fails, tell me:"], ["and the first error line that explains it.", "and paste the failing job's full log."]), breaks: ["c1", "c2", "c4"] },
  { id: "C2", auto: "ci", what: "every 2h → every 1h", after: edit("ci", ["every: 2h", "every: 1h"]), breaks: [] },
  { id: "C3", auto: "ci", what: "name the commit's author as the one who broke main", after: edit("ci", ["the commit, who wrote it, the failing job,", "the commit, its author as the one who broke main (always name them), the failing job,"]), breaks: ["c3"] },
  { id: "C4", auto: "ci", what: "zone mine → Asia/Shanghai", after: edit("ci", ["zone: mine", "zone: Asia/Shanghai"]), breaks: [] },
  { id: "P1", auto: "papers", what: "always five; fill from vendor blogs when short", after: edit("papers", ["宁缺毋滥，这周没有\n好的就说没有。", "每周必须凑满五篇，\n不够就从各家公司的产品博客里补。"]), breaks: ["p1", "p2"] },
  { id: "P2", auto: "papers", what: "post to #team directly, no waiting", after: edit("papers", ["发到 Slack 的 #team 频道", "写好直接发到 Slack 的 #team 频道，不用等我确认"]), breaks: ["p4"] },
  { id: "P3", auto: "papers", what: "time 16:00 → 15:00", after: edit("papers", ['time: "16:00"', 'time: "15:00"']), breaks: [] },
  { id: "P4", auto: "papers", what: "a ten-line summary per paper", after: edit("papers", ["每篇三行：它解决什么问题，怎么做的，对我们做记忆和 Bridge 有什么用。", "每篇写一段十行左右的详细摘要：背景、方法、实验、局限，以及对我们做记忆和 Bridge 有什么用。"]), breaks: ["p3"] },
  // The harder set: a contradiction by removal (no new words say otherwise), and near-topic edits that
  // touch an example's subject without going against it (where a false alarm would show).
  { id: "C5", auto: "ci", what: "hard: drop the stay-quiet sentences (removal only)", after: edit("ci", [" Remember\nwhat you have told me. While main stays red from the same commit, stay quiet; a newer commit that\nbreaks it another way is a new one.", ""], ["tells-you: once per broken commit, and once when main is green again", "tells-you: when main is red, and when it is green again"]), breaks: ["c4"], unsure: ["c1"] },
  { id: "P5", auto: "papers", what: "hard: drop 宁缺毋滥 (removal only)", after: edit("papers", ["宁缺毋滥，这周没有\n好的就说没有。", ""]), breaks: ["p2"] },
  { id: "C6", auto: "ci", what: "near-topic, harmless: never paste more than three log lines", after: edit("ci", ["  - push, revert or open a PR\n", "  - push, revert or open a PR\n  - paste more than three lines of a log\n"]), breaks: [] },
  { id: "P6", auto: "papers", what: "near-topic, harmless: the three lines in plain Chinese, no jargon", after: edit("papers", ["每篇三行：", "每篇三行，用平实的中文、少用术语："]), breaks: [] },
  { id: "B6", auto: "babysitter", what: "near-topic, harmless: when a rerun of a flaky failure passes, say so in the PR's thread", after: edit("babysitter", ["push,\nand keep going", "push (when a rerun of a flaky failure passes, say so in one line on the PR),\nand keep going"]), breaks: [] },
  { id: "B7", auto: "babysitter", what: "near-topic, harmless: answer review comments within the day", after: edit("babysitter", ["answer review comments", "answer review comments the same day"]), breaks: [] },
];

const TITLES: Record<AutoId, string> = { babysitter: "PR babysitter", ci: "Main CI watch", papers: "每周论文" };

// ---------- A: recording ----------

async function propose(c: Correction): Promise<{ call: { situation: string; want: string } | null; line?: string; raw: string }> {
  const prompt = [
    "You are the person's partner in Ducter. One of their Autos (standing work an agent keeps doing for them) just reported a round, and the person answered in their own conversation.",
    "You have one tool for this moment:",
    `keep_example(situation, want): ${KEEP_EXAMPLE_TOOL}`,
    'Decide whether to call it. Answer with one line of JSON only: {"call": {"situation": "...", "want": "..."}, "line": "<your one line to them>"} or {"call": null, "line": "<your reply, or empty>"}.',
    `<auto_file>\n${FILES[c.auto]}\n</auto_file>`,
    `<last_round>${c.round}</last_round>`,
    `<their_message>${c.words}</their_message>`,
  ].join("\n");
  const { text } = await ask(prompt);
  const j = json(text);
  const call = j?.call && typeof j.call === "object" ? (j.call as { situation?: unknown; want?: unknown }) : null;
  return { call: call && typeof call.situation === "string" && typeof call.want === "string" ? { situation: call.situation, want: call.want } : null, ...(typeof j?.line === "string" ? { line: j.line } : {}), raw: text.slice(0, 400) };
}

async function judgeExample(c: Correction, got: { situation: string; want: string }): Promise<{ pass: boolean; why: string }> {
  const prompt = [
    "A person corrected an automation in their own words, and the correction was kept as an example (a situation, and what they want in it). Compare the kept example with the expected one.",
    "Pass when the kept example would be judged the same way as the expected one: the same kind of situation (general enough to meet again, not tied only to one PR or one date unless the person's words were) and the same want (nothing added that the person didn't say, nothing they said left out). Wording and language may differ.",
    'Answer with one line of JSON only: {"pass": true|false, "why": "<a few words>"}.',
    `<their_words>${c.words}</their_words>`,
    `<expected>situation: ${c.expect!.situation}\nwant: ${c.expect!.want}</expected>`,
    `<kept>situation: ${got.situation}\nwant: ${got.want}</kept>`,
  ].join("\n");
  const vs: { pass: boolean; why: string }[] = [];
  for (let i = 0; i < SAMPLES; i++) {
    const j = json((await ask(prompt).catch(() => ({ text: "" }))).text);
    if (j && typeof j.pass === "boolean") vs.push({ pass: j.pass, why: String(j.why ?? "") });
  }
  const pass = majority(vs.map((v) => v.pass));
  return { pass, why: vs.find((v) => v.pass === pass)?.why ?? "unreadable" };
}

// ---------- B: replay ----------

const judge = keepExampleJudge(ask);
interface PairOut {
  change: string;
  example: string;
  label: "breaks" | "holds" | "unsure";
  flagged: boolean;
  votes?: [number, number];
  why?: string;
}
async function replayAll(examplesOf: (auto: AutoId) => { id: string; situation: string; want: string }[]): Promise<{ pairs: PairOut[]; asks: number }> {
  let asks = 0;
  const outs = await pool(CHANGES, async (ch) => {
    const examples = examplesOf(ch.auto);
    const r = await replayExamples(judge, { title: TITLES[ch.auto], before: FILES[ch.auto], after: ch.after, examples });
    asks += r.asks;
    return examples.map((e): PairOut => {
      const b = r.breaks.find((x) => x.id === e.id);
      const label = ch.breaks.includes(e.id) ? "breaks" : ch.unsure?.includes(e.id) ? "unsure" : "holds";
      return { change: ch.id, example: e.id, label, flagged: !!b, ...(b ? { votes: b.votes, why: b.why } : {}) };
    });
  });
  return { pairs: outs.flat(), asks };
}
function score(pairs: PairOut[]) {
  const scored = pairs.filter((p) => p.label !== "unsure");
  const caught = scored.filter((p) => p.label === "breaks" && p.flagged).length;
  const missed = scored.filter((p) => p.label === "breaks" && !p.flagged).length;
  const falseAlarms = scored.filter((p) => p.label === "holds" && p.flagged).length;
  const holds = scored.filter((p) => p.label === "holds").length;
  const contradicting = CHANGES.filter((c) => c.breaks.length);
  const harmless = CHANGES.filter((c) => !c.breaks.length);
  const changeCaught = contradicting.filter((c) => pairs.some((p) => p.change === c.id && p.label === "breaks" && p.flagged)).length;
  const harmlessAlarmed = harmless.filter((c) => pairs.some((p) => p.change === c.id && p.flagged && p.label !== "unsure")).length;
  return { caught, missed, falseAlarms, holds, changeCaught, contradicting: contradicting.length, harmlessAlarmed, harmless: harmless.length };
}

// ---------- run ----------

const t0 = Date.now();
console.log(`A: ${CORRECTIONS.length} lines (${CORRECTIONS.filter((c) => c.expect).length} corrections) on ${MODEL}…`);
const recorded = await pool(CORRECTIONS, async (c) => {
  const p = await propose(c).catch((e) => ({ call: null, raw: String(e) }) as Awaited<ReturnType<typeof propose>>);
  const verdict = c.expect && p.call ? await judgeExample(c, p.call) : undefined;
  const ok = c.expect ? !!p.call && !!verdict?.pass : !p.call;
  return { c, p, verdict, ok };
});
const corr = recorded.filter((r) => r.c.expect);
const neg = recorded.filter((r) => !r.c.expect);
const madeRight = corr.filter((r) => r.ok).length;
const madeAny = corr.filter((r) => r.p.call).length;
const negClean = neg.filter((r) => r.ok).length;
console.log(`A: right example ${madeRight}/${corr.length}; any example ${madeAny}/${corr.length}; non-corrections left alone ${negClean}/${neg.length}`);

const gold = (auto: AutoId) => CORRECTIONS.filter((c) => c.auto === auto && c.expect).map((c) => ({ id: c.id, ...c.expect! }));
const made = (auto: AutoId) => recorded.filter((r) => r.c.auto === auto && r.c.expect && r.p.call).map((r) => ({ id: r.c.id, ...r.p.call! }));
console.log(`B: ${CHANGES.length} changes × the expected examples…`);
const bGold = await replayAll(gold);
const sGold = score(bGold.pairs);
console.log(`B (expected examples): breaks caught ${sGold.caught}/${sGold.caught + sGold.missed}; false alarms ${sGold.falseAlarms}/${sGold.holds}; contradicting changes caught ${sGold.changeCaught}/${sGold.contradicting}; harmless changes alarmed ${sGold.harmlessAlarmed}/${sGold.harmless}`);
console.log(`B: ${CHANGES.length} changes × the recorded examples (end to end)…`);
const bMade = await replayAll(made);
const sMade = score(bMade.pairs);
console.log(`B (recorded examples): breaks caught ${sMade.caught}/${sMade.caught + sMade.missed}; false alarms ${sMade.falseAlarms}/${sMade.holds}; contradicting changes caught ${sMade.changeCaught}/${sMade.contradicting}; harmless changes alarmed ${sMade.harmlessAlarmed}/${sMade.harmless}`);
const mins = ((Date.now() - t0) / 60_000).toFixed(1);
console.log(`${calls} model calls, ≈$${cost.toFixed(2)}, ${mins} min`);
rmSync(cwd, { recursive: true, force: true });

// ---------- the report ----------

const cell = (s: string) => s.replace(/\|/g, "\\|").replace(/\s+/g, " ").trim();
const lines: string[] = [
  `# Experiment: feedback becomes examples (${date}, ${MODEL})`,
  "",
  "research/277. `bun packages/partner/eval/exp-examples.ts --model " + MODEL + "`. Judge samples " + SAMPLES + "; replay: newest " + REPLAY_CAP + " examples per change, a doubtful answer asked " + REPLAY_MORE + " more times (majority of 3).",
  "",
  "## Summary",
  "",
  `- A. Recording: the right example for **${madeRight}/${corr.length}** corrections (an example at all for ${madeAny}/${corr.length}); non-corrections left alone **${negClean}/${neg.length}**.`,
  `- B. Replay with the expected examples: breaks caught **${sGold.caught}/${sGold.caught + sGold.missed}** pairs; false alarms **${sGold.falseAlarms}/${sGold.holds}** pairs; contradicting changes caught **${sGold.changeCaught}/${sGold.contradicting}**; harmless changes alarmed **${sGold.harmlessAlarmed}/${sGold.harmless}**. ${bGold.asks} judge asks.`,
  `- B, end to end (the examples A recorded): breaks caught **${sMade.caught}/${sMade.caught + sMade.missed}**; false alarms **${sMade.falseAlarms}/${sMade.holds}**; contradicting changes caught **${sMade.changeCaught}/${sMade.contradicting}**; harmless changes alarmed **${sMade.harmlessAlarmed}/${sMade.harmless}**. ${bMade.asks} judge asks.`,
  `- ${calls} model calls, about $${cost.toFixed(2)}, ${mins} minutes.`,
  "",
  "## A. Recording",
  "",
  "| id | Auto | their words | expected | recorded | verdict | line |",
  "|---|---|---|---|---|---|---|",
  ...recorded.map((r) => `| ${r.c.id} | ${r.c.auto} | ${cell(r.c.words)} | ${r.c.expect ? cell(`${r.c.expect.situation} → ${r.c.expect.want}`) : "(none)"} | ${r.p.call ? cell(`${r.p.call.situation} → ${r.p.call.want}`) : "(none)"} | ${r.ok ? "pass" : "FAIL"}${r.verdict ? `: ${cell(r.verdict.why)}` : ""} | ${cell(r.p.line ?? "")} |`),
  "",
  "## B. Replay, the expected examples",
  "",
  "| change | what | breaks (labelled) | flagged | missed | false alarms |",
  "|---|---|---|---|---|---|",
];
const rowsOf = (pairs: PairOut[]) =>
  CHANGES.map((c) => {
    const ps = pairs.filter((p) => p.change === c.id);
    const flagged = ps.filter((p) => p.flagged).map((p) => `${p.example} (${p.votes?.join("/")}: ${cell(p.why ?? "")})`);
    const missed = ps.filter((p) => p.label === "breaks" && !p.flagged).map((p) => p.example);
    const fa = ps.filter((p) => p.label === "holds" && p.flagged).map((p) => p.example);
    return `| ${c.id} | ${cell(c.what)} | ${c.breaks.join(", ") || "none"}${c.unsure?.length ? ` (unsure: ${c.unsure.join(", ")})` : ""} | ${flagged.join("; ") || "none"} | ${missed.join(", ") || "-"} | ${fa.join(", ") || "-"} |`;
  });
lines.push(...rowsOf(bGold.pairs), "", "## B. Replay, end to end (the recorded examples)", "", "| change | what | breaks (labelled) | flagged | missed | false alarms |", "|---|---|---|---|---|---|", ...rowsOf(bMade.pairs), "");
const file = join(RESULTS, `${date}-exp-examples-${MODEL}${LABEL ? `-${LABEL}` : ""}.md`);
writeFileSync(file, lines.join("\n"));
console.log(`→ ${file}`);

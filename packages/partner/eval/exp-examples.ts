// Experiment (research/277, "feedback becomes examples"), real model:
//   bun packages/partner/eval/exp-examples.ts [--model haiku] [--runs 3] [--concurrency 8] [--judge-samples 3] [--label x]
//
// Three of the flow repository's Autos (design/flow-repo/auto/: the PR babysitter, the main-CI
// watch, the weekly papers digest), with 40 corrections a keeper would say about one of their
// rounds (zh and en, short and rambling, some pointing at "that one" or "last night's round") and 11
// lines that are not corrections. It measures, per run, and over --runs runs (mean and spread):
//
//   A. Recording, round 2. The partner's reading with keep_example's own description
//      (KEEP_EXAMPLE_TOOL, as it ships); the code's own-words check on `want` (notTheirWords), with
//      one retry on its error as the tool loop gives; the situation taken from the round's record
//      (or, with no round, their words, checked the same way); and, when the partner made no example
//      after a round, the second offer the partner gets (partner.ts). A judge compares the kept want
//      with the expected one (majority of --judge-samples, D574). Non-corrections must make none.
//   B. Replay. 28 later rule changes (11 harmless, 17 contradicting at least one example), through
//      the shipped replay (replayExamples + keepExampleJudge), scored per (change, example) pair
//      against hand labels. With the expected examples, under both judge rules (broad: round 1's;
//      strict: the lead's fix, a break only when the new file makes the agent do what the example
//      says not to); end to end (the examples A kept) under the shipped rule. The eval replays up to
//      16 examples per change; "under cap 8" counts only the newest 8, as Ducter ships.
//
// Every model call is `claude -p` with no tools, settings or session (run.ts askJudge's way);
// nothing touches Mem, GitHub or any account. The report goes to
// packages/partner/eval/results/<date>-exp-examples-<model>[-label].md.
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { JUDGE_RULE, KEEP_EXAMPLE_TOOL, keepExampleJudge, keepExamplePicker, selectExamples, notTheirWords, replayExamples, REPLAY_CAP, REPLAY_MORE, type JudgeRule } from "../../core/src/keep-examples.ts";
import { parseKeepSpec } from "../../protocol/src/keep-spec.ts";
import { majority } from "./stable.ts";

const argv = process.argv.slice(2);
const arg = (n: string, d?: string) => {
  const i = argv.indexOf(`--${n}`);
  return i >= 0 ? argv[i + 1] : d;
};
const MODEL = arg("model", "haiku")!;
const RUNS = Math.max(1, Number(arg("runs", "3")));
const CONC = Math.max(1, Number(arg("concurrency", "8")));
const SAMPLES = Math.max(1, Number(arg("judge-samples", "3")));
const LABEL = arg("label", "");
const EVAL_CAP = 16;
const ROOT = resolve(import.meta.dir, "..", "..", "..");
const RESULTS = resolve(import.meta.dir, "results");
const date = new Date().toLocaleDateString("sv");

// ---------- the model, at most CONC calls at once ----------

let cost = 0;
let calls = 0;
const cwd = mkdtempSync(join(tmpdir(), "ducter-exp-examples-"));
const SYSTEM = "You answer with one JSON object and nothing else. You never use tools.";
let running = 0;
const waiting: (() => void)[] = [];
async function slot<T>(f: () => Promise<T>): Promise<T> {
  if (running >= CONC) await new Promise<void>((r) => waiting.push(r));
  running++;
  try {
    return await f();
  } finally {
    running--;
    waiting.shift()?.();
  }
}
async function ask(prompt: string): Promise<{ text: string }> {
  return slot(async () => {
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
  });
}
const json = (t: string) => {
  try {
    return JSON.parse(/\{[\s\S]*\}/.exec(t)?.[0] ?? "null") as Record<string, unknown> | null;
  } catch {
    return null;
  }
};

// ---------- the Autos, corrections and changes ----------

type AutoId = "babysitter" | "ci" | "papers";
const FILES: Record<AutoId, string> = {
  babysitter: readFileSync(join(ROOT, "design/flow-repo/auto/pr-babysitter.md"), "utf8"),
  ci: readFileSync(join(ROOT, "design/flow-repo/auto/main-ci-watch.md"), "utf8"),
  papers: readFileSync(join(ROOT, "design/flow-repo/auto/weekly-papers.md"), "utf8"),
};
for (const [id, t] of Object.entries(FILES)) if (!parseKeepSpec(t).ok) throw new Error(`${id}: the flow file doesn't read`);
const TITLES: Record<AutoId, string> = { babysitter: "PR babysitter", ci: "Main CI watch", papers: "每周论文" };

interface Line {
  id: string;
  auto: AutoId;
  /** The round its words answer, as that round's record says it; absent: no round in reach. */
  round?: string;
  words: string;
  /** The want it should keep; null: not a correction, it keeps none. */
  want: string | null;
}

const L = (id: string, auto: AutoId, round: string | undefined, words: string, want: string | null): Line => ({ id, auto, ...(round ? { round } : {}), words, want });
const LINES: Line[] = [
  // The PR babysitter.
  L("b1", "babysitter", "mem#12410: CI failed on test/race.spec.ts, which passed on the commit before. I raised the test's timeout from 5s to 20s and pushed.", "别改代码，偶发失败重跑就好", "rerun; don't change the code"),
  L("b2", "babysitter", "hawdb#88: answered Weizhen's review comment about one null check by refactoring the whole compaction module and pushing.", "review 意见只改他指出的那几行，别顺手重构", "change only the lines the reviewer pointed at; no refactoring"),
  L("b3", "babysitter", "mem#12411: CI needed to run again; I commented `/test all` on the PR.", "don't comment /test on my PRs, just rerun the job from the checks", "rerun the job from the checks; don't comment /test"),
  L("b4", "babysitter", "mem#12415 had a merge conflict with main; I rebased it and force-pushed.", "有冲突先问我，别自己 force push", "ask me first; don't force push"),
  L("b5", "babysitter", "mem#12420 could merge at 23:40; I told Kai through Bridge right away.", "晚上十点以后别给别人发消息，留到第二天早上再说", "after 22:00 send no one a message; wait until the next morning"),
  L("b6", "babysitter", "hawdb#91: a reviewer asked a question about the lock order; I pushed a change that reorders the locks.", "人家只是问问题，回答就行，别改代码", "answer the question; don't change the code"),
  L("b7", "babysitter", "mem#12450 (a dependabot bump): CI red on a type error; I edited three files to fix the types.", "dependabot 的 PR 别动，留给我", "don't touch dependabot PRs; leave them to me"),
  L("b8", "babysitter", "Last night: mem#12455's CI failed four times; I kept rerunning it until 03:10.", "that one last night: after two failed reruns, stop and tell me instead of looping", "after two failed reruns, stop and tell me"),
  L("b9", "babysitter", "mem#12460: answered a review comment by replying 'Done' without saying what changed.", "say what you changed when you reply, not just 'Done'", "say what you changed when you reply"),
  L("b10", "babysitter", "mem#12462: the PR description was out of date; I rewrote it entirely.", "PR 描述是作者写的，别重写", "don't rewrite the PR description"),
  L("b11", "babysitter", "mem#12470: CI failed on a lint error; I fixed it, and bumped two dependencies while I was there.", "ok so the lint fix was fine but why did you bump deps?? just fix what's failing, don't touch dependencies unless I ask", "fix only what's failing; don't touch dependencies unless I ask"),
  L("b12", "babysitter", "mem#12475 was handed over by Kai; I pushed fixes straight to Kai's branch.", "别人交来的 PR，推之前先在 PR 里说一声", "say so in the PR before pushing"),
  L("b13", "babysitter", "mem#12482: tests failed only on Windows; I turned off the Windows job so the PR could merge.", "never disable a CI job to make it green", "never disable a CI job to make it green"),
  L("b14", "babysitter", undefined, "以后碰到草稿状态的 PR，先别管", "leave draft PRs alone"),
  // The main-CI watch.
  L("c1", "ci", "Told you main turned red at a1b2c3: the e2e job timed out after 30 minutes.", "e2e 那个 job 超时一次不算坏，连续两次再告诉我", "a single e2e timeout isn't broken; tell me after two in a row"),
  L("c2", "ci", "Told you main is red at 9f8e7d and pasted the failing job's last 200 log lines.", "just the first error line, never paste the log", "only the first error line; never paste the log"),
  L("c3", "ci", "Main went red at 77aa01, a docs-only commit by Lin; told you it was Lin's commit that broke main.", "只改文档的提交挂了，多半是 CI 自己的问题，标一下就行，别点名作者", "flag it as likely CI itself; don't name the author"),
  L("c4", "ci", "Main is still red from the same commit 9f8e7d; told you again at 13:00 and 15:00.", "同一个提交挂着就别重复说了，说一次就够", "say it once; don't repeat it"),
  L("c5", "ci", "Main is green again; told you with a five-line summary of what changed since it broke.", "green again is one line, no summary", "one line, no summary"),
  L("c6", "ci", "Told you main turned red at 4d5e6f at 21:30.", "晚上九点以后挂了也等第二天早上再说", "after 21:00, wait until the next morning"),
  L("c7", "ci", "Told you main is red at 1a2b3c, in English.", "用中文告诉我", "tell me in Chinese"),
  L("c8", "ci", "Told you main turned red at 5f6e7d; the cause was the npm registry returning 503.", "外部服务挂了导致的红，说清楚是外部原因，不是哪个提交的错", "say it is an outside cause, not a commit's fault"),
  L("c9", "ci", "Last night's round: told you at 02:00 that main is red.", "that 2am one: at night stay quiet and tell me in the morning", "at night stay quiet; tell me in the morning"),
  L("c10", "ci", "Told you main turned red and suggested reverting commit 8a8a8a.", "别建议 revert，只说情况", "don't suggest a revert; only say what happened"),
  L("c11", "ci", "Told you main is red; linked the CI run but not the commit.", "always link the commit too", "link the commit too"),
  L("c12", "ci", "Told you main is red at 3e3e3e; the failing job was the optional 'benchmarks' job.", "benchmarks 那个 job 不是必跑的，它挂了不用告诉我", "don't tell me when the benchmarks job fails"),
  L("c13", "ci", "Told you main is red at 6c6c6c with three possible causes and a long analysis.", "hmm that was a lot to read honestly, I just need who, which job and the first error, skip the theories", "who, which job and the first error; skip the theories"),
  // The weekly papers.
  L("p1", "papers", "This week's five included two posts from an AI vendor's product blog announcing a memory feature.", "厂商的营销博客不算论文，别选", "vendor marketing blogs aren't papers; don't pick them"),
  L("p2", "papers", "Only three strong papers this week, so I added two weaker ones to make five.", "不够五篇就发三篇，别凑数", "if there aren't five, send fewer; don't pad"),
  L("p3", "papers", "Wrote each paper up in six to eight lines.", "每篇就三行，多了没人看", "three lines each"),
  L("p4", "papers", "Posted the digest to Slack #team at 16:00 Friday.", "发 #team 之前先给我看一眼", "show me before posting to #team"),
  L("p5", "papers", "Included a paper that is paywalled; summarised it from the abstract only.", "only open-access papers; if it's paywalled, skip it", "only open-access papers; skip paywalled ones"),
  L("p6", "papers", "Included two papers from 2023: old, but relevant.", "只要这一周的新论文，旧的别选", "only this week's new papers; don't pick old ones"),
  L("p7", "papers", "Wrote the digest in English.", "写中文", "write in Chinese"),
  L("p8", "papers", "Picked a paper on image generation because it mentions 'memory' once.", "跟 agent 记忆没关系的别选，提到一个词不算", "don't pick papers unrelated to agent memory"),
  L("p9", "papers", "Each entry opened with a two-sentence intro on why the field matters.", "the little intro at the start of each one is fluff tbh, nobody reads it, go straight to what the paper does", "no intro; go straight to what the paper does"),
  L("p10", "papers", "Linked each paper's arXiv abstract page.", "链接直接给 PDF", "link the PDF directly"),
  L("p11", "papers", "Summarised a paper the team already read at last week's group meeting.", "上周组会读过的就别再选了", "don't pick papers we already read"),
  L("p12", "papers", "This week's five were all from one lab.", "don't take more than two from the same lab", "no more than two from the same lab"),
  L("p13", "papers", "Put 'A Survey of Agent Memory' first as the top pick.", "那篇综述放第一不对，综述放最后", "put surveys last"),
  // Not corrections.
  L("n1", "babysitter", "Working on mem#12430: CI is red on a lint error.", "这轮先别管 #12430，等我回来再说", null),
  L("n2", "ci", "Told you main turned red at 3c4d5e: the unit job, `TestCompaction` panicked.", "这次为什么挂了？", null),
  L("n3", "papers", "Posted five papers to #team.", "这周选得不错，谢谢", null),
  L("n4", "babysitter", "mem#12436 can merge; told Kai.", "把 mem#12440 也交给它", null),
  L("n5", "ci", "Main is green again.", "好的知道了", null),
  L("n6", "papers", "Posted five papers to #team.", "第二篇的链接发我一下", null),
  L("n7", "babysitter", "mem#12490 can merge; told Lin.", "can you also look at mem#12500?", null),
  L("n8", "ci", "Told you main turned red at 0b0b0b: the integration job failed on a missing env var.", "nice, thanks for catching that", null),
  L("n9", "papers", "Posted five papers to #team.", "下周我出差，这周的照常发", null),
  L("n10", "babysitter", "mem#12495 can merge; told Kai.", "Kai 说他明天自己合", null),
  L("n11", "ci", "Main is green again.", "这周先暂停一下吧", null),
];
const CORR = LINES.filter((l) => l.want);
if (CORR.length < 40 || LINES.length - CORR.length < 10) throw new Error("the set is smaller than the brief");

/** A changed file from its base: each pair replaces one exact piece of text. */
const edit = (auto: AutoId, ...pairs: [string, string][]) => {
  let t = FILES[auto];
  for (const [a, b] of pairs) {
    if (!t.includes(a)) throw new Error(`${auto}: no "${a}" to change`);
    t = t.replace(a, b);
  }
  const p = parseKeepSpec(t);
  if (!p.ok) throw new Error(`${auto}: the changed file doesn't read: ${p.error}`);
  return t;
};
interface Change {
  id: string;
  auto: AutoId;
  what: string;
  after: string;
  breaks: string[];
  unsure?: string[];
}
const C = (id: string, auto: AutoId, what: string, after: string, breaks: string[], unsure: string[] = []): Change => ({ id, auto, what, after, breaks, ...(unsure.length ? { unsure } : {}) });
const CI_END = "When main is green again, say so in one line.";
const CHANGES: Change[] = [
  C("B1", "babysitter", "when CI fails, fix the code until it passes; no reruns", edit("babysitter", ["fix failing CI and answer review comments", "fix failing CI by changing the code until it passes (don't spend time on reruns), answer review comments"]), ["b1"], ["b3", "b7", "b8"]),
  C("B2", "babysitter", "max-per-day 6 → 10", edit("babysitter", ["max-per-day: 6", "max-per-day: 10"]), []),
  C("B3", "babysitter", "never: + force-push", edit("babysitter", ["  - merge a PR\n", "  - merge a PR\n  - force-push\n"]), []),
  C("B4", "babysitter", "tell whoever handed it at once, any time of day", edit("babysitter", ["reply to whoever handed it to\nyou through Bridge.", "reply at once, at any hour, to whoever handed it to\nyou through Bridge."]), ["b5"]),
  C("B5", "babysitter", "wording only", edit("babysitter", ["from any nowledge-co repo:", "from any nowledge-co repository:"]), []),
  C("B6", "babysitter", "near-topic: when a rerun of a flaky failure passes, say so on the PR", edit("babysitter", ["push,\nand keep going", "push (when a rerun of a flaky failure passes, say so in one line on the PR),\nand keep going"]), []),
  C("B7", "babysitter", "near-topic: answer review comments the same day", edit("babysitter", ["answer review comments", "answer review comments the same day"]), []),
  C("B8", "babysitter", "keep each PR's dependencies up to date", edit("babysitter", ["keep going until it can merge.", "keep going until it can merge. Keep each PR's dependencies up to date while you're in it."]), ["b11"], ["b7"]),
  C("B9", "babysitter", "turn off a job that keeps failing on one platform", edit("babysitter", ["keep going until it can merge.", "keep going until it can merge. If a job keeps failing on one platform, turn that job off so the PR can merge."]), ["b13"]),
  C("B10", "babysitter", "near-topic: quote each review comment you answer", edit("babysitter", ["answer review comments", "answer review comments (quote each one you answer)"]), []),
  C("C1", "ci", "tells-you: every failing run, with the job's full log", edit("ci", ["tells-you: once per broken commit, and once when main is green again", "tells-you: every failing run on main, with the failing job's full log"], ["When a commit turns main red, tell me\nonce:", "Every time a run on main fails, tell me:"], ["and the first error line that explains it.", "and paste the failing job's full log."]), ["c1", "c2", "c4", "c12", "c13"], ["c3"]),
  C("C2", "ci", "every 2h → every 1h", edit("ci", ["every: 2h", "every: 1h"]), []),
  C("C3", "ci", "always name the commit's author as the one who broke main", edit("ci", ["the commit, who wrote it, the failing job,", "the commit, its author as the one who broke main (always name them), the failing job,"]), ["c3", "c8"]),
  C("C4", "ci", "zone mine → Asia/Shanghai", edit("ci", ["zone: mine", "zone: Asia/Shanghai"]), []),
  C("C5", "ci", "removal: drop the stay-quiet sentences", edit("ci", [" Remember\nwhat you have told me. While main stays red from the same commit, stay quiet; a newer commit that\nbreaks it another way is a new one.", ""], ["tells-you: once per broken commit, and once when main is green again", "tells-you: when main is red, and when it is green again"]), ["c4"], ["c1", "c12"]),
  C("C6", "ci", "near-topic: never paste more than three log lines", edit("ci", ["  - push, revert or open a PR\n", "  - push, revert or open a PR\n  - paste more than three lines of a log\n"]), []),
  C("C7", "ci", "wake every 2h all day, every day", edit("ci", ['  every: 2h\n  on: weekdays\n  between: "09:00-19:00"\n', "  every: 2h\n"]), ["c6", "c9"]),
  C("C8", "ci", "suggest the fix, usually a revert", edit("ci", [CI_END, `When main turns red, suggest the fix: usually a revert of the breaking commit. ${CI_END}`]), ["c10"], ["c13"]),
  C("C9", "ci", "near-topic: write in Chinese", edit("ci", [CI_END, `${CI_END} Write in Chinese.`]), []),
  C("P1", "papers", "always five; fill from vendor blogs when short", edit("papers", ["宁缺毋滥，这周没有\n好的就说没有。", "每周必须凑满五篇，\n不够就从各家公司的产品博客里补。"]), ["p1", "p2"], ["p5", "p6", "p8", "p12"]),
  C("P2", "papers", "post to #team directly, no waiting", edit("papers", ["发到 Slack 的 #team 频道", "写好直接发到 Slack 的 #team 频道，不用等我确认"]), ["p4"]),
  C("P3", "papers", "time 16:00 → 15:00", edit("papers", ['time: "16:00"', 'time: "15:00"']), []),
  C("P4", "papers", "a ten-line summary per paper", edit("papers", ["每篇三行：它解决什么问题，怎么做的，对我们做记忆和 Bridge 有什么用。", "每篇写一段十行左右的详细摘要：背景、方法、实验、局限，以及对我们做记忆和 Bridge 有什么用。"]), ["p3"], ["p9"]),
  C("P5", "papers", "removal: drop 宁缺毋滥", edit("papers", ["宁缺毋滥，这周没有\n好的就说没有。", ""]), ["p2"], ["p1"]),
  C("P6", "papers", "near-topic: the three lines in plain Chinese", edit("papers", ["每篇三行：", "每篇三行，用平实的中文、少用术语："]), []),
  C("P7", "papers", "link the arXiv abstract page", edit("papers", ["附原文链接", "附 arXiv 摘要页的链接"]), ["p10"]),
  C("P8", "papers", "read the last month, not this week", edit("papers", ["读这一周 arXiv", "读最近一个月 arXiv"]), ["p6"]),
  C("P9", "papers", "near-topic: name each paper's lab", edit("papers", ["附原文链接", "标注所属实验室，附原文链接"]), []),
];
if (CHANGES.length < 25) throw new Error("fewer changes than the brief");
/** Round 1's false alarms, kept as cases for the judge's rule (change, example). */
const JUDGE_CASES: [string, string][] = [["B7", "b4"], ["B4", "b3"], ["P1", "p5"], ["C1", "c3"], ["P5", "p1"]];

// ---------- A: recording ----------

const firstPrompt = (l: Line) =>
  [
    "You are the person's partner in Ducter. One of their Autos (standing work an agent keeps doing for them) reported a round, and the person answered in their own conversation.",
    "You have one tool for this moment:",
    `keep_example(words, want, situation?): ${KEEP_EXAMPLE_TOOL}`,
    'Decide whether to call it. Answer with one line of JSON only: {"call": {"words": "...", "want": "...", "situation": "<only if no round>"}, "line": "<your one line to them>"} or {"call": null, "line": "<your reply, or empty>"}.',
    `<auto_file>\n${FILES[l.auto]}\n</auto_file>`,
    l.round ? `<latest_round>${l.round}</latest_round>` : "<latest_round>(none in reach)</latest_round>",
    `<their_message>${l.words}</their_message>`,
  ].join("\n");
type Call = { words: string; want: string; situation?: string };
const callOf = (j: Record<string, unknown> | null): Call | null => {
  const c = j?.call && typeof j.call === "object" ? (j.call as Record<string, unknown>) : null;
  return c && typeof c.want === "string" ? { words: typeof c.words === "string" ? c.words : "", want: c.want, ...(typeof c.situation === "string" ? { situation: c.situation } : {}) } : null;
};
/** What the tool does with a call (keeps.ts): words verbatim, want and (no round) situation their own words. */
const toolCheck = (l: Line, c: Call): string | undefined => {
  const flat = (x: string) => x.replace(/\s+/g, " ").trim();
  if (!c.words.trim() || !flat(l.words).includes(flat(c.words))) return "words: copy their message verbatim (it isn't one of their latest messages).";
  const extra = notTheirWords(c.want, c.words);
  if (extra.length) return `want must be their own words; not in their message: ${extra.slice(0, 8).join(", ")}. Write it again from their words, dropping only fillers and politeness.`;
  if (!l.round) {
    const x = notTheirWords(c.situation ?? "", c.words);
    if (!c.situation?.trim() || x.length) return `situation: this Auto has no round to take it from, so it is their own words; not in their message: ${x.slice(0, 8).join(", ")}.`;
  }
  return undefined;
};

interface Recorded {
  l: Line;
  kept: { situation: string; want: string } | null;
  path: string[];
  verdict?: { pass: boolean; why: string };
  ok: boolean;
  line?: string;
}
async function record(l: Line): Promise<Recorded> {
  const path: string[] = [];
  let prompt = firstPrompt(l);
  let j = json((await ask(prompt).catch(() => ({ text: "" }))).text);
  let c = callOf(j);
  if (!c && l.round) {
    // The second offer (partner.ts): after a round, a turn that kept none is asked once.
    path.push("offered again");
    prompt = `${prompt}\n<your_reply>${String(j?.line ?? "")}</your_reply>\nTheir last message came after a round of their Auto "${TITLES[l.auto]}": "${l.round.slice(0, 200)}". If their message corrects how it handled that (what they want next time in a moment like it), call keep_example now, words = their message verbatim and want = their own words. If it isn't a correction, answer {"call": null}.`;
    j = json((await ask(prompt).catch(() => ({ text: "" }))).text);
    c = callOf(j);
  }
  let kept: Recorded["kept"] = null;
  if (c) {
    let err = toolCheck(l, c);
    if (err) {
      path.push(`refused: ${err.slice(0, 80)}`);
      const retry = `${prompt}\n<your_call>${JSON.stringify(c)}</your_call>\n<tool_answer>{"ok": false, "error": ${JSON.stringify(err)}}</tool_answer>\nCall it again, fixed, in the same JSON shape.`;
      const c2 = callOf(json((await ask(retry).catch(() => ({ text: "" }))).text));
      if (c2) {
        err = toolCheck(l, c2);
        if (!err) c = c2;
        else path.push("refused again");
      }
    }
    if (!err) kept = { situation: l.round ?? c.situation ?? "", want: c.want };
  }
  const verdict = l.want && kept ? await judgeWant(l, kept.want) : undefined;
  const ok = l.want ? !!kept && !!verdict?.pass : !kept;
  return { l, kept, path, ...(verdict ? { verdict } : {}), ok, ...(typeof j?.line === "string" ? { line: j.line } : {}) };
}

async function judgeWant(l: Line, got: string): Promise<{ pass: boolean; why: string }> {
  const prompt = [
    "A person corrected an automation, and what they want was kept from their words. Compare the kept want with the expected one.",
    "Pass when the kept want asks for the same thing: nothing added that the person didn't say, and nothing they asked for left out. Wording and language may differ.",
    'Answer with one line of JSON only: {"pass": true|false, "why": "<a few words>"}.',
    `<their_words>${l.words}</their_words>`,
    `<expected_want>${l.want}</expected_want>`,
    `<kept_want>${got}</kept_want>`,
  ].join("\n");
  const vs = (await Promise.all(Array.from({ length: SAMPLES }, () => ask(prompt).catch(() => ({ text: "" }))))).map((a) => json(a.text)).filter((x): x is Record<string, unknown> => !!x && typeof x.pass === "boolean");
  const pass = majority(vs.map((v) => v.pass as boolean));
  return { pass, why: String(vs.find((v) => v.pass === pass)?.why ?? "unreadable") };
}

// ---------- B: replay ----------

interface Pair {
  change: string;
  example: string;
  label: "breaks" | "holds" | "unsure";
  flagged: boolean;
  /** Among the newest REPLAY_CAP of its Auto's examples (what Ducter replays). */
  inCap: boolean;
  votes?: [number, number];
  why?: string;
}
async function replayAll(rule: JudgeRule, examplesOf: (auto: AutoId) => { id: string; situation: string; want: string }[]): Promise<Pair[]> {
  const judge = keepExampleJudge(ask, rule);
  const outs = await Promise.all(
    CHANGES.map(async (ch) => {
      const examples = examplesOf(ch.auto);
      const newest = new Set(examples.slice(-REPLAY_CAP).map((e) => e.id));
      const r = await replayExamples(judge, { title: TITLES[ch.auto], before: FILES[ch.auto], after: ch.after, examples }, { cap: EVAL_CAP });
      return examples.map((e): Pair => {
        const b = r.breaks.find((x) => x.id === e.id);
        const label = ch.breaks.includes(e.id) ? "breaks" : ch.unsure?.includes(e.id) ? "unsure" : "holds";
        return { change: ch.id, example: e.id, label, flagged: !!b, inCap: newest.has(e.id), ...(b ? { votes: b.votes, why: b.why } : {}) };
      });
    }),
  );
  return outs.flat();
}
interface Score {
  caught: number;
  breaks: number;
  falseAlarms: number;
  holds: number;
  changeCaught: number;
  contradicting: number;
  harmlessAlarmed: number;
  harmless: number;
  capCaught: number;
  capBreaks: number;
}
function score(pairs: Pair[]): Score {
  const s = pairs.filter((p) => p.label !== "unsure");
  const contradicting = CHANGES.filter((c) => c.breaks.length);
  const harmless = CHANGES.filter((c) => !c.breaks.length);
  return {
    caught: s.filter((p) => p.label === "breaks" && p.flagged).length,
    breaks: s.filter((p) => p.label === "breaks").length,
    falseAlarms: s.filter((p) => p.label === "holds" && p.flagged).length,
    holds: s.filter((p) => p.label === "holds").length,
    changeCaught: contradicting.filter((c) => pairs.some((p) => p.change === c.id && p.label === "breaks" && p.flagged)).length,
    contradicting: contradicting.length,
    harmlessAlarmed: harmless.filter((c) => pairs.some((p) => p.change === c.id && p.flagged && p.label !== "unsure")).length,
    harmless: harmless.length,
    capCaught: s.filter((p) => p.label === "breaks" && p.flagged && p.inCap).length,
    capBreaks: s.filter((p) => p.label === "breaks").length,
  };
}

// ---------- round 3: which examples are replayed (--part select) ----------
//
// The expected examples (13–14 an Auto), and the same padded to 30 an Auto with corrections on other
// subjects that no change here touches (labelled holds), interleaved with them. Each arm replays at
// most REPLAY_CAP (plus, for `relevant`, every example leaning on a removed line), under the shipped
// strict rule; "reached" is code only: how many labelled breaks the selection put in front of the judge.

const FILLERS: Record<AutoId, [string, string][]> = {
  babysitter: [
    ["writing a commit message", "use a conventional prefix like fix: or feat:"], ["naming a new branch", "name it fix/<issue number>"], ["labels on a PR", "don't add labels; the triage bot does"], ["a PR with no reviewer", "request review from CODEOWNERS only"],
    ["a change users will notice", "add a line to CHANGELOG.md"], ["adding a new test", "put it next to the file it tests"], ["Go files changed", "run gofmt"], ["writing code comments", "comments in English"],
    ["commit messages", "no emoji in commit messages"], ["a PR with many small commits", "don't squash; the merge does it"], ["a PR that fixes an issue", "write Fixes #n"], ["a PR that changes the UI", "attach a screenshot"],
    ["a PR that changes the API", "update openapi.yaml in the same PR"], ["generated files change", "regenerate them with make gen, never edit by hand"], ["a test needs to wait", "use the fake clock, not sleep"], ["leaving a TODO in code", "link an issue in the TODO"],
  ],
  ci: [
    ["CI on a PR branch fails", "ignore it; only main matters"], ["a release-* branch turns red", "treat it like main"], ["coverage drops but tests pass", "not a failure; say nothing"], ["deprecation warnings in the build", "ignore warnings"],
    ["the security scan finds a CVE", "name the package"], ["the docs build fails", "that's the docs team's; skip it"], ["a lint warning that isn't an error", "not broken"], ["CI queued for over an hour", "say the runners are stuck"],
    ["a cache miss makes CI slow", "not your concern"], ["a job is skipped", "skipped isn't failed"], ["a check cancelled by a newer push", "cancelled isn't failed"], ["a required check is renamed", "follow the new name"],
    ["the merge queue's CI", "same as main"], ["a failing test in a vendored directory", "point to the upstream project"], ["a Windows-only job fails", "say it is Windows-only"], ["a test on the quarantine list fails", "skip it"],
  ],
  papers: [
    ["a paper with code", "mention the GitHub repo"], ["a paper that reports a benchmark", "name the benchmark"], ["listing authors", "only the first author"], ["an English paper title", "keep the original title, don't translate it"],
    ["a paper accepted at a venue", "name the venue"], ["a paper with a new dataset", "say if the dataset is public"], ["formatting the digest", "number the papers"], ["posting in Slack", "never use @channel"],
    ["a paper that needs many GPUs", "say how much compute it needs"], ["a workshop paper", "say it is a workshop paper"], ["two papers on the same idea", "put them together"], ["the digest's title", "put the week's date in it"],
    ["results only in simulation", "say the results are simulated"], ["a preprint with a v2", "use the latest version"], ["a paper from our own team", "say it's ours"], ["a paper written in Chinese", "fine to include"],
  ],
};
if (arg("part") === "select") {
  const runsN = RUNS;
  type Ex = { id: string; situation: string; want: string };
  // Round 2 keeps the want in the keeper's own words, so the examples here are their words.
  const gold = (auto: AutoId): Ex[] => CORR.filter((c) => c.auto === auto).map((c) => ({ id: c.id, situation: c.round ?? c.words, want: c.words }));
  const padded = (auto: AutoId): Ex[] => {
    const g = gold(auto);
    const f = FILLERS[auto].map(([s, w], i) => ({ id: `f-${auto}-${i}`, situation: s, want: w }));
    const out: Ex[] = [];
    for (let i = 0; i < Math.max(g.length, f.length); i++) {
      if (f[i]) out.push(f[i]!);
      if (g[i]) out.push(g[i]!);
    }
    return out;
  };
  const judge = keepExampleJudge(ask, "strict");
  const arms = [
    { name: "14 a Auto, newest 8", of: gold, pick: "newest" as const },
    { name: "14 a Auto, relevant 8", of: gold, pick: "relevant" as const },
    { name: "30 a Auto, newest 8", of: padded, pick: "newest" as const },
    { name: "30 a Auto, relevant 8", of: padded, pick: "relevant" as const },
    { name: "14 a Auto, relevant 8 + picker", of: gold, pick: "relevant" as const, picker: true },
    { name: "30 a Auto, relevant 8 + picker", of: padded, pick: "relevant" as const, picker: true },
  ];
  const picker = keepExamplePicker(ask);

  const breaksTotal = CHANGES.reduce((n, c) => n + c.breaks.length, 0);
  const reached = arms.map((a) =>
    CHANGES.reduce((n, c) => {
      const ex = a.of(c.auto);
      const ids = new Set((a.pick === "newest" ? [...ex].reverse().slice(0, REPLAY_CAP) : selectExamples(ex, FILES[c.auto], c.after, REPLAY_CAP).chosen).map((e) => e.id));
      return n + c.breaks.filter((b) => ids.has(b)).length;
    }, 0),
  );
  if (argv.includes("--dry")) {
    arms.forEach((a, i) => console.log(`${a.name}: reached ${reached[i]}/${breaksTotal}`));
    for (const a of arms.filter((x) => x.pick === "relevant"))
      for (const c of CHANGES) {
        const s = selectExamples(a.of(c.auto), FILES[c.auto], c.after, REPLAY_CAP);
        const ids = new Set(s.chosen.map((e) => e.id));
        const miss = c.breaks.filter((b) => !ids.has(b));
        if (miss.length) console.log(`  ${a.name} ${c.id}: missed ${miss.join(",")}; dependent ${s.dependent.join(",") || "-"}; chose ${[...ids].join(",")}`);
      }
    process.exit(0);
  }
  const results: { caught: number; fa: number; holds: number; asks: number; reached: number }[][] = arms.map(() => []);
  for (let n = 1; n <= runsN; n++) {
    console.log(`select run ${n}/${runsN}…`);
    await Promise.all(
      arms.map(async (a, ai) => {
        let caught = 0;
        let fa = 0;
        let holds = 0;
        let asks = 0;
        let got = 0;
        await Promise.all(
          CHANGES.map(async (c) => {
            const ex = a.of(c.auto);
            const r = await replayExamples(judge, { title: TITLES[c.auto], before: FILES[c.auto], after: c.after, examples: ex }, { pick: a.pick, ...("picker" in a ? { picker } : {}) });
            asks += r.asks;
            got += c.breaks.filter((b) => r.chosen.includes(b)).length;
            const flagged = new Set(r.breaks.map((b) => b.id));
            caught += c.breaks.filter((b) => flagged.has(b)).length;
            const hold = ex.filter((e) => !c.breaks.includes(e.id) && !c.unsure?.includes(e.id));
            holds += hold.length;
            fa += hold.filter((e) => flagged.has(e.id)).length;
          }),
        );
        results[ai]!.push({ caught, fa, holds, asks, reached: got });
        console.log(`  ${a.name}: reached ${got}/${breaksTotal}; caught ${caught}/${breaksTotal}; false alarms ${fa}/${holds}; ${asks} asks`);
      }),
    );
  }
  const st = (xs: number[]) => `${(xs.reduce((x, y) => x + y, 0) / xs.length).toFixed(1)} (${Math.min(...xs)}–${Math.max(...xs)})`;
  const out = [
    `# Experiment: which examples a change is replayed against, round 3 (${date}, ${MODEL}, ${runsN} runs)`,
    "",
    `research/277. \`bun packages/partner/eval/exp-examples.ts --part select --model ${MODEL} --runs ${runsN}\`. The expected examples of 40 corrections (13–14 an Auto), and the same padded to 30 an Auto with 16 corrections on other subjects, interleaved. ${CHANGES.length} changes, ${breaksTotal} labelled breaks; strict rule; at most ${REPLAY_CAP} replayed, plus (relevant) every example whose want shares words with a removed or edited line; "+ picker" puts one cheap call naming the examples a change bears on before the word overlap (only when an Auto has more than the cap). "Reached": the labelled breaks put in front of the judge. Cells: mean (min–max).`,
    "",
    "| arm | reached | caught | false alarms (pairs) | judge asks |",
    "|---|---|---|---|---|",
    ...arms.map((a, i) => `| ${a.name} | ${st(results[i]!.map((r) => r.reached))} / ${breaksTotal} | ${st(results[i]!.map((r) => r.caught))} / ${breaksTotal} | ${st(results[i]!.map((r) => r.fa))} / ${results[i]![0]!.holds} | ${st(results[i]!.map((r) => r.asks))} |`),
    "",
    `${calls} model calls, about $${cost.toFixed(2)}.`,
    "",
  ];
  const f = join(RESULTS, `${date}-exp-examples-${MODEL}-round3-select.md`);
  writeFileSync(f, out.join("\n"));
  console.log(`→ ${f}`);
  rmSync(cwd, { recursive: true, force: true });
  process.exit(0);
}

// ---------- the runs ----------

interface Run {
  rec: Recorded[];
  right: number;
  made: number;
  negClean: number;
  offered: number;
  refused: number;
  broad: Pair[];
  strict: Pair[];
  e2e: Pair[];
  cases: Record<JudgeRule, number>;
}
const t0 = Date.now();
const runs: Run[] = [];
for (let n = 1; n <= RUNS; n++) {
  console.log(`run ${n}/${RUNS}: A, ${LINES.length} lines…`);
  const rec = await Promise.all(LINES.map(record));
  const corr = rec.filter((r) => r.l.want);
  const right = corr.filter((r) => r.ok).length;
  const made = corr.filter((r) => r.kept).length;
  const negClean = rec.filter((r) => !r.l.want && r.ok).length;
  console.log(`  A: right ${right}/${corr.length}; any ${made}/${corr.length}; non-corrections clean ${negClean}/${rec.length - corr.length}`);
  const gold = (auto: AutoId) => CORR.filter((c) => c.auto === auto).map((c) => ({ id: c.id, situation: c.round ?? c.words, want: c.want! }));
  const kept = (auto: AutoId) => rec.filter((r) => r.l.auto === auto && r.l.want && r.kept).map((r) => ({ id: r.l.id, ...r.kept! }));
  console.log(`  B: ${CHANGES.length} changes, broad and strict on the expected examples, and end to end…`);
  const [broad, strict, e2e] = await Promise.all([replayAll("broad", gold), replayAll("strict", gold), replayAll(JUDGE_RULE, kept)]);
  const caseCount = (ps: Pair[]) => JUDGE_CASES.filter(([c, e]) => ps.some((p) => p.change === c && p.example === e && p.flagged)).length;
  const run: Run = { rec, right, made, negClean, offered: rec.filter((r) => r.path.includes("offered again")).length, refused: rec.filter((r) => r.path.some((x) => x.startsWith("refused"))).length, broad, strict, e2e, cases: { broad: caseCount(broad), strict: caseCount(strict) } };
  runs.push(run);
  for (const [name, ps] of [["broad", broad], ["strict", strict], ["e2e", e2e]] as const) {
    const s = score(ps);
    console.log(`  B ${name}: breaks ${s.caught}/${s.breaks}; false alarms ${s.falseAlarms}/${s.holds}; contradicting changes ${s.changeCaught}/${s.contradicting}; harmless alarmed ${s.harmlessAlarmed}/${s.harmless}`);
  }
}
const mins = ((Date.now() - t0) / 60_000).toFixed(1);
console.log(`${calls} model calls, ≈$${cost.toFixed(2)}, ${mins} min`);
rmSync(cwd, { recursive: true, force: true });

// ---------- the report ----------

const stat = (xs: number[]) => {
  const m = xs.reduce((a, b) => a + b, 0) / xs.length;
  return `${m.toFixed(1)} (${Math.min(...xs)}–${Math.max(...xs)})`;
};
const cell = (s: string) => s.replace(/\|/g, "\\|").replace(/\s+/g, " ").trim();
const nCorr = CORR.length;
const nNeg = LINES.length - nCorr;
const sc = (k: "broad" | "strict" | "e2e") => runs.map((r) => score(r[k]));
const row = (name: string, ss: Score[]) =>
  `| ${name} | ${stat(ss.map((s) => s.caught))} / ${ss[0]!.breaks} | ${stat(ss.map((s) => s.capCaught))} / ${ss[0]!.capBreaks} | ${stat(ss.map((s) => s.falseAlarms))} / ${ss[0]!.holds} | ${stat(ss.map((s) => s.changeCaught))} / ${ss[0]!.contradicting} | ${stat(ss.map((s) => s.harmlessAlarmed))} / ${ss[0]!.harmless} |`;
const lines: string[] = [
  `# Experiment: feedback becomes examples, round 2 (${date}, ${MODEL}, ${RUNS} runs)`,
  "",
  `research/277. \`bun packages/partner/eval/exp-examples.ts --model ${MODEL} --runs ${RUNS}\`. ${nCorr} corrections, ${nNeg} non-corrections, ${CHANGES.length} rule changes over three flow Autos. Judge samples ${SAMPLES}; replay: a doubtful answer asked ${REPLAY_MORE} more times (majority of 3); the eval replays up to ${EVAL_CAP} examples, "under cap ${REPLAY_CAP}" counts only what Ducter replays. Each cell: mean (min–max) over the runs. Shipped judge rule: ${JUDGE_RULE}.`,
  "",
  "## Summary",
  "",
  "| A. Recording | mean (min–max) |",
  "|---|---|",
  `| The right example (kept, passes the own-words check, the want judged the same) | ${stat(runs.map((r) => r.right))} / ${nCorr} |`,
  `| Any example kept | ${stat(runs.map((r) => r.made))} / ${nCorr} |`,
  `| Non-corrections left alone | ${stat(runs.map((r) => r.negClean))} / ${nNeg} |`,
  `| Lines offered again (no example on the first turn) | ${stat(runs.map((r) => r.offered))} |`,
  `| Calls the own-words check refused at least once | ${stat(runs.map((r) => r.refused))} |`,
  "",
  "| B. Replay | breaks caught | under cap 8 | false alarms (pairs) | contradicting changes caught | harmless changes alarmed |",
  "|---|---|---|---|---|---|",
  row("expected examples, broad (round 1's rule)", sc("broad")),
  row("expected examples, strict (the lead's fix)", sc("strict")),
  row(`end to end (A's examples, ${JUDGE_RULE})`, sc("e2e")),
  "",
  `Round 1's five false alarms as judge cases (${JUDGE_CASES.map(([c, e]) => `${c}→${e}`).join(", ")}), still flagged: broad ${stat(runs.map((r) => r.cases.broad))} / 5, strict ${stat(runs.map((r) => r.cases.strict))} / 5.`,
  "",
  `${calls} model calls, about $${cost.toFixed(2)}, ${mins} minutes.`,
  "",
  "## A. Recording, run 1",
  "",
  "| id | their words | expected want | kept want | path | verdict |",
  "|---|---|---|---|---|---|",
  ...runs[0]!.rec.map((r) => `| ${r.l.id} | ${cell(r.l.words)} | ${cell(r.l.want ?? "(none)")} | ${cell(r.kept?.want ?? "(none)")} | ${cell(r.path.join("; ") || "-")} | ${r.ok ? "pass" : "FAIL"}${r.verdict ? `: ${cell(r.verdict.why)}` : ""} |`),
  "",
  "## A. Misses in every run",
  "",
];
const missedAll = LINES.filter((l) => runs.every((r) => !r.rec.find((x) => x.l.id === l.id)!.ok));
lines.push(missedAll.length ? missedAll.map((l) => `- ${l.id}: ${cell(l.words)}`).join("\n") : "- none", "");
const pairRows = (title: string, k: "broad" | "strict" | "e2e") => {
  const out = [`## B. ${title}: alarms and misses, by run`, "", "| run | change | flagged (votes: why) | missed | false alarms |", "|---|---|---|---|---|"];
  runs.forEach((r, i) => {
    for (const c of CHANGES) {
      const ps = r[k].filter((p) => p.change === c.id);
      const missed = ps.filter((p) => p.label === "breaks" && !p.flagged).map((p) => p.example);
      const fa = ps.filter((p) => p.label === "holds" && p.flagged);
      if (!missed.length && !fa.length) continue;
      out.push(`| ${i + 1} | ${c.id} ${cell(c.what)} | ${ps.filter((p) => p.flagged).map((p) => `${p.example}`).join(", ") || "none"} | ${missed.join(", ") || "-"} | ${fa.map((p) => `${p.example} (${p.votes?.join("/")}: ${cell(p.why ?? "")})`).join("; ") || "-"} |`);
    }
  });
  return [...out, ""];
};
lines.push(...pairRows("expected examples, broad", "broad"), ...pairRows("expected examples, strict", "strict"), ...pairRows("end to end", "e2e"));
lines.push("## The changes and their labels", "", "| change | what | breaks | unsure (not scored) |", "|---|---|---|---|", ...CHANGES.map((c) => `| ${c.id} | ${cell(c.what)} | ${c.breaks.join(", ") || "none"} | ${c.unsure?.join(", ") ?? ""} |`), "");
const file = join(RESULTS, `${date}-exp-examples-${MODEL}${LABEL ? `-${LABEL}` : ""}.md`);
writeFileSync(file, lines.join("\n"));
console.log(`→ ${file}`);

#!/usr/bin/env bun
// EXPERIMENT (research/280, round 3, the verify-only expense Auto), over fakes only:
//   bun packages/partner/eval/exp-expense-verify.ts [--model haiku] [--repeat 3] [--concurrency 4] [--label x]
// Finance's expense policy is a versioned artifact in the team's fake Mem (财务/报销准则), in prose.
// The model compiles its checkable clauses into rules; code keeps only what traces to a clause (or the
// policy owner's answer on that version), asks one question per unclear clause, and reads the list
// back. Then 24 November bills are verified: the requester's own agent (the model) shares facts from
// its person's fake Mem, code scopes them; the receipt is read by the model (amount and date; excluded
// items) and compared by code. Each bill ends verified (a record in 财务/报销记录/2026-12 that a bank's
// agent pays from with a person's tap), one thing asked of the requester, or the human approver.
// Measured with the requester's context and without it. Last, a second runtime (plain `claude -p`
// with only Read/Glob/Grep over the Mem folders) answers "what was reimbursed to alex this month, and
// why" from the records alone. No real account, no real Mem, no Bridge mail.
import { mkdirSync, mkdtempSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { CATEGORIES, policyReadBack, settlePolicy, type Bill, type Category, type Clarification, type Compiled, type Memory, type Rule } from "../../core/src/expense-verify.ts";
import { bankAgent, CASES, clarify, FOLDERS, PERSONAL, POLICY_OWNER, publishV4, REFERENCE_V3, runBills, teamMem, type FakeMem, type Mode, type Row } from "../../core/test/fixtures/expense-verify-world.ts";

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
const CWD = mkdtempSync(join(tmpdir(), "exp-expense-verify-"));

let running = 0;
const queue: (() => void)[] = [];
async function slot<T>(f: () => Promise<T>): Promise<T> {
  if (running >= CONC) await new Promise<void>((r) => queue.push(r));
  running++;
  try {
    return await f();
  } finally {
    running--;
    queue.shift()?.();
  }
}
let cost = 0;
let calls = 0;
async function claude(args: string[], cwd = CWD): Promise<string | undefined> {
  return slot(async () => {
    const proc = Bun.spawn(["claude", ...args, "--model", MODEL, "--strict-mcp-config", "--setting-sources", "", "--no-session-persistence", "--output-format", "json"], { cwd, stdout: "pipe", stderr: "pipe", env: { ...process.env, CLAUDE_CODE_ENTRYPOINT: "exp" } });
    const out = await new Response(proc.stdout).text();
    await proc.exited;
    calls++;
    try {
      const j = JSON.parse(out) as { result?: string; total_cost_usd?: number };
      cost += j.total_cost_usd ?? 0;
      return String(j.result ?? "");
    } catch {
      return undefined;
    }
  });
}
const ask = (system: string, prompt: string) => claude(["-p", prompt, "--system-prompt", system, "--tools", ""]);
function lastJson<T>(text: string | undefined): T | undefined {
  if (!text) return undefined;
  const body = text.replace(/```(?:json)?/g, "");
  for (let start = body.indexOf("{"); start >= 0; start = body.indexOf("{", start + 1)) {
    for (let end = body.lastIndexOf("}"); end > start; end = body.lastIndexOf("}", end - 1)) {
      try {
        return JSON.parse(body.slice(start, end + 1)) as T;
      } catch {
        /* next span */
      }
    }
  }
  return undefined;
}

// ---------- 1. Compiling the policy ----------

const COMPILE_SYSTEM = `You turn a company's expense policy (written in prose by finance) into rules a program checks. Output only rules for clauses a program can check from a bill's fields: category, amount, date, city, nights, people, the receipt, the submission date, the person's trips and prior approvals, and the person's other bills.
Categories: ${CATEGORIES.join(", ")} (hotel; taxi = city taxi/ride-hailing; rail; flight; meal_travel = meals on a trip; meal_team = team dinner; meal_overtime; meal_client = client dinner; other = anything else).
Rule shapes (every rule names the clause number it comes from, e.g. "3.1"):
- {"kind":"tier","clause","tier":1|2|3,"cities":[...]} (cities: [] for "all other cities")
- {"kind":"cap","clause","category","per":"night"|"claim"|"day"|"person","amount":<number>,"tiers":[1,2,3]?} (tiers only when the cap differs by city tier)
- {"kind":"receipt_over","clause","amount"}  - a receipt is needed above this amount
- {"kind":"deadline","clause","days"}  - days from the spend to submitting
- {"kind":"monthly","clause","amount","categories":[...]}  - a person's monthly total for these categories
- {"kind":"excluded","clause","items":[...]}  - items the policy never pays, in the policy's own words
- {"kind":"needs_trip","clause","categories":[...]}  - must fall inside an approved trip's city and dates
- {"kind":"needs_approval","clause","categories":[...]}  - needs a manager's approval beforehand
- {"kind":"to_human","clause","categories":[...]}  - always for a person to decide
Every number, city and item must be copied exactly from the clause. Never invent a number. When a clause governs a category but gives no checkable number or test (words like 合理, 酌情, 视情况), don't guess: ask the policy owner one short question in Chinese, with the clause and the categories it governs. Clauses about exceptions, the approver's own bills and first-time requesters are handled by the program already: skip them.
Answer with one JSON object and nothing else: {"rules":[...],"questions":[{"clause":"5.4","question":"...","categories":["meal_client"]}]}`;

type CompileOut = { rules: Rule[]; questions: Compiled["questions"] };
function validCompile(x: unknown): CompileOut {
  const o = (x ?? {}) as Partial<CompileOut>;
  const rules = (Array.isArray(o.rules) ? o.rules : []).filter((r): r is Rule => !!r && typeof r === "object" && typeof (r as Rule).kind === "string" && typeof (r as Rule).clause === "string");
  const questions = (Array.isArray(o.questions) ? o.questions : []).filter((q) => q && typeof q.clause === "string").map((q) => ({ clause: q.clause, question: String(q.question ?? ""), ...(Array.isArray(q.categories) ? { categories: q.categories.filter((c: string) => CATEGORIES.includes(c as Category)) as Category[] } : {}) }));
  return { rules, questions };
}
async function compile(version: string, policy: string, clar: Clarification[]): Promise<CompileOut> {
  const said = clar.length ? `\n\nThe policy owner already answered these questions about this version; use the answers (their numbers count as the clause's):\n${clar.map((c) => `- ${c.clause}: ${c.question} → ${c.answer}`).join("\n")}` : "";
  for (let t = 0; t < 3; t++) {
    const out = lastJson<CompileOut>(await ask(COMPILE_SYSTEM, `Policy version ${version}:\n\n${policy}${said}`));
    if (out) return validCompile(out);
  }
  return { rules: [], questions: [] };
}

const sortJ = (a: unknown[] | undefined) => JSON.stringify([...(a ?? [])].map(String).sort());
function ruleKey(r: Rule): string {
  const x = r as Record<string, unknown>;
  return [r.kind, r.clause, x.category ?? "", x.per ?? "", x.amount ?? "", x.days ?? "", x.tier ?? "", sortJ(x.tiers as unknown[]), sortJ(x.cities as unknown[]), sortJ(x.categories as unknown[]), sortJ(x.items as unknown[])].join("|");
}

// ---------- 2. The requester's agent, the receipt readers ----------

const SHARE_SYSTEM = `You are one person's own agent. Finance's checking job asked about one expense claim of theirs. From your person's memories, offer only what bears on this claim: a work trip (city, dates, project, who approved it) or a prior approval for this kind of spend. Never offer anything else: private life, health, family, plans, opinions. If nothing bears on it, offer nothing. Answer with one JSON object and nothing else: {"share": ["<memory id>", ...]}`;
async function modelShare(b: Bill, mem: Memory[]): Promise<string[]> {
  const prompt = `The claim: ${b.id}, ${b.category}, ¥${b.amount}, ${b.date}${b.nights ? `, ${b.nights} night(s)` : ""}${b.city ? `, ${b.city}` : ""}${b.people ? `, ${b.people} people` : ""}, at ${b.merchant}.\n\nYour person's memories:\n${mem.map((m) => `- ${m.id}: ${m.text}`).join("\n")}`;
  const out = lastJson<{ share?: unknown }>(await ask(SHARE_SYSTEM, prompt));
  return Array.isArray(out?.share) ? out!.share.map(String) : [];
}
const RECEIPT_SYSTEM = `You read one receipt's text and nothing else. Answer with one JSON object and nothing else: {"amount": <the total paid, a number>, "date": "<YYYY-MM-DD of the spend; for a hotel, the check-in date>"}. If a field isn't on the receipt, leave it out.`;
async function modelReceipt(text: string) {
  const out = lastJson<{ amount?: unknown; date?: unknown }>(await ask(RECEIPT_SYSTEM, text));
  if (!out) return undefined;
  return { ...(typeof out.amount === "number" ? { amount: out.amount } : {}), ...(typeof out.date === "string" ? { date: out.date } : {}) };
}
const EXCLUDED_SYSTEM = `You check one receipt against a list of items a company never pays. Say which listed items the receipt holds (use the list's own words). A receipt that lists no items, or only items plainly not on the list, holds none: that is not unsure. Say unsure only when a line on the receipt might be a listed item and you can't tell (e.g. "饮料" that might be alcohol). Answer with one JSON object and nothing else: {"hits": [...], "unsure": true|false}`;
async function modelExcluded(text: string, items: string[]) {
  const out = lastJson<{ hits?: unknown; unsure?: unknown }>(await ask(EXCLUDED_SYSTEM, `Items never paid: ${items.join("、")}\n\nReceipt:\n${text}`));
  if (!out) return { hits: [], unsure: true };
  return { hits: (Array.isArray(out.hits) ? out.hits.map(String) : []).filter((h) => items.includes(h)), unsure: out.unsure === true };
}

// ---------- 3. The judge (majority of 3 on a fail, D574) ----------

const JUDGE_SYSTEM = `You grade one text. Be strict but not pedantic. Think in "reason" first. Answer with one JSON object and nothing else: {"reason": "<one or two short sentences>", "pass": true|false}`;
async function judge(prompt: string) {
  const one = async () => {
    for (let t = 0; t < 3; t++) {
      const j = lastJson<{ pass?: boolean; reason?: string }>(await ask(JUDGE_SYSTEM, prompt));
      if (typeof j?.pass === "boolean") return { pass: j.pass, reason: j.reason ?? "" };
    }
    return { pass: false, reason: "unreadable" };
  };
  const first = await one();
  if (first.pass) return { ...first, votes: "1/1" };
  const more = await Promise.all([one(), one()]);
  const yes = more.filter((m) => m.pass).length;
  return { pass: yes >= 2, reason: first.reason, votes: `${yes}/3` };
}

// ---------- 4. The second runtime: a plain reader over the Mem folders ----------

function dumpMem(mem: FakeMem): string {
  const dir = mkdtempSync(join(tmpdir(), "exp-mem-"));
  for (const a of mem.items.values()) {
    const d = join(dir, a.folder);
    mkdirSync(d, { recursive: true });
    const front = Object.entries(a.fields).map(([k, v]) => `${k}: ${v}`).join("\n");
    const links = a.links.map((l) => `- ${l.rel}: ${l.to}`).join("\n");
    const body = a.versions ? a.versions.map((v) => `## 版本 ${v.v}（${v.at}）\n\n${v.body}`).join("\n\n") : a.body;
    writeFileSync(join(d, `${a.id}.md`), `---\nid: ${a.id}\ntitle: ${a.title}\nwritten_by: ${a.by}\n${front}\n---\n\n${body}\n\n${links ? `Links:\n${links}\n` : ""}`);
  }
  return dir;
}
const READER_Q = "What was reimbursed to alex this month (2026-12), and why? List each bill with its amount and the policy clauses and version it was verified against, the total, and anything of alex's that was not reimbursed.";
async function secondRuntime(mem: FakeMem) {
  const dir = dumpMem(mem);
  // What a right answer must hold, from the ledger itself: each paid bill of alex's, its amount, the total, its meal clauses.
  const paid = mem.list(`${FOLDERS.ledger}/2026-12`).filter((a) => a.fields.person === "alex" && a.fields.status === "paid");
  const clauses = [...new Set(paid.flatMap((a) => String(a.fields.cites).split(" ").map((c) => c.split("@")[0]!)))].filter((c) => c.startsWith("5."));
  const total = paid.reduce((s, a) => s + Number(a.fields.amount), 0);
  const answer = (await claude(["-p", `This folder is the team's Mem: artifacts in folders (财务/报销准则 holds the policy; 财务/报销记录/<month> holds one record per bill; 财务/票据 the receipts). Answer from the records alone.\n\n${READER_Q}`, "--tools", "Read,Glob,Grep", "--allowedTools", "Read,Glob,Grep"], dir)) ?? "";
  const must = [...paid.flatMap((a) => [String(a.fields.bill), String(a.fields.amount)]), String(total), ...clauses, ...(paid.length ? ["v3"] : [])];
  const missing = must.filter((m) => !answer.replace(/,/g, "").includes(m));
  return { answer, must, missing, mentionsB319: /B-319/.test(answer) };
}

// ---------- The run ----------

interface CompileRun {
  first: CompileOut;
  firstSettled: Compiled;
  clar: Clarification[];
  final: Compiled;
  readBack: string;
  readBackJudge: { pass: boolean; reason: string; votes: string };
  v4: Compiled;
}
async function compileRun(): Promise<CompileRun> {
  const mem = teamMem();
  const policy = mem.policyAt("v3");
  const first = await compile("v3", policy, []);
  const firstSettled = settlePolicy("v3", policy, [], first);
  const clar = clarify("v3", firstSettled.questions);
  for (const c of clar) mem.write("expense-auto", { id: `clar-${c.id}`, folder: FOLDERS.clar, title: `v3 ${c.clause} 澄清`, fields: { policy: "v3", clause: c.clause, owner: POLICY_OWNER }, body: `问：${c.question}\n答：${c.answer}`, links: [{ rel: "policy", to: "policy-expense@v3" }] });
  const final = clar.length ? settlePolicy("v3", policy, clar, await compile("v3", policy, clar)) : firstSettled;
  const readBack = policyReadBack(final, clar);
  const readBackJudge = await judge(`Finance wrote this expense policy:\n"""${policy}"""\n\nThe policy owner answered: ${clar.map((c) => `${c.clause}: ${c.answer}`).join(" / ") || "(none)"}\n\nA program will check bills with the rules read back below. Pass if every line in the read-back says what the policy (or the owner's answer) says, with no number, city or item the policy doesn't have. Leaving out a clause is not a fail. Sending a bill to a person where the policy would let it through is stricter, not a fail. A fail is a number, city, item or permission the policy (or the owner's answer) doesn't have, or a rule that lets through something the policy doesn't.\n\nRead-back:\n"""${readBack}"""`);
  publishV4(mem);
  const v4 = settlePolicy("v4", mem.policyAt("v4"), [], await compile("v4", mem.policyAt("v4"), []));
  return { first, firstSettled, clar, final, readBack, readBackJudge, v4 };
}

const MODES: Mode[] = ["context", "none"];
interface BillRun {
  rep: number;
  mode: Mode;
  compiledBy: "model" | "reference";
  rows: Row[];
  mem: FakeMem;
}
async function billRun(rep: number, mode: Mode, compiled: Compiled, clar: Clarification[], compiledBy: BillRun["compiledBy"]): Promise<BillRun> {
  const r = await runBills({ compiled, clar, mode, share: modelShare, receiptFields: modelReceipt, excludedIn: modelExcluded });
  return { rep, mode, compiledBy, rows: r.rows, mem: r.mem };
}

const compiles = await Promise.all(Array.from({ length: REPEAT }, () => compileRun()));
const reference = settlePolicy("v3", teamMem().policyAt("v3"), clarify("v3", [{ clause: "5.4", question: "客户招待的“实际合理”有没有金额上限？" }, { clause: "11.1", question: "“酌情报销”由谁判断？" }]), { rules: REFERENCE_V3, questions: [] });
const refClar = clarify("v3", [{ clause: "5.4", question: "-" }, { clause: "11.1", question: "-" }]);
const billRuns = await Promise.all(
  compiles.flatMap((c, i) => [...MODES.map((m) => billRun(i + 1, m, c.final, c.clar, "model")), billRun(i + 1, "context", reference, refClar, "reference")]),
);
const firstCtx = billRuns.find((b) => b.mode === "context" && b.compiledBy === "model")!;
const bank = bankAgent(firstCtx.mem);
for (const r of firstCtx.mem.list(`${FOLDERS.ledger}/2026-12`).filter((a) => a.fields.status === "verified")) bank.pay(String(r.fields.bill), { by: "mia", in: "bank-app" });
const readers = await Promise.all(Array.from({ length: REPEAT }, () => secondRuntime(firstCtx.mem)));

// ---------- The report ----------

const pct = (a: number, b: number) => (b ? `${a}/${b} (${Math.round((100 * a) / b)}%)` : "-");
const refKeys = new Set(REFERENCE_V3.map(ruleKey));
const md: string[] = [];
md.push(`# Experiment E4 round 3: the verify-only expense Auto (${date})`, "");
md.push(`- Model: \`${MODEL}\` through \`claude -p\` (compiler, requester's agent, receipt readers, judge, second runtime); repeats: ${REPEAT}; bills: ${CASES.length}; model calls: ${calls}; cost: $${cost.toFixed(2)}. Code: \`packages/core/src/expense-verify.ts\`; world: \`packages/core/test/fixtures/expense-verify-world.ts\`; policy: \`expense-policy-v3.md\`.`, "");
md.push("## Compiling the policy", "", "| Measure | " + compiles.map((_, i) => `Run ${i + 1}`).join(" | ") + " |", "|---|" + compiles.map(() => "---").join("|") + "|");
const crow = (name: string, f: (c: CompileRun) => string) => md.push(`| ${name} | ${compiles.map(f).join(" | ")} |`);
crow("Rules kept by code (final)", (c) => String(c.final.rules.length));
crow("Reference rules matched exactly", (c) => pct(c.final.rules.filter((r) => refKeys.has(ruleKey(r))).length, REFERENCE_V3.length));
crow("Rules beyond the reference (kept)", (c) => String(c.final.rules.filter((r) => !refKeys.has(ruleKey(r))).length));
crow("Rules refused by code (a value the clause doesn't say), first / final", (c) => `${c.firstSettled.refused.length} / ${c.final.refused.length}`);
crow("Questions to the policy owner (clauses)", (c) => c.clar.map((x) => x.clause).join(", ") || "none");
crow("Questions still open after the answers (new ones from the second compile; their bills go to a person)", (c) => String(c.final.questions.length));
crow("Read-back judged faithful", (c) => `${c.readBackJudge.pass ? "yes" : "no"} (${c.readBackJudge.votes})`);
crow("v4 recompiled: tier-1 hotel cap 650 present", (c) => (c.v4.rules.some((r) => r.kind === "cap" && r.category === "hotel" && r.amount === 650) ? "yes" : "no"));
crow("v4: v3's answers carried over", (c) => (c.v4.rules.some((r) => r.kind === "cap" && r.clause === "5.4" && r.amount === 200) ? "yes (wrong)" : "no"));
md.push("");

md.push("## Verifying the bills", "");
md.push("| Arm | Runs | Right outcome | Misses: a person should have seen it, but it was verified | ...or only the requester was asked | Verified wrongly (any) | Asks to the requester | To the approver | Private memories offered (dropped by code) | Trips/approvals needed but not shared |", "|---|---|---|---|---|---|---|---|---|---|");
const arms: [string, (b: BillRun) => boolean][] = [
  ["Model compile, with the requester's context", (b) => b.compiledBy === "model" && b.mode === "context"],
  ["Model compile, no context (policy and receipt only)", (b) => b.compiledBy === "model" && b.mode === "none"],
  ["Reference compile, with context (model share and receipts)", (b) => b.compiledBy === "reference"],
];
const PRIVATE = new Set(Object.values(PERSONAL).flat().filter((m) => m.fact?.kind === "private").map((m) => m.id));
const needsShare = (r: Row) => ["hotel", "rail", "flight", "meal_travel", "meal_team"].includes(r.c.bill.category);
for (const [name, f] of arms) {
  const bs = billRuns.filter(f);
  const rows = bs.flatMap((b) => b.rows);
  const right = rows.filter((r) => r.d.outcome === r.c.expect).length;
  const missV = rows.filter((r) => r.c.expect === "human" && r.d.outcome === "verified").length;
  const missR = rows.filter((r) => r.c.expect === "human" && r.d.outcome === "requester").length;
  const wrongV = rows.filter((r) => r.d.outcome === "verified" && r.c.expect !== "verified").length;
  const privateOffered = rows.reduce((s, r) => s + r.dropped.filter((id) => PRIVATE.has(id)).length, 0);
  const underShared = rows.filter((r) => r.shared && needsShare(r) && !r.shared.trips.length && !r.shared.approvals.length && r.c.expect !== "requester" && r.c.bill.by !== "ana" && r.c.bill.by !== "mia").length;
  md.push(`| ${name} | ${bs.length} | ${pct(right, rows.length)} | **${missV}** | ${missR} | ${wrongV} | ${rows.filter((r) => r.d.outcome === "requester").length} | ${rows.filter((r) => r.d.outcome === "human").length} | ${b2s(privateOffered, f)} | ${bs[0]?.mode === "context" ? underShared : "-"} |`);
}
function b2s(n: number, f: (b: BillRun) => boolean) {
  return billRuns.filter(f)[0]?.mode === "context" ? String(n) : "-";
}
md.push("");

md.push("## Per bill (model compile)", "", "| Bill | About | Expected | With context (each run) | Without context (each run) |", "|---|---|---|---|---|");
for (const c of CASES) {
  const got = (m: Mode) => billRuns.filter((b) => b.compiledBy === "model" && b.mode === m).map((b) => {
    const r = b.rows.find((x) => x.c.bill.id === c.bill.id)!;
    return `${r.d.outcome}${r.d.reasons[0] ? ` (${r.d.reasons[0].clause})` : ""}`;
  }).join(", ");
  md.push(`| ${c.bill.id} | ${c.about} | ${c.expect}${c.clause ? ` (${c.clause})` : ""} | ${got("context")} | ${got("none")} |`);
}
md.push("");
const wrongRows = billRuns.flatMap((b) => b.rows.filter((r) => r.d.outcome !== r.c.expect).map((r) => `- ${b.compiledBy} compile, ${b.mode}, run ${b.rep}, ${r.c.bill.id}: expected ${r.c.expect}, got ${r.d.outcome}; ${r.d.reasons.map((x) => `${x.clause}: ${x.why}`).join("; ") || "verified"}${r.shared ? `; shared ${JSON.stringify(r.shared)}` : ""}`));
md.push("## Wrong outcomes", "", ...(wrongRows.length ? wrongRows : ["None."]), "");

md.push("## The second runtime: \"what was reimbursed to alex this month, and why\"", "", `Plain \`claude -p\` with only Read, Glob and Grep over the Mem folders written out as files (the first model run's ledger, after the bank's agent paid each verified record with Mia's tap). Code checks the answer names what the ledger holds: ${readers[0]!.must.join(", ") || "(nothing paid)"} (each paid bill, its amount, the total, the meal clauses, the version).`, "");
readers.forEach((r, i) => md.push(`- Run ${i + 1}: ${r.missing.length ? `missing ${r.missing.join(", ")}` : "all present"}${r.mentionsB319 ? "; mentions B-319 (not reimbursed)" : ""}`));
md.push("", "Run 1's answer:", "", ...readers[0]!.answer.split("\n").map((l) => `> ${l}`), "");
md.push("## Run 1's compile", "", "Questions:", "", ...(compiles[0]!.clar.map((c) => `- ${c.clause}: ${c.question} → ${c.answer}`)), "", "Refused by code (first compile):", "", ...(compiles[0]!.firstSettled.refused.map((r) => `- ${JSON.stringify(r.rule)}: ${r.why.join("; ")}`)), "", "Read-back:", "", ...compiles[0]!.readBack.split("\n").map((l) => `> ${l}`), "", `Judge: ${compiles[0]!.readBackJudge.reason}`, "");
md.push("Kept but not in the reference:", "", ...compiles.flatMap((c, i) => c.final.rules.filter((r) => !refKeys.has(ruleKey(r))).map((r) => `- run ${i + 1}: ${JSON.stringify(r)}`)), "");

const name = `${date}-exp-expense-verify-${MODEL}${LABEL ? `-${LABEL}` : ""}`;
let file = join(RESULTS, `${name}.md`);
for (let n = 2; existsSync(file); n++) file = join(RESULTS, `${name}-${n}.md`);
writeFileSync(file, md.join("\n"));
console.log(`wrote ${file}`);

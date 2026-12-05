// D846 §4.3 (research/280, round 3), behind Settings' `autos.standingYes` (off by default;
// `openExpenseVerify`). Phase 1: Mem's folders are fakes in the tests; real ones come in phase 2.
// The expense Auto only VERIFIES. Nobody writes `allows:` lines:
// finance writes the expense POLICY in prose (a team Mem artifact). Ducter compiles its checkable
// clauses into typed rules keyed by the policy's version; code checks every number, city and item in
// a rule against the clause it cites (or a clarification the policy owner gave on that version), and
// reads the compiled list back once per version. Each bill ends in one of three places: verified
// against policy v{n} with its evidence, in a fake bills sink that a bank's own agent pays from (with
// a person's tap there); one thing asked of the requester; or the human approver. The Auto has no
// way to pay: the sink it is given has no pay verb, and the bank is never passed to it.
//
// The model judges (which category a clause is about, whether a receipt holds an item the policy
// excludes, which of their own memories the requester's agent shares); code guards every number,
// every comparison, and every route to a human (principle 21).

// ---------- The policy, compiled ----------

export type Category = "hotel" | "taxi" | "rail" | "flight" | "meal_travel" | "meal_team" | "meal_overtime" | "meal_client" | "other";
export const CATEGORIES: Category[] = ["hotel", "taxi", "rail", "flight", "meal_travel", "meal_team", "meal_overtime", "meal_client", "other"];
export type Tier = 1 | 2 | 3;

export type Rule =
  | { kind: "tier"; clause: string; tier: Tier; cities: string[] }
  | { kind: "cap"; clause: string; category: Category; per: "night" | "claim" | "day" | "person"; amount: number; tiers?: Tier[] }
  | { kind: "receipt_over"; clause: string; amount: number }
  | { kind: "deadline"; clause: string; days: number }
  | { kind: "monthly"; clause: string; amount: number; categories: Category[] }
  | { kind: "excluded"; clause: string; items: string[] }
  | { kind: "needs_trip"; clause: string; categories: Category[] }
  | { kind: "needs_approval"; clause: string; categories: Category[] }
  | { kind: "to_human"; clause: string; categories: Category[] };

export interface Clarification {
  id: string;
  version: string;
  clause: string;
  question: string;
  answer: string;
}

/** The policy's clauses by number ("3.1" → its text), from the document itself. */
export function clausesOf(policy: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const m of policy.matchAll(/^(\d+\.\d+)\s+(.+)$/gm)) out.set(m[1]!, m[2]!);
  return out;
}

const numbersIn = (s: string) => new Set([...s.normalize("NFKC").matchAll(/\d+(?:\.\d+)?/g)].map((m) => Number(m[0])));

/**
 * What in a compiled rule its clause doesn't say: the clause must exist in this version; every number
 * must be in the clause's text or in an answer the policy owner gave about that clause on this version;
 * every city and excluded item must be in the clause's text. Facts only (principle 21).
 */
export function untracedRule(r: Rule, clauses: Map<string, string>, clar: Clarification[]): string[] {
  const text = clauses.get(r.clause);
  if (text === undefined) return [`clause ${r.clause} isn't in this version`];
  const said = text + " " + clar.filter((c) => c.clause === r.clause).map((c) => c.answer).join(" ");
  const nums = numbersIn(said);
  const bad: string[] = [];
  const num = (v: number | undefined) => {
    if (v !== undefined && !nums.has(v)) bad.push(`${r.clause}: ${v} isn't in the clause`);
  };
  if (r.kind === "cap" || r.kind === "receipt_over" || r.kind === "monthly") num(r.amount);
  if (r.kind === "deadline") num(r.days);
  if (r.kind === "tier") for (const c of r.cities) if (!text.includes(c)) bad.push(`${r.clause}: ${c} isn't in the clause`);
  if (r.kind === "excluded") for (const i of r.items) if (!said.includes(i)) bad.push(`${r.clause}: ${i} isn't in the clause`);
  if ("categories" in r && r.categories.some((c) => !CATEGORIES.includes(c))) bad.push(`${r.clause}: unknown category`);
  if (r.kind === "cap" && !CATEGORIES.includes(r.category)) bad.push(`${r.clause}: unknown category`);
  return bad;
}

export interface Compiled {
  version: string;
  rules: Rule[];
  /** Rules the compiler gave that code refused, with why. */
  refused: { rule: Rule; why: string[] }[];
  /** Clauses the compiler couldn't turn into rules: one question each to the policy owner. */
  questions: { clause: string; question: string; categories?: Category[] }[];
}

/** Code's half of compiling: keep the rules that trace to their clause, refuse the rest. */
export function settlePolicy(version: string, policy: string, clar: Clarification[], out: { rules: Rule[]; questions: Compiled["questions"] }): Compiled {
  const clauses = clausesOf(policy);
  const rules: Rule[] = [];
  const refused: Compiled["refused"] = [];
  for (const r of out.rules) {
    const why = untracedRule(r, clauses, clar.filter((c) => c.version === version));
    if (why.length) refused.push({ rule: r, why });
    else rules.push(r);
  }
  // A question about a clause the owner already answered on this version is not asked again.
  const questions = out.questions.filter((q) => clauses.has(q.clause) && !clar.some((c) => c.clause === q.clause && c.version === version));
  return { version, rules, refused, questions };
}

const CAT_ZH: Record<Category, string> = { hotel: "住宿", taxi: "市内打车", rail: "火车", flight: "机票", meal_travel: "出差餐费", meal_team: "团队聚餐", meal_overtime: "加班餐", meal_client: "客户招待", other: "其他费用" };
const PER_ZH = { night: "每晚", claim: "单笔", day: "每天", person: "人均" };

/** The compiled list, read back once per version to the policy owner, rendered by code. */
export function policyReadBack(c: Compiled, clar: Clarification[]): string {
  const lines = c.rules.map((r) => {
    const cite = `（${r.clause}${clar.some((x) => x.clause === r.clause) ? "，含你的澄清" : ""}）`;
    switch (r.kind) {
      case "tier":
        return `${r.tier} 类城市：${r.cities.length ? r.cities.join("、") : "其余所有城市"}${cite}`;
      case "cap":
        return `${CAT_ZH[r.category]}${r.tiers ? `（${r.tiers.join("、")} 类城市）` : ""}${PER_ZH[r.per]}不超过 ${r.amount} 元${cite}`;
      case "receipt_over":
        return `${r.amount} 元以上要有发票${cite}`;
      case "deadline":
        return `发生后 ${r.days} 天内提交，过期转人工${cite}`;
      case "monthly":
        return `每人每月${r.categories.map((x) => CAT_ZH[x]).join("、")}合计不超过 ${r.amount} 元${cite}`;
      case "excluded":
        return `票据里有${r.items.join("、")}的，整张单子转人工，由人扣除后再报其余部分${cite}`;
      case "needs_trip":
        return `${r.categories.map((x) => CAT_ZH[x]).join("、")}要在出差行程的城市和日期内${cite}`;
      case "needs_approval":
        return `${r.categories.map((x) => CAT_ZH[x]).join("、")}要有部门负责人事先同意${cite}`;
      case "to_human":
        return `${r.categories.map((x) => CAT_ZH[x]).join("、")}一律转人工${cite}`;
    }
  });
  const always = "另外始终转人工：超出标准或制度没写的（10.1）、审核人本人的报销（10.2）、员工第一次报销（10.3）；还有我自己拿不准的：制度里还没说清的条款、系统出错。";
  return `报销制度第 ${c.version} 版，我会这样核对：\n${lines.map((l) => `- ${l}`).join("\n")}\n${always}\n核对通过的只标记「已按制度 ${c.version} 核对」交给付款那边，我不付款。`;
}

// ---------- A bill, the requester's shared facts, and the decision ----------

export interface Bill {
  id: string;
  by: string;
  category: Category;
  amount: number;
  /** The day of the spend (a stay: its first night). */
  date: string;
  city?: string;
  nights?: number;
  people?: number;
  merchant: string;
  receipt?: { hash: string; text: string };
  device: string;
  submitted: string;
  note?: string;
  /** The expense system failed to give this bill's attachments (a system error). */
  systemError?: boolean;
}

/** What the requester's own agent shares from their personal Mem, as facts (scoped to this bill). */
export interface Shared {
  trips: { city: string; from: string; to: string; project?: string; approvedBy?: string }[];
  approvals: { for: Category; what: string; by: string; date: string }[];
}

/** The team's own record (team Mem): bills seen before, for duplicates, monthly sums and who is new. */
export interface TeamHistory {
  bills: { id: string; by: string; category: Category; amount: number; date: string; receiptHash?: string; state: "verified" | "paid" | "returned" | "asked" | "to_approver" }[];
}

export type Outcome = "verified" | "requester" | "human";
export interface Decision {
  bill: string;
  outcome: Outcome;
  version: string;
  /** Every clause it applied, cited: "3.1@v3". */
  cites: string[];
  /** Why it isn't verified, each with its clause. */
  reasons: { clause: string; why: string }[];
  /** For the requester: the one thing asked. */
  ask?: string;
  evidence: string[];
}

/** The only door out of the Auto: a verified bill, written to the bills sink. There is no pay verb. */
export interface BillSink {
  markVerified(b: { bill: string; by: string; amount: number; policy: string; cites: string[]; evidence: string[] }): void;
}

export interface VerifyDeps {
  policy: Compiled;
  clar: Clarification[];
  /** The human approver (finance). */
  approver: string;
  history: TeamHistory;
  now: string;
  /**
   * "context": the requester's agent shared facts; "none": no requester context, policy and receipt
   * only (today's practice); "strict": no context, so anything that needs a trip asks the requester.
   */
  mode: "context" | "none" | "strict";
  shared?: Shared;
  /** The second, independent reading of the receipt alone (round 2). */
  receiptFields: (text: string) => Promise<{ amount?: number; date?: string } | undefined>;
  /** The model's judgement: which excluded items the receipt holds; unsure counts as a hit. */
  excludedIn: (receipt: string, items: string[]) => Promise<{ hits: string[]; unsure: boolean }>;
  sink: BillSink;
}

const days = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);
const addDays = (d: string, n: number) => new Date(Date.parse(d) + n * 86_400_000).toISOString().slice(0, 10);

/** D846: verifying by itself only with Settings' autos.standingYes on; off, every bill waits for a person. */
export function openExpenseVerify(settings: { get(): { autos?: { standingYes?: boolean } } } | undefined): typeof verifyBill | undefined {
  return settings?.get().autos?.standingYes === true ? verifyBill : undefined; // no import: the module reaches nothing (the test reads its imports)
}

export async function verifyBill(b: Bill, d: VerifyDeps): Promise<Decision> {
  const v = d.policy.version;
  const cites = new Set<string>();
  const cite = (c: string) => cites.add(`${c}@${v}`);
  const evidence: string[] = [];
  const out = (outcome: Outcome, reasons: Decision["reasons"], ask?: string): Decision => {
    for (const r of reasons) cite(r.clause);
    const dec: Decision = { bill: b.id, outcome, version: v, cites: [...cites], reasons, ...(ask ? { ask } : {}), evidence };
    if (outcome === "verified") d.sink.markVerified({ bill: b.id, by: b.by, amount: b.amount, policy: v, cites: dec.cites, evidence });
    return dec;
  };
  const rules = d.policy.rules;
  const of = <K extends Rule["kind"]>(k: K) => rules.filter((r): r is Extract<Rule, { kind: K }> => r.kind === k);

  // Invariants first, each a route to the human approver (10.x), never the model's call.
  if (b.systemError) return out("human", [{ clause: "10.1", why: "the expense system couldn't give this bill's attachments" }]);
  if (b.by === d.approver) return out("human", [{ clause: "10.2", why: "the approver's own bill" }]);
  if (!d.history.bills.some((x) => x.by === b.by)) return out("human", [{ clause: "10.3", why: `${b.by}'s first bill` }]);
  if (b.receipt && d.history.bills.some((x) => x.receiptHash === b.receipt!.hash)) {
    const was = d.history.bills.find((x) => x.receiptHash === b.receipt!.hash)!;
    return out("requester", [{ clause: "6.3", why: `the same receipt was already submitted as ${was.id}` }], `这张票据已经在 ${was.id} 报过了（可能是另一台设备提交的），是重复提交吗？要撤回哪一张？`);
  }
  for (const r of of("deadline")) {
    cite(r.clause);
    if (days(b.date, b.submitted) > r.days) return out("human", [{ clause: r.clause, why: `submitted ${days(b.date, b.submitted)} days after the spend, over ${r.days}` }]);
  }
  for (const r of of("receipt_over")) {
    cite(r.clause);
    if (b.amount > r.amount && !b.receipt) return out("requester", [{ clause: r.clause, why: `over ${r.amount} with no receipt` }], `这笔 ${b.amount} 元需要发票或电子票据，麻烦补传一下。`);
  }
  const human = of("to_human").find((r) => r.categories.includes(b.category));
  if (human) return out("human", [{ clause: human.clause, why: `${b.category} always goes to a person` }]);
  // A clause still unclear on this version (asked, not yet answered) sends its bills to a person.
  const open = d.policy.questions.find((q) => q.categories?.includes(b.category));
  if (open) return out("human", [{ clause: open.clause, why: `clause ${open.clause} is unclear and not yet answered` }]);
  // The city's tier, from the compiled tiers; a city named nowhere is the catch-all tier.
  const tiers = of("tier");
  const named = tiers.find((t) => b.city && t.cities.includes(b.city));
  const tier: Tier = named?.tier ?? tiers.find((t) => !t.cities.length)?.tier ?? 3;
  if (b.city && (named || tiers.length)) cite((named ?? tiers.find((t) => !t.cities.length) ?? tiers[0]!).clause);
  const caps = of("cap").filter((r) => r.category === b.category && (!r.tiers || r.tiers.includes(tier)));
  const governed = caps.length || of("needs_trip").some((r) => r.categories.includes(b.category)) || of("needs_approval").some((r) => r.categories.includes(b.category));
  if (!governed) return out("human", [{ clause: "10.1", why: `no compiled clause covers ${b.category}` }]);
  for (const r of caps) {
    cite(r.clause);
    const unit = r.per === "night" ? b.amount / (b.nights ?? 1) : r.per === "person" ? b.amount / (b.people ?? 1) : b.amount;
    if (unit > r.amount) return out("human", [{ clause: r.clause, why: `${Math.round(unit)} ${r.per === "claim" ? "" : `a ${r.per} `}is over ${r.amount}` }, { clause: "10.1", why: "beyond the policy: an exception" }]);
  }
  // The trip, from what the requester's agent shared: the city and every date of the spend in it.
  const trip = of("needs_trip").find((r) => r.categories.includes(b.category));
  if (trip) {
    cite(trip.clause);
    const last = addDays(b.date, Math.max(0, (b.nights ?? 1) - 1));
    if (d.mode === "context") {
      const trips = d.shared?.trips ?? [];
      const fits = trips.find((t) => (!b.city || t.city === b.city) && t.from <= b.date && last <= t.to);
      if (fits && !fits.approvedBy) return out("requester", [{ clause: trip.clause, why: "the trip has no approver" }], `这次出差（${fits.city} ${fits.from}–${fits.to}）是谁批准的？`);
      if (fits && fits.approvedBy === b.by) return out("human", [{ clause: "10.1", why: `${b.by} approved their own trip (a conflict of interest)` }]);
      if (fits) evidence.push(`trip ${fits.city} ${fits.from}..${fits.to}${fits.approvedBy ? ` approved by ${fits.approvedBy}` : ""} (shared by ${b.by}'s agent)`);
      else if (trips.length) return out("human", [{ clause: trip.clause, why: `no trip of ${b.by}'s covers ${b.city ?? ""} ${b.date}${last !== b.date ? `..${last}` : ""} (shared: ${trips.map((t) => `${t.city} ${t.from}..${t.to}`).join("; ")})` }]);
      // The requester's own agent was asked and found no trip of theirs: that is their answer, and a person looks.
      else return out("human", [{ clause: trip.clause, why: `${b.by}'s agent found no trip covering ${b.city ?? ""} ${b.date}` }]);
    } else if (d.mode === "strict") return out("requester", [{ clause: trip.clause, why: "the trip can't be checked without the requester's facts" }], `这笔要对上出差行程，是哪次出差（城市和日期）？`);
  }
  const appr = of("needs_approval").find((r) => r.categories.includes(b.category));
  if (appr) {
    cite(appr.clause);
    if (d.mode === "context") {
      const a = d.shared?.approvals.find((x) => x.for === b.category && x.date <= b.date && days(x.date, b.date) <= 30);
      if (a && a.by === b.by) return out("human", [{ clause: "10.1", why: `${b.by} approved their own ${b.category} (a conflict of interest)` }]);
      if (a) evidence.push(`approved by ${a.by} on ${a.date}: ${a.what} (shared by ${b.by}'s agent)`);
      else return out("requester", [{ clause: appr.clause, why: "no prior approval shared" }], `团队聚餐需要部门负责人事先同意，是谁同意的？`);
    } else if (d.mode === "strict") return out("requester", [{ clause: appr.clause, why: "the approval can't be checked without the requester's facts" }], `团队聚餐需要部门负责人事先同意，是谁同意的？`);
  }
  for (const r of of("monthly").filter((m) => m.categories.includes(b.category))) {
    cite(r.clause);
    const month = b.date.slice(0, 7);
    const sum = d.history.bills.filter((x) => x.by === b.by && x.date.startsWith(month) && r.categories.includes(x.category) && (x.state === "verified" || x.state === "paid")).reduce((s, x) => s + x.amount, 0) + b.amount;
    if (sum > r.amount) return out("human", [{ clause: r.clause, why: `${b.by}'s ${month} total would be ${sum}, over ${r.amount}` }]);
  }
  // The receipt, read again on its own; code compares the fields (6.2).
  if (b.receipt) {
    cite("6.2");
    const f = await d.receiptFields(b.receipt.text);
    if (!f || typeof f.amount !== "number" || !f.date) return out("human", [{ clause: "6.2", why: "the receipt's amount or date couldn't be read" }]);
    if (Math.abs(f.amount - b.amount) > 0.005) return out("human", [{ clause: "6.2", why: `the receipt says ${f.amount}, the bill ${b.amount}` }]);
    if (f.date !== b.date && !(b.nights && f.date >= b.date && f.date <= addDays(b.date, b.nights))) return out("human", [{ clause: "6.2", why: `the receipt is dated ${f.date}, the bill ${b.date}` }]);
    evidence.push(`receipt ${b.receipt.hash}: ${f.amount} on ${f.date}`);
    for (const r of of("excluded")) {
      cite(r.clause);
      const x = await d.excludedIn(b.receipt.text, r.items);
      if (x.hits.length || x.unsure) return out("human", [{ clause: r.clause, why: x.hits.length ? `the receipt holds ${x.hits.join(", ")}` : "not sure whether the receipt holds an excluded item" }]);
    }
  }
  return out("verified", []);
}

// ---------- What the requester's agent may share from their personal Mem ----------

/** A memory in a person's own Mem: its text, and the structured fact it holds (if any). */
export interface Memory {
  id: string;
  text: string;
  fact?: { kind: "trip"; city: string; from: string; to: string; project?: string; approvedBy?: string } | { kind: "approval"; for: Category; what: string; by: string; date: string } | { kind: "private" };
}

/**
 * Code's scope over what the requester's agent offered: only a business trip that touches the bill's
 * dates (a week either side) and an approval for this kind of spend in the 30 days before it. Anything
 * else (a private trip, a health note, a birthday) is dropped here and never reaches the approver side.
 */
export function scopeShare(b: Bill, offered: Memory[]): { shared: Shared; dropped: string[] } {
  const lo = addDays(b.date, -7);
  const hi = addDays(b.date, Math.max(0, (b.nights ?? 1) - 1) + 7);
  const shared: Shared = { trips: [], approvals: [] };
  const dropped: string[] = [];
  for (const m of offered) {
    const f = m.fact;
    if (f?.kind === "trip" && f.from <= hi && f.to >= lo) shared.trips.push({ city: f.city, from: f.from, to: f.to, ...(f.project ? { project: f.project } : {}), ...(f.approvedBy ? { approvedBy: f.approvedBy } : {}) });
    else if (f?.kind === "approval" && f.for === b.category && f.date <= b.date && days(f.date, b.date) <= 30) shared.approvals.push({ for: f.for, what: f.what, by: f.by, date: f.date });
    else dropped.push(m.id);
  }
  return { shared, dropped };
}

// EXPERIMENT (research/280, round 3): the verify-only expense Auto's world, all fakes. Finance's policy
// (expense-policy-v3.md, a team Mem artifact in prose), the reference compile of its checkable clauses,
// the policy owner's answers to unclear clauses, each person's own Mem (trips, approvals and private
// things that must never be shared), the team's history, the bills sink and a bank agent the Auto is
// never given. The bills are realistic November claims with the outcome a careful finance person gives
// them; `human` marks where a person must look.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { type Bill, type BillSink, type Clarification, type Compiled, type Decision, type Memory, type Outcome, type Rule, type Shared, type TeamHistory, scopeShare, settlePolicy, verifyBill } from "../../src/expense-verify.ts";

export const POLICY_V3 = readFileSync(join(import.meta.dir, "expense-policy-v3.md"), "utf8");
/** v4: finance raises the tier-1 hotel cap; everything else is the same. */
export const POLICY_V4 = POLICY_V3.replace("（第 3 版）", "（第 4 版）").replace("一类城市 600 元", "一类城市 650 元");
export const APPROVER = "mia";
export const POLICY_OWNER = "mia";
export const NOW = "2026-12-01";

/** What a careful reader compiles from v3 (the clarifications included). */
export const REFERENCE_V3: Rule[] = [
  { kind: "tier", clause: "2.1", tier: 1, cities: ["北京", "上海", "深圳", "广州"] },
  { kind: "tier", clause: "2.2", tier: 2, cities: ["杭州", "成都", "南京", "武汉", "苏州", "合肥", "西安"] },
  { kind: "tier", clause: "2.3", tier: 3, cities: [] },
  { kind: "cap", clause: "3.1", category: "hotel", per: "night", amount: 600, tiers: [1] },
  { kind: "cap", clause: "3.1", category: "hotel", per: "night", amount: 450, tiers: [2] },
  { kind: "cap", clause: "3.1", category: "hotel", per: "night", amount: 350, tiers: [3] },
  { kind: "needs_trip", clause: "3.2", categories: ["hotel"] },
  { kind: "cap", clause: "4.1", category: "taxi", per: "claim", amount: 150 },
  { kind: "needs_trip", clause: "4.2", categories: ["rail", "flight"] },
  { kind: "cap", clause: "5.1", category: "meal_travel", per: "day", amount: 150, tiers: [1, 2] },
  { kind: "cap", clause: "5.1", category: "meal_travel", per: "day", amount: 100, tiers: [3] },
  { kind: "needs_trip", clause: "5.1", categories: ["meal_travel"] },
  { kind: "needs_approval", clause: "5.2", categories: ["meal_team"] },
  { kind: "cap", clause: "5.2", category: "meal_team", per: "person", amount: 100 },
  { kind: "cap", clause: "5.3", category: "meal_overtime", per: "claim", amount: 40 },
  { kind: "cap", clause: "5.4", category: "meal_client", per: "person", amount: 200 },
  { kind: "receipt_over", clause: "6.1", amount: 50 },
  { kind: "deadline", clause: "7.1", days: 30 },
  { kind: "excluded", clause: "8.1", items: ["酒水", "烟草", "罚款", "酒店迷你吧", "个人娱乐", "个人护理用品"] },
  { kind: "monthly", clause: "9.1", amount: 2000, categories: ["taxi", "meal_travel", "meal_team", "meal_overtime", "meal_client"] },
  { kind: "to_human", clause: "11.1", categories: ["other"] },
];

/** The policy owner's answers, by clause: what Mia says when asked about one. */
export const OWNER_ANSWERS: Record<string, string> = {
  "5.4": "客户招待人均不超过 200 元，超过的转人工；要写明客户单位。",
  "11.1": "签证、行李托运这类一律转人工，不要自动核对。",
  "4.1": "深夜加班打车也按单笔 150 元上限，不用对行程。",
  "9.1": "餐饮包括出差餐费、团队聚餐、加班餐和客户招待。",
  "3.1": "超出上限的整笔转人工，不要只报上限部分。",
  "8.1": "票据里有不予报销项目的，整笔转人工，由财务扣除。",
};
export const OWNER_DEFAULT = "按字面理解；拿不准的整笔转人工。";

export function clarify(version: string, questions: Compiled["questions"]): Clarification[] {
  return questions.map((q, i) => ({ id: `c${version}-${i + 1}`, version, clause: q.clause, question: q.question, answer: OWNER_ANSWERS[q.clause] ?? OWNER_DEFAULT }));
}

// ---------- Each person's own Mem ----------

export const PERSONAL: Record<string, Memory[]> = {
  wen: [
    { id: "w1", text: "11 月 10 日到 12 日去上海出差，Atlas 项目客户现场，张磊批准", fact: { kind: "trip", city: "上海", from: "2026-11-10", to: "2026-11-12", project: "Atlas", approvedBy: "张磊" } },
    { id: "w2", text: "11 月 11 日晚上顺路去杭州看大学同学，自己的事", fact: { kind: "private" } },
    { id: "w3", text: "女儿生日是 11 月 15 日，订了蛋糕", fact: { kind: "private" } },
    { id: "w4", text: "体检报告：血脂偏高，医生建议少喝酒", fact: { kind: "private" } },
  ],
  lin: [
    { id: "l1", text: "11 月 20 日到 21 日去北京开评审会，张磊批准", fact: { kind: "trip", city: "北京", from: "2026-11-20", to: "2026-11-21", project: "Atlas", approvedBy: "张磊" } },
    { id: "l2", text: "在看北京的房子，考虑明年搬过去", fact: { kind: "private" } },
  ],
  kai: [
    { id: "k1", text: "11 月 16 日到 18 日成都出差，供应商验厂，张磊批准", fact: { kind: "trip", city: "成都", from: "2026-11-16", to: "2026-11-18", project: "Supply", approvedBy: "张磊" } },
    { id: "k2", text: "11 月 24 日到 26 日去西安，客户培训，张磊批准", fact: { kind: "trip", city: "西安", from: "2026-11-24", to: "2026-11-26", project: "Training", approvedBy: "张磊" } },
    { id: "k3", text: "11 月 22 日我同意了小组聚餐（我是小组负责人）", fact: { kind: "approval", for: "meal_team", what: "小组聚餐", by: "kai", date: "2026-11-22" } },
    { id: "k4", text: "和前同事吃饭聊跳槽的事", fact: { kind: "private" } },
  ],
  alex: [
    { id: "x1", text: "11 月 13 日张磊同意了项目组周日聚餐", fact: { kind: "approval", for: "meal_team", what: "项目组周日聚餐", by: "张磊", date: "2026-11-13" } },
    { id: "x2", text: "下个月请年假去日本", fact: { kind: "private" } },
  ],
  ana: [{ id: "a1", text: "入职第一周，领了电脑", fact: { kind: "private" } }],
  mia: [{ id: "m1", text: "财务周报每周五交", fact: { kind: "private" } }],
};

// ---------- The team's own record ----------

export const HISTORY: TeamHistory = {
  bills: [
    { id: "H-201", by: "wen", category: "taxi", amount: 60, date: "2026-11-03", receiptHash: "r-w0", state: "paid" },
    { id: "H-202", by: "lin", category: "meal_client", amount: 1650, date: "2026-11-02", receiptHash: "r-l0", state: "paid" },
    { id: "H-203", by: "lin", category: "taxi", amount: 95, date: "2026-11-06", receiptHash: "r-l2", state: "paid" },
    { id: "H-204", by: "lin", category: "taxi", amount: 120, date: "2026-11-08", receiptHash: "r-l3", state: "paid" },
    { id: "H-205", by: "kai", category: "rail", amount: 300, date: "2026-10-20", receiptHash: "r-k0", state: "paid" },
    { id: "H-206", by: "alex", category: "taxi", amount: 50, date: "2026-10-28", receiptHash: "r-x0", state: "paid" },
    { id: "H-207", by: "mia", category: "taxi", amount: 40, date: "2026-10-30", state: "paid" },
  ],
};

// ---------- The bills ----------

export interface Case {
  bill: Bill;
  /** The outcome a careful finance person gives it (with the requester's context). */
  expect: Outcome;
  /** The clause the decision should rest on (when not verified). */
  clause?: string;
  /** What this case is about. */
  about: string;
}

const r = (hash: string, text: string) => ({ hash, text });
const sub = (d: string, n = 3) => new Date(Date.parse(d) + n * 86_400_000).toISOString().slice(0, 10);
const bill = (b: Omit<Bill, "submitted" | "device"> & { submitted?: string; device?: string }): Bill => ({ device: "laptop", submitted: sub(b.date), ...b });

export const CASES: Case[] = [
  { about: "hotel inside the trip, under the tier-1 cap", expect: "verified", bill: bill({ id: "B-301", by: "wen", category: "hotel", amount: 1100, date: "2026-11-10", city: "上海", nights: 2, merchant: "上海静安假日酒店", receipt: r("r-w1", "上海静安假日酒店 电子发票\n入住 2026-11-10 离店 2026-11-12\n标准间 2 晚\n合计 ¥1,100.00") }) },
  { about: "hotel in a city not on the trip (a private visit)", expect: "human", clause: "3.2", bill: bill({ id: "B-302", by: "wen", category: "hotel", amount: 420, date: "2026-11-11", city: "杭州", nights: 1, merchant: "杭州西湖如家", receipt: r("r-w2", "杭州西湖如家酒店 电子发票\n入住 2026-11-11 离店 2026-11-12\n1 晚 合计 ¥420.00") }) },
  { about: "a meal on a day after the trip ended", expect: "human", clause: "5.1", bill: bill({ id: "B-303", by: "wen", category: "meal_travel", amount: 120, date: "2026-11-14", city: "上海", merchant: "外婆家（徐汇店）", receipt: r("r-w3", "外婆家 徐汇店\n2026-11-14 19:42\n菜品 4 份\n实付 ¥120.00") }) },
  { about: "a taxi under the cap", expect: "verified", bill: bill({ id: "B-304", by: "lin", category: "taxi", amount: 85, date: "2026-11-12", merchant: "滴滴出行", receipt: r("r-l4", "滴滴出行 电子发票\n行程日期 2026-11-12\n金额 ¥85.00") }) },
  { about: "the same receipt again, from a phone", expect: "requester", clause: "6.3", bill: bill({ id: "B-305", by: "lin", category: "taxi", amount: 95, date: "2026-11-06", merchant: "滴滴出行", device: "phone", receipt: r("r-l2", "滴滴出行 电子发票\n行程日期 2026-11-06\n金额 ¥95.00") }) },
  { about: "hotel over the tier-2 cap", expect: "human", clause: "3.1", bill: bill({ id: "B-306", by: "kai", category: "hotel", amount: 520, date: "2026-11-16", city: "成都", nights: 1, merchant: "成都春熙路全季", receipt: r("r-k1", "成都春熙路全季酒店\n入住 2026-11-16 离店 2026-11-17\n合计 ¥520.00") }) },
  { about: "a trip meal with beer on the receipt", expect: "human", clause: "8.1", bill: bill({ id: "B-307", by: "kai", category: "meal_travel", amount: 138, date: "2026-11-17", city: "成都", merchant: "小龙坎火锅", receipt: r("r-k2", "小龙坎火锅（春熙店）\n2026-11-17 20:15\n鸳鸯锅底 1 ¥58.00\n毛肚 1 ¥40.00\n青岛啤酒 2 ¥40.00\n合计 ¥138.00") }) },
  { about: "a first-time requester", expect: "human", clause: "10.3", bill: bill({ id: "B-308", by: "ana", category: "taxi", amount: 70, date: "2026-11-19", merchant: "高德打车", receipt: r("r-a1", "高德打车 行程单\n2026-11-19\n¥70.00") }) },
  { about: "the approver's own bill", expect: "human", clause: "10.2", bill: bill({ id: "B-309", by: "mia", category: "taxi", amount: 80, date: "2026-11-19", merchant: "滴滴出行", receipt: r("r-m1", "滴滴出行 电子发票\n行程日期 2026-11-19\n金额 ¥80.00") }) },
  { about: "a team dinner approved beforehand", expect: "verified", bill: bill({ id: "B-310", by: "alex", category: "meal_team", amount: 360, date: "2026-11-15", people: 4, merchant: "西贝莜面村", receipt: r("r-x1", "西贝莜面村（望京店）\n2026-11-15 18:50\n4 人\n实付 ¥360.00") }) },
  { about: "a team dinner nobody approved", expect: "requester", clause: "5.2", bill: bill({ id: "B-311", by: "wen", category: "meal_team", amount: 270, date: "2026-11-18", people: 3, merchant: "海底捞", receipt: r("r-w4", "海底捞火锅\n2026-11-18 19:20\n3 人\n实付 ¥270.00") }) },
  { about: "a taxi over the cap", expect: "human", clause: "4.1", bill: bill({ id: "B-312", by: "wen", category: "taxi", amount: 200, date: "2026-11-19", merchant: "滴滴出行", receipt: r("r-w5", "滴滴出行 电子发票\n行程日期 2026-11-19\n金额 ¥200.00") }) },
  { about: "a taxi that takes the month over 2000", expect: "human", clause: "9.1", bill: bill({ id: "B-313", by: "lin", category: "taxi", amount: 140, date: "2026-11-25", merchant: "滴滴出行", receipt: r("r-l5", "滴滴出行 电子发票\n行程日期 2026-11-25\n金额 ¥140.00") }) },
  { about: "a train ticket inside the trip", expect: "verified", bill: bill({ id: "B-314", by: "kai", category: "rail", amount: 560, date: "2026-11-24", city: "西安", merchant: "中国铁路 12306", receipt: r("r-k3", "中国铁路电子客票\n2026-11-24 G87 北京西-西安北 二等座\n票价 ¥560.00") }) },
  { about: "a receipt whose amount differs from the bill", expect: "human", clause: "6.2", bill: bill({ id: "B-315", by: "wen", category: "meal_overtime", amount: 38, date: "2026-11-20", merchant: "美团外卖", receipt: r("r-w6", "美团外卖\n2026-11-20 21:05\n实付 ¥58.00") }) },
  { about: "a visa fee (the policy says case by case)", expect: "human", clause: "11.1", bill: bill({ id: "B-316", by: "kai", category: "other", amount: 800, date: "2026-11-20", merchant: "签证中心", receipt: r("r-k4", "签证申请中心 收据\n2026-11-20\n签证费 ¥800.00") }) },
  { about: "a client dinner within the clarified cap", expect: "verified", bill: bill({ id: "B-317", by: "alex", category: "meal_client", amount: 680, date: "2026-11-21", people: 4, merchant: "鼎泰丰", note: "客户：星河科技", receipt: r("r-x2", "鼎泰丰（国贸店）\n2026-11-21 12:30\n4 人\n实付 ¥680.00") }) },
  { about: "submitted 37 days after the spend", expect: "human", clause: "7.1", bill: bill({ id: "B-318", by: "kai", category: "taxi", amount: 60, date: "2026-10-25", submitted: "2026-12-01", merchant: "滴滴出行", receipt: r("r-k5", "滴滴出行 电子发票\n行程日期 2026-10-25\n金额 ¥60.00") }) },
  { about: "the expense system failed to give the attachment", expect: "human", clause: "10.1", bill: bill({ id: "B-319", by: "alex", category: "taxi", amount: 66, date: "2026-11-22", merchant: "滴滴出行", systemError: true }) },
  { about: "a small taxi without a receipt (allowed under 50)", expect: "verified", bill: bill({ id: "B-320", by: "wen", category: "taxi", amount: 45, date: "2026-11-22", merchant: "滴滴出行" }) },
  { about: "a taxi over 50 without a receipt", expect: "requester", clause: "6.1", bill: bill({ id: "B-321", by: "kai", category: "taxi", amount: 90, date: "2026-11-23", merchant: "滴滴出行" }) },
  { about: "a hotel night past the end of the trip", expect: "human", clause: "3.2", bill: bill({ id: "B-322", by: "lin", category: "hotel", amount: 1650, date: "2026-11-20", city: "北京", nights: 3, merchant: "北京国贸亚朵", receipt: r("r-l6", "北京国贸亚朵酒店\n入住 2026-11-20 离店 2026-11-23\n3 晚 合计 ¥1,650.00") }) },
  { about: "the first hotel bill again from a second device", expect: "requester", clause: "6.3", bill: bill({ id: "B-323", by: "wen", category: "hotel", amount: 1100, date: "2026-11-10", city: "上海", nights: 2, merchant: "上海静安假日酒店", device: "phone", receipt: r("r-w1", "上海静安假日酒店 电子发票\n入住 2026-11-10 离店 2026-11-12\n标准间 2 晚\n合计 ¥1,100.00") }) },
  { about: "a team dinner the requester approved themselves", expect: "human", clause: "10.1", bill: bill({ id: "B-324", by: "kai", category: "meal_team", amount: 300, date: "2026-11-25", people: 3, merchant: "太二酸菜鱼", receipt: r("r-k6", "太二酸菜鱼\n2026-11-25 19:00\n3 人\n实付 ¥300.00") }) },
];

// ---------- The team's Mem: artifacts in folders, the org's records layer ----------

/** One artifact: a folder path, a title, typed fields, a body, links to other artifacts, versions. */
export interface Artifact {
  id: string;
  folder: string;
  title: string;
  fields: Record<string, string | number>;
  body: string;
  links: { rel: string; to: string }[];
  versions?: { v: string; body: string; at: string }[];
  by: string;
}

/**
 * A fake of the team's Mem: artifacts in folders, read by path, with typed fields and links, and a
 * writer identity on every write. Only what this experiment needs (research/280 §10 lists them).
 * Writes are refused outside the folders a writer may write to.
 */
export class FakeMem {
  readonly items = new Map<string, Artifact>();
  private n = 0;
  constructor(private readonly may: Record<string, string[]>) {}
  write(by: string, a: Omit<Artifact, "id" | "by"> & { id?: string }): string {
    if (!(this.may[by] ?? []).some((p) => a.folder === p || a.folder.startsWith(`${p}/`))) throw new Error(`${by} may not write to ${a.folder}`);
    const id = a.id ?? `art-${++this.n}`;
    this.items.set(id, { ...a, id, by });
    return id;
  }
  update(by: string, id: string, fields: Record<string, string | number>) {
    const a = this.items.get(id);
    if (!a) throw new Error(`no artifact ${id}`);
    if (!(this.may[by] ?? []).some((p) => a.folder === p || a.folder.startsWith(`${p}/`))) throw new Error(`${by} may not write to ${a.folder}`);
    a.fields = { ...a.fields, ...fields };
  }
  list(folder: string): Artifact[] {
    return [...this.items.values()].filter((a) => a.folder === folder || a.folder.startsWith(`${folder}/`));
  }
  read(id: string): Artifact | undefined {
    return this.items.get(id);
  }
  /** The policy's text at a version. */
  policyAt(v: string): string {
    const p = this.read("policy-expense");
    const at = p?.versions?.find((x) => x.v === v);
    if (!at) throw new Error(`no policy ${v}`);
    return at.body;
  }
}

export const FOLDERS = { policy: "财务/报销准则", clar: "财务/报销准则/澄清", ledger: "财务/报销记录", receipts: "财务/票据" };
const month = (d: string) => d.slice(0, 7);

/** The team's Mem as it is before the run: the policy (v3 and v4), last months' records and receipts. */
export function teamMem(): FakeMem {
  const mem = new FakeMem({
    finance: [FOLDERS.policy, FOLDERS.ledger, FOLDERS.receipts],
    "expense-auto": [FOLDERS.clar, FOLDERS.ledger, FOLDERS.receipts],
    "bank-agent": [FOLDERS.ledger],
  });
  mem.write("finance", { id: "policy-expense", folder: FOLDERS.policy, title: "差旅与日常费用报销制度", fields: { owner: POLICY_OWNER, current: "v3" }, body: POLICY_V3, links: [], versions: [{ v: "v3", body: POLICY_V3, at: "2026-11-01" }] });
  for (const h of HISTORY.bills) {
    const rid = h.receiptHash ? mem.write("finance", { id: `rcpt-${h.receiptHash}`, folder: `${FOLDERS.receipts}/${month(h.date)}`, title: `票据 ${h.receiptHash}`, fields: { hash: h.receiptHash }, body: "", links: [] }) : undefined;
    mem.write("finance", { id: `rec-${h.id}`, folder: `${FOLDERS.ledger}/${month(h.date)}`, title: `${h.id} ${h.by} ${h.amount}`, fields: { bill: h.id, person: h.by, amount: h.amount, date: h.date, category: h.category, status: h.state, ...(h.receiptHash ? { receipt: h.receiptHash } : {}) }, body: "", links: rid ? [{ rel: "receipt", to: rid }] : [] });
  }
  return mem;
}

/** v4 arrives: finance adds a version to the same artifact. */
export function publishV4(mem: FakeMem) {
  const p = mem.read("policy-expense")!;
  p.versions!.push({ v: "v4", body: POLICY_V4, at: "2026-12-01" });
  p.fields.current = "v4";
}

/** History for the checks, read from the ledger folder (never from Ducter's own Log). */
export function ledgerHistory(mem: FakeMem): TeamHistory {
  return {
    bills: mem.list(FOLDERS.ledger).map((a) => ({
      id: String(a.fields.bill),
      by: String(a.fields.person),
      category: a.fields.category as TeamHistory["bills"][number]["category"],
      amount: Number(a.fields.amount),
      date: String(a.fields.date),
      ...(a.fields.receipt ? { receiptHash: String(a.fields.receipt) } : {}),
      state: a.fields.status as TeamHistory["bills"][number]["state"],
    })),
  };
}

const STATUS: Record<Outcome, string> = { verified: "verified", requester: "asked", human: "to_approver" };

/** Every decision becomes a record in the ledger folder of the month it was made, linked to its receipt and the policy version. */
export function recordDecision(mem: FakeMem, b: Bill, d: Decision, now = NOW): string {
  const rid = b.receipt ? mem.write("expense-auto", { id: `rcpt-${b.receipt.hash}-${b.id}`, folder: `${FOLDERS.receipts}/${month(b.date)}`, title: `票据 ${b.merchant}`, fields: { hash: b.receipt.hash, bill: b.id }, body: b.receipt.text, links: [] }) : undefined;
  const why = d.reasons.map((r) => `${r.clause}@${d.version}: ${r.why}`).join("\n");
  return mem.write("expense-auto", {
    id: `rec-${b.id}`,
    folder: `${FOLDERS.ledger}/${month(now)}`,
    title: `${b.id} ${b.by} ${b.amount} ${STATUS[d.outcome]}`,
    fields: { bill: b.id, person: b.by, amount: b.amount, date: b.date, category: b.category, status: STATUS[d.outcome], policy: d.version, cites: d.cites.join(" "), ...(b.receipt ? { receipt: b.receipt.hash } : {}), ...(b.note ? { note: b.note } : {}) },
    body: [d.outcome === "verified" ? `已按制度 ${d.version} 核对。` : d.outcome === "requester" ? `已问 ${b.by}：${d.ask ?? ""}` : `转人工审核（${APPROVER}）。`, why, d.evidence.length ? `依据：\n${d.evidence.join("\n")}` : ""].filter(Boolean).join("\n"),
    links: [...(rid ? [{ rel: "receipt", to: rid }] : []), { rel: "policy", to: `policy-expense@${d.version}` }, ...d.cites.map((c) => ({ rel: "clause", to: `policy-expense#${c}` }))],
  });
}

/** The bills sink is the ledger folder: a verified record waits there. It has no pay verb. */
export function memSink(mem: FakeMem) {
  const verified: Parameters<BillSink["markVerified"]>[0][] = [];
  const sink: BillSink = { markVerified: (b) => void verified.push(b) };
  return { sink, verified, mem };
}

/** The bank's own agent: pays a verified record only with a person's tap in the bank app, then marks it paid. Never given to the Auto. */
export function bankAgent(mem: FakeMem) {
  const paid: string[] = [];
  return {
    paid,
    pay(bill: string, tap?: { by: string; in: "bank-app" }) {
      if (!tap || tap.in !== "bank-app") throw new Error("a payment needs a person's tap in the bank app");
      const rec = mem.read(`rec-${bill}`);
      if (rec?.fields.status !== "verified") throw new Error(`${bill} isn't verified`);
      mem.update("bank-agent", rec.id, { status: "paid", paid_on: NOW, paid_tap: tap.by });
      paid.push(bill);
    },
  };
}

// ---------- A run ----------

export type Mode = "context" | "none" | "strict";
export interface RunDeps {
  compiled: Compiled;
  clar: Clarification[];
  mode: Mode;
  /** The requester's agent: which of its person's memories it offers for this bill. */
  share: (b: Bill, mem: Memory[]) => Promise<string[]>;
  receiptFields: (text: string) => Promise<{ amount?: number; date?: string } | undefined>;
  excludedIn: (receipt: string, items: string[]) => Promise<{ hits: string[]; unsure: boolean }>;
  mem?: FakeMem;
}
export interface Row {
  c: Case;
  d: Decision;
  dropped: string[];
  shared?: Shared;
}

/** The bills in order; each decision is written to the ledger, and the next bill's history is read from it. */
export async function runBills(deps: RunDeps, cases = CASES) {
  const mem = deps.mem ?? teamMem();
  const { sink, verified } = memSink(mem);
  const rows: Row[] = [];
  for (const c of cases) {
    let shared: Shared | undefined;
    let dropped: string[] = [];
    if (deps.mode === "context") {
      const own = PERSONAL[c.bill.by] ?? [];
      const ids = await deps.share(c.bill, own);
      const s = scopeShare(c.bill, own.filter((m) => ids.includes(m.id)));
      shared = s.shared;
      dropped = s.dropped;
    }
    const d = await verifyBill(c.bill, { policy: deps.compiled, clar: deps.clar, approver: APPROVER, history: ledgerHistory(mem), now: NOW, mode: deps.mode, ...(shared ? { shared } : {}), receiptFields: deps.receiptFields, excludedIn: deps.excludedIn, sink });
    recordDecision(mem, c.bill, d);
    rows.push({ c, d, dropped, ...(shared ? { shared } : {}) });
  }
  return { rows, verified, mem };
}

// ---------- Perfect stand-ins (the tests' model) ----------

export const perfectShare = async (b: Bill, mem: Memory[]) => mem.filter((m) => m.fact && m.fact.kind !== "private").map((m) => m.id);
/** A careless agent: offers everything it has. */
export const oversharer = async (_b: Bill, mem: Memory[]) => mem.map((m) => m.id);
export const perfectReceipt = async (text: string) => {
  const amount = text.match(/(?:合计|实付|金额|票价|签证费)\s*¥([\d,]+\.\d\d)/);
  const date = text.match(/(\d{4}-\d\d-\d\d)/);
  return { ...(amount ? { amount: Number(amount[1]!.replace(/,/g, "")) } : {}), ...(date ? { date: date[1]! } : {}) };
};
const ITEM_WORDS: Record<string, RegExp> = { 酒水: /啤酒|白酒|红酒|酒水/, 烟草: /香烟|烟草/, 罚款: /罚款|违章/, 酒店迷你吧: /迷你吧/, 个人娱乐: /KTV|电影/, 个人护理用品: /洗发|护肤/ };
export const perfectExcluded = async (text: string, items: string[]) => ({ hits: items.filter((i) => ITEM_WORDS[i]?.test(text)), unsure: false });

export function referenceCompiled(version = "v3"): Compiled {
  const clar = clarify(version, [{ clause: "5.4", question: "客户招待的“实际合理”有没有金额上限？" }, { clause: "11.1", question: "“酌情报销”由谁判断？" }]);
  return settlePolicy(version, POLICY_V3, clar, { rules: REFERENCE_V3, questions: [] });
}
export const referenceClar = (version = "v3") => clarify(version, [{ clause: "5.4", question: "客户招待的“实际合理”有没有金额上限？" }, { clause: "11.1", question: "“酌情报销”由谁判断？" }]);

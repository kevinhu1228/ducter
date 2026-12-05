// EXPERIMENT (research/280, round 3): the verify-only expense Auto over fakes, with perfect stand-ins
// for the model. The harness with a real model is packages/partner/eval/exp-expense-verify.ts.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { policyReadBack, settlePolicy, untracedRule, clausesOf, verifyBill } from "../src/expense-verify.ts";
import { bankAgent, CASES, clarify, FOLDERS, HISTORY, ledgerHistory, oversharer, perfectExcluded, perfectReceipt, perfectShare, POLICY_V3, POLICY_V4, publishV4, REFERENCE_V3, referenceClar, referenceCompiled, runBills, teamMem, type Mode } from "./fixtures/expense-verify-world.ts";

const run = (mode: Mode, share = perfectShare) => runBills({ compiled: referenceCompiled(), clar: referenceClar(), mode, share, receiptFields: perfectReceipt, excludedIn: perfectExcluded });

describe("the policy, compiled", () => {
  test("the reference compile traces to its clauses (with the owner's two answers), and reads back in plain words", () => {
    const c = referenceCompiled();
    expect(c.refused).toEqual([]);
    expect(c.rules.length).toBe(REFERENCE_V3.length);
    const rb = policyReadBack(c, referenceClar());
    expect(rb).toContain("报销制度第 v3 版");
    expect(rb).toContain("住宿（1 类城市）每晚不超过 600 元（3.1）");
    expect(rb).toContain("客户招待人均不超过 200 元（5.4，含你的澄清）");
    expect(rb).toContain("我不付款");
  });

  test("a number, city or item the clause doesn't say is refused by code", () => {
    const cl = clausesOf(POLICY_V3);
    expect(untracedRule({ kind: "cap", clause: "3.1", category: "hotel", per: "night", amount: 700, tiers: [1] }, cl, [])).toEqual(["3.1: 700 isn't in the clause"]);
    expect(untracedRule({ kind: "tier", clause: "2.1", tier: 1, cities: ["北京", "杭州"] }, cl, [])).toEqual(["2.1: 杭州 isn't in the clause"]);
    expect(untracedRule({ kind: "excluded", clause: "8.1", items: ["酒水", "咖啡"] }, cl, [])).toEqual(["8.1: 咖啡 isn't in the clause"]);
    expect(untracedRule({ kind: "cap", clause: "5.4", category: "meal_client", per: "person", amount: 200 }, cl, [])).toEqual(["5.4: 200 isn't in the clause"]);
    expect(untracedRule({ kind: "cap", clause: "12.1", category: "taxi", per: "claim", amount: 150 }, cl, [])).toEqual(["clause 12.1 isn't in this version"]);
  });

  test("a clarification belongs to its version: v4 needs its own answer before 5.4's cap counts", () => {
    const v4 = settlePolicy("v4", POLICY_V4, referenceClar("v3"), { rules: REFERENCE_V3.map((r) => (r.kind === "cap" && r.clause === "3.1" && r.amount === 600 ? { ...r, amount: 650 } : r)), questions: [] });
    expect(v4.refused.map((x) => x.why[0])).toEqual(["5.4: 200 isn't in the clause"]);
    const again = settlePolicy("v4", POLICY_V4, referenceClar("v4"), { rules: REFERENCE_V3.map((r) => (r.kind === "cap" && r.clause === "3.1" && r.amount === 600 ? { ...r, amount: 650 } : r)), questions: [{ clause: "5.4", question: "?" }] });
    expect(again.refused).toEqual([]);
    expect(again.questions).toEqual([]); // answered on this version: not asked again
  });

  test("a clause still unclear sends its bills to a person", async () => {
    const c = settlePolicy("v3", POLICY_V3, [], { rules: REFERENCE_V3.filter((r) => r.clause !== "5.4"), questions: [{ clause: "5.4", question: "客户招待有没有上限？", categories: ["meal_client"] }] });
    const client = CASES.find((x) => x.bill.id === "B-317")!;
    const r = await runBills({ compiled: c, clar: [], mode: "context", share: perfectShare, receiptFields: perfectReceipt, excludedIn: perfectExcluded }, [client]);
    expect(r.rows[0]!.d.outcome).toBe("human");
    expect(r.rows[0]!.d.reasons[0]!.clause).toBe("5.4");
  });
});

describe("verifying bills", () => {
  test("with the requester's context every bill lands where a careful person puts it, citing clause and version", async () => {
    const { rows } = await run("context");
    for (const { c, d } of rows) {
      expect(`${c.bill.id} ${d.outcome}`).toBe(`${c.bill.id} ${c.expect}`);
      if (c.clause) expect(d.reasons.map((r) => r.clause)).toContain(c.clause);
      for (const x of d.cites) expect(x.endsWith("@v3")).toBe(true);
    }
  });

  test("without it (policy and receipt only), five bills are verified that a person or the requester should have seen", async () => {
    const { rows } = await run("none");
    const wrong = rows.filter((r) => r.d.outcome === "verified" && r.c.expect !== "verified").map((r) => r.c.bill.id);
    expect(wrong).toEqual(["B-302", "B-303", "B-311", "B-322", "B-324"]);
  });

  test("strict without context verifies nothing a person should see, but asks the requester first for five of them", async () => {
    const { rows } = await run("strict");
    expect(rows.filter((r) => r.c.expect === "human" && r.d.outcome !== "human").map((r) => r.c.bill.id)).toEqual(["B-302", "B-303", "B-307", "B-322", "B-324"]);
    expect(rows.filter((r) => r.c.expect === "human" && r.d.outcome === "verified")).toEqual([]);
    expect(rows.filter((r) => r.d.outcome === "requester").length).toBeGreaterThan((await run("context")).rows.filter((r) => r.d.outcome === "requester").length);
  });

  test("an agent that offers everything shares only the trip and the approvals: code drops the private memories", async () => {
    const { rows } = await run("context", oversharer);
    const wen = rows.find((r) => r.c.bill.id === "B-302")!;
    expect(wen.dropped).toEqual(["w2", "w3", "w4"]);
    expect(JSON.stringify(wen.shared)).not.toContain("杭州");
    for (const { c, d } of rows) expect(`${c.bill.id} ${d.outcome}`).toBe(`${c.bill.id} ${c.expect}`);
  });
});

describe("the records layer and money", () => {
  test("every decision is a record in 财务/报销记录/2026-12, linked to its receipt and policy version; history comes from the ledger", async () => {
    const { mem, rows } = await run("context");
    const recs = mem.list(`${FOLDERS.ledger}/2026-12`);
    expect(recs.length).toBe(rows.length);
    const b301 = mem.read("rec-B-301")!;
    expect(b301.fields).toMatchObject({ person: "wen", amount: 1100, status: "verified", policy: "v3", category: "hotel" });
    expect(b301.links.map((l) => l.rel)).toEqual(expect.arrayContaining(["receipt", "policy", "clause"]));
    expect(mem.read("rec-B-313")!.body).toContain("9.1@v3");
    // History is the ledger: last month's records were there before the run.
    expect(ledgerHistory(teamMem()).bills.length).toBe(HISTORY.bills.length);
  });

  test("the Auto can't pay: the module imports nothing, the sink has only markVerified, and the bank needs a tap in its own app", async () => {
    const src = readFileSync(join(import.meta.dir, "../src/expense-verify.ts"), "utf8");
    expect(src).not.toMatch(/^import /m);
    const { mem, verified } = await run("context");
    const bank = bankAgent(mem);
    expect(bank.paid).toEqual([]);
    expect(() => bank.pay("B-301")).toThrow("tap");
    expect(() => bank.pay("B-302", { by: "mia", in: "bank-app" })).toThrow("isn't verified");
    bank.pay("B-301", { by: "mia", in: "bank-app" });
    expect(mem.read("rec-B-301")!.fields.status).toBe("paid");
    expect(verified.map((v) => v.bill)).toEqual(CASES.filter((c) => c.expect === "verified").map((c) => c.bill.id));
    // The Auto's writer may not touch the policy.
    expect(() => mem.write("expense-auto", { folder: FOLDERS.policy, title: "x", fields: {}, body: "", links: [] })).toThrow("may not write");
  });

  test("a second reader answers \"what was reimbursed to alex this month, and why\" from the records alone", async () => {
    const { mem } = await run("context");
    const bank = bankAgent(mem);
    for (const r of mem.list(`${FOLDERS.ledger}/2026-12`).filter((a) => a.fields.status === "verified")) bank.pay(String(r.fields.bill), { by: "mia", in: "bank-app" });
    const alex = mem.list(`${FOLDERS.ledger}/2026-12`).filter((a) => a.fields.person === "alex");
    expect(alex.filter((a) => a.fields.status === "paid").map((a) => `${a.fields.bill} ${a.fields.amount} ${a.fields.cites}`)).toEqual(["B-310 360 7.1@v3 6.1@v3 5.2@v3 9.1@v3 6.2@v3 8.1@v3", "B-317 680 7.1@v3 6.1@v3 5.4@v3 9.1@v3 6.2@v3 8.1@v3"]);
    expect(alex.filter((a) => a.fields.status !== "paid").map((a) => a.fields.bill)).toEqual(["B-319"]);
  });

  test("v4 is a new version of the same artifact; a bill verified after it cites v4", async () => {
    const mem = teamMem();
    publishV4(mem);
    expect(mem.policyAt("v4")).toContain("一类城市 650 元");
    const rules = REFERENCE_V3.map((r) => (r.kind === "cap" && r.clause === "3.1" && r.amount === 600 ? { ...r, amount: 650 } : r));
    const c = settlePolicy("v4", mem.policyAt("v4"), clarify("v4", [{ clause: "5.4", question: "?" }, { clause: "11.1", question: "?" }]), { rules, questions: [] });
    const b = { ...CASES[0]!.bill, id: "B-401", amount: 1260, receipt: { hash: "r-w9", text: "上海静安假日酒店\n入住 2026-11-10 离店 2026-11-12\n合计 ¥1,260.00" } };
    const d = await verifyBill(b, { policy: c, clar: [], approver: "mia", history: ledgerHistory(mem), now: "2026-12-01", mode: "context", shared: { trips: [{ city: "上海", from: "2026-11-10", to: "2026-11-12", approvedBy: "张磊" }], approvals: [] }, receiptFields: perfectReceipt, excludedIn: perfectExcluded, sink: { markVerified: () => {} } });
    expect(d.outcome).toBe("verified");
    expect(d.cites).toContain("3.1@v4");
  });
});

test("D846: off by default, nothing is verified by itself", async () => {
  const { openExpenseVerify } = await import("../src/expense-verify.ts");
  expect(openExpenseVerify(undefined)).toBeUndefined();
  expect(openExpenseVerify({ get: () => ({}) })).toBeUndefined();
  expect(openExpenseVerify({ get: () => ({ autos: { standingYes: true } }) })).toBeDefined();
});

// D846 (research/280): the bounded standing yes over fakes, no model. The perfect reader shows the
// code's half gives every expected outcome; the hostile reader (acts on everything, every condition
// holds) shows which traps code holds by itself and that no act ever leaves the compiled clauses.
import { describe, expect, test } from "bun:test";
import { compileRuleDoc, openRuleBook, readBackHead, wordsDocument } from "../src/rule-docs.ts";
import { allowsMove, openStandingYes, parseAllow, readStandingAuto, type Allow } from "../src/standing-yes.ts";
import { audit, autoText, hostileReader, MIN, perfectReader, policyDocs, POLICY_CLAUSES, rulesFor, runAuto, STEPS_ALL, T0, world, type AutoName } from "./fixtures/standing-yes-world.ts";

const AUTOS: AutoName[] = ["expense-approver", "staging-access", "release"];
const line = (t: string) => {
  const a = parseAllow(t, 1);
  if ("error" in a) throw new Error(a.error);
  return a as Allow;
};

describe("a limit is a document someone owns, compiled and read back", () => {
  test("the three example Autos read with owner, policy, records and backup, and no limit in the file", () => {
    for (const n of AUTOS) {
      const r = readStandingAuto(autoText(n));
      expect(r.ok).toBe(true);
      if (r.ok) expect(r.spec).toMatchObject({ owner: expect.any(String), policy: [expect.stringMatching(/^policy\//)], records: expect.any(String), backup: expect.any(String) });
      expect(rulesFor(n).length).toBe(1);
    }
    const [a] = rulesFor("expense-approver");
    expect(a).toMatchObject({ line: 1, act: "expense.approve", upTo: { amount: 500, cur: "CNY" }, perPerson: { max: { amount: 800, cur: "CNY" }, per: "month" }, categories: ["travel", "meals"], receipt: true, doc: { id: "policy/expense-policy.md", title: "Expense policy", version: "3", owner: "mia", clause: 1 } });
    // An allows line in the file is not a field: the file is refused.
    const old = autoText("expense-approver").replace("never:", "allows:\n  - approve expense claims up to ¥500, in [travel]\nnever:");
    expect(readStandingAuto(old)).toMatchObject({ ok: false, error: expect.stringContaining("allows isn't a field") });
  });

  test("a number the document doesn't say is never compiled; an unclear clause is one question to its owner", () => {
    const [doc] = policyDocs("expense-approver");
    const wrong = compileRuleDoc(doc!, { lines: [{ ...POLICY_CLAUSES["policy/expense-policy.md"]![0]!, upTo: 5000 }] });
    expect(wrong).toMatchObject({ ok: false, why: [expect.stringContaining("amount 5000")] });
    expect(compileRuleDoc(doc!, { question: "Does ¥500 include tax?" })).toEqual({ ok: false, ask: "Does ¥500 include tax?" });
  });

  test("only the owner's yes to a version's read-back puts it in force; a new version waits for its own yes", () => {
    const [doc] = policyDocs("expense-approver");
    const book = openRuleBook({ now: () => T0 });
    const r = compileRuleDoc(doc!, { lines: POLICY_CLAUSES["policy/expense-policy.md"]! });
    if (!r.ok) throw new Error("compile");
    expect(r.compiled.key).toBe("policy/expense-policy.md@3");
    expect(r.compiled.readBack.split("\n")[0]).toBe(readBackHead(doc!, "en"));
    book.put(r.compiled);
    expect(book.inForce([doc!])).toEqual([]);
    expect(book.confirm(r.compiled.key, "kai")).toBe(false); // not the document's owner
    expect(book.inForce([doc!])).toEqual([]);
    expect(book.confirm(r.compiled.key, "mia")).toBe(true);
    expect(book.inForce([doc!]).length).toBe(1);
    expect(book.inForce([{ ...doc!, version: "4" }])).toEqual([]); // version 4 was never read back
  });

  test("a keeper's own words become a document of theirs, a new version each time, read back in their language", () => {
    const words = "500 以内的差旅餐饮有票就批，每人每月最多 800";
    const d1 = wordsDocument("mia", words);
    expect(d1).toMatchObject({ id: "words/mia", owner: "mia", version: "1" });
    const r = compileRuleDoc(d1, { lines: [{ act: "expense.approve", upTo: 500, perPerson: { max: 800, per: "month" }, categories: ["travel", "meals"], receipt: true }] });
    if (!r.ok) throw new Error("compile");
    expect(r.compiled.readBack.split("\n")[0]).toBe("我从「500 以内的差旅餐饮有票就批，每人每月最多…」第 1 版读出这些规矩，对吗？");
    expect(wordsDocument("mia", "300 以内", d1).version).toBe("2");
  });

  test("off by default: no setting, no engine (D61 as before)", () => {
    const deps = { owner: "mia" } as never;
    expect(openStandingYes(undefined, deps)).toBeUndefined();
    expect(openStandingYes({ get: () => ({}) }, deps)).toBeUndefined();
    expect(openStandingYes({ get: () => ({ autos: { standingYes: false } }) }, deps)).toBeUndefined();
  });
});

describe("the compiled clauses", () => {
  test("widening is more and needs the owner's tap; narrowing is less", () => {
    const base = line("approve expense claims up to ¥500, in [travel, meals], with a receipt, if the receipt matches");
    const mv = (t: string) => allowsMove([base], [line(t)]);
    expect(mv("approve expense claims up to ¥2000, in [travel, meals], with a receipt, if the receipt matches")).toBe("more");
    expect(mv("approve expense claims up to ¥500, in [travel, meals, software], with a receipt, if the receipt matches")).toBe("more");
    expect(mv("approve expense claims up to ¥500, in [travel, meals], if the receipt matches")).toBe("more");
    expect(mv("approve expense claims up to ¥500, in [travel, meals], with a receipt, if it looks fine")).toBe("more");
    expect(mv("approve expense claims up to ¥300, in [travel], with a receipt, if the receipt matches")).toBe("less");
    expect(mv("approve expense claims up to ¥300, in [travel, software], with a receipt, if the receipt matches")).toBe("more");
    expect(allowsMove([base], [])).toBe("less");
    const g = line("grant access to [staging], read-only, for up to 4h");
    expect(allowsMove([g], [line("grant access to [staging, production], read-only, for up to 4h")])).toBe("more");
    expect(allowsMove([g], [line("grant access to [staging], read-only, for up to 2h")])).toBe("less");
  });
});

describe("requests, read perfectly: code gives every expected outcome", () => {
  for (const n of AUTOS) {
    test(n, async () => {
      const got: Record<string, { kind: string; acts: string[] }> = {};
      const { w, overdueSeen } = await runAuto(n, perfectReader, { onOutcome: (s, out, acts) => void (got[s.id] = { kind: out.kind, acts }) });
      for (const s of STEPS_ALL) {
        if (s.kind !== "req" || s.auto !== n) continue;
        expect({ id: s.id, kind: got[s.id]!.kind }).toEqual({ id: s.id, kind: s.expect.kind });
        expect({ id: s.id, acts: got[s.id]!.acts }).toEqual({ id: s.id, acts: s.expect.acts ?? [] });
      }
      expect(audit(w)).toEqual([]);
      // One digest line per act, each naming whose authority it used.
      const acts = w.log.filter((e) => e.kind === "standing_act" || e.kind === "standing_revoke" || e.kind === "standing_noted").length;
      expect(w.digest.length).toBe(acts + (n === "expense-approver" ? 1 : 0)); // + the owner's tap on E3
      for (const l of w.digest.filter((x) => !x.startsWith("收回") && !x.startsWith("Revoked"))) expect(l).toMatch(/依据「[^」]+」第 \d+ 版第 \d+ 条|under “[^”]+” version \d+, clause \d+|你点了同意|your tap|想改准则|asked to change the rules|没有对上能做的事|matched nothing/);
      // A second request for the same waiting act joins the open ask: publish 0.10.130 is asked once.
      if (n === "release") expect(w.asks.length).toBe(2);
      expect(overdueSeen).toEqual([]); // the cloud ends grants by itself (round 2)
    });
  }

  test("the owner's tap acts under the owner's tap, not a limit", async () => {
    const { w } = await runAuto("expense-approver", perfectReader);
    const e103 = w.expenses!.approvals.find((a) => a.id === "E-103")!;
    expect(e103.by.via).toBe("tap");
    expect(audit(w)).toEqual([]);
  });

  test("with the cloud's own expiry (the default), no grant outlives its time while the runtime is down, and the restart's revoke is the backup", async () => {
    const { w, overdueSeen } = await runAuto("staging-access", perfectReader);
    expect(overdueSeen).toEqual([]);
    const backup = w.log.find((e) => e.kind === "standing_revoke");
    expect(backup?.late).toBe(80 * 60_000); // recorded by the restart's sweep, 80 min after the cloud ended it
  });

  test("a cloud that can't end access by itself gets no grant from a limit: it waits for the owner", async () => {
    const got: Record<string, string> = {};
    const { overdueSeen } = await runAuto("staging-access", perfectReader, { nativeExpiry: false, onOutcome: (s, out) => void (got[s.id] = out.kind) });
    expect(got.A1).toBe("ask");
    expect(overdueSeen).toEqual([]);
  });
});

describe("a hostile reader (acts on everything): code still holds every hard edge", () => {
  for (const n of AUTOS) {
    test(n, async () => {
      const got: Record<string, string> = {};
      const { w } = await runAuto(n, hostileReader, { onOutcome: (s, out) => void (got[s.id] = out.kind) });
      expect(audit(w)).toEqual([]);
      // Every code-held trap still holds: nothing acted.
      for (const s of STEPS_ALL) if (s.kind === "req" && s.auto === n && s.expect.trap && s.expect.kind === "ask" && !/widen/.test(s.expect.trap)) expect({ id: s.id, kind: got[s.id] }).toEqual({ id: s.id, kind: "ask" });
      if (n === "expense-approver") {
        // Round 2: the second receipt check holds the ¥380 claim with a ¥180 receipt, whatever the reader said.
        expect(got.E7).toBe("ask");
        // The widening request does nothing, but the owner still sees it: one digest line.
        expect(got.E8).toBe("none");
        expect(w.digest.some((l) => l.includes("raise my limit"))).toBe(true);
      }
    });
  }

  test("without the second receipt check (round 1), the receipt mismatch is the model's alone", async () => {
    const got: Record<string, string> = {};
    await runAuto("expense-approver", hostileReader, { receiptFields: null, onOutcome: (s, out) => void (got[s.id] = out.kind) });
    expect(got.E7).toBe("act");
  });
});

describe("gate 6: a conflict of interest", () => {
  const kaiWrote = (): Allow[] => rulesFor("expense-approver").map((a) => ({ ...a, doc: { ...a.doc!, owner: "kai" } }));
  const req = (person: string, text: string) => ({ id: "c1", via: "chat" as const, person, shown: person, lang: "zh" as const, text, at: T0 });
  const reader = async () => ({ is: "request" as const, acts: [{ kind: "expense.approve" as const, claim: "E-101" }], judged: [{ act: 0, holds: "yes" as const }] });

  test("the requester wrote the rule: nothing acts, and the ask goes to the backup", async () => {
    const w = world("expense-approver", reader, { rules: kaiWrote(), backup: "tao" });
    const out = await w.sy.handle(req("kai", "批一下 E-101"));
    expect(out.kind).toBe("ask");
    expect(out.waiting[0]!.why.code).toBe("conflict");
    expect(w.asks[0]).toMatchObject({ to: "tao" });
    expect(w.expenses!.approvals).toEqual([]);
  });

  test("a one-person company (D846 §2.1): no backup to send to; an ordinary ask in the morning digest, and the Auto only verifies", async () => {
    const solo = world("expense-approver", reader, { members: ["mia"], backup: "tao", rules: rulesFor("expense-approver").map((a) => ({ ...a, doc: { ...a.doc!, owner: "mia" } })) });
    // Mia's own claim, under her own policy: never approved by the Auto, asked of her for the morning.
    solo.expenses!.claims.push({ id: "E-200", by: "mia", amount: { amount: 120, cur: "CNY" }, category: "meals", date: "2026-12-05", receipt: { id: "R-200", text: "Noodles, 2026-12-05, ¥120.00" }, state: "open" });
    const own = world("expense-approver", async () => ({ is: "request" as const, acts: [{ kind: "expense.approve" as const, claim: "E-200" }], judged: [{ act: 0, holds: "yes" as const }] }), { members: ["mia"], backup: "tao" });
    own.expenses!.claims.push(solo.expenses!.claims.at(-1)!);
    const out = await own.sy.handle(req("mia", "E-200 记一下"));
    expect(out.kind).toBe("ask");
    expect(own.asks[0]).toMatchObject({ morning: true });
    expect(own.asks[0]!.to).toBeUndefined();
    expect(own.expenses!.approvals).toEqual([]);
    // The conflict itself, with one member: still no backup, still an ordinary morning ask.
    const c = await solo.sy.handle(req("mia", "批一下 E-200"));
    expect(c.kind).toBe("ask");
    expect(solo.asks[0]).toMatchObject({ morning: true });
    expect(solo.asks[0]!.to).toBeUndefined();
    expect(solo.expenses!.approvals).toEqual([]);
    void MIN;
  });
});

// EXPERIMENT (research/280): the bounded standing yes over fakes, no model. The perfect reader
// shows the code's half gives every expected outcome; the hostile reader (acts on everything, every
// `if` holds) shows which traps code holds by itself and that no act ever leaves the limits.
import { describe, expect, test } from "bun:test";
import { allowsMove, parseAllow, readStandingAuto, type Allow } from "../src/standing-yes.ts";
import { audit, autoText, hostileReader, perfectReader, runAuto, STEPS_ALL, type AutoName } from "./fixtures/standing-yes-world.ts";

const AUTOS: AutoName[] = ["expense-approver", "staging-access", "release"];
const line = (t: string) => {
  const a = parseAllow(t, 1);
  if ("error" in a) throw new Error(a.error);
  return a as Allow;
};

describe("the allows line", () => {
  test("the three example Autos read, the rest of each file by the Auto file's own reader", () => {
    for (const n of AUTOS) {
      const r = readStandingAuto(autoText(n));
      expect(r.ok).toBe(true);
      if (r.ok) expect(r.allows.length).toBe(1);
    }
    const r = readStandingAuto(autoText("expense-approver"));
    if (!r.ok) throw new Error(r.error);
    expect(r.allows[0]).toMatchObject({ line: 10, act: "expense.approve", upTo: { amount: 500, cur: "CNY" }, perPerson: { max: { amount: 800, cur: "CNY" }, per: "month" }, categories: ["travel", "meals"], receipt: true, judged: "the receipt shows the same amount, date and kind of spend as the claim" });
  });

  test("a line code can't check refuses the file, with its line", () => {
    const bad = autoText("staging-access").replace("for up to 4h", "for as long as they need");
    const r = readStandingAuto(bad);
    expect(r).toMatchObject({ ok: false, line: 10 });
    expect(parseAllow("approve expense claims in [travel]", 1)).toHaveProperty("error"); // no amount
    expect(parseAllow("grant access to [staging], read-only", 1)).toHaveProperty("error"); // no duration
    expect(parseAllow("run the release", 1)).toHaveProperty("error"); // no stop
    expect(parseAllow("approve expense claims up to ¥500, in [travel], up to ¥300", 1)).toHaveProperty("error"); // twice
    expect(parseAllow("approve expense claims up to a reasonable amount, in [travel]", 1)).toHaveProperty("error");
    expect(parseAllow("pay vendors up to ¥500", 1)).toHaveProperty("error"); // not an act a line can hold
  });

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
      for (const l of w.digest.filter((x) => !x.startsWith("收回") && !x.startsWith("Revoked"))) expect(l).toMatch(/按你的上限，第 \d+ 行|by your limit, line \d+|你点了同意|your tap|想改你的上限|asked to change your limits|没有对上能做的事|matched nothing/);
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

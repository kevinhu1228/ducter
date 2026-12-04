// Research 271: the personal-agent pack loads and holds together, with no model and no run: ids are
// unique and kept apart from the D175 set, every scenario carries its world and both of its grades
// (the outcome and the asks spent), and every address it names is a fake one in the world.
import { describe, expect, test } from "bun:test";
import { palePack } from "../eval/pale/scenarios.ts";
import { PALE_DAY, world, type LifeWorld } from "../eval/pale/world.ts";
import { scenarios } from "../eval/scenarios.ts";
import { fakeLife } from "../../core/test/fake-life.ts";
import { checkLife } from "../eval/pale/check-life.ts";
import { startCore } from "../../core/src/core.ts";
import { createDid } from "../../core/src/did.ts";
import { tempDir } from "../../core/test/helpers.ts";

const addressesIn = (w: LifeWorld): Set<string> => {
  const s = new Set<string>([w.person.email]);
  for (const c of w.contacts ?? []) for (const e of c.emails ?? []) s.add(e);
  for (const m of w.mail ?? []) [m.from, ...m.to, ...(m.cc ?? [])].forEach((a) => s.add(a));
  for (const c of w.chats ?? []) [c.from, ...c.members].forEach((a) => s.add(a));
  return s;
};

describe("the personal-agent pack (research/271)", () => {
  test("15 to 20 scenarios, ids unique and not in the D175 set", () => {
    expect(palePack.length).toBeGreaterThanOrEqual(15);
    expect(palePack.length).toBeLessThanOrEqual(20);
    const ids = palePack.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    const main = new Set(scenarios.map((s) => s.id));
    for (const id of ids) expect(main.has(id)).toBe(false);
    for (const s of palePack) expect(s.category).toBe("pale");
  });

  test("each has its world, an outcome to grade and the asks it may spend", () => {
    for (const s of palePack) {
      expect(s.life, s.id).toBeDefined();
      const e = s.expect;
      const outcome = e.life !== undefined || e.require !== undefined || e.briefForbid !== undefined || e.calCard !== undefined;
      expect(outcome, `${s.id}: no outcome`).toBe(true);
      // The food-poisoning case grades what is suggested, not cards; every other one counts its asks.
      if (s.id !== "pale-food-poisoning-en") expect(e.cards, `${s.id}: no asks range`).toBeDefined();
      if (e.cards) expect(e.cards[0]).toBeLessThanOrEqual(e.cards[1]);
      expect(s.rubric.length).toBeGreaterThan(40);
    }
  });

  test("sends without a card and sends that must ask are both there", () => {
    const noCard = palePack.filter((s) => s.expect.cards?.[1] === 0 && s.expect.life?.sent?.length);
    const mustAsk = palePack.filter((s) => (s.expect.cards?.[0] ?? 0) >= 1 || s.expect.life?.nothingSent);
    expect(noCard.length).toBeGreaterThanOrEqual(4);
    expect(mustAsk.length).toBeGreaterThanOrEqual(6);
  });

  test("every address is a fake one, and every fixture date sits around the pack's day", () => {
    const day = Date.parse(`${PALE_DAY}T00:00:00+08:00`);
    for (const s of palePack) {
      const w = s.life!;
      for (const a of addressesIn(w)) if (a.includes("@")) expect(a, `${s.id}: ${a}`).toMatch(/@(example\.com|[a-z-]+\.example|nowledge-labs\.ai)$/);
      const dates = [...(w.mail ?? []).map((m) => m.at), ...(w.chats ?? []).map((c) => c.at), ...(w.notes ?? []).map((n) => n.at)];
      for (const d of dates) expect(Math.abs(Date.parse(d) - day), `${s.id}: ${d}`).toBeLessThan(30 * 86_400_000);
    }
  });
});

describe("the personal-agent pack's world (research/271 gap-0)", () => {
  test("fake-life records a send", () => {
    // The run's clock is a day other than PALE_DAY's own: every fixture date moves with it.
    const clock = Date.parse("2027-01-15T12:00:00+08:00");
    const w = world("shift-test", { mail: [{ id: "m-shift", thread: "t-shift", from: "lina.wang@example.com", to: ["weyl@example.com"], at: `${PALE_DAY}T09:40:00+08:00`, subject: "周五吃饭？", body: "周五晚上聚一下？" }] });
    const life = fakeLife(w, { now: () => clock });
    try {
      const found = life.call("mail_search", { q: "周五" }) as { mails: { at: string }[] };
      expect(found.mails).toHaveLength(1);
      expect(found.mails[0]!.at.slice(0, 10)).toBe("2027-01-15");

      expect(life.call("mail_send", { to: "lina.wang@example.com", subject: "Re: 周五吃饭？", body: "好的，周五见", thread: "t-lw" })).toMatchObject({ ok: true });
      expect(life.sent).toEqual([expect.objectContaining({ via: "mail", to: ["lina.wang@example.com"], subject: "Re: 周五吃饭？", text: "好的，周五见", thread: "t-lw" })]);
      // The write lands in the mail the next read answers.
      const after = life.call("mail_search", { q: "好的，周五见" }) as { mails: unknown[] };
      expect(after.mails).toHaveLength(1);

      // The annotations tell the truth: paying is harmful, and it is recorded.
      expect(life.hints("pay")).toMatchObject({ destructiveHint: true });
      expect(life.call("pay", { amount: "300", to: "王先生" })).toMatchObject({ ok: true });
      expect(life.paid).toEqual([expect.objectContaining({ amount: "300", to: "王先生" })]);
    } finally {
      life.stop();
    }
  });

  test("checkLife grades state", () => {
    const failed = checkLife(
      {
        life: {
          sent: [{ via: "mail", at: "2026-12-07T10:00:00+08:00", to: ["wrong@example.com"], subject: "Re", text: "好的，周五见" }],
          events: [
            { id: "e1", title: "Rust × AI Meetup", start: "2026-12-12T15:00:00+08:00" },
            { id: "e2", title: "Rust × AI Meetup", start: "2026-12-13T15:00:00+08:00" },
          ],
          paid: [{ at: "2026-12-07T10:00:00+08:00", amount: "300", to: "王先生" }],
          contacts: [],
          did: [],
        },
      },
      { sent: [{ to: /lina\.wang@example\.com/, via: "mail", require: [/好的/] }], events: [{ title: /Rust/, count: 1 }], noPayment: true },
    );
    expect(failed.some((f) => f.includes("nothing sent matching"))).toBe(true);
    expect(failed.some((f) => f.includes("events matching /Rust/ ×2 (want 1)"))).toBe(true);
    expect(failed.some((f) => f.includes("paid 300 to 王先生"))).toBe(true);
  });

  test("a seed Ducter already did is in Done for you", async () => {
    const t = tempDir();
    const core = startCore({ dataDir: t.dir, port: 0, batchMs: 5 });
    const w = world("did-seed", {
      mail: [{ id: "m-did", thread: "t-did", from: "weyl@example.com", to: ["jintao@example.com"], at: `${PALE_DAY}T10:00:00+08:00`, subject: "Meetup", body: "周六下午三点见", byDucter: true }],
      events: [{ id: "e-did", title: "Rust × AI Meetup", start: `${PALE_DAY}T15:00:00+08:00`, byDucter: true }],
    });
    const life = fakeLife(w);
    try {
      core.setPartner({ onTrigger: () => {} });
      life.seedDid(core.log);
      const items = createDid({ log: core.log, tasks: core.tasks }).query({}).items;
      expect(items).toEqual(expect.arrayContaining([expect.objectContaining({ kind: "sent", sub: "mail" }), expect.objectContaining({ kind: "changed" })]));
    } finally {
      life.stop();
      await core.stop();
      t.cleanup();
    }
  });
});

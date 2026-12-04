// Research 271: the personal-agent pack loads and holds together, with no model and no run: ids are
// unique and kept apart from the D175 set, every scenario carries its world and both of its grades
// (the outcome and the asks spent), and every address it names is a fake one in the world.
import { describe, expect, test } from "bun:test";
import { palePack } from "../eval/pale/scenarios.ts";
import { PALE_DAY, type LifeWorld } from "../eval/pale/world.ts";
import { scenarios } from "../eval/scenarios.ts";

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

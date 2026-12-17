// #781: Your rules kept over weeks: no duplicates by word order, no stale tie, no wiped coverage,
// no lost filters on an About this computer change, and no silent eviction at the cap.
import { afterEach, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openRules, placeRulesFor, ruleFor, RULES_FULL } from "../src/rules.ts";
import { chooseBody } from "../src/candidates.ts";

const dirs: string[] = [];
const fresh = () => {
  const d = mkdtempSync(join(tmpdir(), "ducter-rules-781-"));
  dirs.push(d);
  return openRules(d);
};
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

describe("#781 Your rules", () => {
  test("the same placement work in another order replaces the older rule, never a duplicate", () => {
    const s = fresh();
    s.addWhere({ text: "Web -> box-a", device: "box-a", web: true, kinds: ["errand", "research"], match: ["web", "social.example"] });
    s.addWhere({ text: "Web reordered -> box-a", device: "box-a", web: true, kinds: ["research", "errand"], match: ["social.example", "web"] });
    expect(s.list().map((r) => r.text)).toEqual(["Web reordered -> box-a"]);
  });

  test("a newer, narrower 多放 rule beats an older, broader one for another computer", () => {
    const s = fresh();
    s.addWhere({ text: "Web -> box-a", device: "box-a", web: true });
    s.addWhere({ text: "Social -> box-b", device: "box-b", web: true, match: ["social.example"] });
    const work = { title: "Check social.example feed", kind: "errand" as const };
    expect(placeRulesFor(s.list(), work, { browse: true }).map((r) => r.device)).toEqual(["box-b", "box-a"]);
    const h = { harness: "codex", installed: true, loggedIn: true, canBePartner: true };
    const comps = [
      { id: "local", name: "box-a", home: true, state: "awake", alwaysOn: true, mac: false, harnesses: [h], web: { on: true, where: "ducter" } },
      { id: "dev_b", name: "box-b", home: false, state: "awake", alwaysOn: true, mac: false, harnesses: [h], web: { on: true, where: "ducter" } },
    ];
    const pick = chooseBody({ work, computers: comps as never, needs: { browse: true }, settings: { brain: { harness: "claude-code" }, taskAccounts: {} } as never, rules: s.list() });
    expect(pick && "device" in pick ? pick.device : pick).toBe("box-b");
    expect(pick && "why" in pick ? pick.why.where : undefined).toMatchObject({ kind: "you", text: "Social -> box-b" });
  });

  test("an older rule a newer one replaces is named on the answer, never dropped in silence", () => {
    const s = fresh();
    const old = s.add({ text: "Coding & review -> codex", harness: "codex", match: ["coding", "review"] });
    const r = s.add({ text: "Review -> claude-code", harness: "claude-code", match: ["review", "audit"] });
    expect(r.replaced).toEqual([{ id: old.id, text: "Coding & review -> codex", match: ["coding", "review"] }]);
    expect(ruleFor(s.list(), { title: "review this" })?.harness).toBe("claude-code");
    // Nothing replaced: nothing named.
    expect(s.add({ text: "Coding -> codex", harness: "codex", match: ["coding"] }).replaced).toBeUndefined();
  });

  test("a change from About this computer keeps the kinds and words the rule was narrowed to", () => {
    const s = fresh();
    const orig = s.addWhere({ text: "Social web -> box-b", device: "box-b", web: true, kinds: ["errand"], match: ["social.example"] });
    const edited = s.addWhere({ id: orig.id, text: "Less web work on box-b", device: "box-b", avoid: true, web: true });
    expect(edited.id).toBe(orig.id);
    expect(edited.kinds).toEqual(["errand"]);
    expect(edited.match).toEqual(["social.example"]);
    expect(edited.where?.avoid).toBe(true);
  });

  test("a full list refuses the new rule and keeps the oldest", () => {
    const s = fresh();
    for (let i = 1; i <= 50; i++) s.add({ text: `Rule ${i}`, harness: "codex", match: [`kw${i}`] });
    expect(() => s.add({ text: "Rule 51", harness: "codex", match: ["kw51"] })).toThrow(RULES_FULL);
    expect(() => s.addWhere({ text: "More on box", device: "box" })).toThrow(RULES_FULL);
    expect(s.list().length).toBe(50);
    expect(s.list()[0]?.text).toBe("Rule 1");
    // Saying an existing rule again still works at the cap (it replaces, nothing grows).
    s.add({ text: "Rule 1 again", harness: "claude-code", match: ["kw1"] });
    expect(s.list().length).toBe(50);
  });
});

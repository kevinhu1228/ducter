// D965: the stand-in's invariants, as code holds them (the model judges the rest).
import { expect, test } from "bun:test";
import { parseStandIn, quoteHolds, standInActs, standInHolds, standInNarrowed, type StandInGround } from "../src/stand-in.ts";

const said: StandInGround[] = [{ source: "said", text: "Siwei（wey-gu 本人） 在 #release：网站 pr 请你直接创建然后合并，别等别人", where: "thread" }];
const verdict = (o: Record<string, unknown>) => parseStandIn(JSON.stringify({ outcome: "already_answered", touches: [], answer: "直接创建并合并。", quote: "网站 pr 请你直接创建然后合并", ...o }));

test("a quote holds only when it is the person's own words, width and punctuation aside", () => {
  expect(quoteHolds("网站 pr 请你直接创建然后合并，别等别人", said)).toBe(said[0]);
  expect(quoteHolds("网站PR请你直接创建然后合并", said)).toBe(said[0]);
  expect(quoteHolds("网站 pr 请你直接创建…别等别人", said)).toBe(said[0]);
  expect(quoteHolds("网站 pr 可以直接合并", said)).toBeUndefined();
  expect(quoteHolds("", said)).toBeUndefined();
});

test("an unknown touch counts as one: the verdict never acts", () => {
  expect(parseStandIn(JSON.stringify({ outcome: "already_answered", touches: ["something_new"], answer: "x", quote: "y" }))!.touches).toContain("waive_or_risk");
  expect(standInHolds(verdict({ touches: ["money"] }), said, ["already_answered"])).toEqual({ ok: false, why: "touches" });
});

test("phase 1 acts on already_answered only; off acts on nothing", () => {
  expect(standInActs(undefined)).toEqual(["already_answered"]);
  expect(standInActs({ off: true })).toEqual([]);
  expect(standInHolds(verdict({ outcome: "reversible_default" }), said, standInActs(undefined))).toEqual({ ok: false, why: "mandate" });
  expect(standInHolds(verdict({ outcome: "only_owner" }), said, standInActs(undefined))).toEqual({ ok: false, why: "only_owner" });
  expect(standInHolds(verdict({}), said, standInActs({ off: true })).ok).toBe(false);
  const ok = standInHolds(verdict({}), said, standInActs(undefined));
  expect(ok).toMatchObject({ ok: true, answer: "直接创建并合并。", on: said[0] });
});

test("the guard: two of the last five taken back", () => {
  expect(standInNarrowed([{ undone: true }])).toBe(false);
  expect(standInNarrowed([{ undone: true }, { undone: false }, { undone: true }])).toBe(true);
  expect(standInNarrowed([{ undone: true }, { undone: false }, { undone: false }, { undone: false }, { undone: false }, { undone: true }])).toBe(false);
});

test("text that isn't JSON is no verdict", () => {
  expect(parseStandIn("I think yes")).toBeUndefined();
  expect(standInHolds(undefined, said, ["already_answered"])).toEqual({ ok: false, why: "no_verdict" });
});

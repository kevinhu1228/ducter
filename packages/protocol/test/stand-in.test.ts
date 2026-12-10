// D965: the stand-in's invariants, as code holds them (the model judges the rest).
import { expect, test } from "bun:test";
import { parseStandIn, quoteHolds, standInActs, standInHolds, standInKind, standInNarrowed, standInRung, standInMoves, standInOffers, standInSame, standInRevealWords, type StandInGround, type StandInRecordEntry } from "../src/stand-in.ts";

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

test("on, it may act on already_answered and (D967, a raised kind only) an undoable default; off acts on nothing", () => {
  expect(standInActs(undefined)).toEqual(["already_answered", "reversible_default"]);
  expect(standInActs({ off: true })).toEqual([]);
  // A default without its step and way back never holds (the ladder decides whether one acts at all).
  expect(standInHolds(verdict({ outcome: "reversible_default" }), said, standInActs(undefined))).toEqual({ ok: false, why: "not_step" });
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

test("D967: a memory alone is never a quote; the person's own words or a rule are", () => {
  const v = parseStandIn(JSON.stringify({ outcome: "already_answered", kind: "k", touches: [], answer: "继续。", quote: "macOS 验过就继续" }));
  const mem: StandInGround = { source: "memory", text: "发布策略: macOS 验过就继续", id: "mem:1" };
  expect(standInHolds(v, [mem], ["already_answered"])).toEqual({ ok: false, why: "quote" });
  const said: StandInGround = { source: "said", text: "macOS 验过就继续", id: "log:7" };
  expect(standInHolds(v, [mem, said], ["already_answered"])).toMatchObject({ ok: true, on: { id: "log:7" } });
});

test("D967: the ladder per kind: where a kind starts, down on a take-back, up on the person's tap, the never-list capped", () => {
  expect(standInRung({ outcome: "already_answered", record: [] })).toBe(2);
  expect(standInRung({ outcome: "reversible_default", record: [] })).toBe(0);
  expect(standInRung({ outcome: "already_answered", record: [{ undone: false }, { undone: true }] })).toBe(1);
  expect(standInRung({ outcome: "reversible_default", record: [{ up: true }, { up: true }] })).toBe(2);
  expect(standInRung({ outcome: "already_answered", record: [{ up: true }, { up: true }] })).toBe(3);
  expect(standInRung({ outcome: "already_answered", touches: ["money"], record: [{ up: true }] })).toBe(1);
  expect(standInRung({ outcome: "already_answered", record: [{ undone: true }, { undone: true }, { undone: true }] })).toBe(0);
  expect(standInKind("  发版里 等不等  某个平台 ")).toBe("发版里 等不等 某个平台");
  expect(parseStandIn(JSON.stringify({ outcome: "only_owner", kind: "Ｋind" }))?.kind).toBe("Ｋind");
});

test("D967: the offer to raise a kind: three scored agreements since the last move, none differing; never capped, never at Answers", () => {
  const ok = (n: number): StandInRecordEntry[] => Array.from({ length: n }, (_, i) => ({ at: `2026-12-0${i + 1}`, scored: true as const, matched: true, rung: 0 as const }));
  expect(standInOffers({ rung: 0, record: ok(2) })).toBe(false);
  expect(standInOffers({ rung: 0, record: ok(3) })).toBe(true);
  expect(standInOffers({ rung: 0, record: [...ok(3), { at: "2026-12-09", scored: true, matched: false, rung: 0 }] })).toBe(false);
  expect(standInOffers({ rung: 1, record: [...ok(3), { at: "2026-12-09", up: true }] })).toBe(false);
  expect(standInOffers({ rung: 0, capped: true, record: ok(5) })).toBe(false);
  expect(standInOffers({ rung: 2, record: ok(5) })).toBe(false);
  // A differing answer counts against the kind only once it is Prepared or above.
  expect(standInMoves([{ at: "a", scored: true, matched: false, rung: 0 }, { at: "b", scored: true, matched: false, rung: 1 }, { at: "c", up: true }, { at: "d", down: true }, { at: "e", answered: true, undone: true }])).toEqual([{ undone: true }, { up: true }, { undone: true }, { undone: true }]);
  expect(standInSame('{"same": false}')).toBe(false);
  expect(() => standInSame("maybe")).toThrow();
});

test("D967 phase 2: a default holds only as a step with its way back; it rests on no quote", () => {
  const v = (x: Record<string, unknown>) => parseStandIn(JSON.stringify({ outcome: "reversible_default", kind: "k", touches: [], answer: "用 pnpm。", quote: "", ...x }));
  const acts = standInActs(undefined);
  expect(standInHolds(v({ step: "step", undo: "删掉 lockfile 改动" }), [], acts)).toMatchObject({ ok: true, undo: "删掉 lockfile 改动", quote: "" });
  expect(standInHolds(v({ step: "wait", undo: "x" }), [], acts)).toEqual({ ok: false, why: "not_step" });
  expect(standInHolds(v({ undo: "x" }), [], acts)).toEqual({ ok: false, why: "not_step" });
  expect(standInHolds(v({ step: "step" }), [], acts)).toEqual({ ok: false, why: "no_undo" });
  expect(standInHolds(v({ step: "step", undo: "x", touches: ["money"] }), [], acts)).toEqual({ ok: false, why: "touches" });
  expect(standInHolds(v({ step: "step", undo: "x" }), [], standInActs({ off: true }))).toEqual({ ok: false, why: "mandate" });
  expect(v({ step: "nonsense" })?.step).toBeUndefined();
});

test("D967: a default never sets a value only the person chooses: owner_value, and a figure their words don't hold", () => {
  const v = (x: Record<string, unknown>) => parseStandIn(JSON.stringify({ outcome: "reversible_default", kind: "k", touches: [], answer: "开一个只改版本号的 PR，先不合。", quote: "", step: "step", undo: "关掉 PR", ...x }));
  const acts = standInActs(undefined);
  const said = [{ source: "said" as const, text: "用新的吧，之前那个不搞了" }];
  expect(standInHolds(v({ touches: ["owner_value"] }), said, acts)).toEqual({ ok: false, why: "touches" });
  expect(standInHolds(v({ answer: "按 0.10.134 开一个只改版本号的 PR，先不合。" }), said, acts)).toEqual({ ok: false, why: "new_value" });
  expect(standInHolds(v({ answer: "按 0.10.134 开一个只改版本号的 PR，先不合。" }), [{ source: "said", text: "就发 0.10.134" }], acts).ok).toBe(true);
  expect(standInHolds(v({}), said, acts).ok).toBe(true);
  expect(standInRung({ outcome: "reversible_default", touches: ["owner_value"], record: [{ up: true }, { up: true }, { up: true }] })).toBe(1);
});

test("D967 the reveal's words: one kind is one sentence; several are a line each, n of m", () => {
  const two = { kinds: [{ kind: "包管理器", matched: 3, offer: true as const }, { kind: "等不等 Windows", matched: 1 }], missed: [{ kind: "等不等 Windows", n: 1 }] };
  expect(standInRevealWords(two, "zh")).toBe("这几天你答的，和我想的对一下：  \n「包管理器」：3 次里 3 次一样  \n「等不等 Windows」：2 次里 1 次一样\n\n要把哪类交给我先备好或直接答，点下面就行；不点，我就还是只看着。");
  expect(standInRevealWords(two, "en")).toContain("“等不等 Windows”: 1 of 2 the same");
  expect(standInRevealWords({ kinds: [], missed: [{ kind: "合并", n: 2 }] }, "zh")).toBe("这几天你答了 2 次「合并」，一次都没跟我想的一样。");
});

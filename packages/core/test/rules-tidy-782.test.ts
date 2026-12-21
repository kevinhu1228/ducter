// D1086 (#782): rules worth tidying are named by code facts, said quietly on their rows and to the
// partner: a computer that is gone, and a rule a newer one says exactly again.
import { expect, test } from "bun:test";
import type { RuleView } from "@ducter/protocol";
import { tidyRules } from "../src/rules.ts";

const r = (id: string, o: Partial<RuleView>): RuleView => ({ id, text: id, harness: "codex", match: [], createdAt: "2026-12-01T00:00:00Z", ...o });
const comps = [{ id: "local", name: "MacBook", home: true }, { id: "w1", name: "Hetzner Server", aliases: ["hel"] }];

test("a rule for a computer that is gone says so; one for a computer still here, by name, id or old name, doesn't", () => {
  const out = tidyRules([r("a", { device: "old-mini", kinds: ["code"] }), r("b", { device: "hetzner server", kinds: ["code"] }), r("c", { device: "hel", kinds: ["errand"] }), r("d", { device: "local", kinds: ["writing"] })], comps);
  expect(out.map((x) => x.tidy ?? "")).toEqual(["gone", "", "", ""]);
});

test("with no computers known yet, nothing is called gone", () => {
  expect(tidyRules([r("a", { device: "old-mini", kinds: ["code"] })], undefined)[0]!.tidy).toBeUndefined();
  expect(tidyRules([r("a", { device: "old-mini", kinds: ["code"] })], [])[0]!.tidy).toBeUndefined();
});

test("the same rule twice: the older is marked, the newer kept; words in another order are the same", () => {
  const out = tidyRules([r("old", { match: ["后端", "backend"] }), r("other", { match: ["前端"] }), r("new", { match: ["backend", "后端"] })], comps);
  expect(out.map((x) => [x.id, x.tidy ?? ""])).toEqual([["old", "same"], ["other", ""], ["new", ""]]);
});

test("a never rule and a rule for the same work are not the same", () => {
  const out = tidyRules([r("go", { kinds: ["errand"] }), r("no", { kinds: ["errand"], never: true })], comps);
  expect(out.every((x) => !x.tidy)).toBe(true);
});

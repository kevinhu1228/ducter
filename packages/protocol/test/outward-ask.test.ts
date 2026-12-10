// D746: what a card's Go would send to other people, read from its words. The Mac reads the same
// fixture in store/outward_ask_test.go, so the two ports can never disagree.
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { outwardChoice } from "../src/outward-ask.ts";

interface Fixture {
  cases: { question: string; goLabel: string; outward: boolean }[];
}

const f = JSON.parse(readFileSync(join(import.meta.dir, "../fixtures/outward-ask.json"), "utf8")) as Fixture;

test("the shared words of an outward Go: a push, a PR, a post, a comment, a reply, a merge", () => {
  for (const c of f.cases) expect({ question: c.question, outward: outwardChoice(c.question, c.goLabel) }).toEqual({ question: c.question, outward: c.outward });
});

test("either half is enough: the Go button alone can name the outward act", () => {
  expect(outwardChoice("要现在继续吗？", "发出去")).toBe(true);
  expect(outwardChoice("现在把分支推上去吗？")).toBe(true);
});

test("words that are missing say nothing", () => {
  expect(outwardChoice(undefined, "")).toBe(false);
  expect(outwardChoice()).toBe(false);
});

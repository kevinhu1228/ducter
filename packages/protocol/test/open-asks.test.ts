// D608: one predicate for "a question still waits on the person", read by the needs-you count
// and every list. The Mac reads the same fixture in store/open_asks_test.go.
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ASK_FIELDS, askOpen, goInRow, settlesByDefault } from "../src/open-asks.ts";

interface Fixture {
  now: string;
  cases: { name: string; decision: Parameters<typeof askOpen>[0]; state?: Parameters<typeof askOpen>[1]; open: boolean }[];
}

const f = JSON.parse(readFileSync(join(import.meta.dir, "../fixtures/open-asks.json"), "utf8")) as Fixture;
const now = Date.parse(f.now);

test("the shared open predicate: offers, put-off questions and due defaults are never needs-you", () => {
  for (const c of f.cases) expect({ name: c.name, open: askOpen(c.decision, { ...c.state, now }) }).toEqual({ name: c.name, open: c.open });
});

test("a Hold default settles at its time even when the card is not reversible; a Go default only when it is", () => {
  expect(settlesByDefault({ defaultOption: "hold", defaultAt: "2026-11-23T09:00:00.000Z", reversible: false })).toBe(true);
  expect(settlesByDefault({ defaultOption: "go", defaultAt: "2026-11-23T09:00:00.000Z", reversible: false })).toBe(false);
  expect(settlesByDefault({ defaultOption: "go", defaultAt: "2026-11-23T09:00:00.000Z", reversible: true })).toBe(true);
  expect(settlesByDefault({ defaultOption: "hold" })).toBe(false);
});

test("D1154: a row's button is only for a recommended choice that can be undone and holds nothing more to read", () => {
  const { cases } = JSON.parse(readFileSync(join(import.meta.dir, "../fixtures/row-asks.json"), "utf8")) as { cases: { name: string; decision: Parameters<typeof goInRow>[0]; go: boolean }[] };
  for (const c of cases) expect({ name: c.name, go: goInRow(c.decision) }).toEqual({ name: c.name, go: c.go });
  expect(cases.filter((c) => c.go).length).toBeGreaterThan(0);
});

test("D1154: any field that makes the card more than its question is read first, and words decide nothing", () => {
  const plain = { decisionId: "d", taskId: "t", question: "Keep the old iterator for a release?", goLabel: "Keep it", defaultOption: "go" as const, reversible: true };
  expect(goInRow(plain)).toBe(true);
  expect(goInRow({ ...plain, question: "The branch is 23 commits behind; rebase before the merge?" })).toBe(true);
  const read = Object.entries(ASK_FIELDS).filter(([, v]) => v === "read").map(([k]) => k);
  expect(read.length).toBeGreaterThan(40);
  for (const k of read) for (const v of [{}, ["x"], "x", true]) expect({ k, v, go: goInRow({ ...plain, [k]: v } as never) }).toEqual({ k, v, go: false });
});

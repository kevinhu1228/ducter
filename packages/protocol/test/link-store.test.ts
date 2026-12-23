import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtempSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ANSWER_KEEP_MS, openLinkStore } from "../src/link-store.ts";

let dir: string;
beforeEach(() => void (dir = mkdtempSync(join(tmpdir(), "ducter-link-"))));
afterEach(() => rmSync(dir, { recursive: true, force: true }));

test("the journal numbers each session's frames, keeps them until acknowledged, and survives its process", () => {
  const path = join(dir, "link.db");
  let s = openLinkStore(path);
  expect([s.journal.append("a", { x: 1 }), s.journal.append("a", { x: 2 }), s.journal.append("b", { x: 9 }), s.journal.append("a", { x: 3 })]).toEqual([1, 2, 1, 3]);
  expect(statSync(path).mode & 0o777).toBe(0o600);
  s.close();
  s = openLinkStore(path);
  expect(s.journal.since("a", 1)).toEqual([{ n: 2, frame: { x: 2 } }, { n: 3, frame: { x: 3 } }]);
  s.journal.ack("a", 3);
  expect(s.journal.since("a", 0)).toEqual([]);
  expect(s.journal.bytes("a")).toBe(0);
  // A number is never used twice, even when everything before it was acknowledged and deleted.
  expect(s.journal.append("a", { x: 4 })).toBe(4);
  expect(s.journal.keys().sort()).toEqual(["a", "b"]);
  s.journal.forget("b");
  expect(s.journal.keys()).toEqual(["a"]);
  s.close();
});

test("the ledger runs a request once: running, done with its answer, or interrupted by a restart", () => {
  const path = join(dir, "link.db");
  let t = 1_000_000;
  let s = openLinkStore(path, { boot: "one", now: () => t });
  expect(s.ledger.begin("r1", "merge")).toEqual({ state: "new" });
  expect(s.ledger.begin("r1", "merge")).toEqual({ state: "running" });
  s.ledger.done("r1", { ok: true });
  expect(s.ledger.begin("r1", "merge")).toEqual({ state: "done", answer: { ok: true } });
  s.ledger.begin("r2", "merge");
  s.close();
  s = openLinkStore(path, { boot: "two", now: () => t });
  expect(s.ledger.begin("r1", "merge")).toEqual({ state: "done", answer: { ok: true } });
  expect(s.ledger.begin("r2", "merge")).toEqual({ state: "interrupted" });
  s.close();
  t += ANSWER_KEEP_MS + 1;
  s = openLinkStore(path, { boot: "three", now: () => t });
  expect(s.ledger.begin("r1", "merge")).toEqual({ state: "new" });
  s.close();
});

// D948 (#541): the default partner's spine is its own: no ids under another partner's prefix,
// and no epoch that absorbed their parts. Each wrapper still knows every id the raw table holds.
import { afterEach, expect, test } from "bun:test";
import { join } from "node:path";
import { openLog, type SqliteLog } from "../src/log.ts";
import { defaultSpine, scopedSpine } from "../src/partner-view.ts";
import { tempDir } from "./helpers.ts";

const logs: { log: SqliteLog; cleanup: () => void }[] = [];

afterEach(() => {
  for (const x of logs.splice(0)) {
    x.log.close();
    x.cleanup();
  }
});

function store() {
  const t = tempDir();
  const log = openLog({ path: join(t.dir, "ducter.db"), persona: "default" });
  logs.push({ log, cleanup: t.cleanup });
  return log.spine;
}

test("the default's list hides another partner's rows and any epoch that absorbed them", () => {
  const raw = store();
  raw.freeze({ id: "S0001", kind: "segment", fromSeq: 1, toSeq: 1, body: {} });
  raw.freeze({ id: "S0002", kind: "segment", fromSeq: 2, toSeq: 2, body: {} });
  raw.freeze({ id: "S0003", kind: "segment", fromSeq: 3, toSeq: 3, body: {} });
  raw.freeze({ id: "p2/S0001", kind: "segment", fromSeq: 4, toSeq: 4, body: {} });
  raw.freeze({ id: "p3/S0001", kind: "segment", fromSeq: 5, toSeq: 5, body: {} });
  // The duplicate id and the count both say this epoch took parts that were not the default's.
  raw.freeze({ id: "E0001", kind: "epoch", fromSeq: 1, toSeq: 2, body: { segments: ["S0001", "S0002", "S0001", "S0001"] } });

  const own = defaultSpine(raw);
  expect(own.list().map((r) => r.id)).toEqual(["S0001", "S0002", "S0003"]);
  expect(own.list().some((r) => r.id.includes("/"))).toBe(false);
  expect(scopedSpine(raw, "p2").list().map((r) => ({ id: r.id, fromSeq: r.fromSeq }))).toEqual([{ id: "S0001", fromSeq: 4 }]);

  // A clean epoch over exactly the default's segments inside its range stays.
  raw.freeze({ id: "E0002", kind: "epoch", fromSeq: 2, toSeq: 3, body: { segments: ["S0002", "S0003"] } });
  expect(defaultSpine(raw).list().map((r) => r.id)).toContain("E0002");
});

test("has() answers through the raw store, the default wrapper and a partner's prefix", () => {
  const raw = store();
  raw.freeze({ id: "S0001", kind: "segment", fromSeq: 1, toSeq: 1, body: {} });
  raw.freeze({ id: "p2/S0001", kind: "segment", fromSeq: 2, toSeq: 2, body: {} });
  raw.freeze({ id: "E0001", kind: "epoch", fromSeq: 1, toSeq: 1, body: { segments: ["S0001", "p2/S0001"] } });

  expect(raw.has?.("S0001")).toBe(true);
  expect(raw.has?.("p2/S0001")).toBe(true);
  expect(raw.has?.("S9999")).toBe(false);
  // The default wrapper delegates to the raw table: an id hidden from its list still exists.
  expect(defaultSpine(raw).has?.("p2/S0001")).toBe(true);
  expect(defaultSpine(raw).has?.("E0001")).toBe(true);
  expect(scopedSpine(raw, "p2").has?.("S0001")).toBe(true);
  expect(scopedSpine(raw, "p2").has?.("S0002")).toBe(false);
});

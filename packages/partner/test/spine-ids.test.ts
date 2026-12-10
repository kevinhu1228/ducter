// D948 (#541): digest ids count what this partner can see, and skip ids the raw table still
// holds; the default's watermark follows its own rows, not another partner's later digest.
import { afterEach, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { LogEvent } from "../../protocol/src/index.ts";
import { defaultSpine } from "../../core/src/partner-view.ts";
import { createSpine, memorySpineStore } from "../src/spine/spine.ts";
import type { DigestWriter } from "../src/spine/writer.ts";
import { FakeClock, fakeCore } from "./fakes.ts";

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

const line = (e: LogEvent) => (e.body as { text?: string }).text ?? null;

const segment = (id: string, from: number, to: number) => ({
  v: 1,
  id,
  from,
  to,
  t0: "2026-11-08T14:00:00.000Z",
  t1: "2026-11-08T14:00:00.000Z",
  srcTokens: 1,
  writer: "test",
  toc: [],
  decisions: [],
  superseded: [],
  anchors: [],
  opened: [],
  closed: [],
  windows: [],
  narrative: "",
});

function writer(): DigestWriter & { calls: Parameters<DigestWriter["write"]>[0][] } {
  const calls: Parameters<DigestWriter["write"]>[0][] = [];
  return {
    name: "test",
    calls,
    async write(i) {
      calls.push(i);
      return JSON.stringify({
        toc: [{ from: i.from, to: i.to, gist: "a part", keys: i.mustKeep }],
        decisions: [],
        superseded: [],
        anchors: [],
        opened: [],
        closed: [],
        narrative: "A part.",
      });
    },
  };
}

test("the next S/E ids are the highest visible number + 1, skipping a hidden frozen id", async () => {
  const dir = mkdtempSync(join(tmpdir(), "ducter-spine-ids-"));
  dirs.push(dir);
  const clock = new FakeClock();
  const fc = fakeCore(clock, dir);
  fc.core.log.append({ stream: "channel", origin: "user", kind: "user_msg", body: { text: "old question" } });
  fc.core.log.append({ stream: "channel", origin: "partner", kind: "ai_msg", body: { text: "old answer" } });

  const raw = memorySpineStore();
  raw.freeze({ id: "S0001", kind: "segment", fromSeq: 1, toSeq: 1, body: segment("S0001", 1, 1) });
  raw.freeze({ id: "S0029", kind: "segment", fromSeq: 2, toSeq: 2, body: segment("S0029", 2, 2) });
  // Ends long after the default's rows: if the watermark saw it, the new turn would start at #100.
  raw.freeze({ id: "p2/S0001", kind: "segment", fromSeq: 3, toSeq: 100, body: segment("p2/S0001", 3, 100) });
  // Hidden from the default's list, still frozen in the table: the next epoch must not reuse E0001.
  raw.freeze({ id: "E0001", kind: "epoch", fromSeq: 1, toSeq: 1, body: { segments: ["S0001", "p2/S0001"] } });

  fc.core.log.append({ stream: "channel", origin: "user", kind: "user_msg", body: { text: "new question" } });
  fc.core.log.append({ stream: "channel", origin: "partner", kind: "ai_msg", body: { text: "new answer" } });

  const w = writer();
  const spine = createSpine({
    log: fc.core.log,
    store: defaultSpine(raw),
    writer: w,
    line,
    now: clock.now,
    cut: { hiTokens: 1, loTokens: 0, minTokens: 1, quietMs: 0, gapMs: 0 },
    epochAfter: 2,
    epochSize: 2,
  });
  await spine.poke();

  expect(w.calls.map((c) => ({ id: c.id, from: c.from, to: c.to }))).toEqual([{ id: "S0030", from: 3, to: 4 }]);
  expect(raw.records.some((r) => r.id === "S0030")).toBe(true);
  expect(raw.records.some((r) => r.id === "E0002")).toBe(true);
  expect(raw.records.some((r) => r.id === "E0003")).toBe(false);
  expect(defaultSpine(raw).list().map((r) => r.id)).not.toContain("E0001");
});

test("a four-digit id counts in full: after S1234 comes S1235", async () => {
  const dir = mkdtempSync(join(tmpdir(), "ducter-spine-ids-"));
  dirs.push(dir);
  const clock = new FakeClock();
  const fc = fakeCore(clock, dir);
  fc.core.log.append({ stream: "channel", origin: "user", kind: "user_msg", body: { text: "old question" } });
  const raw = memorySpineStore();
  raw.freeze({ id: "S1234", kind: "segment", fromSeq: 1, toSeq: 1, body: segment("S1234", 1, 1) });
  fc.core.log.append({ stream: "channel", origin: "user", kind: "user_msg", body: { text: "new question" } });
  fc.core.log.append({ stream: "channel", origin: "partner", kind: "ai_msg", body: { text: "new answer" } });
  const w = writer();
  const spine = createSpine({ log: fc.core.log, store: defaultSpine(raw), writer: w, line, now: clock.now, cut: { hiTokens: 1, loTokens: 0, minTokens: 1, quietMs: 0, gapMs: 0 }, epochAfter: 99, epochSize: 2 });
  await spine.poke();
  expect(w.calls.map((c) => c.id)).toEqual(["S1235"]);
});

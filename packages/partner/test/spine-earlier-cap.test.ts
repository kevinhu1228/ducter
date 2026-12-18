// D1024: a rebuilt session's digests stay within their share; older parts shrink, none is dropped.
import { expect, test } from "bun:test";
import { renderEarlier } from "../src/spine/spine.ts";
import { estTokens } from "../src/spine/segment.ts";
import { renderDigest, type AnyDigest } from "../src/spine/digest.ts";

const part = (i: number): AnyDigest =>
  ({
    kind: "segment",
    id: `S${String(i).padStart(4, "0")}`,
    from: i * 100,
    to: i * 100 + 99,
    t0: "2026-12-01T00:00:00Z",
    t1: "2026-12-01T01:00:00Z",
    toc: [{ from: i * 100, to: i * 100 + 99, gist: `发布 Mem 0.10.${i} 并核对 TestFlight`, keys: ["Mem", "TestFlight"] }],
    decisions: [],
    superseded: [],
    anchors: Array.from({ length: 6 }, (_, k) => ({ at: i * 100 + k, quote: `这一段是第 ${i} 部分里用户自己说过的很长的一句话，第 ${k} 条，用来把它撑大一些。` })),
    opened: [],
    closed: [],
    narrative: "做了很多事。".repeat(40),
  }) as unknown as AnyDigest;

test("D1024: the digests fit their cap; the newest stay whole, every part keeps its heading", () => {
  const ds = Array.from({ length: 40 }, (_, i) => part(i + 1));
  const whole = ds.map(renderDigest).join("\n\n");
  const cap = 3_000;
  expect(estTokens(whole)).toBeGreaterThan(cap * 3);
  const out = renderEarlier(ds, cap);
  expect(estTokens(out)).toBeLessThanOrEqual(cap * 1.2);
  expect(out).toContain(`${ds[0]!.id}–`); // the oldest still named, in the one line of older parts
  expect(out.endsWith(renderDigest(ds[ds.length - 1]!))).toBe(true); // the newest whole
  expect(out).toContain("log_search finds");
});

test("D1024: under the cap nothing changes", () => {
  const ds = [part(1), part(2)];
  expect(renderEarlier(ds, 1_000_000)).toBe(ds.map(renderDigest).join("\n\n"));
});

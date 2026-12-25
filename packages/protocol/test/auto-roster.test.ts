// D1153: the Auto page is who is on duty. The Mac's port passes the same cases
// (apps/desktop/internal/protocol/autoroster_test.go, fixtures/auto-roster.json).
import { expect, test } from "bun:test";
import fixture from "../fixtures/auto-roster.json";
import { autoRoster, autoRow, autosOnDuty, sentenceOf } from "../src/auto-roster.ts";

for (const c of fixture.rows) test(`row: ${c._}`, () => expect(autoRow(c.keep as never)).toEqual(c.want as never));

for (const c of fixture.pages)
  test(`page: ${c._}`, () => {
    const p = autoRoster(c.keeps as never[], c.order);
    const ids = (xs: { row: { id: string } }[]) => xs.map((x) => x.row.id);
    expect({ rows: ids(p.rows), paused: ids(p.paused), onDuty: p.onDuty, needs: p.needs, bad: p.bad }).toEqual(c.want);
    expect(autosOnDuty(c.keeps as never[])).toBe(c.want.onDuty);
  });

const none = undefined;
for (const [text, want] of [
  ["state: OPEN", none],
  ['{"state":"OPEN","mergeable":"MERGEABLE"}', none],
  ['{\n  "state": "OPEN"\n}', none],
  ["state: OPEN, mergeable: MERGEABLE", none],
  ["exit=0", none],
  ["OPEN", none],
  ["https://github.com/acme/shop/pull/12", none],
  ["/Users/a/out/report.md", none],
  ["device:asleep:mini", none],
  ["", none],
  [undefined, none],
  ["state: OPEN\n#12 is waiting for a review.", "#12 is waiting for a review."],
  ["## Merged three pull requests", "Merged three pull requests"],
  ["**今天** 整理出五条，第一条最值得看。", "今天 整理出五条，第一条最值得看。"],
  ["没有新变化", "没有新变化"],
  ["Nothing new today", "Nothing new today"],
  ["CI: all green on #12, nothing left to do", "CI: all green on #12, nothing left to do"],
] as const)
  test(`a sentence: ${JSON.stringify(text)}`, () => expect(sentenceOf(text)).toBe(want as never));

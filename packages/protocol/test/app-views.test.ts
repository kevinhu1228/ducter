// D1108: the views' own arithmetic (dates, numbers), and that the page's script holds together in every app.
import { expect, test } from "bun:test";
import { APP_VIEWS_CSS, APP_VIEWS_JS } from "../src/app-views.ts";
import { appDocument } from "../src/apps.ts";

const inside = (lang: string) =>
  new Function("B", "KZ", `${APP_VIEWS_JS}; return { kDay, kKey, kAdd, kGap, kNum, kMd };`)({ lang }, /^zh/.test(lang)) as {
    kDay(v: unknown): Date | null; kKey(d: Date): string; kAdd(d: Date, n: number): Date; kGap(a: Date, b: Date): number; kNum(n: unknown, unit?: string): string; kMd(d: Date): string;
  };

test("a plain date is that day wherever the person is; days are counted over a clock change", () => {
  const v = inside("zh-CN");
  expect(v.kKey(v.kDay("2026-12-23")!)).toBe("2026-12-23");
  expect(v.kKey(v.kAdd(v.kDay("2026-12-31")!, 1))).toBe("2027-01-01");
  expect(v.kGap(v.kDay("2026-03-01")!, v.kDay("2026-04-01")!)).toBe(31);
  expect(v.kDay("next week")).toBeNull();
  expect(v.kDay("")).toBeNull();
  expect(v.kMd(v.kDay("2026-12-23")!)).toBe("12月23日");
  expect(inside("en").kMd(v.kDay("2026-12-23")!)).toBe("Dec 23");
});

test("numbers with their unit", () => {
  const { kNum } = inside("en");
  expect(kNum(2058.5, "¥")).toBe("¥2,058.50");
  expect(kNum(1036, "¥")).toBe("¥1,036");
  expect(kNum(-12, "$")).toBe("−$12");
  expect(kNum(3.5, "h")).toBe("3.5 h");
  expect(kNum(42, "%")).toBe("42%");
  expect(kNum(null)).toBe("");
});

test("every app's page parses and carries the four calls; its styles close", () => {
  const doc = appDocument({ id: "a1", name: "x", html: "<p>x</p>", data: {} }, { transport: "message", lang: "zh-CN" });
  for (const [, js] of doc.matchAll(/<script>([\s\S]*?)<\/script>/g)) expect(() => new Function(js!)).not.toThrow();
  for (const n of ["table", "calendar", "timeline", "chart"]) expect(doc).toContain(`${n}:function(el,o){`);
  expect(APP_VIEWS_CSS.split("{").length).toBe(APP_VIEWS_CSS.split("}").length);
});

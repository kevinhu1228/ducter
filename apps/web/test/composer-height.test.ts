import { describe, expect, test } from "bun:test";
import { autoTextHeight, mayShrink } from "../src/composer-height.ts";

describe("IME composition keeps the composer from bouncing", () => {
  test("tentative shorter hypotheses retain the tallest line count", () => {
    const grown = autoTextHeight(67, 140, 44, true);
    expect(grown).toBe(67);
    expect(autoTextHeight(44, 140, grown, true)).toBe(67);
    expect(autoTextHeight(67, 140, grown, true)).toBe(67);
  });

  test("growth and the five-line cap still work during composition", () => {
    expect(autoTextHeight(90, 140, 67, true)).toBe(90);
    expect(autoTextHeight(180, 140, 90, true)).toBe(140);
  });

  test("committed text and deletion fit their actual height again", () => {
    expect(autoTextHeight(44, 140, 67, false)).toBe(44);
    expect(autoTextHeight(90, 140, 0, false)).toBe(90);
  });
});

describe("#528: the box shrinks only when the words got shorter", () => {
  test("a deletion, a cut or an undo shrinks; typing and a commit never do", () => {
    expect(mayShrink("明早的站会", "明早的站")).toBe(true);
    expect(mayShrink("明早的站会", "明早的站会挪")).toBe(false);
    // Pinyin measured against the words before the composition began, not its tentative letters.
    expect(mayShrink("我们", "我们这个")).toBe(false);
    expect(mayShrink("我们", "我们")).toBe(false);
    // An IME re-composing a word and deleting into it.
    expect(mayShrink("hello friend", "hello ")).toBe(true);
  });

  test("held while the words are no shorter, fitted when they are", () => {
    expect(autoTextHeight(44, 140, 67, !mayShrink("我们", "我们这个"))).toBe(67);
    expect(autoTextHeight(44, 140, 67, !mayShrink("我们这个", "我们"))).toBe(44);
  });
});

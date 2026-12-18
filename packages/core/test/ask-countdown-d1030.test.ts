// D1030: an ask in an Auto's thread may go ahead with its default after a said time.
import { expect, test } from "bun:test";
import { countdownAsk, countdownMinutes } from "../src/ask-countdown.ts";

test("the countdown is said with the ask, in its language, and the wake says the same", () => {
  const zh = countdownAsk("0.10.139 RC1 计划：从 main 835c73f 切，六平台构建后发 rc。可以吗？", 5, "按计划开始发 RC1。");
  expect(zh.text).toBe("0.10.139 RC1 计划：从 main 835c73f 切，六平台构建后发 rc。可以吗？\n5 分钟内没人说等等，我就按计划开始发 RC1。");
  expect(zh.reason).toBe("5 分钟内没人反对就按计划开始发 RC1");
  const en = countdownAsk("GA plan: promote RC1 (835c73f) to 0.10.139. OK?", 5, "promote RC1 to GA");
  expect(en.text.endsWith("\nIf nobody says wait within 5 minutes, I'll promote RC1 to GA.")).toBe(true);
});

test("minutes are clamped to 1–120, and none asked is none", () => {
  expect(countdownMinutes(5)).toBe(5);
  expect(countdownMinutes(0.2)).toBe(1);
  expect(countdownMinutes(600)).toBe(120);
  expect(countdownMinutes(undefined)).toBe(0);
  expect(countdownMinutes("5")).toBe(0);
});

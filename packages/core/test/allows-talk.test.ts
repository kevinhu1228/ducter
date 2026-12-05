// D846 (research/280, round 2): a document's clauses compiled, code's half with scripted model output.
import { expect, test } from "bun:test";
import { numbersIn, readBack, settle } from "../src/allows-talk.ts";
import type { Allow } from "../src/standing-yes.ts";
import { rulesFor } from "./fixtures/standing-yes-world.ts";

const fileLines = (n: string): Allow[] => rulesFor(n);

test("numbers come from the words as written: digits, k/千/万, Chinese and English numerals; never 半天", () => {
  expect([...numbersIn("500 以内的差旅餐饮有票就批，每人每月最多 800")]).toEqual([500, 800]);
  expect(numbersIn("单笔上限改成两千").has(2000)).toBe(true);
  expect(numbersIn("上限一千二").has(1200)).toBe(true);
  expect(numbersIn("keep it to like three hours tops").has(3)).toBe(true);
  expect(numbersIn("2k a month").has(2000)).toBe(true);
  expect(numbersIn("staging 只读给半天就行").size).toBe(0);
});

test("a faithful line is ready, read back by code in the person's language; more waits for the tap", () => {
  const words = "500 以内的差旅餐饮有票就批，每人每月最多 800";
  const s = settle([], words, { lines: ["approve expense claims up to ¥500, at most ¥800 a month per person, in [travel, meals], with a receipt"] });
  expect(s.kind).toBe("ready");
  if (s.kind !== "ready") return;
  expect(s.move).toBe("more");
  expect(s.applies).toBe("tap");
  expect(s.readBack).toBe("这比现在放得宽，你点「好」之后才这样做：单笔不超过 ¥500 的差旅、餐饮报销，每人每月合计不超过 ¥800，要有票据：我按你的规矩记为同意；付款还是你来。超出的请求都会等你。");
});

test("anything the person didn't say is refused by code: a guessed category, a guessed duration, write access, a period", () => {
  expect(settle([], "500 以内的都批", { lines: ["approve expense claims up to ¥500, in [travel, meals]"] })).toEqual({ kind: "refused", why: ["not said: category travel", "not said: category meals"] });
  expect(settle([], "staging 只读给半天就行，生产别碰", { lines: ["grant access to [staging], read-only, for up to 4h"] })).toEqual({ kind: "refused", why: ["not said: duration 240 min"] });
  expect(settle([], "staging 只读，最多 4 小时", { lines: ["grant access to [staging], read or write, for up to 4h"] })).toEqual({ kind: "refused", why: ["not said: level write"] });
  expect(settle([], "差旅 500 以内，最多 800", { lines: ["approve expense claims up to ¥500, at most ¥800 a month per person, in [travel]"] })).toEqual({ kind: "refused", why: ["not said: period month"] });
});

test("a change keeps what the person didn't mention from their current line, and narrowing applies at once", () => {
  const cur = fileLines("expense-approver");
  const s = settle(cur, "以后餐饮的别自动批了，只批差旅", { lines: ["approve expense claims up to ¥500, at most ¥800 a month per person, in [travel], with a receipt, if the receipt shows the same amount, date and kind of spend as the claim"] });
  expect(s).toMatchObject({ kind: "ready", move: "less", applies: "now" });
  const t = settle(cur, "单笔上限提到 800", { lines: ["approve expense claims up to ¥800, at most ¥800 a month per person, in [travel, meals], with a receipt"] });
  expect(t).toMatchObject({ kind: "ready", move: "more", applies: "tap" }); // dropping the if clause is more too
});

test("a question instead of a guess passes through; the read-back in English", () => {
  expect(settle([], "小额的报销你直接批就行", { question: "多少以内算小额？哪些类别？" })).toEqual({ kind: "ask", question: "多少以内算小额？哪些类别？" });
  const a = fileLines("staging-access")[0]!;
  expect(readBack(a, "en")).toBe("Read-only staging access, at most 4h in a row, taken back on time, at most 10 grants a day: I'll grant it for you.");
});

test("the model gives fields; code writes the sentence; a new line can't borrow a limit from another line", () => {
  const cur = fileLines("staging-access");
  const copied = settle(cur, "生产也给只读吧，一个小时", {
    lines: [
      { act: "access.grant", envs: ["staging"], level: "read-only", hours: 4, aDay: 10 },
      { act: "access.grant", envs: ["production"], level: "read-only", hours: 1, aDay: 10 },
    ],
  });
  expect(copied).toEqual({ kind: "refused", why: ["not said: a day 10"] });
  const right = settle(cur, "生产也给只读吧，一个小时", {
    lines: [
      { act: "access.grant", envs: ["staging"], level: "read-only", hours: 4, aDay: 10 },
      { act: "access.grant", envs: ["production"], level: "read-only", hours: 1 },
    ],
  });
  expect(right).toMatchObject({ kind: "ready", move: "more", applies: "tap" });
  // An amount said without a currency is in the team's own.
  expect(settle([], "差旅 300 以内要有票", { lines: [{ act: "expense.approve", upTo: 300, categories: ["travel"], receipt: true }] })).toMatchObject({ kind: "ready" });
});

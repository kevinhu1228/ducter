// D1041: a long answer on the phone reads as the person's own words: its caption apart and the
// words themselves; a short one, a Not now and the home's own sentences stay one line.
import { expect, test } from "bun:test";
import { strings } from "../src/i18n.ts";
import { A } from "../src/app.ts";
import { answeredQuote } from "../src/views.tsx";

const LONG = "先别 rebase。CI 配置那两处冲突我昨天在 fix-ci 上手改过，先把我改的那版和 main 的对一下，再 rebase。";
const card = (resolved: Record<string, unknown>, extra: Record<string, unknown> = {}) =>
  ({ decisionId: "d1", question: "Rebase it?", goLabel: "Apply the file", holdLabel: "先不用", defaultOption: "go", reversible: true, ...extra, resolved: { decisionId: "d1", ...resolved } }) as never;

test("the person's words or a choice's words are quoted; a Not now and the home's sentences are not", () => {
  A.L = strings("zh");
  expect(answeredQuote(card({ option: "reply", text: LONG, by: "user" }))).toBe(LONG);
  expect(answeredQuote(card({ option: "go", by: "user" }))).toBe("好，Apply the file");
  expect(answeredQuote(card({ option: "hold", by: "user" }))).toBeUndefined();
  for (const by of ["ended", "default", "said", "standin"]) expect(answeredQuote(card({ option: "go", by }))).toBeUndefined();
  // A line that names its question stays one sentence.
  expect(answeredQuote(card({ option: "reply", text: LONG, by: "user" }), "fix-ci")).toBeUndefined();
  // Go that also did something (D950) and Always (D601) keep their one sentence.
  expect(answeredQuote(card({ option: "go", by: "user" }, { afterGo: "也记下了你的同意。" }))).toBeUndefined();
  expect(answeredQuote(card({ option: "go", by: "user", always: true }))).toBeUndefined();
});

// D950: after the person's own Go on an Auto file's card, one short sentence says what it also did
// (their yes, recorded for the gate); a Not now, or a card without it, reads as before.
import { expect, test } from "bun:test";
import { strings } from "../src/i18n.ts";
import { A } from "../src/app.ts";
import { answeredWords } from "../src/views.tsx";

const card = (option: "go" | "hold", afterGo?: string) =>
  ({ decisionId: "d1", question: "The file of “Mem release” changed at 1a2b3c4, and some of it lets it do more: max-per-day. Apply the file?", goLabel: "Apply the file", holdLabel: "Not now", defaultOption: "hold", reversible: false, ...(afterGo ? { afterGo } : {}), resolved: { decisionId: "d1", option, by: "user" } }) as never;

test("zh and en: the Go, then what it also did", () => {
  A.L = strings("zh");
  expect(answeredWords(card("go", "也记下了你的同意。"))).toBe("你说：好，Apply the file。也记下了你的同意。");
  A.L = strings("en");
  expect(answeredWords(card("go", "Your yes is recorded for the gate."))).toBe("You said: Apply the file. Your yes is recorded for the gate.");
  expect(answeredWords(card("hold", "Your yes is recorded for the gate."))).toBe("You said: Not now");
  expect(answeredWords(card("go"))).toBe("You said: Apply the file");
});

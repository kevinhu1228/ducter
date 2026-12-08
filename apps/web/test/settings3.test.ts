// Settings 3 (D-PENDING-SETTINGS3): a clause's short opening word keeps the name or number after it;
// To-do sources' head has its door; one verb for adding a folder; a long last line takes its line on a phone.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { keepClauses } from "../src/format.ts";
import { TABLES } from "../src/i18n.ts";

const src = (f: string) => readFileSync(join(import.meta.dir, "..", "src", f), "utf8");
const css = () => readFileSync(join(import.meta.dir, "..", "static", "app.css"), "utf8");
/** The spaces a line may break at, as | ; kept ones as _. */
const shape = (s: string) => keepClauses(s).replace(/[⁠]/g, "").replace(/​/g, "|").replace(/ /g, "_").replace(/ /g, "|");

describe("a clause's short opening word keeps what follows it", () => {
  test("never a lone 在 or 还有 at a line's end", () => {
    expect(shape("已经在用它的应用？在 Hetzner Server 上打开它")).toContain("？在_Hetzner_Server_上");
    expect(shape("你在用 Pebble。还有 1 套外观、1 个网站能装。")).toContain("。还有_1_套外观、1_个网站");
  });
  test("a word deep in a clause still breaks before a name", () => {
    // 「的 GPT」: 的 is not a clause's first word, so the line may still break before the model.
    expect(shape("我在 Hetzner Server 上运行，用 Codex 的 GPT-6.2-Sol 想事情。")).toContain("的|GPT");
  });
});

describe("To-do sources' head", () => {
  test("says how to hand a PR over, never a question with no answer", () => {
    expect(TABLES.zh["say.todos.asked.one"]).not.toContain("吗");
    expect(TABLES.en["say.todos.asked.one"]).not.toContain("?");
  });
  test("has its door to Tasks' review list", () => {
    expect(src("settings-home.tsx")).toContain("seeTodos({ review: true })");
  });
});

test("one verb for one act: adding a folder", () => {
  expect(TABLES.zh["library.folders.add"]).toBe("加一个文件夹…");
  expect(TABLES.en["library.folders.add"]).toBe("Add a folder…");
  expect(TABLES.zh["library.notes.add"]).toBe("加一个笔记文件夹…");
});

test("on a phone a long last line takes its line, its actions under it", () => {
  expect(css()).toContain(".chat-foot:has(> :not(small)) > small.grow:not(.short) { flex-basis: 100%; }");
});

test("What Nowledge Mem is: one row, its way out a quiet link under the words, on both panes", () => {
  const m = src("memory.tsx");
  expect(m.match(/<MemWhat line=/g)?.length).toBe(2);
  expect(m).not.toContain('<GRow title={t("mem.app.learn")}');
});

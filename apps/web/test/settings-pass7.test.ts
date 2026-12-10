// D855: Settings pass 7. The rail lights no tab for a pane it doesn't list; a Latin name keeps
// the Chinese after it; Calendar's first line asks with a control word, not 试试.
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { keepClauses } from "../src/format.ts";
import { calendarWords } from "../src/i18n-calendar.ts";

const src = (p: string) => readFileSync(join(import.meta.dir, "..", p), "utf8");

test("a pane with no tab in the rail lights none (the knob never falls back on 概览)", () => {
  const views = src("src/views.tsx");
  expect(views).toMatch(/const finding = \(!page && !!SF\.q\.trim\(\)\) \|\| found < 0;/);
  // Settings P1: and the open pane is always one the rail lists (Agent messaging opened by a link).
  expect(views).toContain('SECTIONS.filter((x) => x.page !== "peers" || peersPageShown() || page === "peers")');
});

test("a Latin name keeps its particle: the line breaks at the clause, never after the name", () => {
  expect(keepClauses("GitHub、Obsidian 里的待办，我能接过来做")).toContain("Obsidian 里");
  expect(keepClauses("在 Hetzner Server 上运行")).toContain("Server 上");
  // English is left as it is.
  expect(keepClauses("To-dos in GitHub and Obsidian I can take on")).not.toContain("Obsidian I");
});

test("Calendar's first line asks with a control word (D592: never 试试)", () => {
  expect(calendarWords.zh["cal.first.try"]).toBe("去问");
  expect(calendarWords.en["cal.first.try"]).toBe("Ask");
});

test("the notifications preview's caption stands apart from its notes", () => {
  expect(src("static/app.css")).toMatch(/\.pv-under \{ margin: var\(--s2\) 0 0;/);
});

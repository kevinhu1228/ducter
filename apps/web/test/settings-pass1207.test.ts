// D-PENDING-SET8: the settings pass of 2026-12-07. A short last line keeps its action beside it on a
// phone, Find a setting's answer stands under its own title from 1000, an edit says it changed, the
// Agent messaging card says what Nowledge Mem is, one computer agrees in number (D719's words).
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { TABLES } from "../src/i18n.ts";
import { shortNote } from "../src/set-grid.tsx";

const src = (p: string) => readFileSync(join(import.meta.dir, "..", p), "utf8");

test("a note shorter than the phone's 12rem words column is short; a sentence is not", () => {
  expect(shortNote("刚刚读过")).toBe(true);
  expect(shortNote("Read just now")).toBe(true);
  expect(shortNote("你的邮件、日程和消息会经过 OOMOL 的服务器。")).toBe(false);
  expect(shortNote("Your mail, calendar and messages go through OOMOL's servers.")).toBe(false);
  expect(src("static/app.css")).toContain(".chat-foot > small.grow.short { flex: 1 1 auto; min-width: auto; }");
});

test("Find a setting's answer has its title from 1000, as on the Mac", () => {
  expect(src("src/views.tsx")).toContain('{wide && <h2 class="set-title">{t("setfind.field")}</h2>}');
});

test("an edit of a sign-in or a card says it changed, never the word after an add", () => {
  const af = src("src/autofill.tsx");
  expect(af).toContain('item ? t("said.af.changed", label.trim() || goesBy) : t("said.af.signin", goesBy)');
  expect(af).toContain('t(item ? "said.af.changed" : "said.af.card", label.trim() || goesBy)');
  for (const lang of ["zh", "en"] as const) expect(TABLES[lang]["said.af.changed"]).toContain("%s");
});

test("Agent messaging's card says what Nowledge Mem is, as Memory's does", () => {
  expect(TABLES.zh["peers.mem.what"]).toStartWith("一个免费的记忆工具");
  expect(TABLES.en["peers.mem.what"]).toStartWith("A free memory app");
});

test("one computer that doesn't update itself agrees in number", () => {
  expect(TABLES.en["settings.versions.night.other1"]).toBe(" %s doesn't update itself.");
  expect(TABLES.en["settings.versions.night.others"]).toBe(" %s don't update themselves.");
  expect(TABLES.zh["settings.versions.night.other1"]).toBeTruthy();
  expect(src("src/devcard.tsx")).toContain('others.length === 1 ? "settings.versions.night.other1"');
});

// D857: Settings pass 8. D855's three leftovers (This computer's second card titled, one text
// edge in a card whose head or steps keep their mark, the short quote's spaces), an open row's chevron
// clear of its switch, To-do sources' count under the head's words on a phone, Unbind a quiet danger.
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { keepClauses } from "../src/format.ts";
import { TABLES } from "../src/i18n.ts";

const src = (p: string) => readFileSync(join(import.meta.dir, "..", p), "utf8");

test("This computer's second card has its heading, the Mac's 语言和对话 group", () => {
  expect(TABLES.zh["settings.lang.group"]).toBe("语言和对话");
  expect(TABLES.en["settings.lang.group"]).toBe("Language and conversation");
  const views = src("src/views.tsx");
  expect(views).toContain('<h3>{t("settings.lang.group")}</h3>');
  // Light and dark and the density are the look's, under 外观 with the themes.
  expect(views).toMatch(/<LookThemes onWear=\{cheer\}>\s*<PaperRow \/>\s*<DensityRow \/>\s*<\/LookThemes>/);
});

test("a short quote is said whole, its space a no-break one", () => {
  const out = keepClauses("说「打开 Ducter」就行。");
  expect(out).toContain("开\u00a0Ducter");
  expect(out.replace(/[\u2060\u200b]/g, "").replace(/\u00a0/g, " ")).toBe("说「打开 Ducter」就行。");
});

test("one text edge in a card whose head or steps keep their mark (on a phone)", () => {
  const css = src("static/app.css");
  expect(css).toContain(".set-page .set-card.g-group:has(> .setup-steps) > .chat-foot");
  expect(css).toContain(".set-page .lib-cards .set-card.g-group > .chat-row:not(.tiled)");
  // Batch E's inset for the pair and the note is gone: they keep the words column.
  expect(css).not.toMatch(/\.lib-cards \.lib-note \{ padding-left: var\(--set-in, var\(--s4\)\); \}/);
});

test("an open row's title wraps inside itself so its chevron never meets the switch", () => {
  // Settings P2: an address breaks after its @ inside the same piece.
  expect(src("src/controls.tsx")).toContain('<span class="g-open-t">{atBreak(p.title)}</span>');
  expect(src("static/app.css")).toContain(".g-open b > .g-open-t { min-width: 0; overflow-wrap: anywhere; }");
});

test("Unbind is a quiet destructive action, as the foot's 断开", () => {
  expect(src("src/channels.tsx")).toMatch(/<DangerButton quiet label=\{t\("chats\.sl\.unbind"\)\}/);
});

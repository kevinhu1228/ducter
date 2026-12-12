// D1016: Settings has one way back you can see at every width. The list's own hiding rule
// (.set-back.list-back { display: none }, for screens where the rail or a pushed page carries the
// way back) sat later in app.css than the rail's showing rule of equal weight, so from 1000 the rail
// had no ‹ 对话; from 700 to 999 the list showed none either. An iPad had no exit but Escape.
// The geometry is walked by apps/web/shot-settings-exit.ts; this holds the cascade.
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const css = readFileSync(join(import.meta.dir, "..", "static", "app.css"), "utf8");
const block = (query: string, holding = ".sheet-frame.settings-sheet") => {
  let at = css.indexOf(`@media ${query} {`);
  while (at > -1 && !blockAt(at).includes(holding)) at = css.indexOf(`@media ${query} {`, at + 1);
  expect(at).toBeGreaterThan(-1);
  return blockAt(at);
};
const blockAt = (at: number) => {
  let depth = 0;
  for (let i = css.indexOf("{", at); i < css.length; i++) {
    if (css[i] === "{") depth++;
    else if (css[i] === "}" && --depth === 0) return css.slice(at, i + 1);
  }
  return "";
};

test("below 1000 Settings is the whole screen with ‹ 对话 shown, over the list's hiding rule", () => {
  const b = block("(max-width: 999px)");
  expect(b).toMatch(/\.sheet-frame\.settings-sheet \.list-back \{\s*display: flex;/);
  expect(b).toMatch(/\.sheet-frame\.settings-sheet \{[^}]*height: 100dvh;[^}]*padding-top: var\(--safe-top\);/);
  // No form-sheet cap left for 700–999 (the Plugins 780 cap went with the form sheet).
  expect(css).not.toMatch(/\.sheet-frame\.settings-sheet:has\(\.set\.market\) \{\s*max-width: 780px/);
});

test("from 1000 the rail's ‹ 对话 outweighs the list's hiding rule and stands below the status bar", () => {
  const b = block("(min-width: 1000px)", ".settings-rail .set-back.sr-back");
  expect(b).toMatch(/\.settings-rail \.set-back\.sr-back \{\s*display: flex;/);
  expect(b).toMatch(/padding: calc\(var\(--safe-top\) \+ var\(--s4\)\) 0 var\(--s3\);/);
  expect(css).toMatch(/\.set-back\.list-back \{\s*display: none;/);
});

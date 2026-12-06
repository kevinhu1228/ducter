// D859: Settings pass 10. A sign-in's or card's own name in its form (optional, empty goes by
// what the list showed), the partner's word after a save or a removal, the proxy's example said once,
// a vault's line saying what it brings.
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { cardBrand, cardLabel } from "@ducter/protocol/src/saved.ts";
import { TABLES } from "../src/i18n.ts";

const src = (p: string) => readFileSync(join(import.meta.dir, "..", p), "utf8");

test("the sign-in and card forms carry its name, sent on an edit (empty clears) and on a new one only when typed", () => {
  const af = src("src/autofill.tsx");
  expect(af.match(/<Field id="af-label" label=\{t\("af\.label"\)\}/g)?.length).toBe(2);
  expect(af.match(/\.\.\.\(item \|\| label\.trim\(\) \? \{ label: label\.trim\(\) \} : \{\}\)/g)?.length).toBe(2);
  // Prefilled only with a name of its own, never with what it goes by anyway.
  expect(af).toContain("item && item.label !== item.site ? item.label");
  expect(af).toContain("item && item.label !== shownByDefault ? item.label");
  for (const lang of ["zh", "en"] as const) expect(TABLES[lang]["af.label"]).toBeTruthy();
  expect(cardLabel(cardBrand("5555 5555 5555 4444"), "4444")).toBe("Mastercard ••4444");
});

test("a save or a removal gets the partner's word under its group, only after the home's answer", () => {
  const af = src("src/autofill.tsx");
  expect(af).toContain('<Said k="af-signins" />');
  expect(af).toContain('<Said k="af-cards" />');
  // The word rides on the done callback, which runs only on the home's ok frame.
  expect(af).toContain('() => (say("af-signins", item ? t("said.af.changed", label.trim() || goesBy) : t("said.af.signin", goesBy)), done())');
  for (const lang of ["zh", "en"] as const)
    for (const k of ["said.af.signin", "said.af.card", "said.af.removed"]) expect(TABLES[lang][k], `${lang} ${k}`).toContain("%s");
});

test("an example is said once: the proxy's note and an empty site's words leave it to the placeholder", () => {
  for (const lang of ["zh", "en"] as const) {
    expect(TABLES[lang]["af.proxy.note"]).not.toContain("example.com");
    expect(TABLES[lang]["af.err.site_missing"]).not.toContain("github.com");
  }
});

test("a whole vault's line says what it brings, one key on both clients", () => {
  expect(TABLES.zh["todos.obsidian.sub.all"]).toBe("整个库里没做完的待办");
  expect(src("src/todos.tsx")).toContain('t("todos.obsidian.sub.all")');
});

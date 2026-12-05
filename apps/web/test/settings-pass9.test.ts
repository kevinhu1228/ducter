// D-PENDING-S9: Settings pass 9. Passwords & cards' forms say what is wrong under the field in the
// person's words (never the home's English), a partner's edit labels its fields and has a Cancel,
// a computer's card keeps one text edge, and D857's four leftovers.
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { TABLES } from "../src/i18n.ts";
import { expProblem } from "../src/autofill.tsx";

const src = (p: string) => readFileSync(join(import.meta.dir, "..", p), "utf8");

const CODES = ["site_missing", "user_missing", "password_missing", "password_line", "password_long", "card_number", "card_exp", "card_expired", "card_name", "key_env", "key_env_denied", "key_taken", "key_long", "key_line", "key_missing", "proxy_address", "proxy_user", "proxy_socks5", "proxy_password_in_address"];

test("every check the home can refuse has words in both languages, zh in full-width stops", () => {
  for (const lang of ["zh", "en"] as const)
    for (const c of [...CODES, "card_number_missing", "card_exp_missing", "proxy_address_missing"]) {
      const w = TABLES[lang][`af.err.${c}`];
      expect(w, `${lang} af.err.${c}`).toBeTruthy();
      if (lang === "zh") expect(w).not.toMatch(/[,;]|:(?![/\d])/);
    }
});

test("an expiry is read as the home reads it: wrong, gone by, or fine", () => {
  const now = new Date("2026-12-06T00:00:00Z");
  expect(expProblem("13/29", now)).toBe("card_exp");
  expect(expProblem("08/24", now)).toBe("card_expired");
  expect(expProblem("12/26", now)).toBeUndefined();
  expect(expProblem("0829", now)).toBeUndefined();
});

test("a refusal never shows the home's English; a field's refusal stands under the field", () => {
  const af = src("src/autofill.tsx");
  expect(af).not.toContain("f.message ?");
  expect(af).toContain('class="af-field-err"');
  expect(af).toContain("aria-invalid");
  // Never a grey Save that says nothing: Save is never disabled; its tap names what is missing.
  expect(af).not.toMatch(/label=\{t\("af\.save"\)\} disabled=/);
});

test("a partner's edit labels its fields and has a Cancel", () => {
  const p = src("src/partners.tsx");
  expect(p).toMatch(/<span class="small">\{t\("partners\.add\.name"\)\}<\/span>\s*<Field strong value=\{draft\}/);
  expect(p).toMatch(/<span class="small">\{t\("partners\.about"\)\}<\/span>\s*<Field value=\{aboutDraft\}/);
  expect(p).toContain('label={t("partners.add.cancel")} onClick={() => setEditing(false)}');
});

test("More's closed lines end without a stop, as their neighbours do", () => {
  for (const lang of ["zh", "en"] as const)
    for (const k of ["records.past.note", "handoff.one", "handoff.state.off", "partner.trust.state"]) expect(TABLES[lang][k], `${lang} ${k}`).not.toMatch(/[。.]$/);
});

test("the colleague switches show only with an Auto's inbox, or while on; Find a setting follows", () => {
  const more = src("src/partner-story.tsx");
  expect(more).toContain("{colleaguesShown() && <NightAsksRow />}");
  expect(more).toContain("{colleaguesShown() && <StandingYesRow />}");
  expect(more).toContain("oh?.keeps?.some((k) => k.address)");
  expect(src("src/setfind.ts")).toContain("(e.shown && !e.shown())");
});

test("Import's head over importers whose apps are all away says they come in once the apps are here", () => {
  expect(TABLES.zh["imports.avail.title.away"]).toBe("装上这些 app 后能带进来的");
  expect(TABLES.en["imports.avail.title.away"]).toBe("Can come in once their apps are here");
});

test("a computer's card keeps one text edge; 了解 Nowledge Mem stays one line at 320", () => {
  const css = src("static/app.css");
  expect(css).toContain(".dc > .edit-row { padding-inline: 8px; }");
  expect(css).toContain(".set-page .set-card.g-group:has(> .setup-steps) > .chat-row:not(.tiled):has(> .btn) > .grow { flex-basis: 100%; }");
  expect(css).toContain(".acct-form > .row { padding: var(--s2) 0 0; background: none; box-shadow: none; border-radius: 0; }");
});

// D1156: 从 1Password 用 / Use from 1Password on the web: every way it can go wrong has words in both
// languages, on the token's field, on its row and on the sign-in card; the frames it sends; and the
// count of what is locked here leaves out what stays in 1Password. What it looks like is in
// shot-onepassword.ts; what is never sent, in packages/core/test/onepassword.test.ts.
import { expect, spyOn, test } from "bun:test";
import type { OnePasswordProblem, OnePasswordWhy } from "@ducter/protocol";
import { A } from "../src/app.ts";
import { opProblem } from "../src/autofill.tsx";
import { strings, TABLES } from "../src/i18n.ts";
import { autofillSay } from "../src/settings-home.tsx";

// A Record, so a new problem or reason without words fails to compile here.
const PROBLEMS: Record<OnePasswordProblem, true> = { not_installed: true, old: true, token: true, unreachable: true, slow: true, limit: true, failed: true };
const WHYS: Record<OnePasswordWhy, true> = { ...PROBLEMS, moved: true, none: true, no_password: true, no_code: true };

test("every problem and every reason has words, zh in full-width stops", () => {
  const keys = [...Object.keys(PROBLEMS).map((p) => `af.op.p.${p}`), ...Object.keys(WHYS).map((w) => `signin.op.${w}`), "af.err.op_token", "af.err.op_token_shape", "af.err.op_token_missing"];
  for (const lang of ["zh", "en"] as const)
    for (const k of keys) {
      const w = TABLES[lang][k];
      expect(w, `${lang} ${k}`).toBeTruthy();
      if (lang === "zh") expect(w).not.toMatch(/[,;:]/);
    }
});

test("a problem that is about the home names it, and none shows its code", () => {
  for (const p of Object.keys(PROBLEMS) as OnePasswordProblem[]) {
    const w = opProblem(p);
    expect(w).not.toMatch(/af\.|_|%[sd]/);
  }
});

test("the token goes in the connect frame alone; look and remove carry none", () => {
  const sent: unknown[] = [];
  const spy = spyOn(A, "send").mockImplementation(((f: unknown) => (sent.push(f), true)) as never);
  try {
    A.savedOnePassword({ do: "connect", token: "ops_x" });
    A.savedOnePassword({ do: "look" });
    A.savedOnePassword({ do: "remove" });
  } finally {
    spy.mockRestore();
  }
  expect(sent).toEqual([
    { t: "saved_onepassword", do: "connect", token: "ops_x" },
    { t: "saved_onepassword", do: "look" },
    { t: "saved_onepassword", do: "remove" },
  ]);
});

test("what stays in 1Password isn't counted as locked here", () => {
  A.L = strings("en");
  const was = A.saved;
  const item = (id: string, there?: boolean) => ({ id, handle: `signin:${id}`, kind: "signin", label: id, site: id, username: "a", addedAt: "2026-12-25T00:00:00Z", ...(there ? { in: "onepassword" } : {}) });
  A.saved = { t: "saved", items: [item("a.com"), item("b.com", true), item("c.com", true)], details: [], uses: [], keptIn: "file" } as never;
  try {
    expect(autofillSay()).toContain("1 sign-in locked");
  } finally {
    A.saved = was;
  }
});

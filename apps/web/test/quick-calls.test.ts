// D1158 (issue #906): 小判断 / Quick calls. What the page shows right after a change is what the home then
// says, for a home that knows Gemini and one that doesn't; the words are the Mac's; the words about where
// messages go name the company, and Gemini's the free key.
import { afterAll, describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { DecideSettings, SettingsPatch } from "@ducter/protocol";
import { geminiDecisionKeyStore } from "../../../packages/core/src/gemini-decision.ts";
import { jevKeyStore } from "../../../packages/core/src/jev.ts";
import { openLog } from "../../../packages/core/src/log.ts";
import { openPushStore } from "../../../packages/core/src/push.ts";
import { openSettings, SETTINGS_FILE } from "../../../packages/core/src/settings.ts";
import { decideAfter, decideBy } from "../src/decide-now.ts";
import { TABLES } from "../src/i18n.ts";

const src = (p: string) => readFileSync(join(import.meta.dir, "..", p), "utf8");
const drop: (() => void)[] = [];
afterAll(() => drop.reverse().forEach((f) => f()));

describe("the choice at once is the home's own answer", () => {
  test("every state against every change", () => {
    const states: [object, string][] = [];
    for (const file of [{}, { jev: true }, { jev: false, backend: "gemini" }]) for (const keys of ["", "j", "g", "jg"]) states.push([file, keys]);
    const patches: NonNullable<SettingsPatch["decide"]>[] = [{ backend: "model" }, { backend: "jev" }, { backend: "gemini" }, { jev: true }, { jev: false }, { key: "k", backend: "jev" }, { geminiKey: "k", backend: "gemini" }, { key: "k" }, { geminiKey: "k" }, { key: "" }, { geminiKey: "" }];
    for (const [file, keys] of states)
      for (const patch of patches) {
        const dir = mkdtempSync(join(tmpdir(), "ducter-quick-calls-"));
        const log = openLog({ path: join(dir, "log.db"), persona: "p" });
        if (keys.includes("j")) jevKeyStore(dir).set("k");
        if (keys.includes("g")) geminiDecisionKeyStore(dir).set("k");
        writeFileSync(join(dir, SETTINGS_FILE), JSON.stringify({ decide: file }));
        const home = openSettings({ dataDir: dir, log, push: openPushStore(dir), persona: { name: "Ducter", identity: "" }, env: {}, decideUsed: () => true });
        const shown = decideAfter(home.get().decide!, patch);
        home.set({ decide: patch });
        const at = JSON.stringify([file, keys, patch]);
        expect([at, shown]).toEqual([at, home.get().decide!]);
        log.close();
        rmSync(dir, { recursive: true, force: true });
      }
  });

  test("an older home says only jev, and is answered in kind", () => {
    const old: DecideSettings = { jev: false, key: true, offered: true };
    expect(decideBy(old)).toBe("model");
    expect(decideAfter(old, { jev: true })).toEqual({ jev: true, key: true, offered: true });
    expect(decideAfter({ ...old, jev: true }, { key: "" })).toEqual({ jev: false, key: false, offered: true });
    // It is never offered a Gemini it would ignore.
    expect(src("src/quick-calls.tsx")).toContain('d.backend ? ["jev", "gemini"] : ["jev"]');
  });
});

describe("the words", () => {
  test("the same keys and words as the Mac's, in zh and en", () => {
    const go = src("../desktop/internal/i18n/decide.go");
    const mac = (table: string) => Object.fromEntries([...go.slice(go.indexOf(`var ${table} = Table{`), go.indexOf("\n}\n", go.indexOf(`var ${table} = Table{`))).matchAll(/^\t("[^"]+"):\s+("(?:[^"\\]|\\.)*"),$/gm)].map((m) => [JSON.parse(m[1]!), JSON.parse(m[2]!)]));
    for (const [lang, table] of [["zh", "zhDecide"], ["en", "enDecide"]] as const) {
      const web = Object.fromEntries(Object.entries(TABLES[lang]).filter(([k]) => /^(said\.)?decide\./.test(k)));
      expect(Object.keys(web).length).toBeGreaterThan(15);
      expect(web).toEqual(mac(table));
    }
  });

  test("before the key is saved and after, the line says who gets the messages; Gemini's says what a free key means", () => {
    for (const lang of ["zh", "en"] as const) {
      const w = TABLES[lang];
      for (const k of ["decide.need.jev", "decide.on"]) expect(w[k]).toContain("TypeSafe");
      for (const k of ["decide.need.gemini", "decide.on.gemini"]) {
        expect(w[k]).toContain("Google");
        expect(w[k]).toContain(lang === "zh" ? "免费的密钥" : "free key");
      }
      expect(w["decide.pick.gemini"]).toContain(lang === "zh" ? "实验功能" : "experimental");
    }
  });
});

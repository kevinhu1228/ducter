// settings-mem-r2 (D865): the Nowledge Mem card says Nowledge Mem once, at its head, and its steps
// say what the person does (登录 / Sign in, 我在 Nowledge Mem 里的名字 / My name in Nowledge Mem); the waiting sign-in step's
// 去注册 / Sign up is running words at the end of its line, never a 44 row of its own; a colleague's agents
// wear the generic clay token beside the person's own coins, never a drawn glyph; on a phone, Settings
// keeps the status bar's area on the paper, so nothing scrolls under the clock. The Mac's words are
// the same, key for key (memory.go, i18n.go).
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { BridgeView, MemView } from "@ducter/protocol";
import { memSetup, type MemSetupView } from "../src/mem-setup-view.ts";
import { strings, TABLES } from "../src/i18n.ts";

const src = (f: string) => readFileSync(join(import.meta.dir, "../src", f), "utf8");
const css = readFileSync(join(import.meta.dir, "../static/app.css"), "utf8");
const goMem = readFileSync(join(import.meta.dir, "../../desktop/internal/i18n/memory.go"), "utf8");
const goMain = readFileSync(join(import.meta.dir, "../../desktop/internal/i18n/i18n.go"), "utf8");

const b = (x: Partial<BridgeView> = {}): BridgeView => ({ state: "ready", identity: "ducter", home: "hel", version: "0.10.125", where: "cloud", space: { id: "p", label: "Only me" }, ...x });
const mem = (x: Partial<MemView> = {}): MemView => ({ state: "connected", noted: [], keptUnder: "小满", health: {}, ...x });
const O = { home: "hel", partner: "小满" };

/** Every word the card's steps say in a state, in one language. */
const said = (v: MemSetupView, lang: "zh" | "en") => {
  const L = strings(lang);
  const w = (x?: { key: string; args: string[] }) => (x ? L.t(x.key, ...x.args) : "");
  return v.steps.flatMap((s) => [w(s.title), w(s.line), w(s.also), w(s.why), s.account ? L.t("mem.step.account.none") + L.t("mem.step.account.go") : "", s.act === "sign_in" ? L.t("bridge.mem.signin.get") + L.t("bridge.mem.signin.ph") : ""]);
};

// The way a fresh person walks: nothing yet, Ducter installing it, the sign-in waiting, being signed
// in, a link that was used or wasn't one, the place and the name still to come.
const WALK: [string, MemView | undefined, BridgeView][] = [
  ["fresh", undefined, b({ state: "install_mem", canRun: true, version: undefined, space: undefined })],
  ["fresh, a command to run", undefined, b({ state: "install_mem", cmd: "pipx install nmem-cli", version: undefined, space: undefined })],
  ["installing", undefined, b({ state: "installing", version: undefined, space: undefined })],
  ["sign in", undefined, b({ state: "sign_in", space: undefined })],
  ["sign in, a used link", undefined, b({ state: "sign_in", signIn: "used", space: undefined })],
  ["sign in, not a link", undefined, b({ state: "sign_in", signIn: "bad", space: undefined })],
  ["signing in", undefined, b({ state: "signing_in", space: undefined })],
  ["the name waits", mem({ keptUnder: undefined }), b({})],
  ["all done", mem(), b({})],
];

// The name step says where the name lives, so it stands alone (every line names its subject): the brand stays there.
const NAME_STEP = /我在 Nowledge Mem 里的名字|在 Nowledge Mem 里我叫|Nowledge Mem 一回应|My name in Nowledge Mem|In Nowledge Mem I'm|as soon as Nowledge Mem answers/;

describe("the Nowledge Mem card names it once, at its head (settings-mem-r2)", () => {
  for (const [name, m, bv] of WALK)
    test(`${name}: no step says Nowledge Mem again`, () => {
      const v = memSetup(m, bv, O);
      // Nowledge Mem Cloud is where it lives, a place's own name (as a computer's), not the brand again.
      for (const lang of ["zh", "en"] as const) for (const s of said(v, lang).filter((x) => !NAME_STEP.test(x))) expect(s.replace(/Nowledge[\s ]Mem[\s ]Cloud/g, ""), `${lang}: ${s}`).not.toContain("Nowledge Mem");
    });

  test("the steps say what the person does, in both languages", () => {
    expect(strings("zh").t("mem.step.signin")).toBe("登录");
    expect(strings("en").t("mem.step.signin")).toBe("Sign in");
    expect(strings("zh").t("memsetup.name")).toBe("我在 Nowledge Mem 里的名字");
    expect(strings("en").t("memsetup.name")).toBe("My name in Nowledge Mem");
    // What it is, said in the card's own row under its head; the foot points at its app without the name.
    expect(strings("zh").t("mem.app.what")).not.toContain("Nowledge Mem");
    expect(strings("en").t("mem.setup.local", "hel")).toBe("Already use its app? Open it on hel and I'll find it.");
  });

  test("the Mac says the same words, key for key", () => {
    const keys = ["mem.app.learn", "mem.app.what", "mem.setup.local", "mem.step.install", "mem.step.done", "mem.step.signin", "mem.step.account", "mem.step.account.server", "mem.step.account.go", "mem.step.account.none", "memsetup.nmem.unseen", "memsetup.space.line", "memsetup.space.wait", "memsetup.name", "memsetup.name.done", "memsetup.name.wait"];
    const bridge = ["bridge.mem.install", "bridge.mem.installing", "bridge.mem.signin", "bridge.mem.signin.ph", "bridge.mem.signin.get", "bridge.mem.signin.used", "bridge.mem.signin.bad"];
    const q = (s: string) => JSON.stringify(s);
    for (const lang of ["zh", "en"] as const) {
      for (const k of keys) expect(goMem, `${lang} ${k}`).toMatch(new RegExp(`"${k.replace(/\./g, "\\.")}":\\s*${q(TABLES[lang][k]!).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`));
      for (const k of bridge) expect(goMain, `${lang} ${k}`).toMatch(new RegExp(`"${k.replace(/\./g, "\\.")}":\\s*${q(TABLES[lang][k]!).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`));
    }
  });
});

describe("the sign-up link keeps the steps' rhythm (settings-mem-r2)", () => {
  test("去注册 is running words at the end of its line, the shared TextLink, never a 44 row", () => {
    const m = src("mem-setup.tsx");
    expect(m).toContain(`<small class="setup-signup">`);
    expect(m).toContain(`<TextLink href={MEM_SITE} label={t("mem.step.account.go")}`);
    expect(m).not.toContain(`<LinkBtn kind="text" size="sm" href={MEM_SITE}`);
  });

  test("the link keeps a finger's 44 without a row of its own (D311), from tokens", () => {
    const rule = css.slice(css.indexOf(".setup-step .setup-signup .tlink::before"));
    expect(rule.slice(0, 200)).toContain("calc(50% - 22px)");
    const look = css.slice(css.indexOf(".setup-step .setup-signup .tlink {"), css.indexOf(".setup-step .setup-signup .tlink::before"));
    expect(look).toContain("var(--ink)");
  });
});

describe("a colleague's agents are clay, as their neighbours (settings-mem-r2)", () => {
  test("the generic clay token, in the same overlapping pair as Your own agents; no drawn agent glyph left", () => {
    const m = src("memory.tsx");
    expect(m).toContain("tile={<TeamTile />}");
    expect(m).toMatch(/const TeamTile = \(\) => \(\s*<Tile>\s*<span class="mem-coins">\s*<Coin harness="" size=\{24\} \/>\s*<Coin harness="" size=\{24\} \/>/);
    expect(m).not.toContain("AgentMark");
    expect(css).not.toContain(".mem-agent");
  });
});

describe("the phone's status bar stays on the paper (settings-mem-r2)", () => {
  test("below 1000 (D1016; was 700) the safe area is the frame's, not the scroller's, so nothing scrolls under the clock", () => {
    const at = css.indexOf("@media (max-width: 999px) {\n  .sheet-frame.settings-sheet {");
    expect(at).toBeGreaterThan(0);
    const block = css.slice(at, css.indexOf("\n}\n", at));
    expect(block).toMatch(/\.sheet-frame\.settings-sheet \{[^}]*padding-top: var\(--safe-top\);/);
    expect(block).toMatch(/\.sheet-frame\.settings-sheet > \.sheet \{\s*padding-top: 12px;/);
    // The frame's own paper is the backdrop, in both themes (a token, never a color).
    expect(css).toMatch(/\.sheet-frame \{[^}]*background: var\(--bg\);/);
  });
});

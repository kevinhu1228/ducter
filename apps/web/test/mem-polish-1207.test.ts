// mem-polish-1207: every "Open in Nowledge Mem" opens the person's own Mem where it lives (Cloud's
// app, a server's page, the app on the home), never Mem's product page; a lapsed sign-in says its how
// once; D822's offer keeps one text edge on a phone.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const src = (f: string) => readFileSync(join(import.meta.dir, "..", "src", f), "utf8");
const css = () => readFileSync(join(import.meta.dir, "..", "static", "app.css"), "utf8");

describe("Open in Nowledge Mem opens the person's own Mem", () => {
  test("Cloud opens its app, not the product page", () => {
    const m = src("memory.tsx");
    expect(m).toContain('export const MEM_CLOUD_APP = "https://cloud.nowledge.co/app";');
    expect(m).toContain('how === "site" ? { how, href: MEM_CLOUD_APP, label: t("mem.all.open") }');
    // The queue's way to Mem and the count's both go through it; neither falls back to the site.
    expect(m).not.toContain("href={MEM_SITE} label={go.label}");
    expect(m).not.toContain("href={open.href ?? MEM_SITE}");
  });

  test("the 想起了 card's Open goes where Mem lives, for a memory and a past conversation", () => {
    const r = src("recall.tsx");
    expect(r).not.toContain("MEM_SITE");
    expect(r.match(/<MemOpenBtn kind="secondary" label=\{t\("recall\.open"\)\} \/>/g)?.length).toBe(2);
    const m = src("memory.tsx");
    expect(m).toMatch(/export function MemOpenBtn[\s\S]*?A\.openBridgeMem\(\)/);
  });

  test("What it is still introduces Mem on its own site", () => {
    expect(src("memory.tsx")).toContain('<LinkBtn kind="text" size="sm" class="flush" href={MEM_SITE} label={t("mem.app.open")} />');
  });
});

describe("D822's offer on a phone", () => {
  test("its actions' words stand on the offer's text edge", () => {
    expect(css()).toMatch(/\.memtalk-offer-acts \{[^}]*margin-inline-start: -10px;/);
  });
});

describe("an agent's plugin row under Mem's group on a phone (D863's leftover)", () => {
  test("while the numbered steps show, its mark stays in the tile column and its words on the steps' column", () => {
    expect(css()).toContain(".set-page .g-group.mem-setup:has(> .setup-steps) > .chat-row.tiled > .g-tile { display: flex; }");
  });
  test("its title keeps a hyphenated computer name whole (home-server)", () => {
    expect(src("mem-plugin.tsx")).toContain('title={keepTokens(t("memp.row", agent, shownDeviceName(dv.name)))}');
  });
});

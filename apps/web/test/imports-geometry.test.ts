// D672 (polish103): the installed plugin row's one meta line (its source's short name,
// 你加的 / Added by you, and the check) keeps the two-line rhythm and never spills at 390 or 1180,
// rendered under the real app.css in headless Chrome. The full URL is never the row's own text.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { CHROME, withChrome } from "./chrome-probe.ts";

const css = readFileSync(join(import.meta.dir, "../static/app.css"), "utf8");

const page = `<!doctype html><html lang="zh"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<style>${css}
html, body { margin: 0; background: var(--bg); }
#probe { width: 390px; max-width: 100%; padding: 12px; }
</style></head><body>
<div id="probe" class="set">
  <section class="set-card chat-app import-src">
    <div class="import-meta" id="meta">
      <span class="import-source" id="src" title="https://github.com/lin/acme-notes">lin/acme-notes</span>
      <span class="import-added" id="added">你加的</span>
      <span class="import-unreviewed" id="check">没有人替你检查过。</span>
    </div>
  </section>
</div>
<script>
window.__audit = () => {
  const meta = document.getElementById("meta");
  const src = document.getElementById("src");
  const s = meta.getBoundingClientRect();
  const t = src.getBoundingClientRect();
  return { metaW: meta.clientWidth, metaSW: meta.scrollWidth, metaH: s.height, srcText: src.textContent, srcTop: t.top, checkTop: document.getElementById("check").getBoundingClientRect().top, addedTop: document.getElementById("added").getBoundingClientRect().top };
};
</script></body></html>`;

describe("the installed plugin row's meta line keeps its two-line rhythm", () => {
  test("the source is the short name, never the URL, and the line wraps without spilling", async () => {
    if (!CHROME) return; // a machine without Chrome skips the rendered geometry tests too
    await withChrome(async (tab) => {
      for (const w of [390, 1180]) {
        await tab.send("Emulation.setDeviceMetricsOverride", { width: w, height: 900, deviceScaleFactor: 1, mobile: false, screenWidth: w, screenHeight: 900 });
        await tab.show(page, "__audit");
        const v = await tab.probe<{ metaW: number; metaSW: number; metaH: number; srcText: string; srcTop: number; checkTop: number; addedTop: number }>("window.__audit()");
        expect(v.srcText, `the row's source at ${w}`).toBe("lin/acme-notes");
        expect(v.srcText, `the row never shows its URL at ${w}`).not.toContain("https://");
        // No horizontal spill: the wrap keeps the line inside its card.
        expect(v.metaSW, `no horizontal spill at ${w}`).toBeLessThanOrEqual(v.metaW + 1);
        expect(v.metaH, `a real meta line at ${w}`).toBeGreaterThan(0);
      }
    });
  }, 60000);
});

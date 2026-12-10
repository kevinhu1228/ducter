// D929 on the web: an opened task's composer row stands on one centre line and gives way in one
// order (the hints, the meter's word, the agent, the effort's word), the model's name cut last.
// The order (fitLevel), the CSS it drives, and the real row rendered under app.css in headless
// Chrome at 320, 390, 800 and 1000 with the real measure (composer-fit.ts bundled into the page).
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DROPS, FIT_MARGIN, dropsAt, fitLevel } from "../src/composer-fit.ts";
import { CHROME, withChrome } from "./chrome-probe.ts";

const css = readFileSync(join(import.meta.dir, "../static/app.css"), "utf8");

describe("D929: the order the row gives way in", () => {
  test("keeps everything while it fits, then gives up one at a time in DROPS order", () => {
    const parts = [120, 60, 80, 30];
    const fixed = 300;
    const all = fixed + parts.reduce((a, b) => a + b, 0);
    expect(fitLevel(all + FIT_MARGIN, fixed, parts)).toBe(0);
    expect(fitLevel(all + FIT_MARGIN - 1, fixed, parts)).toBe(1);
    expect(fitLevel(all - 120 + FIT_MARGIN - 1, fixed, parts)).toBe(2);
    expect(fitLevel(fixed + 30 + FIT_MARGIN, fixed, parts)).toBe(3);
    expect(fitLevel(fixed, fixed, parts)).toBe(4);
    expect(DROPS).toEqual(["hints", "ring", "agent", "effort"]);
    expect(dropsAt(0)).toBe("");
    expect(dropsAt(3)).toBe("hints ring agent");
  });

  test("a part that isn't there costs nothing, so the next one is given up instead", () => {
    // No hints (words in the box): the meter's word is the first to go.
    expect(fitLevel(300 + 60 + 80 + 30 + FIT_MARGIN - 1, 300, [0, 60, 80, 30])).toBe(2);
  });

  test("the CSS hides each part at its level and never caps the model's name in a tiered row", () => {
    expect(css).toContain('.composer.tiered[data-drop~="hints"] .cmp-hints { display: none; }');
    expect(css).toContain('.composer.tiered[data-drop~="ring"] .ctx-btn:has(.pct) > .w { display: none; }');
    expect(css).toContain('.composer.tiered[data-drop~="agent"] .ctune-chip .a { display: none; }');
    expect(css).toContain('.composer.tiered[data-drop~="effort"] .ctune-chip .e > span { display: none; }');
    expect(css).toContain(".composer.tiered .ctune-chip .m { max-width: none; }");
    expect(css).toMatch(/\.composer\.tiered \{ align-items: center; \}/);
  });
});

const bundle = async () => {
  const out = await Bun.build({ entrypoints: [join(import.meta.dir, "../src/composer-fit.ts")], format: "iife", target: "browser", minify: false });
  const src = await out.outputs[0]!.text();
  // The iife keeps its exports to itself: hand measureFit and dropsAt to the page.
  return src.replace(/\}\)\(\);\s*$/, "window.__fit = { measureFit, dropsAt };\n})();");
};

const caps = (keys: string, words: string) => `<span class="key-caps"><kbd class="key-cap">${keys}</kbd><span>${words}</span></span>`;
const page = (js: string, o: { lang: string; agent: string; model: string; effort: string; ring: string; hints: [string, string]; stop: boolean }) => `<!doctype html><html lang="${o.lang}"><head><meta charset="utf-8"><style>${css}
html,body{margin:0;background:var(--bg)}
.composer-wrap{padding:0 12px}
</style></head><body><div class="composer-wrap"><div class="composer tiered" id="box">
  <button class="attach btn icon" style="width:44px;height:44px;flex:none" aria-label="attach"></button>
  <div class="words"><textarea rows="1" placeholder="Add something"></textarea></div>
  <span class="ctune"><span class="ctune-m"><button class="ctune-chip still"><span class="a">${o.agent}</span><span class="m">${o.model}</span><span class="e"><svg class="lvl" width="12" height="10"></svg><span>${o.effort}</span></span><svg class="caret" width="8" height="8"></svg></button></span></span>
  <span class="ctx-anchor"><button class="ctx-btn"><svg width="14" height="14"></svg><span class="w">${o.ring}</span><span class="pct">62%</span></button></span>
  <span class="cmp-hints"><span class="cmp-hint">${caps("/", o.hints[0])}</span><span class="cmp-hint focus">${caps("⌘L", o.hints[1])}</span></span>
  ${o.stop ? `<button class="btn secondary icon stop" style="width:44px;height:44px;flex:none"></button>` : ""}
  <span class="send-anchor"><button class="send" style="width:44px;height:44px"></button></span>
</div></div>
<script>${js}</script>
<script>
window.__row = () => {
  const box = document.getElementById('box');
  box.dataset.drop = window.__fit.dropsAt(window.__fit.measureFit(box));
  const seen = (s) => { const e = box.querySelector(s); return !!e && getComputedStyle(e).display !== 'none' && e.getClientRects().length > 0; };
  const mid = (s) => { const r = box.querySelector(s).getBoundingClientRect(); return r.top + r.height / 2; };
  const m = box.querySelector('.ctune-chip .m');
  const send = box.querySelector('.send').getBoundingClientRect();
  const attach = box.querySelector('.attach').getBoundingClientRect();
  return {
    drop: box.dataset.drop,
    hints: seen('.cmp-hints'), ring: seen('.ctx-btn .w'), agent: seen('.ctune-chip .a'), effort: seen('.ctune-chip .e > span'),
    modelCut: m.scrollWidth > m.clientWidth + 1,
    oneLine: Math.abs(send.top - attach.top) < 1,
    centres: ['.attach', '.ctune-chip', '.ctx-btn', '.send'].map(mid),
    inside: send.right <= box.getBoundingClientRect().right + 0.5,
  };
};
</script></body></html>`;

type Row = { drop: string; hints: boolean; ring: boolean; agent: boolean; effort: boolean; modelCut: boolean; oneLine: boolean; centres: number[]; inside: boolean };

describe("D929: the rendered row", () => {
  test("one line, one centre, and what is shown always follows the order, zh and en at 320 to 1000", async () => {
    if (!CHROME) return; // a machine without Chrome skips the rendered geometry tests
    const js = await bundle();
    const langs = [
      { lang: "zh", agent: "Antigravity", model: "gemini-3.8-pro-preview", effort: "高", ring: "上下文", hints: ["能做的", "输入"] as [string, string] },
      { lang: "en", agent: "Antigravity", model: "gemini-3.8-pro-preview", effort: "High", ring: "Context", hints: ["What it can do", "Type"] as [string, string] },
    ];
    await withChrome(async (tab) => {
      for (const l of langs) {
        for (const stop of [true, false]) {
          const seen: Record<number, Row> = {};
          for (const w of [320, 390, 800, 1000]) {
            await tab.send("Emulation.setDeviceMetricsOverride", { width: w, height: 600, deviceScaleFactor: 1, mobile: false });
            await tab.show(page(js, { ...l, stop }), "__row");
            const r = await tab.probe<Row>("window.__row()");
            seen[w] = r;
            const at = { lang: l.lang, w, stop };
            expect({ ...at, oneLine: r.oneLine, inside: r.inside }).toEqual({ ...at, oneLine: true, inside: true });
            // One centre line: the buttons, the chip and the meter.
            const c0 = r.centres[0]!;
            expect({ ...at, off: r.centres.map((c) => Math.abs(c - c0) <= 1) }).toEqual({ ...at, off: r.centres.map(() => true) });
            // The order: a later part is never shown when an earlier one has gone.
            const shown = [r.hints, r.ring, r.agent, r.effort];
            const firstKept = shown.indexOf(true);
            if (firstKept >= 0) expect({ ...at, shown, rest: shown.slice(firstKept).every(Boolean) }).toEqual({ ...at, shown, rest: true });
            // The model's name is cut only once all four have gone.
            if (r.modelCut) expect({ ...at, drop: r.drop }).toEqual({ ...at, drop: "hints ring agent effort" });
          }
          // At 1000 the agent and the whole model stand; at 320 (under 340) the chip is its level alone.
          expect(seen[1000]!.agent).toBe(true);
          expect(seen[1000]!.modelCut).toBe(false);
          const s = seen[320]!;
          expect([s.hints, s.ring, s.agent, s.effort]).toEqual([false, false, false, false]);
        }
      }
    });
  }, 60_000);
});

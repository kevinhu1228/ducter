// Batch B, the lead's review: the Partner pane's 伙伴们 rows are one normal row each (one height,
// the whole row the act, 正在聊 and its chevron at the trailing edge), and 更多 has one left edge —
// a row with no art starts on the card's text edge, and inside an opened row the note and lists
// start on the row title's edge. Rendered under the real app.css in headless Chrome at 390 and 1180.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { CHROME, withChrome } from "./chrome-probe.ts";

const css = readFileSync(join(import.meta.dir, "../static/app.css"), "utf8");

const stone = `<span class="stone" data-look="sand" style="width:40px;height:40px"><img src="app/art/idle.webp" alt=""></span>`;
const partnerRow = (name: string, shown: boolean) => `<div class="set-row partner-row">
  <button class="g-row-act" aria-expanded="false" aria-label="修改${name}">
    ${stone}
    <span class="grow partner-words">
      <b>${name}</b>
      <small class="partner-thinks"><span class="coin-art"><img src="app/art/model-codex.webp" width="18" height="18" alt=""></span><span class="facts"><span>想事情用 Codex</span></span></small>
    </span>
    <span class="partner-tail">${shown ? `<span class="g-tag">正在聊</span>` : ""}<svg class="chev-g" width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M4.5 2.5 8 6l-3.5 3.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></span>
  </button>
</div>`;

const probe = (w: number) => `<!doctype html><html lang="zh"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<style>${css}
html,body{margin:0;height:auto;background:var(--bg)}
#probe{margin:0 auto;width:${w < 700 ? 390 : 608}px;max-width:100%;height:auto;max-height:none;overflow:visible;position:static;translate:none}
</style></head><body>
<div id="probe" class="set-page pushed">
  <section class="set partners-set">
    <h3>伙伴们</h3>
    <div class="set-card">
      ${partnerRow("Ducter", true)}
      ${partnerRow("多比", false)}
      ${partnerRow("小新", false)}
      <button class="set-row set-add"><span class="set-tile"><svg width="16" height="16" viewBox="0 0 14 14"><path d="M7 2.5v9M2.5 7h9" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg></span><span class="grow"><b>再加一个伙伴</b><small>比如一个管工作、一个管家里。</small></span></button>
    </div>
  </section>
  <section class="set more-tier">
    <h3>更多</h3>
    <div class="set-card chat-app g-group">
      <div class="g-open-row"><button class="g-open"><span class="grow"><b id="more-title">做事的规则<svg class="chev-g" width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M4.5 2.5 8 6l-3.5 3.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg></b><small>跑腿的事交给 Claude Code，写代码和别的事交给 Codex</small></span></button></div>
      <div class="g-block">
        <p class="g-note" id="more-note">评审想直接发，跟我说一声就行。</p>
        <div class="trust-card-more">
          <div class="trust own"><b id="own-head">自己就做</b><ul><li><svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="M5 10.5l3.5 3.5L15 6.5"/></svg><span>改副本，不动原件</span></li></ul></div>
          <div class="trust asks"><b id="asks-head">先问你</b><ul><li><svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="M5 10.5l3.5 3.5L15 6.5"/></svg><span>付钱</span></li></ul></div>
        </div>
      </div>
      <div class="g-open-row"><button class="g-open"><span class="grow"><b id="plain-title">新任务默认<svg class="chev-g" width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M4.5 2.5 8 6l-3.5 3.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg></b></span></button></div>
    </div>
  </section>
</div>
<script>
window.__partnerGeometry = () => {
  const rect = (s) => document.querySelector(s).getBoundingClientRect();
  const rows = [...document.querySelectorAll('.partner-row')].map((r) => r.getBoundingClientRect());
  const add = rect('.set-add');
  const title = rect('#more-title').left;
  return {
    heights: rows.map((r) => Math.round(r.height * 10) / 10),
    addHeight: Math.round(add.height * 10) / 10,
    title: Math.round(title * 10) / 10,
    plain: Math.round(rect('#plain-title').left * 10) / 10,
    note: Math.round(rect('#more-note').left * 10) / 10,
    own: Math.round(rect('#own-head').left * 10) / 10,
    asks: Math.round(rect('#asks-head').left * 10) / 10,
  };
};
</script></body></html>`;

if (!CHROME) {
  test.skip("the partner rows and More keep one geometry (no Chrome or Chromium here)", () => {});
} else {
  describe("the partner rows and More keep one geometry, at 390 and 1180", () => {
    test("each partner row is one normal row; More's rows and opened blocks share one x", async () => {
      await withChrome(async (tab) => {
        for (const w of [390, 1180]) {
          await tab.send("Emulation.setDeviceMetricsOverride", { width: w, height: 900, deviceScaleFactor: 1, mobile: w < 700, screenWidth: w, screenHeight: 900 });
          await tab.show(probe(w), "__partnerGeometry");
          const v = await tab.probe<{ heights: number[]; addHeight: number; title: number; plain: number; note: number; own: number; asks: number }>("window.__partnerGeometry()");
          for (const h of v.heights) expect(Math.abs(h - v.addHeight), `${w}px: a partner row is a normal row (${h} vs ${v.addHeight})`).toBeLessThanOrEqual(1);
          const near = (name: string, x: number) => expect(Math.abs(x - v.title), `${w}px: ${name} at ${x}, the title at ${v.title}`).toBeLessThanOrEqual(1);
          near("a row with no art", v.plain);
          near("More's note", v.note);
          near("自己就做", v.own);
          near("先问你", v.asks);
        }
      });
    }, 60000);
  });
}

// D707 (setcalm): a Settings card's left-aligned action sits on the card's text column. The
// update card's clay face is the button's box; a text button's words are its visible edge, so a
// leading text button's hover padding is pulled into the row, never indenting its words. Rendered
// under the real app.css in headless Chrome at 390 and 1180.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { CHROME, withChrome } from "./chrome-probe.ts";

const css = readFileSync(join(import.meta.dir, "../static/app.css"), "utf8");

const probe = (w: number) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<style>${css}
html,body{margin:0;height:auto;background:var(--bg)}
#probe{margin:0 auto;width:${w < 700 ? 390 : 608}px;max-width:100%;height:auto;max-height:none;overflow:visible;position:static;translate:none}
</style></head><body>
<div id="probe" class="set-page pushed">
  <div class="ua">
    <div class="ua-head"><b id="ua-title">4 updates</b></div>
    <div class="ua-list"><div class="ua-row no-mark"><span class="ua-what"><span class="ua-name">Ducter on hel</span><span class="ua-ver">0.0.93 → 0.0.94</span></span></div></div>
    <div class="ua-note">Hetzner Server first, then the other computers.</div>
    <div class="ua-act"><button id="ua-btn" class="btn primary"><span class="lbl">Update all</span></button></div>
  </div>
  <section class="set">
    <h3>Import</h3>
    <div class="set-card"><div class="g-block first">
      <small id="card-text">What it reads…</small>
      <div class="btns"><button id="text-btn" class="btn text"><span class="lbl">Not now</span></button></div>
      <div class="btns"><button id="clay-btn" class="btn secondary"><span class="lbl">Bring them in</span></button></div>
    </div></div>
  </section>
</div>
<script>
window.__align = () => {
  const bad = [];
  const near = (name, edge, col) => {
    const d = Math.round((edge - col) * 10) / 10;
    if (Math.abs(d) > 1) bad.push(name + ': ' + edge.toFixed(1) + ' vs the text column ' + col.toFixed(1) + ' (' + d.toFixed(1) + ')');
  };
  near('update card face', document.querySelector('#ua-btn').getBoundingClientRect().left, document.querySelector('#ua-title').getBoundingClientRect().left);
  const col = document.querySelector('#card-text').getBoundingClientRect().left;
  near('card clay face', document.querySelector('#clay-btn').getBoundingClientRect().left, col);
  near('leading text words', document.querySelector('#text-btn .lbl').getBoundingClientRect().left, col);
  return bad;
};
</script></body></html>`;

describe("Settings cards keep one left edge", () => {
  test("a clay face and a leading text button start on their card's text column at 390 and 1180", async () => {
    if (!CHROME) return;
    await withChrome(async (tab) => {
      for (const w of [390, 1180]) {
        await tab.send("Emulation.setDeviceMetricsOverride", { width: w, height: 900, deviceScaleFactor: 1, mobile: w < 700, screenWidth: w, screenHeight: 900 });
        await tab.show(probe(w), "__align");
        const bad = await tab.probe<string[]>("window.__align()");
        expect(bad, `${w}px: ${bad?.join("; ")}`).toEqual([]);
      }
    });
  }, 60000);
});

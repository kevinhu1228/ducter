// D663: 找设置 / Find a setting laid out under the real app.css in headless Chrome at 390 (a finger)
// and 1180: the field under the title at least 44 tall under a finger, full-width found rows at
// least 44 tall, the value never past the card, the pane its own line, nothing past the sheet.
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { CHROME, withChrome } from "./chrome-probe.ts";

const css = readFileSync(join(import.meta.dir, "../static/app.css"), "utf8");

const chev = `<span class="chev"><svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M4.5 2.5l3.5 3.5-3.5 3.5" fill="none" stroke="currentColor" stroke-width="1.8"/></svg></span>`;
const row = (t: string, pane: string, value: string) =>
  `<button type="button" role="option" class="set-row sf-row"><span class="sf-art"><img src="" alt="" width="32" height="32"></span><span class="grow"><b>${t}</b>${pane ? `<small class="sf-pane">${pane}</small>` : ""}</span>${value ? `<span class="sf-value">${value}</span>` : ""}${chev}</button>`;
const probe = (w: number) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<style>${css}
html,body{margin:0;height:auto;background:var(--bg)}
#probe{margin:0 auto;width:${w < 700 ? w : 608}px;max-width:100%;height:auto;max-height:none;overflow:visible;position:static;translate:none;padding:0 16px;box-sizing:border-box}
</style></head><body>
<div id="probe" class="sheet"><div class="set-page">
  <h2>Settings</h2>
  <label class="find-field set-find" id="field"><svg width="16" height="16"></svg><input type="search" value="notif" aria-label="Find a setting"><button type="button" class="find-clear" aria-label="Clear"><svg width="12" height="12"></svg></button></label>
  <p class="sf-count">4 settings found</p>
  <div class="set-card set-list sf-list" role="listbox">
    ${row("Notifications", "", "On")}
    ${row("Quiet hours", "Notifications", "23:00 to 08:00")}
    ${row("When I notice something", "Notifications", "Up to 3 a day")}
    ${row("How long before I go with the default", "Notifications", "30 min")}
    ${row("Let agents connected to Nowledge Mem reach Ducter", "Agent messaging", "")}
  </div>
  <div class="sf-none"><span class="avatar" style="width:36px;height:36px"></span><div class="sf-none-words"><p class="sf-none-say">No setting called “a very long thing someone typed into the field”.</p><p class="sf-none-ask">Tell me what you'd like changed, and I'll change it.</p><button class="btn secondary sm"><span class="lbl">Tell Ducter in the conversation</span></button></div></div>
</div></div>
<script>
window.__audit = (touch) => {
  const bad = [];
  const probe = document.getElementById('probe');
  const pr = probe.getBoundingClientRect();
  for (const e of probe.querySelectorAll('*')) {
    const r = e.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    if (r.left < pr.left - 1 || r.right > pr.right + 1) bad.push('past the sheet: ' + e.className + ' ' + Math.round(r.left) + '..' + Math.round(r.right));
  }
  const field = document.getElementById('field').getBoundingClientRect();
  if (field.height < (touch ? 44 : 40) - 0.5) bad.push('field ' + field.height + ' tall');
  const card = document.querySelector('.sf-list').getBoundingClientRect();
  for (const r of document.querySelectorAll('.sf-row')) {
    const b = r.getBoundingClientRect();
    if (b.height < 44) bad.push('row ' + b.height + ' tall');
    if (Math.abs(b.width - card.width) > 1) bad.push('row not full width: ' + b.width + ' of ' + card.width);
    const v = r.querySelector('.sf-value');
    if (v && v.getBoundingClientRect().right > b.right) bad.push('value past its row');
    const words = r.querySelector('.grow').getBoundingClientRect();
    if (words.width < 120) bad.push('words squeezed to ' + words.width);
  }
  if (touch) {
    const x = document.querySelector('.find-clear').getBoundingClientRect();
    if (x.width < 44 || x.height < 44) bad.push('clear ' + x.width + '×' + x.height);
  }
  if (document.documentElement.scrollWidth > innerWidth + 1) bad.push('sideways scroll');
  return bad;
};
</script></body></html>`;

test("the field, the found rows and the calm line hold at 390 and 1180 (D663)", async () => {
  if (!CHROME) return;
  await withChrome(async (tab) => {
    for (const w of [390, 1180]) {
      const touch = w < 700;
      await tab.send("Emulation.setDeviceMetricsOverride", { width: w, height: 900, deviceScaleFactor: 1, mobile: touch, screenWidth: w, screenHeight: 900 });
      await tab.send("Emulation.setTouchEmulationEnabled", { enabled: touch, maxTouchPoints: touch ? 5 : 1 });
      await tab.show(probe(w), "__audit");
      const bad = await tab.probe<string[]>(`window.__audit(${touch})`);
      expect(bad, `${w}px: ${bad?.join("; ")}`).toEqual([]);
    }
  });
}, 60000);

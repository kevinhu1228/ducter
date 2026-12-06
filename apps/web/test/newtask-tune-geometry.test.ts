// D698 (#289): the model step starts on the pills' left edge and keeps their row gap; its open
// list at 390 scrolls within itself, never past the card and never under 开始. Rendered under the
// real app.css in headless Chrome (the geometry tests' technique).
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { CHROME, withChrome } from "./chrome-probe.ts";

const css = readFileSync(join(import.meta.dir, "../static/app.css"), "utf8");

const caret = `<svg class="caret" viewBox="0 0 10 10" aria-hidden="true"><path d="M2 3.5 5 6.7 8 3.5" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>`;
const folder = `<svg class="nt-glyph" viewBox="0 0 16 16" aria-hidden="true"></svg>`;
const pill = (label: string, inner: string) => `<button class="pill" aria-label="${label}">${inner}${caret}</button>`;
const row = (label: string, on: boolean) =>
  `<button class="menu-row${on ? " on" : ""}" role="radio" aria-checked="${on}" aria-label="${label}"><span class="mr-body"><span class="mr-t"><b>${label}</b></span></span></button>`;
// Codex 0.169's own list (6+), real-length names and one long one — the Mac's fixture too.
const MODELS = ["GPT-6.2-Sol", "GPT-6.2-Astra", "GPT-6.1 Terra", "GPT-6.1-Sol", "GPT-6-Astra", "GPT-6-Sol", "GPT-6-Luna", "GPT-5.6-Sol", "GPT-6.2-Sol-Preview-Long"];

const card = (open: boolean) => `<!doctype html><html lang="zh"><head><meta charset="utf-8"><style>${css}
html,body{margin:0;background:var(--bg)}
body{display:flex;justify-content:center;padding:16px 0}
#probe{position:static;margin:0 auto;box-sizing:border-box;border-radius:18px}
#probe.sheet.newtask{width:min(100%,640px)}
</style></head><body><div id="probe" class="sheet newtask">
  <h2>新建</h2>
  <div class="nt-what"><textarea rows="4">把登录页的闪退修掉</textarea></div>
  <div class="nt-steps">
    <div class="nt-pills">
      ${pill("在哪儿做，ducter", `${folder}<b>ducter</b>`)}
      ${pill("从哪个分支开始，main", `<code>main</code>`)}
      ${pill("谁来做，Codex", `<b>Codex</b>`)}
      ${pill("什么时候开始，现在", `<b>现在</b>`)}
    </div>
    <div class="nt-tune-step">
      <div class="nt-tune-pills">
        ${pill("模型，GPT-6.1 Terra", `<small class="pill-fact">模型</small><b>GPT-6.1 Terra</b><small class="suggested">推荐</small>`)}
        ${pill("思考深度，低", `<small class="pill-fact">思考深度</small><b>低</b><small class="nt-dflt">默认</small>`)}
      </div>
      ${open ? `<div class="nt-list" role="radiogroup" aria-label="模型"><small>模型</small>${MODELS.map((m, i) => row(m, i === 2)).join("")}</div>` : ""}
    </div>
  </div>
  <div class="btns"><button class="btn primary grow"><span class="lbl">开始</span></button><button class="btn text"><span class="lbl">取消</span></button></div>
</div>
<script>
window.__geo = () => {
  const probe = document.getElementById('probe');
  const pr = probe.getBoundingClientRect();
  const pills = document.querySelector('.nt-pills');
  const p0 = pills.querySelector('.pill').getBoundingClientRect();
  const step = document.querySelector('.nt-tune-step');
  const s0 = step.querySelector('.nt-tune-pills .pill').getBoundingClientRect();
  const btns = document.querySelector('.btns').getBoundingClientRect();
  const list = document.querySelector('.nt-list');
  const lr = list ? list.getBoundingClientRect() : null;
  return {
    pillLeft: p0.left, stepLeft: s0.left,
    gap: parseFloat(getComputedStyle(pills).rowGap) || 0,
    stepGap: s0.top - pills.getBoundingClientRect().bottom,
    list: lr ? { right: lr.right, bottom: lr.bottom, scroll: list.scrollHeight, client: list.clientHeight } : null,
    btnsTop: btns.top, probeRight: pr.right, probeBottom: pr.bottom,
    sideways: document.documentElement.scrollWidth - innerWidth,
  };
};
</script></body></html>`;

type Geo = {
  pillLeft: number; stepLeft: number; gap: number; stepGap: number;
  list: { right: number; bottom: number; scroll: number; client: number } | null;
  btnsTop: number; probeRight: number; probeBottom: number; sideways: number;
};

describe("D698: the model step aligns with the pills and its list stays on the card", () => {
  test("the step's first pill is on the pills' left edge at 390 and 1180, and the open list scrolls within the card at 390", async () => {
    if (!CHROME) return; // a machine without Chrome skips the rendered geometry tests
    await withChrome(async (tab) => {
      for (const w of [390, 1180]) {
        for (const open of [false, true]) {
          await tab.send("Emulation.setDeviceMetricsOverride", { width: w, height: 844, deviceScaleFactor: 1, mobile: w < 700, screenWidth: w, screenHeight: 844 });
          await tab.show(card(open), "__geo");
          const g = await tab.probe<Geo>("window.__geo()");
          expect(g.stepLeft, `${w}${open ? " open" : ""}: the step's first pill on the pills' left edge`).toBeCloseTo(g.pillLeft, 0);
          expect(g.stepGap, `${w}${open ? " open" : ""}: the pills' own row gap above the step`).toBeCloseTo(g.gap, 0);
          expect(g.sideways, `${w}: no sideways scroll`).toBeLessThanOrEqual(1);
          if (open && g.list) {
            expect(g.list.right, `${w}: the list stays inside the card`).toBeLessThanOrEqual(g.probeRight + 0.5);
            expect(g.list.bottom, `${w}: the list never runs under 开始`).toBeLessThanOrEqual(g.btnsTop + 0.5);
            if (w === 390) expect(g.list.scroll, "390: a 9-model list scrolls within itself").toBeGreaterThan(g.list.client);
          }
        }
      }
    });
  }, 90000);

  test("the step keeps no indent of its own and joins the pills' group", () => {
    expect(css).toContain(".nt-steps {");
    expect(css).toMatch(/\.nt-steps \{[^}]*gap: var\(--s2\);/);
    expect(css).not.toMatch(/\.nt-tune-step \{[^}]*padding(-left)?:/);
    expect(css).toMatch(/\.nt-tune-pills \{[^}]*gap: var\(--s2\);/);
    // A long list scrolls in place, never grows the card.
    expect(css).toMatch(/\.nt-list \{[\s\S]*?max-height: 300px;[\s\S]*?overflow-y: auto;/);
  });
});

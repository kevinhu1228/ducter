// D666 (research/247 Brief D): the two quiet links under Accounts and the device rename reach
// a thumb's 44 at 390, rendered under the real app.css in headless Chrome with touch emulation.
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
  <section class="accounts">
    <button class="qlink" id="add">用地址和密钥添加<svg width="12" height="12"></svg></button>
  </section>
  <form class="acct-form">
    <button type="button" class="qlink" id="how">怎么连<svg width="12" height="12"></svg></button>
  </form>
  <div class="dc-name"><button class="dev-name" id="name">Weyl 的 MacBook Pro<span class="pen"></span></button></div>
</div>
<script>
window.__audit = () => ["add", "how", "name"].map((id) => {
  const r = document.getElementById(id).getBoundingClientRect();
  return { id, w: r.width, h: r.height };
});
</script></body></html>`;

describe("the quiet links reach 44 at 390", () => {
  test("用地址和密钥添加, 怎么连 and the device name are 44 tall and wide under a finger", async () => {
    if (!CHROME) return; // a machine without Chrome skips the other rendered geometry tests too
    await withChrome(async (tab) => {
      for (const w of [390, 1180]) {
        const touch = w === 390;
        await tab.send("Emulation.setDeviceMetricsOverride", { width: w, height: 900, deviceScaleFactor: 1, mobile: touch, screenWidth: w, screenHeight: 900 });
        await tab.send("Emulation.setTouchEmulationEnabled", { enabled: touch, maxTouchPoints: 5 });
        await tab.show(page, "__audit");
        for (const v of await tab.probe<{ id: string; w: number; h: number }[]>("window.__audit()")) {
          if (touch) {
            expect(v.h, `${v.id} height at ${w}`).toBeGreaterThanOrEqual(44);
            expect(v.w, `${v.id} width at ${w}`).toBeGreaterThanOrEqual(44);
          }
        }
      }
    });
  }, 60000);
});

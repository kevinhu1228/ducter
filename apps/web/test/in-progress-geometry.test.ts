// D1122: 进行中 / In progress under the real app.css, in headless Chrome: a row's words and its project
// share the second line without touching (or the project is left out whole), in the sidebar's widths (its 256 at 1000, 288 at 1366 and
// 1400) and as Tasks' rows on one pane (320, 390, 744); and on a phone Find shares its line with
// 筛选 / Filter and 视图 / Views where there is room, so the first running row is on the first screen.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { CHROME, withChrome } from "./chrome-probe.ts";

const css = readFileSync(join(import.meta.dir, "../static/app.css"), "utf8");
const chev = '<svg width="12" height="12" viewBox="0 0 12 12" class="chev-g"><path d="M4.5 2.5 8 6l-3.5 3.5"/></svg>';
const row = (title: string, when: string, words: string, project: string, tone = "") => `<div class="sb-slot"><div class="sb-row two"><a href="#x" class="sb-main"><span class="sb-mark"><svg viewBox="0 0 20 20" width="18" height="18"><circle cx="10" cy="10" r="8.4"/></svg></span><span class="sb-tx"><span class="sb-l1"><span class="sb-t">${title}</span><span class="sb-r">${when}</span></span><span class="sb-l2 ${tone}${project ? " where" : ""}">${project ? `<span class="sb-w">${words}</span><span class="sb-p">${project}</span>` : words}</span></span></a><span class="sb-more"><button class="more-btn">⋯</button></span></div></div>`;
const part = (zh: boolean) => `<section class="sb-part"><div class="sb-head"><button class="sb-chev">${chev}</button><span class="sb-name">${zh ? "进行中" : "In progress"}<span class="sb-n">11</span></span></div><p class="sb-sub">${zh ? "你交代的" : "You asked"}</p>
${zh ? row("退款支持多个币种", "9:55", "CI 没过", "api", "failed") : row("Refunds in several currencies", "9:55", "CI failed", "api", "failed")}
${zh ? row("把结账拆成三步，地址、配送和支付各自一步", "45 分钟", "支付那一步加好了 3DS，在跑整条结账流程的测试。", "webshop-storefront") : row("Split checkout into three steps, one each for address, delivery and payment", "45 min", "Adding 3DS to the payment step, then the whole checkout's tests.", "webshop-storefront")}
</section>`;
const tools = (zh: boolean) => `<div class="board-top"><div class="strip-row list-toolbar"><span class="fchip-wrap"><button class="btn text sm filter-open"><span class="lbl">${zh ? "筛选" : "Filter"}</span>${chev}</button></span><span class="fchip-wrap"><button class="btn text sm views-chip"><span class="lbl">${zh ? "视图" : "Views"}</span>${chev}</button></span><span class="grow"></span><label class="find"><svg viewBox="0 0 16 16" width="16" height="16"></svg><input type="search" placeholder="${zh ? "找一个任务…" : "Find a task…"}"></label></div></div>`;
const page = (zh: boolean, w: number, pane: boolean) => `<!doctype html><html lang="${zh ? "zh" : "en"}"><head><meta charset="utf-8"><style>${css}
html,body{margin:0;height:auto}</style></head><body><div id="box" style="width:${pane ? w - 32 : w}px">
${pane ? `<div class="onhand-list room-phone">${tools(zh)}<div class="sb sb-tree">${part(zh)}</div></div>` : `<div class="sb">${part(zh)}</div>`}
</div><script>window.measure=()=>{const r=(e)=>{const b=e.getBoundingClientRect();return{x:b.left,r:b.right,y:b.top,b:b.bottom,w:b.width,h:b.height}};
const box=r(document.getElementById("box"));return{box,over:document.getElementById("box").scrollWidth-box.w,
rows:[...document.querySelectorAll(".sb-row")].map((e)=>({row:r(e),t:r(e.querySelector(".sb-t")),w:r(e.querySelector(".sb-w")),p:r(e.querySelector(".sb-p")),l2:r(e.querySelector(".sb-l2")),when:r(e.querySelector(".sb-r"))})),
sub:r(document.querySelector(".sb-sub")),tools:[...document.querySelectorAll(".strip-row .btn,.strip-row .find")].map(r)}}</script></body></html>`;

describe.skipIf(!CHROME)("进行中's rows at every width", () => {
  test("words and project share a line, whole or cut, never touching", async () => {
    await withChrome(async (tab) => {
      for (const zh of [false, true])
        for (const [w, pane] of [[256, false], [288, false], [320, true], [390, true], [744, true]] as const) {
          await tab.show(page(zh, w, pane), "measure");
          const m = await tab.probe("measure()");
          const at = `${zh ? "zh" : "en"} ${w}`;
          expect([at, m.over <= 0]).toEqual([at, true]);
          for (const x of m.rows) {
            // The project stands whole beside the words, or not at all: wrapped out of the one line shown.
            const shown = Math.abs(x.w.y - x.p.y) <= 2;
            expect([at, "one line", x.l2.h < 24 && (shown || x.p.y >= x.l2.b - 0.5)]).toEqual([at, "one line", true]);
            expect([at, "apart", (!shown || x.p.x - x.w.r >= 4) && x.when.x - x.t.r >= 4]).toEqual([at, "apart", true]);
            if (x === m.rows[0]) expect([at, "short words leave it room", shown]).toEqual([at, "short words leave it room", true]);
            expect([at, "inside", x.p.r <= x.row.r && x.w.w > 30]).toEqual([at, "inside", true]);
            expect([at, "edges", Math.abs(x.t.x - x.w.x) <= 1 && Math.abs(x.p.r - x.when.r) <= 1]).toEqual([at, "edges", true]);
            if (pane) expect([at, "touch", x.row.h >= 44]).toEqual([at, "touch", true]);
          }
          if (pane) {
            const [filter, , find] = m.tools;
            // One line from 390; at 320 the words decide, and Find takes a line of its own before it is a stub.
            if (w >= 390) expect([at, "find", Math.abs((find.y + find.b) / 2 - (filter.y + filter.b) / 2) <= 3]).toEqual([at, "find", true]);
            expect([at, "find's room", find.w >= 140]).toEqual([at, "find's room", true]);
          }
        }
    });
  }, 90_000);
});

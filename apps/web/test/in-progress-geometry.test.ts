// D1122, D1154: 进行中 / In progress under the real app.css, in headless Chrome: a sidebar row's title and
// time never touch and its words keep one line on the title's edge (256 at 1000, 288 at 1366 and 1400);
// and on a phone one quiet line holds the arrangement and Find's glyph, and Find open takes the line's place.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { CHROME, withChrome } from "./chrome-probe.ts";

const css = readFileSync(join(import.meta.dir, "../static/app.css"), "utf8");
const chev = '<svg width="12" height="12" viewBox="0 0 12 12" class="chev-g"><path d="M4.5 2.5 8 6l-3.5 3.5"/></svg>';
const row = (title: string, when: string, words: string, tone = "") => `<div class="sb-slot"><div class="sb-row two"><a href="#x" class="sb-main"><span class="sb-mark"><svg viewBox="0 0 20 20" width="18" height="18"><circle cx="10" cy="10" r="8.4"/></svg></span><span class="sb-tx"><span class="sb-l1"><span class="sb-t">${title}</span><span class="sb-r">${when}</span></span><span class="sb-l2 ${tone}">${words}</span></span></a><span class="sb-more"><button class="more-btn">⋯</button></span></div></div>`;
const part = (zh: boolean) => `<section class="sb-part"><div class="sb-head"><button class="sb-chev">${chev}</button><span class="sb-name">${zh ? "进行中" : "In progress"}<span class="sb-n">11</span></span></div><p class="sb-sub">${zh ? "你交代的" : "You asked"}</p>
${zh ? row("退款支持多个币种", "9:55", "CI 没过", "failed") : row("Refunds in several currencies", "9:55", "CI failed", "failed")}
${zh ? row("把结账拆成三步，地址、配送和支付各自一步", "45 分钟", "支付那一步加好了 3DS，在跑整条结账流程的测试。") : row("Split checkout into three steps, one each for address, delivery and payment", "45 min", "Adding 3DS to the payment step, then the whole checkout's tests.")}
</section>`;
const find = (zh: boolean) => `<label class="find"><svg viewBox="0 0 16 16" width="18" height="18"></svg><input type="search" placeholder="${zh ? "搜索…" : "Find a task…"}"></label>`;
const bar = (inner: string) => `<div class="board-top"><div class="strip-row list-toolbar">${inner}</div></div>`;
/** The one quiet line, and the same line with Find open in its place. */
const tools = (zh: boolean) => bar(`<button class="chip-btn on close"><span class="cw">${zh ? "专注视图和配文章的图" : "The Focus view and Pictures for the post"}</span><svg class="chip-x" width="10" height="10"></svg></button><span class="fchip-wrap"><button class="btn text sm arrange-open"><span class="lbl">${zh ? "按项目，紧凑" : "By project, compact"}</span>${chev}</button></span><span class="grow"></span><button class="icon-btn find-open"><svg viewBox="0 0 16 16" width="18" height="18"></svg></button>`) + bar(`${find(zh)}<button class="btn text sm"><span class="lbl">${zh ? "取消" : "Cancel"}</span></button>`);
const page = (zh: boolean, w: number, pane: boolean) => `<!doctype html><html lang="${zh ? "zh" : "en"}"><head><meta charset="utf-8"><style>${css}
html,body{margin:0;height:auto}</style></head><body><div id="box" style="width:${pane ? w - 32 : w}px">
${pane ? `<div class="onhand-list room-phone">${tools(zh)}</div>` : `<div class="sb">${part(zh)}</div>`}
</div><script>window.measure=()=>{const r=(e)=>{const b=e.getBoundingClientRect();return{x:b.left,r:b.right,y:b.top,b:b.bottom,w:b.width,h:b.height}};
const box=r(document.getElementById("box"));return{box,over:document.getElementById("box").scrollWidth-box.w,
rows:[...document.querySelectorAll(".sb-row")].map((e)=>({row:r(e),t:r(e.querySelector(".sb-t")),l2:r(e.querySelector(".sb-l2")),when:r(e.querySelector(".sb-r"))})),
lines:[...document.querySelectorAll(".strip-row")].map(r),targets:[...document.querySelectorAll(".strip-row .btn,.strip-row .icon-btn")].map(r),find:document.querySelector(".strip-row .find")&&r(document.querySelector(".strip-row .find"))}}</script></body></html>`;

describe.skipIf(!CHROME)("进行中's rows, and Find's room", () => {
  test("a title and its time never touch, the words keep one line on its edge; Find has its room on a phone", async () => {
    await withChrome(async (tab) => {
      for (const zh of [false, true])
        for (const [w, pane] of [[256, false], [288, false], [320, true], [390, true], [744, true]] as const) {
          await tab.show(page(zh, w, pane), "measure");
          const m = await tab.probe("measure()");
          const at = `${zh ? "zh" : "en"} ${w}`;
          // Find's glyph stands on the sheets' edge; its thumb-wide target reaches into the page's own margin (16).
          expect([at, m.over <= (pane ? 14 : 0)]).toEqual([at, true]);
          for (const x of m.rows) {
            expect([at, "one line", x.l2.h < 24]).toEqual([at, "one line", true]);
            expect([at, "apart", x.when.x - x.t.r >= 4]).toEqual([at, "apart", true]);
            expect([at, "edges", Math.abs(x.t.x - x.l2.x) <= 1 && x.l2.r <= x.row.r]).toEqual([at, "edges", true]);
          }
          if (pane) {
            // One line at every width: what it is narrowed to gives way first; every target a thumb tall.
            for (const l of m.lines) expect([at, "one line", l.h <= 45]).toEqual([at, "one line", true]);
            for (const b of m.targets) expect([at, "a target", b.h >= 43.5]).toEqual([at, "a target", true]);
            expect([at, "find's room", m.find.w >= 200]).toEqual([at, "find's room", true]);
          }
        }
    });
  }, 90_000);
});

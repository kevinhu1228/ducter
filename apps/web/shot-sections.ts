// D1010 (#675): a task's verdict over folds in the conversation (demo.ts DEMO_SECTIONS=1): closed,
// then its first fold open; phone and wide, light and dark. Headless, 2x.
//   bun apps/web/shot-sections.ts --port 7991 --lang zh --out .shots/sections/web
import { mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { openPage, sleep } from "./cdp-lite.ts";

const argv = process.argv.slice(2);
const arg = (k: string, d: string) => {
  const i = argv.indexOf(`--${k}`);
  return i >= 0 ? argv[i + 1]! : d;
};
const port = Number(arg("port", "7991"));
if (port === 7777) throw new Error("never 7777");
const lang = arg("lang", "zh");
const OUT = resolve(arg("out", ".shots/sections/web"));
mkdirSync(OUT, { recursive: true });
const base = `http://127.0.0.1:${port}`;
const sizes = arg("sizes", "320x700,390x844,1000x800,1400x900").split(",").map((s) => s.split("x").map(Number) as [number, number]);
for (const dark of arg("themes", "light,dark").split(",").map((t) => t === "dark")) {
  for (const [w, h] of sizes) {
    const p = await openPage({ width: w, height: h, dark, phone: w < 600 });
    try {
      await p.send("Page.navigate", { url: `${base}/app` });
      await sleep(1500);
      await p.eval(`localStorage.setItem("ducter.lang", ${JSON.stringify(lang)}); localStorage.setItem("ducter.theme", ${JSON.stringify(dark ? "dark" : "light")})`);
      await p.send("Page.navigate", { url: `${base}/app` });
      await sleep(2500);
      const name = (s: string) => join(OUT, `sections-${s}-${w}-${dark ? "dark" : "light"}-${lang}.png`);
      // The last sections card in view.
      await p.eval(`(() => { const c = [...document.querySelectorAll(".rich-sections")].pop(); c && c.scrollIntoView({ block: "center" }); })()`);
      await sleep(600);
      await p.shot(name("closed"));
      await p.eval(`(() => { const c = [...document.querySelectorAll(".rich-sections")].pop(); c?.querySelector(".dc-fold-row")?.click(); })()`);
      await sleep(600);
      await p.eval(`(() => { const c = [...document.querySelectorAll(".rich-sections")].pop(); c && c.scrollIntoView({ block: "center" }); })()`);
      await sleep(400);
      await p.shot(name("open"));
    } finally {
      await p.close();
    }
  }
}
console.log(`shots in ${OUT}`);

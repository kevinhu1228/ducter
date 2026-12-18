// D1012: an app's ducter.open({ newTask }) and ({ taskId }) through the web client, against
// demo-apps.ts: the app's sheet, then New task with the app's text in it; phone and wide, light and dark.
//   bun apps/web/shot-app-open.ts --port 7983 --lang zh --out .shots/app-open/web
import { mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { openPage, sleep } from "./cdp-lite.ts";

const argv = process.argv.slice(2);
const arg = (k: string, d: string) => {
  const i = argv.indexOf(`--${k}`);
  return i >= 0 ? argv[i + 1]! : d;
};
const port = Number(arg("port", "7983"));
if (port === 7777) throw new Error("never 7777");
const lang = arg("lang", "zh");
const OUT = resolve(arg("out", ".shots/app-open/web"));
mkdirSync(OUT, { recursive: true });
const base = `http://127.0.0.1:${port}`;
const id = arg("id", "");
if (!id) throw new Error("--id <app id> (the demo prints it)");
const text = lang === "zh" ? "把北京出差的 3 笔报销整理好，周五前交给财务\n发票在「北京出差」小应用里" : "File the 3 Beijing trip expenses with finance by Friday\nThe receipts are in the Beijing trip app";
for (const dark of [false, true]) {
  for (const [w, h] of [[390, 844], [1400, 900]] as const) {
    const p = await openPage({ width: w, height: h, dark, phone: w < 600 });
    try {
      const go = async (hash: string, wait = 1500) => {
        await p.send("Page.navigate", { url: `${base}/app${hash}` });
        await sleep(wait);
      };
      await go("");
      await p.eval(`localStorage.setItem("ducter.lang", ${JSON.stringify(lang)}); localStorage.setItem("ducter.theme", ${JSON.stringify(dark ? "dark" : "light")})`);
      const name = (s: string) => join(OUT, `${s}-${w}-${dark ? "dark" : "light"}-${lang}.png`);
      await go(`#app=${id}`, 3000);
      await p.shot(name("1-app"));
      // As the app's own bridge posts it: a message whose source is the app's frame (out of process).
      await p.eval(`(() => { const f = document.querySelector("iframe"); window.dispatchEvent(new MessageEvent("message", { data: { t: "show", newTask: { text: ${JSON.stringify(text)} }, ducterApp: ${JSON.stringify(id)} }, source: f.contentWindow })); return 1; })()`);
      await sleep(1200);
      await p.shot(name("2-newtask"));
    } finally {
      await p.close();
    }
  }
}
console.log("shots in", OUT);

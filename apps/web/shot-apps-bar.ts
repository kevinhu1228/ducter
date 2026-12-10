// D990: walk the apps a real model made (demo-apps-bar.ts) through the web client: the conversation
// with their cards, the shelf, each app's sheet; phone and wide, light and dark. Headless, 2x.
//   bun apps/web/shot-apps-bar.ts --port 7991 --lang zh --out .shots/apps-bar/web [--ids a,b] [--tag before]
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
const tag = arg("tag", "now");
const OUT = resolve(arg("out", ".shots/apps-bar/web"));
mkdirSync(OUT, { recursive: true });
const base = `http://127.0.0.1:${port}`;
const list = (await (await fetch(`${base}/api/apps`).catch(() => undefined))?.json().catch(() => undefined)) as { apps?: { id: string }[] } | undefined;
const ids = arg("ids", "") ? arg("ids", "").split(",") : (list?.apps ?? []).map((a) => a.id);
const sizes = (arg("sizes", "390x844,1400x900") || "").split(",").map((s) => s.split("x").map(Number) as [number, number]);
for (const dark of arg("themes", "light,dark").split(",").map((t) => t === "dark")) {
  for (const [w, h] of sizes) {
    const p = await openPage({ width: w, height: h, dark, phone: w < 600 });
    try {
      const go = async (hash: string, wait = 1500) => {
        await p.send("Page.navigate", { url: `${base}/app${hash}` });
        await sleep(wait);
      };
      await go("");
      await p.eval(`localStorage.setItem("ducter.lang", ${JSON.stringify(lang)}); localStorage.setItem("ducter.theme", ${JSON.stringify(dark ? "dark" : "light")})`);
      const name = (s: string) => join(OUT, `${tag}-${s}-${w}-${dark ? "dark" : "light"}-${lang}.png`);
      await go("", 2500);
      await p.shot(name("conversation"));
      await go("#apps", 2000);
      await p.shot(name("shelf"));
      for (const id of ids) {
        await go(`#app=${id}`, 2500);
        await p.shot(name(`app-${id}`));
      }
    } finally {
      await p.close();
    }
  }
}
console.log(`shots in ${OUT}`);

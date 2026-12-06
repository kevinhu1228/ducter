// D831 (design/auto-as-code.md §5.5, brief d): the Auto page's one file fact (规则写在 / Rules live
// in: the repository, the path, the commit) and, under it, how it stands against that file, from
// the real web client against demo-keep-spec.ts, in headless Chrome at 390 and 1180, zh and en,
// light and dark, 2x; each page whole, its rules card, and its file row cropped. Into
// .shots/auto-d/web, one folder for every drift state (DEMO_SPEC_STATE names them).
//
//   DUCTER_PORT=7266 DUCTER_DATA_DIR=<scratch> DEMO_SPEC_STATE=changed bun apps/web/demo-keep-spec.ts
//   KEEP_ID=kp_… DUCTER_PORT=7266 DEMO_SPEC_STATE=changed bun apps/web/shot-keep-spec.ts
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { openPage, sleep } from "./cdp-lite.ts";

const ROOT = join(import.meta.dir, "..", "..");
const PORT = Number(process.env.DUCTER_PORT ?? 7266);
const KEEP = process.env.KEEP_ID;
const STATE = process.env.DEMO_SPEC_STATE ?? "written";
if (!KEEP) throw new Error("KEEP_ID is needed (the demo prints it)");
const OUT = join(process.env.DUCTER_SHOTS_DIR ?? join(ROOT, ".shots"), "auto-d", "web");
mkdirSync(OUT, { recursive: true });

for (const w of [390, 1180]) {
  for (const lang of ["zh", "en"] as const) {
    for (const dark of [false, true]) {
      const page = await openPage({ width: w, height: w < 600 ? 844 : 1000, dark, phone: w < 600 });
      try {
        await page.send("Page.navigate", { url: `http://127.0.0.1:${PORT}/app` });
        await sleep(600);
        await page.eval(`localStorage.setItem("ducter.lang", ${JSON.stringify(lang)})`);
        await page.send("Page.navigate", { url: `http://127.0.0.1:${PORT}/app#keep=${KEEP}/full` });
        await sleep(200);
        await page.send("Page.reload");
        const label = lang === "zh" ? "规则写在" : "Rules live in";
        if (!(await page.waitText(label, 10_000))) throw new Error(`no file row at ${w} ${lang} ${dark}: ${(await page.eval<string>("document.body.innerText")).slice(0, 600)}`);
        await sleep(500);
        const name = `web-${STATE}-${w}-${lang}-${dark ? "dark" : "light"}`;
        await page.shot(join(OUT, `${name}.png`));
        // The file's row and the standing line under it, 2x, near the card's text edge.
        const row = await page.eval<{ x: number; y: number; width: number; height: number } | null>(`(() => {
          const row = document.querySelector(".er-file");
          if (!row) return null;
          row.scrollIntoView({ block: "center" });
          const r = row.getBoundingClientRect();
          return { x: Math.max(0, r.x - 8), y: Math.max(0, r.y - 8), width: Math.min(r.width + 16, ${w}), height: Math.min(r.height + 16, 420) };
        })()`);
        await sleep(300);
        if (!row) throw new Error(`no .er-file row at ${w} ${lang} ${dark}`);
        await page.shot(join(OUT, `${name}-file.png`), row);
        // The rules card, from its first row through its last.
        const card = await page.eval<{ x: number; y: number; width: number; height: number } | null>(`(() => {
          const card = document.querySelector(".kp-rules");
          if (!card) return null;
          card.scrollIntoView({ block: "center" });
          const r = card.getBoundingClientRect();
          return { x: Math.max(0, r.x - 8), y: Math.max(0, r.y - 8), width: Math.min(r.width + 16, ${w}), height: Math.min(r.height + 16, 900) };
        })()`);
        await sleep(300);
        if (card) await page.shot(join(OUT, `${name}-rules.png`), card);
        console.log(name);
      } finally {
        await page.close();
      }
    }
  }
}

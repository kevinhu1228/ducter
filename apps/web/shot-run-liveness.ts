// D988: the Auto's card on Tasks and its row beside an opened task, from the real web
// client against demo-run-liveness.ts, in headless Chrome at 390 and 1400, light and dark, with 2x
// crops of the card and the row. Into .shots/run-liveness/, named by DEMO_RUN (before: the same
// seed on main).
//   DUCTER_PORT=7631 DEMO_LANG=zh DEMO_RUN=moving bun apps/web/demo-run-liveness.ts
//   DUCTER_PORT=7631 DEMO_LANG=zh DEMO_RUN=moving bun apps/web/shot-run-liveness.ts
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { openPage, sleep } from "./cdp-lite.ts";

const ROOT = join(import.meta.dir, "..", "..");
const PORT = Number(process.env.DUCTER_PORT ?? 7631);
const RUN = process.env.DEMO_RUN ?? "moving";
const LANG = process.env.DEMO_LANG ?? "zh";
const OUT = join(process.env.DUCTER_SHOTS_DIR ?? join(ROOT, ".shots"), "run-liveness");
mkdirSync(OUT, { recursive: true });

type Box = { x: number; y: number; width: number; height: number };
const boxOf = (sel: string, w: number) => `(() => {
  const el = [...document.querySelectorAll(${JSON.stringify(sel)})].find((e) => e.textContent.includes("mem-release"));
  if (!el) return null;
  el.scrollIntoView({ block: "center" });
  const r = el.getBoundingClientRect();
  return { x: Math.max(0, r.x - 10), y: Math.max(0, r.y - 10), width: Math.min(r.width + 20, ${w}), height: r.height + 20 };
})()`;

for (const w of [390, 1400]) {
  for (const dark of [false, true]) {
    const page = await openPage({ width: w, height: w < 600 ? 844 : 900, dark, phone: w < 600 });
    try {
      const name = `web-${RUN}-${LANG}-${w}-${dark ? "dark" : "light"}`;
      await page.send("Page.navigate", { url: `http://127.0.0.1:${PORT}/app` });
      await sleep(600);
      await page.eval(`localStorage.setItem("ducter.lang", ${JSON.stringify(LANG)})`);
      await page.send("Page.navigate", { url: `http://127.0.0.1:${PORT}/app#onhand/full` });
      await sleep(200);
      await page.send("Page.reload");
      if (!(await page.waitText("mem-release", 10_000))) throw new Error(`no Auto at ${w} ${dark}: ${(await page.eval<string>("document.body.innerText")).slice(0, 600)}`);
      await sleep(800);
      const card = await page.eval<Box | null>(boxOf(".kp-sheet", w));
      await sleep(400);
      await page.shot(join(OUT, `${name}.png`));
      if (card) await page.shot(join(OUT, `${name}-card.png`), card);
      // The phone's Tasks is the sidebar (D966 (d)): the Auto's row there, 2x.
      const sb = await page.eval<Box | null>(`(() => {
        const els = [...document.querySelectorAll(".sb *")].filter((e) => e.textContent.includes("mem-release") && e.getBoundingClientRect().height < 90);
        const el = els.sort((a, b) => b.getBoundingClientRect().height * b.getBoundingClientRect().width - a.getBoundingClientRect().height * a.getBoundingClientRect().width)[0];
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return { x: Math.max(0, r.x - 8), y: Math.max(0, r.y - 8), width: Math.min(r.width + 16, ${w}), height: r.height + 16 };
      })()`);
      if (sb) await page.shot(join(OUT, `${name}-sidebar.png`), sb);
      // Beside an opened task, the Auto's one row (D966 (a)).
      if (w >= 1000) {
        await page.send("Page.navigate", { url: `http://127.0.0.1:${PORT}/app#task=t_rel136/full` });
        await sleep(1200);
        const row = await page.eval<Box | null>(boxOf(".kp-rows .k", w));
        await sleep(300);
        await page.shot(join(OUT, `${name}-opened.png`));
        if (row) await page.shot(join(OUT, `${name}-row.png`), row);
      }
      console.log(name);
    } finally {
      await page.close();
    }
  }
}

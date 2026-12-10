// Copies the design pages that double as talk decks (design/neo-corp-auto.html, design/context-loop.html,
// design/stand-in.html)
// into public/talks/ before a build, so they have stable addresses to open or iframe:
// https://ducter.ai/talks/neo-corp-auto, https://ducter.ai/talks/context-loop and https://ducter.ai/talks/stand-in (?bare=1 hides the
// controls, #id opens a slide). The repo's design/ files are the source; public/talks/ is generated and
// gitignored. Each page is one self-contained file (its art and font inlined).
import { copyFileSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const site = join(dirname(fileURLToPath(import.meta.url)), "..");
const design = join(site, "..", "..", "design");
const out = join(site, "public", "talks");
const TALKS = ["neo-corp-auto", "context-loop", "stand-in"];
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
const copied = [];
for (const name of TALKS) {
  const src = join(design, `${name}.html`);
  if (!existsSync(src)) { console.log(`talks: no design/${name}.html; skipped`); continue; }
  copyFileSync(src, join(out, `${name}.html`));
  copied.push(name);
}
console.log(`talks: ${copied.join(", ")} → public/talks/`);

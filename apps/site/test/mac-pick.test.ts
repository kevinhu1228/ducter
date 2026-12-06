// D688: /download and /start both offer the two Mac builds, and the matching one leads when the
// browser can tell the CPU. This runs the built pages in Chrome with a faked navigator.userAgentData:
// Intel gets "Download for Intel" first and primary, Apple silicon gets the arm64 one, and an
// unknown browser keeps both (arm64 first by markup). No network: the pages come from dist.
import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
// The web client's headless-Chrome probe: Chrome's own debugger port, a page read once it is there.
import { CHROME, withChrome } from "../../web/test/chrome-probe.ts";

const SITE = join(import.meta.dir, "..");
const DIST = join(SITE, "dist");
const ready = Boolean(CHROME) && existsSync(join(DIST, "download.html")) && existsSync(join(DIST, "start.html"));

const FALLBACK = '<span class="dl-meta">The Intel build ships with the next release.</span>';
const INTEL = '<a class="btn secondary md" href="https://example.invalid/Ducter-x64.dmg" data-asset="dmgIntel" data-arch="intel">Download for Intel</a>';

/** The release the site was built from may predate the x64 asset; the page's fallback is the fixture. */
function fixture(page: "download.html" | "start.html"): string {
  const html = readFileSync(join(DIST, page), "utf8");
  return html.includes('data-asset="dmgIntel"') ? html : html.split(FALLBACK).join(INTEL);
}

type Group = { first: string | null; firstSecondary: boolean; all: string[] };

const GROUPS = `JSON.stringify([...document.querySelectorAll("[data-mac-acts]")].map((a) => ({ first: a.querySelector("[data-arch]")?.getAttribute("data-arch") ?? null, firstSecondary: a.querySelector("[data-arch]")?.classList.contains("secondary") ?? false, all: [...a.querySelectorAll("[data-arch]")].map((b) => b.getAttribute("data-arch")) })))`;

/** The page's Mac button groups once its pick has run. The pick is async (the CPU comes from a
 *  promise), so a known CPU is read once its link leads, up to 15 s, never after a fixed sleep
 *  (a 1200 ms wait raced it on a loaded runner); if it never leads, the unpicked groups are read
 *  and the test says so. An unknown CPU changes nothing, so it is read once the page has settled. */
async function groupsFor(base: string, page: "download.html" | "start.html", arch: "intel" | "arm" | "unknown"): Promise<Group[]> {
  return withChrome(async (tab) => {
    const fake =
      arch === "unknown"
        ? 'Object.defineProperty(navigator, "userAgentData", { configurable: true, get: () => ({ platform: "macOS" }) });'
        : `Object.defineProperty(navigator, "userAgentData", { configurable: true, get: () => ({ platform: "macOS", getHighEntropyValues: async () => ({ architecture: "${arch === "intel" ? "x86" : "arm"}" }) }) });`;
    await tab.send("Page.addScriptToEvaluateOnNewDocument", { source: fake });
    await tab.open(`${base}/fixture/${page}`, `document.querySelector("[data-mac-acts]")`);
    let groups = JSON.parse(String((await tab.probe<string>(GROUPS)) ?? "[]")) as Group[];
    for (const until = Date.now() + 15_000; arch !== "unknown" && Date.now() < until && !groups.every((g) => g.first === arch); ) {
      await Bun.sleep(50);
      groups = JSON.parse(String((await tab.probe<string>(GROUPS)) ?? "[]")) as Group[];
    }
    return groups;
  });
}

describe.skipIf(!ready)("the Mac CPU pick on /download and /start", () => {
  test("both pages use the one shared module, not a copy", () => {
    const download = readFileSync(join(SITE, "src/scripts/download.ts"), "utf8");
    const start = readFileSync(join(SITE, "src/scripts/start.ts"), "utf8");
    expect(download).toContain('from "./mac-pick"');
    expect(start).toContain('from "./mac-pick"');
    expect(download).not.toContain("function macArch");
    expect(download).not.toContain("function leadWith");
  });

  test("Intel leads on both pages; Apple silicon leads on both; unknown keeps both", async () => {
    // A build that couldn't reach the release (offline, rate-limited) has no Mac download at all,
    // only the releases link; there is nothing to order, so the pick is not under test there.
    if (!["download.html", "start.html"].every((p) => readFileSync(join(DIST, p), "utf8").includes('data-arch="arm"'))) return;
    const server = Bun.serve({
      port: 0,
      fetch(req) {
        const path = new URL(req.url).pathname;
        if (path === "/fixture/download.html" || path === "/fixture/start.html") {
          return new Response(fixture(path.endsWith("start.html") ? "start.html" : "download.html"), { headers: { "content-type": "text/html; charset=utf-8" } });
        }
        const rel = path.replace(/^\/+/, "");
        const file = Bun.file(join(DIST, rel));
        if (!file.size) return new Response("not found", { status: 404 });
        const type = rel.endsWith(".js") ? "text/javascript" : rel.endsWith(".css") ? "text/css" : rel.endsWith(".html") ? "text/html" : undefined;
        return new Response(file, type ? { headers: { "content-type": type } } : undefined);
      },
    });
    try {
      const base = `http://127.0.0.1:${server.port}`;
      const cases: { page: "download.html" | "start.html"; n: number }[] = [
        { page: "download.html", n: 2 }, // the top pick and the Mac home card
        { page: "start.html", n: 1 }, // the Mac step
      ];
      for (const c of cases) {
        for (const arch of ["intel", "arm", "unknown"] as const) {
          const groups = await groupsFor(base, c.page, arch);
          expect(groups, `${c.page} ${arch} groups`).toHaveLength(c.n);
          for (const g of groups) {
            expect(g.all, `${c.page} ${arch} keeps both`).toEqual(expect.arrayContaining(["arm", "intel"]));
            if (arch === "intel") {
              expect(g.first, `${c.page} intel first`).toBe("intel");
              expect(g.firstSecondary, `${c.page} intel primary`).toBe(false);
            } else if (arch === "arm") {
              expect(g.first, `${c.page} arm first`).toBe("arm");
              expect(g.firstSecondary, `${c.page} arm primary`).toBe(false);
            } else {
              // No CPU: the markup's order stays, both links stay.
              expect(g.first, `${c.page} unknown first`).toBe("arm");
              expect(g.firstSecondary, `${c.page} unknown remembers the secondary`).toBe(false);
            }
          }
        }
      }
    } finally {
      server.stop(true);
    }
  }, 90_000);
});

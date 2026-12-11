// D990: the bar a made app clears before it's called ready (design/apps.md "The bar"): the file's
// rules (the lint), its scripts parse (compiled, never run), and where a Chrome is here the page
// itself opened as a device opens it: no error, fits 390, shows what it was filled with, a shelf
// line in words. The look of k-check and k-days is the shots' (.shots/apps-bar/).
import { expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { APP_KIT_CSS, appKitRedrawn, appLint, appSummary } from "@ducter/protocol";
import { appCheck, appCheckChrome, appDataWords, appScriptIssues } from "../src/app-check.ts";
import { openApps } from "../src/apps.ts";

test("a script that doesn't parse is said; a good one, a module and JSON are not; nothing runs", () => {
  expect(appScriptIssues(`<main class="k-app"></main><script>const a = ;</script>`)[0]).toMatch(/doesn't parse/);
  expect(appScriptIssues(`<script>globalThis.__ranByCheck = 1; const a = [1, 2];</script>`)).toEqual([]);
  expect((globalThis as { __ranByCheck?: number }).__ranByCheck).toBeUndefined();
  expect(appScriptIssues(`<script type="module">import x from "./x.js"</script><script type="application/json">{"a":</script>`)).toEqual([]);
  expect(appScriptIssues(`<script>ok()</script><script>if (</script>`)[0]).toMatch(/script #2/);
});

test("the words a person would see from its data: names, not ids, keys, dates or numbers", () => {
  expect(appDataWords({ feeds: [{ id: "f1", time: "06:10", ml: 120, date: "2026-12-11", note: "左边先喂" }], cat: "food", prs: [{ repo: "wey-gu/ducter#412", title: "Compaction cut" }] })).toEqual(["左边先喂", "Compaction cut"]);
});

test("the lint: the kit redrawn, facts joined with ·; one kit tweak and a · in CSS or a comment pass", () => {
  const redrawn = `<main class="k-app"></main><style>.k-app{font:15px system-ui}.k-sum{background:#fff}.k-row,.k-chip{border:0}</style>`;
  expect(appKitRedrawn(redrawn)).toEqual(["k-app", "k-sum", "k-row", "k-chip"]);
  expect(appLint(redrawn).some((x) => /redraws the kit/.test(x))).toBe(true);
  expect(appLint(`<main class="k-app"></main><style>.k-sum-value{color:var(--d-good)}.mine{gap:4px}</style>`).some((x) => /redraws the kit/.test(x))).toBe(false);
  expect(appLint(`<main class="k-app"></main><script>el.textContent = p.repo + ' · ' + p.title;</script>`).some((x) => /joins facts/.test(x))).toBe(true);
  expect(appLint(`<main class="k-app"></main><style>.a::after{content:" · "}</style><script>// a · b\n</script>`).some((x) => /joins facts/.test(x))).toBe(false);
});

test("the kit has a tick and a week of days, and a row that is a button stays a row", () => {
  expect(APP_KIT_CSS).toContain(".k-check{");
  expect(APP_KIT_CSS).toContain(".k-check[aria-pressed=true]::after");
  expect(APP_KIT_CSS).toContain("grid-template-columns:repeat(7,minmax(0,1fr))");
  expect(APP_KIT_CSS).toContain("button.k-row{");
});

test("a shelf line: a Chinese line's full-width comma, never a dot between facts; a number's comma stays", () => {
  expect(appSummary("2 笔,合计 ¥1,698")).toBe("2 笔，合计 ¥1,698");
  expect(appSummary("今天 210 ml,2 次")).toBe("今天 210 ml，2 次");
  expect(appSummary("2 costs, ¥1,698 in all")).toBe("2 costs, ¥1,698 in all");
  expect(appSummary("4 PRs waiting · 0 landed")).toBe("4 PRs waiting, 0 landed");
  expect(appSummary("今天 210ml · 上次 9:05")).toBe("今天 210ml，上次 9:05");
});

test("the check is off in the test runner unless asked, and by switch", () => {
  expect(appCheckChrome("/nowhere", { NODE_ENV: "test" })).toBeUndefined();
  expect(appCheckChrome("/nowhere", { DUCTER_APP_CHECK: "0", DUCTER_CHROME: "/bin/sh" })).toBeUndefined();
});

test("the store's check: no Chrome, the parse alone; an unknown app finds nothing", async () => {
  const dir = mkdtempSync(join(tmpdir(), "app-check-"));
  try {
    const apps = openApps({ dataDir: dir, checkChrome: "" });
    const r = apps.make("default", { name: "坏的", html: `<main class="k-app"><section class="k-sum"></section></main><script>function(</script>` });
    if (!r.ok) throw new Error(r.error);
    expect((await apps.check(r.app.id))[0]).toMatch(/doesn't parse/);
    expect(await apps.check("nope")).toEqual([]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a line an app said before the bar reads as words when the home loads it again", () => {
  const dir = mkdtempSync(join(tmpdir(), "app-check-"));
  try {
    const one = openApps({ dataDir: dir, checkChrome: "" });
    const r = one.make("default", { name: "PRs", html: `<main class="k-app"></main>` });
    if (!r.ok) throw new Error(r.error);
    const file = join(dir, "apps", r.app.id, "meta.json");
    writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file, "utf8")), summary: "4 PRs waiting \u00b7 0 landed" }));
    expect(openApps({ dataDir: dir, checkChrome: "" }).get(r.app.id)?.summary).toBe("4 PRs waiting, 0 landed");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// The page itself, where this computer has a Chrome (CI's Linux runners may not: the parse is above).
const chrome = appCheckChrome("/nowhere", { ...process.env, DUCTER_APP_CHECK: "1" });
test.skipIf(!chrome)("opened headless: a throw, a page past 390, data not drawn, a joined or zero shelf line", async () => {
  const good = await appCheck(
    { id: "a1", name: "宝宝喝奶", html: `<main class="k-app"><section class="k-sum"><span class="k-sum-value" id="v"></span></section><ul class="k-list" id="l"></ul></main><script>var f=ducter.get("feeds")||[];document.getElementById("v").textContent=f.reduce(function(s,x){return s+x.ml},0)+"ml";f.forEach(function(x){var li=document.createElement("li");li.className="k-row";li.textContent=x.note;document.getElementById("l").appendChild(li)});ducter.summary("今天 "+f.length+" 次")</script>`, data: { feeds: [{ ml: 120, note: "左边先喂" }, { ml: 90, note: "右边" }] } },
    { chrome, lang: "zh-CN" },
  );
  expect(good).toEqual([]);
  const bad = await appCheck(
    { id: "a2", name: "Habits", html: `<main class="k-app"><div style="width:900px">wide</div></main><script>ducter.summary("0 done · 0 left");undefinedThing();</script>`, data: { habits: [{ name: "Reading" }, { name: "A run" }] } },
    { chrome },
  );
  expect(bad.some((x) => /throws as it opens/.test(x))).toBe(true);
  expect(bad.some((x) => /wider than a 390px phone/.test(x))).toBe(true);
  expect(bad.some((x) => /doesn't show what it was filled with/.test(x))).toBe(true);
  const empty = await appCheck({ id: "a3", name: "Spend", html: `<main class="k-app"><section class="k-sum">Nothing yet</section></main><script>ducter.summary("0 笔，合计 ¥0.00")</script>`, data: {} }, { chrome });
  expect(empty.some((x) => /says 0 while it keeps nothing/.test(x))).toBe(true);
  const joined = await appCheck({ id: "a4", name: "PRs", html: `<main class="k-app"><section class="k-sum">4</section></main><script>ducter.summary("4 PRs waiting · 1 landed")</script>`, data: { prs: [{ title: "Compaction cut" }] } }, { chrome });
  expect(joined.some((x) => /joins facts with a dot/.test(x))).toBe(true);
}, 60_000);

test.skipIf(!chrome)("opened headless: two facts drawn touching are said; in a k-facts, or a k-sum-sub of spans, they keep their gap", async () => {
  const feeds = { feeds: [{ ml: 120, note: "左边先喂" }, { ml: 90, note: "右边" }] };
  const body = (sub: string) => `<main class="k-app"><section class="k-sum"><span class="k-sum-value">210ml</span>${sub}</section><ul class="k-list"><li class="k-row">左边先喂</li><li class="k-row">右边</li></ul></main>`;
  const mashed = await appCheck({ id: "b1", name: "宝宝喝奶", html: body(`<p class="k-muted"><span>2 次</span><span>上次 09:05</span></p>`), data: feeds }, { chrome, lang: "zh-CN" });
  expect(mashed.some((x) => /draws two facts touching \("2 次上次 09:05"/.test(x))).toBe(true);
  for (const sub of [`<p class="k-facts"><span>2 次</span><span>上次 09:05</span></p>`, `<div class="k-sum-sub"><span>2 次</span><span>上次 09:05</span></div>`, `<p><b>120</b><span>ml</span></p>`]) {
    expect(await appCheck({ id: "b2", name: "宝宝喝奶", html: body(sub), data: feeds }, { chrome, lang: "zh-CN" })).toEqual([]);
  }
}, 60_000);

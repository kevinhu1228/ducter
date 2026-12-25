// The probe fold-bar-geometry.test.ts bundles and opens in headless Chrome: the real TaskView, beside
// the conversation (its pane bar) and at the whole screen (its crumbs bar), in panes as wide as a
// foldable's half (340, 360, 400, 450), for the most crowded tasks a person meets, in zh or en
// (location.hash). It writes where every control of each bar stands into <pre id="result">.
import { h, render } from "preact";
import { A } from "../src/app.ts";
import { strings } from "../src/i18n.ts";
import { Store } from "../src/store.ts";
import { TasksFull } from "../src/board.tsx";
import { TaskView } from "../src/views.tsx";

// A probe that throws says so in the result, never an empty page.
const fail = (e: unknown) => {
  const pre = document.createElement("pre");
  pre.id = "result";
  pre.textContent = JSON.stringify({ error: String((e as Error)?.stack ?? e) });
  document.body.appendChild(pre);
};
addEventListener("error", (e) => fail(e.error ?? e.message));
addEventListener("unhandledrejection", (e) => fail(e.reason));

const lang = location.hash === "#en" ? "en" : "zh";
const zh = lang === "zh";
const now = new Date().toISOString();
const place = (branch: string) => ({ kind: "repo", device: "local", repoPath: "/Users/lin/code/nowledge-mem", branch, baseBranch: "main", hasRemote: true });
const card = (taskId: string, title: string, attention: string, extra: object) => ({ taskId, persona: "default", title, place: place(`ducter/${taskId}`), harness: "claude-code", attention, residency: "warm", openedAt: now, updatedAt: now, ...extra });
const std = (o: object) => ({ at: now, ...o });
const ready = { pr: "nowledge-co/mem#11230", url: "https://github.com/nowledge-co/mem/pull/11230", state: "open", at: now, standing: std({ approvedBy: ["hawkingrei"], checks: { total: 12, passed: 12, failed: [], pending: [] }, merge: "clean" }) };
const review = { pr: "nowledge-co/mem#11389", url: "", state: "open", at: "2026-12-01T00:00:00Z", standing: std({ checks: { total: 12, passed: 11, failed: [], pending: ["tide"] } }) };
const failing = { pr: "nowledge-co/mem#113901", url: "", state: "open", at: now, standing: std({ checks: { total: 12, passed: 11, failed: ["Windows"], pending: [] }, awaiting: ["hawkingrei"] }) };
const conflict = { pr: "nowledge-co/mem#11391", url: "", state: "open", at: "2026-12-01T00:00:00Z", standing: std({ checks: { total: 12, passed: 12, failed: [], pending: [] }, merge: "dirty" }) };
const running = { pr: "nowledge-co/mem#11302", url: "", state: "open", at: now, standing: std({ checks: { total: 14, passed: 9, failed: [], pending: ["tide", "windows", "mac", "lint", "e2e"] } }) };
const branch = { commits: 2, uncommitted: false, files: 3, adds: 41, dels: 12 };
const report = (id: string) => ({ taskId: id, state: "done", summary: zh ? "改好了，测试都过。" : "Done; the tests pass.", questions: [], evidence: [], branch });

const TASKS = [
  // A ready PR with another beside it: #n, 可合并, +1 and 到 GitHub 合并.
  card("ready", zh ? "把 Access Anywhere 的三个设置 issue 合成一页并修好隧道状态的文案和关于页的两处错字" : "Put the three Access Anywhere settings issues on one page and fix the tunnel state's words", "done", { prs: [ready, review], lastReport: report("ready") }),
  // Waiting on you, a six-figure PR that failed, another in conflict; a title with no spaces.
  card("fail", zh ? "接手Mem设置页的PR并跟到合并为止Windows那条检查没过还要改两处" : "Take-over-the-Mem-settings-pull-request-and-follow-it-to-merge", "needs_you", { prs: [failing, conflict] }),
  // Running, its checks 9/14.
  card("run", zh ? "修 Mem 首次连接时偶发的 403：设备令牌还没写下就先发了请求" : "Fix the occasional 403 on Mem's first connect: a request goes before the device token is written", "working", { prs: [running] }),
  // A finished branch with changes and no PR: 开草稿 PR.
  card("draft", zh ? "整理设置页的保存逻辑，让 Base URL 和模型各自保存" : "Tidy the Settings page's saving so the Base URL and the model each stay", "done", { lastReport: report("draft") }),
];
const WIDTHS = [340, 360, 400, 450];

A.S = new Store();
A.L = strings(lang);
A.send = (() => true) as never;
A.S.welcomed = true;
A.receive({ t: "on_hand", onHand: { tasks: TASKS, counts: { needs_you: 1, working: 1, waiting: 0, done_today: 2 }, waiters: [] } } as never);

const root = document.getElementById("app")!;
const panes = WIDTHS.flatMap((w) =>
  TASKS.flatMap((c) =>
    [false, true].map((full) =>
      h("section", { class: full ? "full book probe" : "pane side probe", "data-w": w, "data-id": c.taskId, "data-full": full ? "1" : "", style: { width: `${full ? 2 * w : w}px`, "--fold-a": `${w}px`, "--fold-gap": "0px", flex: "none", height: "420px", overflow: "hidden", position: "relative", display: "flex", flexDirection: "column", marginBottom: "8px" } }, full ? h(TasksFull, { task: { id: c.taskId, it: A.S.tasks.get(c.taskId) }, width: 0, bench: false, tight: false, book: true }) : h(TaskView, { id: c.taskId, full })),
    ),
  ),
);
A.route = { name: "task", id: "ready" } as never;
render(h("div", {}, panes), root);

const box = (e: Element | null) => (e ? e.getBoundingClientRect() : null);
const measure = () => {
  const out: Record<string, unknown>[] = [];
  for (const p of document.querySelectorAll<HTMLElement>(".probe")) {
    const pr = p.getBoundingClientRect();
    const bar = p.querySelector<HTMLElement>(":scope > header.top");
    const more = box(bar?.querySelector(".task-more .more-btn") ?? null);
    const fill = box(bar?.querySelector(".plus.fill") ?? null);
    const inside = (r: DOMRect | null) => !!r && r.width > 0 && r.left >= pr.left - 0.5 && r.right <= pr.right + 0.5;
    const chip = [...p.querySelectorAll(".pr-chip")].some((e) => e.getBoundingClientRect().width > 0 && e.getBoundingClientRect().right <= pr.right + 0.5);
    const verb = [...p.querySelectorAll(".head-verb")].some((e) => e.getBoundingClientRect().width > 0 && e.getBoundingClientRect().right <= pr.right + 0.5);
    out.push({
      w: Number(p.dataset.w),
      id: p.dataset.id,
      full: !!p.dataset.full,
      more: inside(more),
      fill: inside(fill),
      spill: bar ? bar.scrollWidth > bar.clientWidth + 1 : true,
      chip,
      verb,
      moreR: more ? Math.round(more.right - pr.left) : null,
      fillR: fill ? Math.round(fill.right - pr.left) : null,
    });
  }
  return out;
};
const done = () => {
  const pre = document.createElement("pre");
  pre.id = "result";
  pre.textContent = JSON.stringify(measure());
  document.body.appendChild(pre);
};
// After the bars have measured themselves (a layout effect, then a render) and the fonts are in
// (timers, not frames: a headless page dumped on virtual time may never draw a frame).
(document.fonts?.ready ?? Promise.resolve()).then(() => setTimeout(done, 400));

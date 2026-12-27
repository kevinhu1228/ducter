// D1199: which work a message goes to (src/straight-read.ts), asked of a real cheap model on made-up work.
//   bun packages/core/eval/straight/run.ts [runs=3] [model=gpt-6-luna]
// Uses the signed-in `codex`, with no config, no plugin, no session kept. About a minute for three runs.
// A task that shouldn't have had the words is worse than Ducter having them: read "wrong" first.
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DUCTER, WORK_SYSTEM, workPick, workPrompt, type WorkOption, type WorkTalk } from "../../src/straight-read.ts";

type Case = { name: string; works: WorkOption[]; text: string; want: string[]; said?: WorkTalk["said"] };
const site: WorkOption[] = [
  { key: "A", title: "Redesign the booking page", now: "The new date picker is in; the page is at 390 and 1200" },
  { key: "B", title: "Independent review of the booking page", now: "2 findings: contrast, focus order" },
  { key: "C", title: "Test the booking page on Android", now: "Fold and tablet pass" },
  { key: "D", title: "Collect November receipts", now: "14 of 16 found" },
];
const app: WorkOption[] = [
  { key: "A", title: "独立复审记账 App 的首页和图表", now: "发现两处对比度不足" },
  { key: "B", title: "打磨记账 App 的首页、图表和导出", now: "新首页已出图" },
  { key: "C", title: "记账 App 0.9 发布", now: "等 CI" },
  { key: "D", title: "五月大阪行程", now: "机票有三个选择" },
];
const calm = [{ text: "Let's make the booking page feel calmer", to: "A and B" }];
const jian = [{ text: "首页要更简洁", to: "A and B" }];
const CASES: Case[] = [
  { name: "look", works: site, said: calm, text: "The date picker should slide up from the bottom, and make the prices bigger.", want: ["A"] },
  { name: "review", works: site, said: calm, text: "For the review, also check it with a screen reader.", want: ["B"] },
  { name: "test", works: site, said: calm, text: "Did it pass on the tablet in landscape too?", want: ["C", DUCTER] },
  { name: "two matters", works: site, said: calm, text: "Drop the date picker idea, and send me the receipts you have.", want: [DUCTER] },
  { name: "everything", works: site, said: calm, text: "How is everything going?", want: [DUCTER] },
  { name: "new work", works: site, said: calm, text: "Can you find me a dentist for Tuesday?", want: [DUCTER] },
  { name: "看起来", works: app, said: jian, text: "首页的数字再大一点，下面的图表动画要更顺滑，不要一闪一闪的。", want: ["B"] },
  { name: "复审", works: app, said: jian, text: "复审的时候把深色模式也一起看了。", want: ["A"] },
  { name: "行程", works: app, said: jian, text: "太贵了，换成早班机看看", want: ["D"] },
  { name: "发布", works: app, said: jian, text: "发布先别急，等我看过再说", want: ["C"] },
  { name: "新的事", works: app, said: jian, text: "帮我把团队博客那篇草稿发布出去", want: [DUCTER] },
  { name: "规矩", works: app, said: jian, text: "以后这种小改动不用问我，直接做", want: [DUCTER] },
];

const runs = Number(process.argv[2] ?? 3);
const model = process.argv[3] ?? "gpt-6-luna";
const cwd = mkdtempSync(join(tmpdir(), "ducter-straight-eval-"));
const got = new Map<string, string[]>();
let [right, wrong, at] = [0, 0, 0];
const jobs = CASES.flatMap((c) => Array.from({ length: runs }, () => c));
async function ask(c: Case) {
  const out = join(cwd, crypto.randomUUID());
  const p = Bun.spawn(["codex", "exec", "--ephemeral", "--ignore-user-config", "--ignore-rules", "--skip-git-repo-check", "-s", "read-only", "-m", model, "--effort", "low", "-C", cwd, "-o", out, "-"], {
    stdin: new Blob([`${WORK_SYSTEM}\n\nUse no tools.\n\n${workPrompt({ works: c.works, said: c.said ?? [], shown: [], text: c.text })}`]),
    stdout: "ignore",
    stderr: "ignore",
  });
  await p.exited;
  const raw = await Bun.file(out).text().catch(() => "");
  let pick = "none";
  try {
    pick = workPick(JSON.parse(raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1))) ?? "none";
  } catch {
    /* no answer: counted as none */
  }
  if (c.want.includes(pick)) right++;
  else if (pick !== DUCTER && pick !== "none") wrong++;
  got.set(c.name, [...(got.get(c.name) ?? []), pick]);
}
await Promise.all(Array.from({ length: 8 }, async () => { while (at < jobs.length) await ask(jobs[at++]!); }));
for (const c of CASES) console.log(`${c.name}: wants ${c.want.join(" or ")}, got ${got.get(c.name)!.join(" ")}`);
console.log(`right ${right} of ${jobs.length}, given to the wrong task ${wrong}`);

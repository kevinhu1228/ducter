// D1194 with real models: a small page, a real agent on it, and what the person says while it works.
// Catches what the scripted agent can't: that the read picks the task, that a real agent echoes a
// steered message, and that its first words are an answer. DUCTER_LIVE=1 bun test ./packages/runner/test/straight-live.test.ts
// The agent runs with the person's own setup left out, so nothing of it reaches their Mem.
import { expect, test } from "bun:test";
import { mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import type { AsksBody, Bodies, LogEvent } from "@ducter/protocol";
import { startCore } from "../../core/src/core.ts";
import { DECIDE_TIMEOUT_MS, modelBackend } from "../../core/src/decide.ts";
import { createHarnessAsk } from "../../core/src/judge.ts";
import { createOarHarnessPort, createRunner, registerTaskTools } from "../src/index.ts";
import { waitFor } from "./fake-core.ts";

const live = process.env.DUCTER_LIVE === "1";

test.skipIf(!live)("live: words said while it works and after reach the task and are answered by it", async () => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "ducter-straight-live-")));
  const woke: LogEvent[] = [];
  const port = createOarHarnessPort({ dataDir: join(dir, "data") });
  const reads = modelBackend((_door, system) => createHarnessAsk({ harness: () => port, pick: () => ({ harness: "claude-code", model: "haiku" }), dataDir: join(dir, "data"), cheap: true, dir: "work-read", timeoutMs: DECIDE_TIMEOUT_MS, system }));
  const core = startCore({ dataDir: join(dir, "data"), port: 0, batchMs: 5, decide: { backend: () => reads } });
  core.setPartner({ onTrigger: (e) => void woke.push(e) });
  registerTaskTools(core);
  const runner = createRunner(core, { harness: port, archiveSweepMs: 0, isolateUserConfig: true });
  core.setRunner(runner);
  const repo = join(dir, "repo");
  Bun.spawnSync(["git", "init", "-q", "-b", "main", repo]);
  writeFileSync(join(repo, "index.html"), `<h1>Willow House</h1>\n<p>Two rooms by the lake, 480 a night.</p>\n<button style="background:#3366cc">Book</button>\n`);
  Bun.spawnSync(["git", "-C", repo, "add", "."]);
  Bun.spawnSync(["git", "-C", repo, "-c", "user.email=t@t", "-c", "user.name=t", "commit", "-qm", "init"]);
  try {
    const card = await runner.openTask({ persona: "default", title: "民宿预订页", brief: "给 index.html 加一个 about.html，写三小段介绍，每写完一段 sleep 4 秒再写下一段。改完汇报。不要提交。", place: { kind: "repo", device: "local", repoPath: repo }, harness: "claude-code", model: "haiku", language: "zh" } as never);
    await runner.whenStarted(card.taskId);
    await waitFor(() => core.log.read({ stream: `task:${card.taskId}`, kinds: ["task_event"], limit: 200 }).some((e) => (e.body as Bodies["task_event"]).tool), "at work", 60_000);
    const say = async (text: string, wait = 90_000) => {
      const t0 = Date.now();
      const at = core.log.append({ stream: "channel", origin: "user", kind: "user_msg", body: { text } });
      const mine = () => core.log.read({ stream: "channel", fromSeq: at.seq + 1, limit: 500 });
      const line = () => (mine().filter((e) => e.kind === "asks" && (e.body as AsksBody).msgSeq === at.seq).at(-1)?.body as AsksBody | undefined)?.lines[0]?.straight;
      const steps: string[] = [];
      let last = "";
      await waitFor(() => {
        const now = woke.some((e) => e.seq === at.seq) ? "partner" : (line() ?? "");
        if (now !== last) steps.push(`${(last = now)} ${((Date.now() - t0) / 1000).toFixed(1)}s`);
        return now === "partner" || now === "answered";
      }, `an answer to ${text}`, wait);
      await Bun.sleep(300);
      const got = mine().filter((e) => e.kind === "ai_msg").map((e) => (e.body as Bodies["ai_msg"]).text);
      console.log(`[live] ${text}\n   ${steps.join(" → ")}\n   ${JSON.stringify(got)}`);
      return { how: last, got };
    };
    const first = await say("首页按钮换成深绿，标题别动");
    const price = await say("现在页面上写的价格是多少？");
    const other = await say("帮我查一下明天杭州天气");
    await waitFor(() => core.tasks.get(card.taskId)?.residency === "warm", "at rest", 90_000);
    const after = await say("价格改成 520");
    await waitFor(() => core.tasks.get(card.taskId)?.residency === "warm", "at rest", 90_000);
    const wt = (core.tasks.get(card.taskId)!.place as { worktree?: string }).worktree ?? repo;
    const page = readFileSync(join(wt, "index.html"), "utf8");
    console.log(page, "\nconversation:\n" + core.log.read({ stream: "channel", kinds: ["user_msg", "ai_msg"], limit: 100 }).map((e) => `${e.kind === "user_msg" ? "你" : "它"}：${(e.body as { text: string }).text}`).join("\n"));
    console.log("partner woke for:", woke.map((e) => e.kind).join(", "));
    expect([first.how, price.how, other.how, after.how]).toEqual(["answered", "answered", "partner", "answered"]);
    expect(price.got.join()).toContain("480");
    expect(page).toContain("520");
    expect(page).not.toContain("#3366cc");
    expect(page).toContain("Willow House");
  } finally {
    await runner.dispose();
    await core.stop();
    const projects = join(homedir(), ".claude", "projects");
    const slug = dir.replace(/[^A-Za-z0-9]/g, "-");
    for (const n of readdirSync(projects)) if (n.includes(slug)) rmSync(join(projects, n), { recursive: true, force: true });
    rmSync(dir, { recursive: true, force: true });
  }
}, 400_000);

// D-PENDING-READY (design/auto-ready.md): 准备好了吗 / Ready check on an Auto's page. hel's
// babysitter exported, committed and adopted as in demo-keep-spec.ts, then its Ready check run
// against a stub runner whose "agent" says one of three answers:
//   DEMO_READY_STATE=missing  four needs missing on two computers (two Ducter can do, two only you);
//   ready                     everything there: the one quiet line;
//   checking                  a check under way.
// GitHub is a fake behind a fake `gh`; never this machine's gh, never GitHub, never this home.
//   DUCTER_PORT=7267 DUCTER_DATA_DIR=$(mktemp -d) DEMO_READY_STATE=missing DEMO_LANG=zh bun apps/web/demo-auto-ready.ts
// then open /app#keep=<id>/full (the id is printed).
import { mkdirSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createAutoGit } from "@ducter/core/src/auto-git.ts";
import { FakeClock } from "@ducter/core/src/clock.ts";
import { ghSpecReader } from "@ducter/core/src/keep-specs.ts";
import { seedOld } from "@ducter/core/test/fixtures/keeps-old.ts";
import { fakeGitHubWorld } from "@ducter/core/test/fixtures/fake-github.ts";
import { startCore, stubRunner } from "./demo-core.ts";
import { noOo } from "./demo-oo.ts";

const STATE = (process.env.DEMO_READY_STATE ?? "missing") as "missing" | "ready" | "checking";
const zh = process.env.DEMO_LANG !== "en";
const pick = (z: string, e: string) => (zh ? z : e);
const dataDir = process.env.DUCTER_DATA_DIR || join(mkdtempSync(join(tmpdir(), "ducter-demo-auto-ready-")), "data");
mkdirSync(dataDir, { recursive: true });
seedOld(dataDir);
const REPO = "nowledge-co/flow";
const PATH = "auto/pr-babysitter.md";
const clock = new FakeClock(Date.now());
const github = fakeGitHubWorld({ repo: REPO, now: () => clock.now(), prStart: 11 });
const gh = github.gh;
const core = startCore({
  dataDir,
  push: false,
  ooSource: noOo,
  clock,
  hostname: process.env.DUCTER_HOST || "127.0.0.1",
  keeps: { endAsk: async () => ({ none: true }), specRead: ghSpecReader(gh), specGit: createAutoGit({ gh, clock }), specEveryMs: 3_600_000, readySweep: false },
});
// The check opens no real agent: its "agent" is the answer said below.
let n = 0;
core.setRunner({ ...stubRunner(core), openTask: async () => ({ taskId: `tsk_ready_demo_${++n}` }) as never });
core.setPartner({ onTrigger() {} });
const k = core.keeps!.all().find((x) => x.from.kind === "helper" && x.life === "on")!;
const ex = await core.keepSpecs!.exportText(k.keepId);
if (!ex.ok) throw new Error(ex.error);
github.write(PATH, ex.text);
const plan = await core.keepSpecs!.plan(REPO, PATH);
if (!plan.ok) throw new Error(plan.error);
const bound = await core.keepSpecs!.adopt(REPO, PATH, undefined, plan.plan.sha);
if (!bound.ok) throw new Error(bound.error);

const r = await core.autoReady!.check(k.keepId, "file");
if (!r.started) throw new Error(r.error ?? "no check");
const taskId = core.autoReady!.of(k.keepId)!.taskId!;
const say = (needs: unknown[]) => {
  core.log.append({ stream: `task:${taskId}`, origin: "task", kind: "task_event", body: { taskId, role: "assistant", text: "```ready\n" + JSON.stringify({ needs, elsewhere: [] }) + "\n```" } } as never);
  core.log.append({ stream: `task:${taskId}`, origin: "task", kind: "report", body: { taskId, state: "done", summary: "checked", questions: [], evidence: [] } } as never);
};
if (STATE === "missing")
  say([
    { computer: "haswell", need: pick("agy 以运行发版的用户登录", "agy signed in as the user the release runs as"), ok: false, saw: pick("agy models 只在 root 下答得上来", "agy models answers only as root"), fix: "you", line: "sudo -iu weyl agy login", where: "haswell" },
    { computer: "haswell", need: "gh", ok: false, saw: "gh: command not found", fix: "me", line: "sudo apt-get install -y gh", where: "haswell" },
    { computer: "haswell", need: "pnpm 9", ok: false, saw: "pnpm: command not found", fix: "me", line: "npm install -g pnpm@9", where: "haswell" },
    { computer: "windows-book-wan", need: pick("经 Cloudflare Access 的 SSH", "SSH through Cloudflare Access"), ok: false, saw: pick("第一次连要在浏览器里登录", "the first connection asks for a browser sign-in"), fix: "you", line: "ssh windows-book-wan exit", where: "haswell" },
    { computer: "haswell", need: pick("Mem 仓库", "the Mem repository"), ok: true },
  ]);
else if (STATE === "ready") say([{ computer: "haswell", need: "gh", ok: true }]);
await new Promise((ok) => setTimeout(ok, 50));
console.log(`[demo] ready ${STATE}: ${JSON.stringify(core.autoReady!.of(k.keepId)?.state)}`);
console.log(`[demo] auto ready at http://127.0.0.1:${core.port}/app (data: ${dataDir})`);
console.log(`[demo] keep ${k.keepId}`);
process.on("SIGINT", async () => {
  await core.stop();
  process.exit(0);
});

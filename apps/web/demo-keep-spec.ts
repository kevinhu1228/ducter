// D831 (design/auto-as-code.md, brief d): the Auto's page says how it stands against its file.
// hel's babysitter exported as `ducter auto export` prints it, committed to nowledge-co/mem,
// adopted after one Go, then one of four states:
//   DEMO_SPEC_STATE=written  runs as written;
//   changed  a rule changed in Ducter, its one pull request (PR #12) waiting;
//   wait     a newer file lets it do more and waits for the keeper's Go;
//   paused   the file was deleted, so it paused with its one ask.
// GitHub is a fake behind a fake `gh` (packages/core/test/fixtures/fake-github.ts) and the clock
// is a FakeClock, so a change's two-minute window passes at once. Never this machine's gh, never
// GitHub, never this home: the keeper is wey-gu on a bare `runs-on`.
//   DUCTER_PORT=7266 DUCTER_DATA_DIR=$(mktemp -d) DEMO_SPEC_STATE=changed bun apps/web/demo-keep-spec.ts
// then open /app#keep=<id>/full (the id is printed).
import { mkdirSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createAutoGit } from "@ducter/core/src/auto-git.ts";
import { FakeClock } from "@ducter/core/src/clock.ts";
import { AUTO_PR_WINDOW_MS, ghSpecReader } from "@ducter/core/src/keep-specs.ts";
import { seedOld } from "@ducter/core/test/fixtures/keeps-old.ts";
import { fakeGitHubWorld } from "@ducter/core/test/fixtures/fake-github.ts";
import { startCore, stubRunner } from "./demo-core.ts";
import { noOo } from "./demo-oo.ts";

const STATE = (process.env.DEMO_SPEC_STATE ?? "written") as "written" | "changed" | "wait" | "paused";
const dataDir = process.env.DUCTER_DATA_DIR || join(mkdtempSync(join(tmpdir(), "ducter-demo-keep-spec-")), "data");
mkdirSync(dataDir, { recursive: true });
seedOld(dataDir);
const REPO = "nowledge-co/mem";
const PATH = "auto/pr-babysitter.md";
const START = Date.parse("2026-12-04T09:00:00Z");
const clock = new FakeClock(START);
// PR #12 is this Auto's one pull request, as the brief's shot wants it.
const github = fakeGitHubWorld({ repo: REPO, now: () => clock.now(), prStart: 11 });
const gh = github.gh;
const core = startCore({
  dataDir,
  push: false,
  ooSource: noOo,
  clock,
  hostname: process.env.DUCTER_HOST || "127.0.0.1",
  keeps: { endAsk: async () => ({ none: true }), specRead: ghSpecReader(gh), specGit: createAutoGit({ gh, clock }), specEveryMs: 3_600_000 },
});
core.setRunner(stubRunner(core));
core.setPartner({ onTrigger() {} });
const k = core.keeps!.all().find((x) => x.from.kind === "helper" && x.life === "on")!;
const ex = await core.keepSpecs!.exportText(k.keepId);
if (!ex.ok) throw new Error(ex.error);
github.write(PATH, ex.text);
const plan = await core.keepSpecs!.plan(REPO, PATH);
if (!plan.ok) throw new Error(plan.error);
const bound = await core.keepSpecs!.adopt(REPO, PATH, undefined, plan.plan.sha);
if (!bound.ok) throw new Error(bound.error);
const tick = async (n = 4) => {
  for (let i = 0; i < n; i++) await new Promise((r) => setTimeout(r, 15));
};
const talk = async (args: Record<string, unknown>) => {
  (core.mcp as unknown as { setTurnPersonSaid(id: string, said: boolean): void }).setTurnPersonSaid("", true);
  try {
    return await core.mcp.call({ role: "partner" }, "keep_change", args);
  } finally {
    (core.mcp as unknown as { setTurnPersonSaid(id: string, said: boolean): void }).setTurnPersonSaid("", false);
  }
};

if (STATE === "changed") {
  // The person's standing go for this repository: the one the first pull request asked for.
  await core.standing.tap("auto_write", [REPO], new Date(START).toISOString(), "Allow", { quiet: true });
  // A rule changed in Ducter: the cap from 10 to 5. Two minutes later it is one pull request.
  const r = (await talk({ id: k.keepId, cap: 5 })) as { ok: boolean; error?: string };
  if (!r.ok) throw new Error(String(r.error));
  clock.advance(AUTO_PR_WINDOW_MS + 1);
  await tick(8);
  if (!github.pulls.size) throw new Error("no pull request was opened");
} else if (STATE === "wait") {
  // A newer file lets it do more (the cap up to 20): it waits for the keeper's Go.
  github.write(PATH, ex.text.replace(/max-per-day: \d+/, "max-per-day: 20"));
  await core.keepSpecs!.reconcile(k.keepId);
} else if (STATE === "paused") {
  // The file was deleted on the default branch: it pauses, with its one ask to end it.
  github.remove(PATH);
  await core.keepSpecs!.reconcile(k.keepId);
}
const page = core.keeps!.page(k.keepId)!;
console.log(`[demo] ${STATE}: ${JSON.stringify(page.spec?.standing)}; life ${page.life}`);
console.log(`[demo] keep spec at http://127.0.0.1:${core.port}/app (data: ${dataDir})`);
console.log(`[demo] keep ${k.keepId}`);
process.on("SIGINT", async () => {
  await core.stop();
  process.exit(0);
});

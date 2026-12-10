// D965: 按你说过的答 / Answered as you said, on the real core with a fake model turn.
// The person said in the morning not to wait for Windows on this rc; the release task asks exactly
// that; the stand-in answers in their words (the core's own path: guards, Log, forward).
// DEMO_STANDIN_STAGE=answered: the card answered for them, its quote and 撤回 / Take back.
// DEMO_STANDIN_STAGE=back: taken back: the same question waits for them, the old answer says so.
//
//	DUCTER_PORT=7962 DUCTER_DATA_DIR=$(mktemp -d) DEMO_LANG=zh DEMO_STANDIN_STAGE=answered bun apps/web/demo-stand-in.ts
import { startCore, stubRunner } from "./demo-core.ts";
import { noOo } from "./demo-oo.ts";

const zh = (process.env.DEMO_LANG ?? "zh") === "zh";
// D967: ready (a kind at Prepared: the card comes with its answer), kinds (Settings' 你交给它的), why (the answer's why open).
// D967 (e): reveal (the week's silent verdicts said, with the offer under them).
// D967 phase 2: default (a kind at Answers: an undoable step waiting while they're here), went (it went).
const stage = (["back", "ready", "kinds", "why", "reveal", "default", "went"] as const).find((x) => x === process.env.DEMO_STANDIN_STAGE) ?? "answered";
const w = (z: string, e: string) => (zh ? z : e);
const pkgKind = w("这个仓库用哪个包管理器", "which package manager this repo uses");
const pkgUndo = w("删掉这次加的 sharp 和 lockfile 改动，就回到原样", "Remove the sharp and lockfile changes this added, and it's back as it was");
const pkgAnswer = w("用 pnpm，跟仓库里现有的 lockfile 一致。", "Use pnpm, to match the lockfile already in the repo.");
const said = w("这个 rc 别再等 Windows 了，macOS 验过就继续", "Don't wait for Windows on this rc; once macOS checks out, carry on");
const answer = w("macOS 验过就继续，不等 Windows。", "Carry on once macOS checks out; don't wait for Windows.");
const core = startCore({
  ooSource: noOo,
  persona: { id: "default", name: w("小鸭", "Duckie"), identity: "" },
  partners: false,
  bridgeLink: { run: async () => undefined, env: {} },
  standInAsk: async (_s, prompt) =>
    prompt.includes("pnpm")
      ? JSON.stringify({ outcome: "reversible_default", kind: pkgKind, touches: [], answer: pkgAnswer, quote: "", step: "step", undo: pkgUndo })
      : { text: JSON.stringify({ outcome: "already_answered", kind: w("发版里等不等某个平台", "whether a release waits for one platform"), touches: [], answer, quote: said }), model: "sonnet", harness: "claude-code" },
});
core.setRunner(stubRunner(core));
core.setPartner({ onTrigger() {} });
core.settings.set({ language: zh ? "zh" : "en" });
const log = core.log;
const question = w("rc2 的 Windows 安装包还在排队。要等 Windows 验证完再继续，还是 macOS 验过就继续？", "The Windows installer for rc2 is still queued. Wait for Windows to be checked, or carry on once macOS checks out?");

const u = log.append({ stream: "channel", origin: "user", kind: "user_msg", body: { text: said } });
log.append({ stream: "task:t1", origin: "partner", kind: "task_open", body: { taskId: "t1", title: w("发 Mem 0.10.134 rc2", "Release Mem 0.10.134 rc2"), brief: "", place: { kind: "repo", device: "local", repoPath: "/r/mem", clone: "nowledge-co/mem" }, harness: "codex" } });
core.tasks.setState("t1", "working", "hot");
log.append({ stream: "task:t1", origin: "task", kind: "report", body: { taskId: "t1", state: "needs_input", summary: w("rc2 在 macOS 上验过了。", "rc2 checks out on macOS."), questions: [{ id: "q", text: question, blocking: true }], evidence: [] } });
const d = log.read({ stream: "channel", kinds: ["decision"], limit: 10 }).map((e) => e.body as { decisionId: string }).at(-1)!;
log.append({ stream: "channel", origin: "partner", kind: "ai_msg", body: { text: question, decisionId: d.decisionId, replyTo: u.seq } });
await core.standIn!.idle();
if (stage === "back") {
  const r = core.standIn!.undo(d.decisionId);
  // The partner relays the question again, now the person's (as it relays every task question).
  if (r.ok) log.append({ stream: "channel", origin: "partner", kind: "ai_msg", body: { text: question, decisionId: r.again } });
}
if (stage === "why") {
  // Nothing more in the Log: the shot opens 为什么 itself.
}
if (stage === "ready" || stage === "kinds" || stage === "reveal" || stage === "default" || stage === "went") {
  // Three times the person answered this kind as it would have: the offer, then their tap to Prepared.
  for (let i = 0; i < 3; i++) log.append({ stream: "standin", origin: "system", kind: "standin_shadow", body: { decisionId: `d_past${i}`, kind: pkgKind, outcome: "reversible_default", answer: pkgAnswer, rung: 0, why: { grounds: [], prompt: "0000000000000000" } } });
  for (let i = 0; i < 3; i++) log.append({ stream: "standin", origin: "system", kind: "standin_scored", body: { decisionId: `d_past${i}`, kind: pkgKind, matched: true, rung: 0 } });
  // One that touches money: it only ever prepares.
  log.append({ stream: "standin", origin: "system", kind: "standin_shadow", body: { decisionId: "d_pay", kind: w("要不要续费测试用的云服务器", "whether to renew the test cloud server"), outcome: "only_owner", recommend: w("先别续，等你看一眼账单", "Don't renew yet; look at the bill first"), touches: ["money"], rung: 0, why: { grounds: [], prompt: "0000000000000000" } } });
}
if (stage === "ready" || stage === "default" || stage === "went") {
  core.standIn!.move(pkgKind, "up");
  // Prepared, then (after three more like it) their second tap: 先答 / Answers.
  if (stage !== "ready") log.append({ stream: "standin", origin: "user", kind: "standin_rung", body: { kind: pkgKind, up: true } });
  log.append({ stream: "task:t2", origin: "partner", kind: "task_open", body: { taskId: "t2", title: w("给 ducter-site 加上图片压缩", "Add image compression to ducter-site"), brief: "", place: { kind: "repo", device: "local", repoPath: "/r/site", clone: "wey-gu/ducter-site" }, harness: "claude-code" } });
  core.tasks.setState("t2", "working", "hot");
  const q2 = w("装 sharp 用 npm 还是 pnpm？仓库里两种 lockfile 都有。", "Install sharp with npm or pnpm? The repo has both lockfiles.");
  log.append({ stream: "task:t2", origin: "task", kind: "report", body: { taskId: "t2", state: "needs_input", summary: w("压缩脚本写好了。", "The compression script is written."), questions: [{ id: "q", text: q2, blocking: true }], evidence: [] } });
  const d2 = log.read({ stream: "channel", kinds: ["decision"], limit: 10 }).map((e) => e.body as { decisionId: string }).at(-1)!;
  log.append({ stream: "channel", origin: "partner", kind: "ai_msg", body: { text: q2, decisionId: d2.decisionId } });
  await core.standIn!.idle();
  if (stage === "went") {
    // Thirty minutes away, then it went (the clock isn't faked here: the Log says what it says).
    const b = log.read({ stream: "standin", kinds: ["standin_default"], fromSeq: 0, limit: Number.MAX_SAFE_INTEGER }).at(-1)!.body as { kind: string; answer: string; undo: string; why: never };
    log.append({ stream: "channel", origin: "system", kind: "decision_resolved", body: { decisionId: d2.decisionId, option: "reply", text: b.answer, by: "standin", standin: { quote: "", source: "memory", kind: b.kind, why: b.why, default: { undo: b.undo, waited: 31 * 60_000 } } } });
  }
}
if (stage === "reveal") {
  // What the core says after a week's scored verdicts (its own words, every table), with the offer.
  const { standInRevealWords } = await import("@ducter/protocol");
  const { inTables } = await import("@ducter/protocol/src/said-in.ts");
  const r = { kinds: [{ kind: pkgKind, matched: 3, offer: true as const }], missed: [{ kind: w("要不要先合并到 main", "whether to merge to main first"), n: 1 }] };
  log.append({ stream: "standin", origin: "system", kind: "standin_revealed", body: { scored: 4 } });
  log.append({ stream: "channel", origin: "partner", kind: "ai_msg", body: { text: standInRevealWords(r, zh ? "zh" : "en"), inLang: inTables((l) => ({ text: standInRevealWords(r, l) })), standinReveal: r } });
}
if (process.env.SI_DEBUG) console.log("[demo] prepared", JSON.stringify(core.standIn!.prepared()), JSON.stringify(core.standIn!.kinds().map((k) => [k.kind, k.rung, k.offer])));
console.log(`[demo] up at http://127.0.0.1:${core.port}/app (stage: ${stage}, data: ${core.dataDir})`);

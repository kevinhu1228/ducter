// @ducter/runner: HarnessPort over OAR, task places (worktrees), task sessions, event normalization.
export { keepAwake } from "./awake.ts";
export { wordId } from "./word-id.ts";
export { createRunner, slashOf, type Slash } from "./runner.ts";
export type { RunnerExt, RunnerOptions } from "./runner.ts";
export { createOarHarnessPort } from "./oar.ts";
export { startLoginEnv, rereadLoginEnv, currentLoginEnv } from "./login-env.ts";
export type { OarPortOptions, HarnessSessionExt, RuntimeLoader } from "./oar.ts";
export { registerTaskTools, normalizeReport, reportToMainSchema, checkpointSchema } from "./tools.ts";
export { taskBrief, kickoff, freshRound, NUDGE, backgroundEnded, REOPENED, RESUME_AFTER_RESTART, PRECOMPACT_NOTE, SAVE_BEFORE_COMPACT, afterCompaction } from "./brief.ts";
export { planPlace, provisionPlace, slugify } from "./places.ts";
export { browserSidecar, browserGate, browserBrief, browserDriverPref, nativeBrowserBrief, detectCuaDriver, profileName, socketPath, BROWSER_MCP_NAME } from "./browser.ts";
export type { BrowserOptions, BrowserSidecar, CuaDriverInfo } from "./browser.ts";
export { mergeTaskBranch, openDraftPr, type ActionResult } from "./integrate.ts";
export { remoteOps, deviceOf, isOffline, DeviceOfflineError, DEVICE_BACK, type PlaceOps } from "./remote.ts";
export { compositeHarnessPort, type AcpAgentsPort } from "./acp-harness.ts";
export { createWorkerHost, rewriteMcp, type WorkerHost, type WorkerHostOptions } from "./worker-host.ts";
export { unreachableReason } from "./runner.ts";
export { createKeyShelf, shellVar, keyEnvOk, type KeyShelf, type KeyShelfOptions } from "@ducter/protocol/src/key-shelf.ts";

export { createSessionLink, IDLE_AWAY_MS, LINK, type SessionLink } from "./session-link.ts";
export { readHolderCard, startHolder, type Holder, type HolderCard } from "./holder.ts";
export { type OpenHolders } from "./home-sessions.ts";
export { countHeld, createHolders, SESSION_OPS, type Holders } from "./holders.ts";
export { openToolsDoor, TOOLS_HOLD_MS, type ToolsDoor } from "./tools-door.ts";

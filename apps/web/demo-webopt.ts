// D-PENDING-WEBOPT (#469): a demo core for an agent's own Work on web pages too switch on Your
// devices › this computer. The home has Claude Code, pi and Antigravity signed in (nothing is run);
// DEMO_WEB=on turns Antigravity's switch on.
//   DUCTER_PORT=7554 DUCTER_DATA_DIR=$(mktemp -d) DEMO_LANG=zh bun apps/web/demo-webopt.ts
// Then http://127.0.0.1:7554/app#settings=devices
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startCore, stubRunner } from "./demo-core.ts";
import { noOo } from "./demo-oo.ts";

const zh = (process.env.DEMO_LANG ?? "zh") === "zh";
const dataDir = process.env.DUCTER_DATA_DIR || mkdtempSync(join(tmpdir(), "ducter-demo-webopt-"));

const signedIn = (harness: string, version: string, extra: Record<string, unknown> = {}) => ({ harness, installed: true, loggedIn: true, canBePartner: harness === "claude-code" || harness === "pi", billing: "plan" as const, version, ...extra });
const core = startCore({
  dataDir,
  push: false,
  persona: { id: "default", name: "Ducter", identity: "" },
  ooSource: noOo,
  deviceProbes: {
    harnesses: async () => [signedIn("claude-code", "2.1.335"), signedIn("pi", "0.71.0", { billing: "usage" }), signedIn("antigravity", "1.5.20", { how: "installer" })],
  },
});
core.setRunner(stubRunner(core));
core.setPartner({ onTrigger() {} });
core.settings.set({ language: zh ? "zh" : "en", ...(process.env.DEMO_WEB === "on" ? { taskAccounts: { antigravity: { web: true } } } : {}) });
console.log(`[demo] up at http://127.0.0.1:${core.port}/app#settings=devices (data: ${core.dataDir})`);

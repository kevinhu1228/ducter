// D840 (issue #433): 出口 / Exit on a computer's card, under 上网 / Browse. A real core and web
// client; this computer pretends to be a Linux server (or a Mac, for the one line it says there),
// its Chrome is "installed" by a find seam (nothing launches), and the Exit setting is a file in
// the demo's data folder, as it is on a real computer.
//   DUCTER_PORT=7994 DUCTER_DATA_DIR=$(mktemp -d) DEMO_EXIT=listed bun apps/web/demo-exit-433.ts
// then http://127.0.0.1:7994/app#settings=devices, the home's row, 上网's ⓘ.
// DEMO_EXIT: direct | listed (default) | all | need | running | mac | passwords | passwords-empty
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { writeExitSettings } from "@ducter/protocol/src/browser-exit-file.ts";
import { openSaved } from "@ducter/core/src/saved/store.ts";
import { startCore, stubRunner } from "./demo-core.ts";
import { noOo } from "./demo-oo.ts";

const zh = (process.env.DEMO_LANG ?? "zh") === "zh";
const dataDir = process.env.DUCTER_DATA_DIR || mkdtempSync(join(tmpdir(), "ducter-demo-exit-"));
const state = process.env.DEMO_EXIT ?? "listed";
const mac = state === "mac";

const passwordSaved = state === "listed" || state === "running" || state === "passwords" || state === "saved";
if (state !== "direct" && state !== "passwords-empty") {
  writeExitSettings(dataDir, {
    mode: "proxy",
    proxy: {
      scheme: "http",
      host: "proxy.example.com",
      port: 8080,
      ...(state === "all" ? {} : { username: "me" }),
      scope: state === "all" ? "all" : "listed",
      sites: state === "all" ? [] : ["github.com", "news.ycombinator.com"],
    },
  });
}
if (passwordSaved) {
  openSaved({ dataDir, persona: "default", platform: "linux" }).put({ kind: "proxy", address: "http://me@proxy.example.com:8080", password: "demo-proxy-password" });
}

const signedIn = (harness: string) => ({ harness, installed: true, loggedIn: true, canBePartner: harness === "claude-code" || harness === "codex", billing: "plan" as const });
const core = startCore({
  dataDir,
  push: false,
  persona: { id: "default", name: "Ducter", identity: "" },
  ooSource: noOo,
  ...(mac ? { platform: "darwin" as const } : { platform: "linux" as const }),
  deviceProbes: {
    // A Mac's Ducter's own browser is cua-driver's (its version here); a server's is Chrome for Testing.
    cua: async () => (mac ? { version: "0.44.0" } : { missing: "no browser driver on a server" }),
    native: async () => undefined,
    harnesses: async () => [signedIn("claude-code"), signedIn("codex")],
    kind: async () => (mac ? "laptop" : "server"),
  },
  // "Installed": setup() is ready, so the card shows 上网 on with Ducter's own browser. Nothing starts.
  browser: { find: () => ({ path: "/opt/ducter/browser/157/chrome", version: "157.0.8103.38", source: "ducter" as const }) },
  update: {
    version: "0.1.173",
    fetch: async () => new Response(JSON.stringify({ tag_name: "v0.1.173", body: "" })),
    how: "self",
    homeName: mac ? "MacBook" : "Hetzner Server",
    autoEveryMs: 0,
    run: () => new Promise(() => {}),
  },
});
core.setRunner(stubRunner(core));
core.setPartner({ onTrigger() {} });
core.settings.set({ language: zh ? "zh" : "en" });
// DEMO_EXIT=running: a task holds this computer's browser now, so a change says 下次打开时生效
// (nothing is launched: this only marks the profile in use).
if (state === "running") core.browser.attach("t_demo", { profile: "default", evidenceDir: join(dataDir, "evidence"), downloads: join(dataDir, "downloads") });
console.log(`[demo] up at http://127.0.0.1:${core.port}/app#settings=devices (data: ${core.dataDir})`);

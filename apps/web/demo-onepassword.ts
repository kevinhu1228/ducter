// D1156: 从 1Password 用 / Use from 1Password in Settings › 密码和银行卡, and the sign-in card that says why
// 1Password didn't fill it. A real core and web client; `op` is a fake in this process (1Password is
// never reached and nothing is installed), and the names in its vault are made up.
//   DUCTER_PORT=7996 DUCTER_DATA_DIR=$(mktemp -d) DEMO_OP=connected bun apps/web/demo-onepassword.ts
// then http://127.0.0.1:7996/app#settings=autofill. A token that connects: ops_demo-demo-demo-demo-demo
// (any other `ops_…` is refused).
// DEMO_OP: noop | unsafe | empty | connected | many | none | token | moved_op | not_installed | old | unreachable | slow | limit | failed
// DEMO_CARD: also put up a sign-in card with that reason (any of OnePasswordWhy).
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Op, OpResult } from "@ducter/core/src/saved/op.ts";
import { itemJson, SAID } from "@ducter/core/test/op-said.ts";
import type { OnePasswordWhy } from "@ducter/protocol";
import { startCore, stubRunner } from "./demo-core.ts";
import { noOo } from "./demo-oo.ts";

const zh = (process.env.DEMO_LANG ?? "zh") === "zh";
const state = process.env.DEMO_OP ?? "connected";
const card = process.env.DEMO_CARD as OnePasswordWhy | undefined;
const TOKEN = "ops_demo-demo-demo-demo-demo";
// This computer's own `apt` or none doesn't matter: the demo's home is a Debian server.
const apt = mkdtempSync(join(tmpdir(), "ducter-demo-apt-"));
writeFileSync(join(apt, "apt"), "#!/bin/sh\nexit 1\n", { mode: 0o755 });
process.env.PATH = `${apt}:${process.env.PATH}`;
let broken = false;
let ready = false;

const base: [string, string, string][] = [
  ["GitHub", "https://github.com/login", "ada@example.com"],
  ["ANA Mileage Club", "https://www.ana.co.jp", "4312 887 210"],
  ["Hetzner", "https://accounts.hetzner.com", "ops@example.com"],
  ["Cloudflare", "https://dash.cloudflare.com", "ops@example.com"],
  ["Home router", "", "admin"],
];
const more: [string, string, string][] = "Booking.com booking.com,Notion notion.so,Figma figma.com,Linear linear.app,Vercel vercel.com,Fastmail fastmail.com,Trainline thetrainline.com,Muji muji.com,Kindle amazon.co.jp,Porkbun porkbun.com".split(",").map((x) => {
  const at = x.lastIndexOf(" ");
  return [x.slice(0, at), `https://${x.slice(at + 1)}`, "ada@example.com"];
});
const real = (rule: string) => SAID.find((x) => x.rule === rule)!.text;
const items = state === "none" ? [] : state === "many" ? [...base, ...more] : base;

const op: Op = {
  find: () => (state === "noop" || state === "unsafe" || (broken && state === "not_installed") ? undefined : broken && state === "moved_op" ? "/opt/1password/op" : "/usr/bin/op"),
  unsafe: () => (state === "unsafe" ? "/srv/tools/op" : undefined),
  safe: (p) => p === op.find(),
  async run(_path, args, o): Promise<OpResult> {
    const ok = (out: string): OpResult => ({ code: 0, out, err: "" });
    const no = (err: string): OpResult => ({ code: 1, out: "", err: err });
    if (args[0] === "--version") return ok(state === "old" ? "2.10.0" : "2.31.0");
    if (ready) await Bun.sleep(700); // long enough to see it wait
    if (broken) {
      if (state === "slow") return { code: null, out: "", err: "", stopped: "late" };
      if (state === "unreachable") return no(real("network"));
      if (state === "limit") return no(real("limit"));
      if (state === "failed") return no("something it never said before");
      if (state === "token") return no(real("account_deleted"));
    }
    if (o.token !== TOKEN) return no(real("account_deleted"));
    if (args[0] === "vault") return ok(JSON.stringify([{ id: "v1", name: "Ducter" }]));
    if (args[1] === "list") return ok(JSON.stringify(items.map(([title, href, user], i) => ({ id: `i${i}`, title, vault: { id: "v1" }, category: "LOGIN", additional_information: user, urls: href ? [{ href, primary: true }] : [] }))));
    return ok(JSON.stringify(itemJson({ id: "v1", name: "Ducter" }, { id: String(args[2]), title: "x", user: "ada", urls: ["https://github.com"], password: "not-a-real-password" })));
  },
};

const core = startCore({
  dataDir: process.env.DUCTER_DATA_DIR || mkdtempSync(join(tmpdir(), "ducter-demo-op-")),
  push: false,
  persona: { id: "default", name: "Ducter", identity: "" },
  ooSource: noOo,
  op,
  platform: "linux",
  update: { homeName: "hel" },
  deviceProbes: { native: async () => undefined, cua: async () => ({ missing: "not here" }), harnesses: async () => [{ harness: "codex", installed: true, loggedIn: true }], kind: async () => "server" },
});
core.setRunner(stubRunner(core));
core.setPartner({ onTrigger() {} });
core.settings.set({ language: zh ? "zh" : "en" });
core.autofill.store.put({ kind: "signin", site: "https://booking.com", username: "ada@example.com", password: "demo-only-not-real" });
// An `op` too old is found when a token is pasted, so that home isn't connected yet.
if (!["noop", "unsafe", "empty", "old"].includes(state)) {
  await core.autofill.onePassword.connect(TOKEN);
  if (!["connected", "many", "none"].includes(state)) {
    broken = true;
    await core.autofill.onePassword.look().catch(() => {});
  }
}
ready = true;
if (card) {
  const log = core.log;
  const ask = zh ? "帮我在 GitHub 上给 ducter 点个星" : "Star ducter on GitHub for me";
  const u = log.append({ stream: "channel", origin: "user", kind: "user_msg", body: { text: ask } });
  log.append({ stream: "channel", origin: "partner", kind: "ack", body: { jobId: "j1", text: zh ? "好，我去点。" : "On it.", replyTo: u.seq } });
  log.append({ stream: "task:t1", origin: "partner", kind: "task_open", body: { taskId: "t1", title: zh ? "给 ducter 点星" : "Star ducter", project: "", place: { kind: "browser", device: "local", profile: "default" }, harness: "codex", brief: ask, language: zh ? "zh" : "en" } });
  core.tasks.setState("t1", "working", "hot");
  // As the fill puts it up when it couldn't (saved/fill.ts askSignIn).
  const q = zh ? "需要你登录一下 github.com" : "Sign in to github.com";
  log.append({ stream: "task:t1", origin: "task", kind: "report", body: { taskId: "t1", state: "needs_input", summary: q, questions: [{ id: "sign_in", text: q, blocking: true, default: "go", reversible: false, signIn: { site: "github.com", url: "https://github.com/login", onePassword: card } }], evidence: [] } });
  core.tasks.setState("t1", "needs_you", "hot");
  await Bun.sleep(50);
  const d = log.read({ stream: "channel", kinds: ["decision"], limit: 5 }).map((e) => e.body as { decisionId: string }).at(-1)!;
  log.append({ stream: "channel", origin: "partner", kind: "ai_msg", body: { text: zh ? "点星要先登录 github.com。" : "Starring it needs a sign-in to github.com.", decisionId: d.decisionId } });
}
console.log(`[demo] up at http://127.0.0.1:${core.port}/app#settings=autofill (data: ${core.dataDir})`);

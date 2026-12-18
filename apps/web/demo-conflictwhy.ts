// A demo core for D961's pictures (#631): Nowledge Mem flagged three pairs (scripted nmem,
// never the real Mem). The partner reads all three first: the dentist moved (one plainly replaces the
// other, as Mem suggests) is settled by the partner and shows in Done for you with Undo; a cause and its
// remedy both hold and stay in Mem; the weekly sync's day truly disagrees and is the person's, with what
// differs. A learned rule is asked as before.
//   DUCTER_PORT=7871 DUCTER_DATA_DIR=$(mktemp -d) DEMO_LANG=zh bun apps/web/demo-conflictwhy.ts
// then open http://127.0.0.1:7871/app#settings=memory
import { startCore, stubRunner } from "./demo-core.ts";
import { noOo } from "./demo-oo.ts";

const zh = (process.env.DEMO_LANG ?? "zh") === "zh";
const w = (a: string, b: string) => (zh ? a : b);
const ok = (j: unknown) => ({ code: 0, out: JSON.stringify(j), err: "" });
const SPACE = "6f1c0d2e-8b4a-4d1e-9c3f-2a7b5e0d9c11";
const conn = { connection_id: "00000000-0000-4000-8000-000000000001", agent_id: "ducter", identity_birth: "00000000-0000-4000-8000-000000000900", client_label: "ducter", state: "active" };
const ago = (d: number) => new Date(Date.now() - d * 86_400_000).toISOString();
const review = (rec: string) => ({ state: "pending", allowed_actions: ["keep_newer_as_latest", "keep_older_as_latest", "keep_both_linked", "no_change_needed", "dismiss"], recommended_action: rec, expires_at: ago(-25) });
const contra = (id: string, d: number, a: string, b: string, rec: string) => ({ id, event_type: "flag_contradiction", resolved: false, created_at: ago(d), metadata: { reason: "may conflict", confidence: 0.7, memory_ids: [`${id}-old`, `${id}-new`], new_memory_id: `${id}-new`, memory_pairs: [{ date: ago(d + 3).slice(0, 10), title: a, source: "claude-code" }, { date: ago(d).slice(0, 10), title: b, source: "codex" }] }, review: review(rec) });
const events = [
  contra("rv-dentist", 0.2, w("牙医约在周四下午 3 点", "Dentist on Thursday at 3pm"), w("牙医改到周五上午", "Dentist moved to Friday morning"), "keep_newer_as_latest"),
  contra("rv-401", 1, w("401 可能是登录过期", "A 401 can mean the login expired"), w("登录过期就重新登录，缺权限就去申请", "Expired login: sign in again; missing scope: ask for it"), "keep_both_linked"),
  contra("rv-sync", 2, w("周会定在周二上午 10 点", "Weekly sync is Tuesday at 10am"), w("周会改到周三下午", "Weekly sync is on Wednesday afternoons"), "keep_both_linked"),
];
const rules = [{ id: "deploy-ci", title: w("生产部署只走 CI", "Production deploys go through CI only"), body: w("不要手动部署到生产；先让 CI 跑完。", "Never deploy to production by hand; let CI finish first."), status: "draft", scope: "global", priority: 50, tags: [], createdAt: ago(3) }];
const advice: Record<string, object> = {
  "rv-dentist": { answer: "newer", kind: "replaces", why: w("后记的那条是新约的时间。", "The later one is the new booking."), differs: w("牙医从周四改到了周五。", "The dentist moved from Thursday to Friday.") },
  "rv-401": { answer: "both", kind: "adds", why: w("一条说原因，一条说怎么办。", "One is the cause, the other what to do."), differs: w("一条是原因，一条是办法。", "One is a cause, the other a remedy.") },
  "rv-sync": { answer: "newer", kind: "disagree", why: w("后记的那条是 Lina 在群里新发的安排。", "The later one is Lina's newer note in the team chat."), differs: w("一条说周二上午，一条说周三下午。", "One says Tuesday morning, the other Wednesday afternoon.") },
  "rule:deploy-ci": { answer: "use", why: w("这是一条长期的部署规矩。", "A lasting deploy rule.") },
};
const run = async (args: string[]) => {
  const a = args.join(" ");
  if (args[0] === "doctor") return ok({ checks: [], failed: false });
  if (args[0] === "--version") return ok("nmem 0.10.133");
  if (a.includes("bridge connections --help")) return { code: 0, out: "", err: "" };
  if (a === "bridge setup") return ok({ state: "selection_needed", candidates: [{ id: SPACE, label: "Only me", kind: "personal", readers: 1, write_default: true }] });
  if (a.includes("connections connect")) return ok({ state: "connected", agent_context: "ducter", connection: conn, selection: { scope: { space_id: SPACE }, address: { agent_id: "ducter" } } });
  if (a.includes("--agent-context ducter bridge setup")) return ok({ state: "enable_needed", endpoint: { address: { agent_id: "ducter" } } });
  if (a.includes("connections list")) return ok({ schema_version: 1, connections: [conn], next_connection_id: null });
  if (a === "status") return ok({ status: "healthy", backend: "cloud", update: { current: "0.10.133", latest: "0.10.133", update_available: false } });
  if (a.startsWith("feed --type flag_contradiction")) return ok({ events });
  if (a.startsWith("feed reviews")) return ok({ events: [], total: 4 });
  if (a === "rules list") return ok({ rules });
  if (args[0] === "feed" && args[1] === "resolve") return ok(args.includes("--plan-id") ? { applied: true } : { preview: true, plan_id: "plan_demo" });
  if (args[0] === "memories" && args[1] === "evolves") return ok(args.includes("--apply-plan") ? { applied: true } : { plan_id: "plan_undo" });
  if (args[0] === "rules" && args[1] === "upsert") return ok({});
  if (args[0] === "m" && args[1] === "list") return ok({ memories: [], total: 2140 });
  return { code: 2, out: "", err: "demo: not scripted" };
};
const NMEM = "/home/wei/.local/bin/nmem";
const sys = { which: (c: string) => (c === "nmem" ? NMEM : undefined), exists: (p: string) => p === NMEM, read: () => undefined, list: () => [], real: (p: string) => p, home: "/home/wei", platform: "linux" as const, uid: 1000 };

const core = startCore({
  ooSource: noOo,
  persona: { id: "default", name: zh ? "小鸭" : "Duckie", identity: "" },
  hostname: "127.0.0.1",
  platform: "linux",
  update: { homeName: "hel", autoEveryMs: 0, run: () => new Promise(() => {}) },
  deviceProbes: { cua: async () => ({ missing: "no" }), native: async () => undefined, kind: async () => "server", harnesses: async () => [{ harness: "claude-code", installed: true, loggedIn: true, version: "2.1.330", how: "installer" }] },
  memPlugins: { inspectLocal: async () => ({ "claude-code": { state: "installed", version: "0.7.40" } }), checkUpdates: async () => ({}), everyMs: 0, connected: () => true },
  memAdvise: async (prompt: string) => JSON.stringify({ items: Object.entries(advice).filter(([id]) => prompt.includes(`"id":"${id}"`)).map(([id, x]) => ({ id, ...x })) }),
  bridgeLink: { run: run as never, env: {}, sys, exec: async () => new Promise<never>(() => {}) } as never,
} as never);
core.setRunner(stubRunner(core));
core.setPartner({ onTrigger() {} });
core.persona.mem = { agentId: "ducter", owned: true };
core.settings.setMemState("connected");
core.settings.set({ language: zh ? "zh" : "en" });
void core.bridgeLink.connect();
console.log(`[demo] up at http://127.0.0.1:${core.port}/app#settings=memory (data: ${core.dataDir})`);

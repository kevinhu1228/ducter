// D763 phase 2 (Option A): the partner's five tools (task_open, task_fork, rule_save, task_switch,
// new_tasks) accept an installed & consented custom ACP agent's id beside the built-in task
// harnesses, and refuse an unconsented, broken or unknown id. brain_switch stays built-ins only.
import { afterEach, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startCore, type Core } from "../src/core.ts";
import { taskAgentError, agentIdOk } from "@ducter/protocol";
import { tempDir } from "./helpers.ts";

let stops: (() => Promise<void> | void)[] = [];
afterEach(async () => {
  for (const s of stops.reverse()) await s();
  stops = [];
});

function boot(): Core {
  const t = tempDir();
  const core = startCore({
    dataDir: t.dir,
    port: 0,
    batchMs: 5,
    deviceProbes: { cua: async () => ({ missing: "test" }), harnesses: async () => [{ harness: "codex", installed: true, loggedIn: true, canBePartner: true }], kind: async () => "laptop" },
  });
  // Stop core (closing its SQLite/WAL handles) before removing the temp dir; tolerate a lingering
  // Windows file lock on the WAL so the suite exits clean here.
  stops.push(
    () => core.stop(),
    () => {
      try {
        t.cleanup();
      } catch {
        /* Windows: a lingering SQLite WAL lock must not fail the run. */
      }
    },
  );
  core.setPartner({ onTrigger: () => {} });
  return core;
}

/** Installs a real custom ACP agent plugin into the booted core's dataDir; consents when told. */
async function installAcp(core: Core, id: string, consent: boolean): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), `acp-${id}-`));
  stops.push(() => {
    try {
      rmSync(dir, { recursive: true, force: true });
    } catch {
      /* ignore Windows cleanup locks */
    }
  });
  writeFileSync(
    join(dir, "ducter-plugin.json"),
    JSON.stringify({
      format: "ducter-plugin/1",
      id,
      kind: "agent",
      version: "0.1.0",
      name: { en: id },
      author: { name: "Acme" },
      ducter: "^0.1",
      agent: { command: id, args: ["acp"], cwd: "task", env: [], secrets: [], mcp: [], acp: { prefer: "v1", fallback: false } },
    }),
  );
  const r = await core.pluginAgents.install(dir);
  expect(r.ok).toBe(true);
  if (consent) expect(core.pluginAgents.consent(id, { env: [], secrets: [], mcp: [] }).ok).toBe(true);
}

const call = (core: Core, tool: string, args: Record<string, unknown>) => core.mcp.call({ role: "partner" }, tool, args) as Promise<{ ok: boolean; error?: string }>;

test("the shared validator: built-in task harness, custom ACP by consent, unconsented/unknown refused", () => {
  expect(taskAgentError("codex", {})).toBeUndefined(); // built-in task agent
  expect(taskAgentError("nope-xyz", {})).toMatch(/isn't an AI agent/); // unknown, no plugins
  const consented = { agents: { launch: () => ({ command: "x" }) } };
  expect(taskAgentError("acme-agent", consented)).toBeUndefined();
  const noConsent = { agents: { launch: () => ({ error: { code: "no_consent", message: "never turned on" } }) } };
  expect(taskAgentError("acme-agent", noConsent)).toMatch(/added but off/);
  const unknown = { agents: { launch: () => ({ error: { code: "not_found", message: "no such agent" } }) } };
  expect(taskAgentError("acme-agent", unknown)).toMatch(/isn't an AI agent/);
  // A worker's own agent: not on the home's ledger, but a remote online worker lists it.
  expect(taskAgentError("acme-agent", { ...unknown, onDevices: (id) => id === "acme-agent" })).toBeUndefined();
  // Home unconsented / broken plugin must NEVER be bypassed by onDevices.
  expect(taskAgentError("acme-agent", { ...noConsent, onDevices: () => true })).toMatch(/added but off/);
  const broken = { agents: { launch: () => ({ error: { code: "hash_mismatch", message: "files changed" } }) } };
  expect(taskAgentError("acme-agent", { ...broken, onDevices: () => true })).toMatch(/can't take tasks/);
  // Hostile / malformed IDs fail fast before touching launch() and never echo raw input.
  let launchCalled = false;
  const spy = { agents: { launch: () => { launchCalled = true; return { command: "x" }; } }, onDevices: () => true };
  for (const hostile of ["../evil", "bad\nid", "UPPER", "a".repeat(120)]) {
    const err = taskAgentError(hostile, spy);
    expect(err).toMatch(/Invalid AI agent id/);
    expect(err).not.toContain(hostile);
  }
  expect(launchCalled).toBe(false);
  // agentIdOk: a stored id's shape (built-in or plugin-slug), not arbitrary junk.
  expect(agentIdOk("codex")).toBe(true);
  expect(agentIdOk("acme-agent")).toBe(true);
  expect(agentIdOk("Bad Id!")).toBe(false);
});

test("rule_save: installed+consented custom ACP accepted; unconsented/unknown rejected; whitespace trimmed", async () => {
  const core = boot();
  await installAcp(core, "acme-agent", true);
  await installAcp(core, "off-agent", false);
  const ok = await call(core, "rule_save", { text: "后端的事 → Acme", harness: " acme-agent ", kind: ["code"] });
  expect(ok.ok).toBe(true);
  expect((ok as { rule?: { harness?: string } }).rule?.harness).toBe("acme-agent");
  const blank = await call(core, "rule_save", { text: "x → blank", harness: "   ", kind: ["code"] });
  expect(blank.ok).toBe(false);
  const off = await call(core, "rule_save", { text: "x → off", harness: "off-agent", kind: ["code"] });
  expect(off.ok).toBe(false);
  expect(off.error).toMatch(/added but off/);
  const nope = await call(core, "rule_save", { text: "x → nope", harness: "nope-xyz", kind: ["code"] });
  expect(nope.ok).toBe(false);
  expect(nope.error).toMatch(/isn't an AI agent/);
});

test("new_tasks: installed+consented custom ACP accepted; unconsented/unknown rejected", async () => {
  const core = boot();
  await installAcp(core, "acme-agent", true);
  await installAcp(core, "off-agent", false);
  const ok = await call(core, "new_tasks", { agent: "acme-agent" });
  expect(ok.ok).toBe(true);
  expect(core.settings.get().newTasks?.agent).toBe("acme-agent");
  const off = await call(core, "new_tasks", { agent: "off-agent" });
  expect(off.ok).toBe(false);
  expect(off.error).toMatch(/added but off/);
  const nope = await call(core, "new_tasks", { agent: "nope-xyz" });
  expect(nope.ok).toBe(false);
  expect(nope.error).toMatch(/isn't an AI agent/);
  // B1 regression: per-partner new_tasks with a custom ACP agent must not crash on HARNESSES[agent].directOnly.
  const added = core.partners.add({ name: "Sidekick" });
  expect(added.ok).toBe(true);
  const partnerRow = await call(core, "new_tasks", { partner: "Sidekick", agent: "acme-agent" });
  expect(core.partners.byName("Sidekick")?.taskAgent).toBe("acme-agent");
  const dflt = await call(core, "new_tasks", { partner: core.persona.name, agent: "acme-agent" });
  expect(dflt.ok).toBe(false);
  expect(partnerRow.ok).toBe(true);
});

test("task_switch: a custom ACP agent is named past the harness gate; unknown rejected", async () => {
  const core = boot();
  await installAcp(core, "acme-agent", true);
  // A task card to switch. Its place needs no repo/browser move.
  core.log.append({ stream: "task:t1", origin: "partner", kind: "task_open", body: { taskId: "t1", title: "x", project: "", place: { kind: "none" }, harness: "codex", brief: "x" } });
  const nope = await call(core, "task_switch", { taskId: "t1", harness: "nope-xyz" });
  expect(nope.ok).toBe(false);
  expect(nope.error).toMatch(/isn't an AI agent/);
  // The consented custom agent clears the isHarnessId gate (the switch itself may fail later for
  // want of a live session/model list, but never with "isn't an AI agent Ducter runs").
  const ok = await call(core, "task_switch", { taskId: "t1", harness: "acme-agent" });
  expect(ok.error ?? "").not.toMatch(/isn't an AI agent Ducter runs/);
});

test("task_open & task_fork share the validator: consented ACP passes the gate, unknown refused", async () => {
  const core = boot();
  await installAcp(core, "acme-agent", true);
  // The partner tools call the same taskAgentError against core.taskAgentCheck (real agentPlugins).
  const check = core.taskAgentCheck!;
  expect(taskAgentError("acme-agent", check)).toBeUndefined(); // task_open/task_fork accept
  expect(taskAgentError("nope-xyz", check)).toMatch(/isn't an AI agent/); // and refuse unknown
});

test("brain_switch still rejects a custom ACP agent (built-ins only)", async () => {
  const core = boot();
  await installAcp(core, "acme-agent", true);
  const r = await call(core, "brain_switch", { harness: "acme-agent" });
  expect(r.ok).toBe(false);
  expect(r.error).toMatch(/can't be what you think with/);
});

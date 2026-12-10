// D941 (design/plugins.md): `ducter plugin check|add|remove` for a connector plugin. `check` runs
// the host's own gates offline; `add` hands the manifest to this computer's running home, which adds
// the connection through its broker (a key from stdin with --with-token, never the command line);
// `remove` asks the home to remove it. A fake MCP server on loopback; never a real account.
import { afterEach, expect, test } from "bun:test";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { startCore, type Core } from "@ducter/core/src/core.ts";
import { ooSource } from "@ducter/core/src/connections.ts";
import { readInstalledLedger } from "@ducter/core/src/plugins/ledger.ts";
import { translator } from "../src/i18n.ts";
import { cmdPlugin } from "../src/plugin-cmd.ts";
import { fakePlainMcp } from "../../core/test/fake-mcp.ts";
import { tempDir } from "../../core/test/helpers.ts";

const t = translator("en");
const KEY = "fake-cli-key-not-a-real-one";
let stops: (() => void | Promise<void>)[] = [];
afterEach(async () => {
  for (const s of stops.reverse()) await s();
  stops = [];
});

function folder(root: string, m: Record<string, unknown>): string {
  const dir = join(root, String(m.id));
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "ducter-plugin.json"), `${JSON.stringify(m, null, 2)}\n`);
  return dir;
}
const connector = (id: string, url: string, auth: string, network: string[]) => ({ format: "ducter-plugin/2", id, kind: "connector", version: "1.0.0", name: { en: "Notes" }, author: { name: "A" }, ducter: "*", connector: { mcp: { url }, auth }, permissions: { network } });

async function run(dataDir: string, rest: string[], o: { port?: number; json?: boolean; withToken?: boolean; stdin?: string } = {}) {
  const out: string[] = [];
  const code = await cmdPlugin({ t, dataDir, json: o.json ?? true, rest, print: (s) => out.push(s), ...(o.port !== undefined ? { port: o.port } : {}), ...(o.withToken ? { withToken: true } : {}), ...(o.stdin !== undefined ? { stdin: async () => o.stdin! } : {}) });
  return { code, out: out.join("\n") };
}

test("plugin check passes a connector and names its server and sign-in; a local server or a missing host exits 2 at its field", async () => {
  const d = tempDir();
  stops.push(d.cleanup);
  const good = folder(d.dir, connector("tuwa", "https://mcp.tuwa.example/mcp", "oauth", ["mcp.tuwa.example"]));
  const r = await run(d.dir, ["check", good]);
  expect(r.code).toBe(0);
  const j = JSON.parse(r.out);
  expect(j.plugin).toEqual({ id: "tuwa", kind: "connector", version: "1.0.0", format: "ducter-plugin/2" });
  expect(j.checks.find((c: { id: string }) => c.id === "connector").detail).toContain("https://mcp.tuwa.example/mcp, sign-in oauth");

  const local = folder(d.dir, { ...connector("local", "", "none", []), connector: { mcp: { command: ["bun", "server.ts"] }, auth: "none" } });
  const l = await run(d.dir, ["check", local]);
  expect(l.code).toBe(2);
  expect(JSON.parse(l.out).checks[0]).toMatchObject({ ok: false, field: "connector.mcp.command", detail: expect.stringContaining("local connectors come in phase 2") });

  const nohost = folder(d.dir, connector("nohost", "https://mcp.tuwa.example/mcp", "oauth", []));
  const n = await run(d.dir, ["check", nohost]);
  expect(n.code).toBe(2);
  expect(JSON.parse(n.out).checks[0]).toMatchObject({ ok: false, field: "permissions.network" });
});

test("plugin add <folder> adds the account through the running home (the key from stdin); plugin remove takes it away", async () => {
  const d = tempDir();
  stops.push(d.cleanup);
  const s = fakePlainMcp(KEY);
  stops.push(() => s.stop());
  const core: Core = startCore({ dataDir: d.dir, port: 0, batchMs: 5, platform: "darwin", ooSource: ooSource({ env: {}, dir: "/nonexistent-oo", which: () => null }) });
  stops.push(() => core.stop());
  const dir = folder(join(d.dir, "src"), connector("notes", `${s.url}/mcp`, "token", ["127.0.0.1"]));

  // A key-signed one without --with-token: nothing is sent, the person is told how.
  const no = await run(d.dir, ["add", dir], { port: core.port, json: false });
  expect(no.code).toBe(2);
  expect(no.out).toContain("--with-token");
  expect(core.connections.view()).toEqual([]);

  const r = await run(d.dir, ["add", dir], { port: core.port, json: false, withToken: true, stdin: `${KEY}\n` });
  expect(r.out).toBe("Added Notes. It's in Settings › Accounts; anything it would send, pay or delete asks you first.");
  expect(r.code).toBe(0);
  expect(core.connections.view()).toEqual([expect.objectContaining({ via: "plugin", plugin: "notes", state: "ok" })]);
  expect(readInstalledLedger(d.dir).notes?.pluginKind).toBe("connector");

  const rm = await run(d.dir, ["remove", "notes"], { port: core.port, json: false });
  expect(rm).toEqual({ code: 0, out: "Removed notes." });
  expect(core.connections.view()).toEqual([]);
  expect(readInstalledLedger(d.dir).notes).toBeUndefined();
});

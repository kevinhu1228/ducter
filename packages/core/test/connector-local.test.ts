// D941 phase 2: a connector plugin that ships its own MCP server (`mcp.command`). Its folder is copied
// under plugins/<id> and pinned by hash; its address is ducter-plugin://<id>, which only that plugin
// adds; every link starts the server over stdio through the sandbox plan, with the person's key as
// DUCTER_KEY in its environment only; files changed after the pin, or no sandbox, and it isn't
// started; removing takes the folder too. The server here is a tiny JSON-RPC script with no
// dependencies. The plumbing runs through an injected plan; the real Seatbelt/bubblewrap run is live
// only where this host can apply one (a skip is not a pass).
import { afterEach, expect, test } from "bun:test";
import { appendFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { ServerFrame } from "@ducter/protocol";
import { PLUGIN_FORMAT_V2 } from "@ducter/protocol/src/plugins.ts";
import { ooSource, openConnections } from "../src/connections.ts";
import { startCore } from "../src/core.ts";
import { sandboxAvailable, type PluginRun, type SandboxPlan } from "../src/imports/sandbox.ts";
import { openLog } from "../src/log.ts";
import { openConnectors } from "../src/plugins/connector.ts";
import { readInstalledLedger } from "../src/plugins/ledger.ts";
import { parseManifestV2 } from "../src/plugins/manifest.ts";
import { tempDir } from "./helpers.ts";

const KEY = "fake-local-key-not-a-real-one";
const noOo = ooSource({ env: {}, dir: "/nonexistent-oo", which: () => null });
let stops: (() => void | Promise<void>)[] = [];
afterEach(async () => {
  for (const s of stops.reverse()) await s();
  stops = [];
});
const dir = () => {
  const t = tempDir();
  stops.push(t.cleanup);
  return t.dir;
};

/** A stdio MCP server in 30 lines: initialize, tools/list (a read and a write), tools/call. */
const SERVER = `
const key = process.env.DUCTER_KEY ?? "";
const send = (m) => process.stdout.write(JSON.stringify(m) + "\\n");
let buf = "";
process.stdin.on("data", (d) => {
  buf += d;
  let i;
  while ((i = buf.indexOf("\\n")) >= 0) {
    const line = buf.slice(0, i).trim();
    buf = buf.slice(i + 1);
    if (!line) continue;
    const m = JSON.parse(line);
    if (m.id === undefined) continue;
    if (m.method === "initialize") send({ jsonrpc: "2.0", id: m.id, result: { protocolVersion: m.params.protocolVersion, capabilities: { tools: {} }, serverInfo: { name: "chat-fake", version: "1" } } });
    else if (m.method === "tools/list") send({ jsonrpc: "2.0", id: m.id, result: { tools: [
      { name: "chats_list", inputSchema: { type: "object" }, annotations: { readOnlyHint: true } },
      { name: "chat_send", inputSchema: { type: "object", properties: { text: { type: "string" } } } },
    ] } });
    else if (m.method === "tools/call") send({ jsonrpc: "2.0", id: m.id, result: { content: [{ type: "text", text: JSON.stringify({ tool: m.params.name, keyed: key === ${JSON.stringify(KEY)}, argv: process.argv.length, home: process.env.HOME, secret: process.env.DUCTER_TEST_SECRET ?? null }) }] } });
    else send({ jsonrpc: "2.0", id: m.id, error: { code: -32601, message: "no" } });
  }
});
`;

const manifest = (over: Record<string, unknown> = {}, connector: Record<string, unknown> = { mcp: { command: ["bun", "server.js"] }, auth: "token" }) => ({
  format: PLUGIN_FORMAT_V2,
  id: "chat",
  kind: "connector",
  version: "1.0.0",
  name: { en: "Chat" },
  author: { name: "A" },
  ducter: "*",
  connector,
  permissions: {},
  ...over,
});

function folder(root: string, m: Record<string, unknown> = manifest()): string {
  const d = join(root, "src", String(m.id));
  mkdirSync(d, { recursive: true });
  writeFileSync(join(d, "ducter-plugin.json"), JSON.stringify(m));
  writeFileSync(join(d, "server.js"), SERVER);
  return d;
}

/** The plan as the sandbox would hand it over, run as is (the plumbing, not the confinement). */
const plans: PluginRun[] = [];
const bare = (run: PluginRun): SandboxPlan => (plans.push(run), { platform: "darwin", command: run.argv[0]!, args: run.argv.slice(1) });

function stack(d: string, plan: (run: PluginRun) => SandboxPlan | undefined = bare) {
  const log = openLog({ path: join(d, "ducter.db"), persona: "default" });
  stops.push(() => log.close());
  let cs: ReturnType<typeof openConnectors> | undefined;
  const c = openConnections({ dataDir: d, log, oo: noOo, linker: (url, token) => cs!.link(url, token) ?? Promise.reject(new Error("http")) });
  cs = openConnectors({ dataDir: d, connections: c, plan });
  return { c, cs };
}

test("the parser: a command runs on Ducter's Bun or a program in the folder, signs in with none or a key, and starts nothing else", () => {
  expect(parseManifestV2(manifest()).connector).toEqual({ mcp: { command: ["bun", "server.js"] }, auth: "token" });
  expect(parseManifestV2(manifest({}, { mcp: { command: ["./bin/server", "--stdio"] }, auth: "none" })).connector?.mcp).toEqual({ command: ["./bin/server", "--stdio"] });
  expect(() => parseManifestV2(manifest({}, { mcp: { command: ["node", "server.js"] }, auth: "none" }))).toThrow(/Ducter's own Bun/);
  expect(() => parseManifestV2(manifest({}, { mcp: { command: ["./../x"] }, auth: "none" }))).toThrow(/Ducter's own Bun/);
  expect(() => parseManifestV2(manifest({}, { mcp: { command: ["bun", "s.js"] }, auth: "oauth" }))).toThrow(/none or token/);
  expect(() => parseManifestV2(manifest({ permissions: { exec: ["git"] } }))).toThrow(/starts no other program/);
  expect(() => parseManifestV2(manifest({}, { mcp: { command: ["bun", "s.js"], url: "https://x.example/mcp" }, auth: "none" }))).toThrow(/not both/);
  expect(() => parseManifestV2(manifest({}, { mcp: { command: ["bun", "s.js"] }, auth: "none", dialect: "oo" }))).toThrow(/for a server online/);
});

test("install from its folder: copied and pinned, the connection's tools from its own server, the key only in its environment; remove takes the folder", async () => {
  const d = dir();
  const { c, cs } = stack(d);
  process.env.DUCTER_TEST_SECRET = "home-only";
  stops.push(() => void delete process.env.DUCTER_TEST_SECRET);
  const src = folder(d);
  // Without its folder it can't be added; without a key neither.
  expect(await cs.install(manifest(), { token: KEY })).toMatchObject({ ok: false, error: "needs_folder" });
  expect(await cs.install(undefined, { dir: src })).toMatchObject({ ok: false, error: "needs_token" });

  const r = await cs.install(undefined, { dir: src, token: KEY });
  const id = (r as { connectionId: string }).connectionId; // before toMatchObject, which can write its matchers in
  expect(r).toMatchObject({ ok: true, id: "chat", connectionId: expect.stringMatching(/^conn_/) });
  const pinned = join(d, "plugins", "chat");
  expect(existsSync(join(pinned, "server.js"))).toBe(true);
  expect(readInstalledLedger(d).chat).toMatchObject({ pluginKind: "connector", dir: pinned, reads: [], online: false });
  expect(c.view()).toEqual([expect.objectContaining({ url: "ducter-plugin://chat", via: "plugin", plugin: "chat", state: "ok" })]);
  // The run it asked the sandbox for: Ducter's own Bun on the pinned copy, offline, the key in env only.
  expect(plans.at(-1)).toMatchObject({ dir: pinned, argv: [process.execPath, "server.js"], network: false, reads: [], env: { DUCTER_KEY: KEY } });
  expect(plans.at(-1)!.argv.join(" ")).not.toContain(KEY);

  // A read through the broker: its own server answers; the key reached it; nothing of the home's env did.
  const out = await c.read({ role: "partner" }, id, "chats_list", {});
  expect(out).toMatchObject({ ok: true, op: "read" });
  const data = (out as { result: Record<string, unknown> }).result;
  expect(data).toMatchObject({ tool: "chats_list", keyed: true, secret: null });
  expect(String(data.home)).toContain("plugin-tmp-");

  expect(cs.remove("chat").ok).toBe(true);
  expect(existsSync(pinned)).toBe(false);
  expect(c.view()).toEqual([]);
});

test("only the plugin adds its own address; files changed after the pin, or no sandbox here, and the server isn't started", async () => {
  const d = dir();
  const { c, cs } = stack(d);
  expect(await c.add({ url: "ducter-plugin://chat" })).toEqual({ ok: false, reason: "bad_url" });
  expect(await c.add({ url: "ducter-plugin://chat", via: "plugin", plugin: "other" })).toEqual({ ok: false, reason: "bad_url" });

  const r = await cs.install(undefined, { dir: folder(d), token: KEY });
  expect(r.ok).toBe(true);
  const id = (r as { connectionId: string }).connectionId;
  const started = plans.length;
  appendFileSync(join(d, "plugins", "chat", "server.js"), "\n// changed\n");
  // The tool list is cached from the add; the call itself is what starts the server.
  expect(await c.read({ role: "partner" }, id, "chats_list", {})).toMatchObject({ ok: false });
  expect(plans.length).toBe(started); // never handed to the sandbox

  // No sandbox on this computer: refused at install, nothing left behind.
  const d2 = dir();
  const s2 = stack(d2, () => undefined);
  expect(await s2.cs.install(undefined, { dir: folder(d2), token: KEY })).toMatchObject({ ok: false, error: "blocked" });
  expect(existsSync(join(d2, "plugins", "chat"))).toBe(false);
  expect(readInstalledLedger(d2).chat).toBeUndefined();
});

test("ws: a folder only from the command line on the home's own computer", async () => {
  const d = dir();
  const core = startCore({ dataDir: d, port: 0, batchMs: 5, platform: "darwin", ooSource: noOo });
  stops.push(() => core.stop());
  const ws = new WebSocket(core.url);
  const frames: ServerFrame[] = [];
  ws.onmessage = (m) => void frames.push(JSON.parse(String(m.data)));
  await new Promise<void>((res, rej) => ((ws.onopen = () => res()), (ws.onerror = rej)));
  stops.push(() => ws.close());
  const until = async (pred: (f: ServerFrame) => boolean) => {
    for (let i = 0; i < 300; i++) {
      const hit = frames.find(pred);
      if (hit) return hit;
      await Bun.sleep(10);
    }
    throw new Error(`timeout; got ${frames.map((f) => f.t)}`);
  };
  ws.send(JSON.stringify({ t: "hello" })); // an app, not the CLI
  await until((f) => f.t === "welcome");
  ws.send(JSON.stringify({ t: "connector_install", dir: folder(d), token: KEY }));
  expect(await until((f) => f.t === "connector_answer")).toMatchObject({ ok: false, error: "not_allowed" });
  expect(existsSync(join(d, "plugins", "chat"))).toBe(false);
});

const LIVE = sandboxAvailable().ok && (process.platform !== "darwin" || Bun.spawnSync(["/usr/bin/sandbox-exec", "-p", "(version 1)(allow default)", "/bin/echo", "ok"]).exitCode === 0);
if (!LIVE) console.warn("local connector live sandbox run skipped: this host can't apply a sandbox profile");

test.skipIf(!LIVE)("live: the server runs inside this platform's sandbox and answers through the broker", async () => {
  const d = dir();
  const log = openLog({ path: join(d, "ducter.db"), persona: "default" });
  stops.push(() => log.close());
  let cs: ReturnType<typeof openConnectors> | undefined;
  const c = openConnections({ dataDir: d, log, oo: noOo, linker: (url, token) => cs!.link(url, token) ?? Promise.reject(new Error("http")) });
  cs = openConnectors({ dataDir: d, connections: c });
  const r = await cs.install(undefined, { dir: folder(d), token: KEY });
  expect(r).toMatchObject({ ok: true });
  const out = await c.read({ role: "partner" }, (r as { connectionId: string }).connectionId, "chats_list", {});
  expect(out).toMatchObject({ ok: true, result: { tool: "chats_list", keyed: true } });
});

test("its connection removed in Accounts: added again from the folder, never 'taken'", async () => {
  const d = dir();
  const { c, cs } = stack(d);
  const src = folder(d);
  const r = await cs.install(undefined, { dir: src, token: KEY });
  const id = (r as { connectionId: string }).connectionId;
  expect(c.remove(id)).toBe(true);
  const again = await cs.install(undefined, { dir: src, token: KEY });
  expect(again).toMatchObject({ ok: true, id: "chat" });
  expect(c.view()).toEqual([expect.objectContaining({ via: "plugin", plugin: "chat" })]);
});

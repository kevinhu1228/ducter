// D941 (design/plugins.md): connector plugins. The manifest only tells the connections broker how to
// reach one MCP server; installing adds that connection (via "plugin", the plugin's id on it) and a
// ledger record, removing removes both (the key with it), and a connection added by hand is never
// touched. Fake MCP servers on loopback; never a real account or the network.
import { afterEach, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { ConnectionView, ServerFrame } from "@ducter/protocol";
import { PLUGIN_FORMAT_V2 } from "@ducter/protocol/src/plugins.ts";
import { openLog } from "../src/log.ts";
import { ooSource, openConnections } from "../src/connections.ts";
import { parseManifestV2 } from "../src/plugins/manifest.ts";
import { openConnectors } from "../src/plugins/connector.ts";
import { readInstalledLedger } from "../src/plugins/ledger.ts";
import { startCore } from "../src/core.ts";
import { fakeBrowserMcp } from "./fake-browser-mcp.ts";
import { fakePlainMcp, type FakeServer } from "./fake-mcp.ts";
import { tempDir } from "./helpers.ts";

const KEY = "fake-test-key-not-a-real-one";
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
const server = (token?: string): FakeServer => {
  const s = fakePlainMcp(token);
  stops.push(() => s.stop());
  return s;
};

const manifest = (over: Record<string, unknown> = {}, connector: Record<string, unknown> = { mcp: { url: "https://mcp.tuwa.example/mcp" }, auth: "oauth" }) => ({
  format: PLUGIN_FORMAT_V2,
  id: "tuwa",
  kind: "connector",
  version: "1.0.0",
  name: { en: "Tuwa", zh: "Tuwa" },
  author: { name: "Tuwa" },
  ducter: "*",
  connector,
  permissions: { network: ["mcp.tuwa.example"] },
  ...over,
});

const localManifest = (s: FakeServer, auth: "none" | "token", id = "notes") => manifest({ id, name: { en: "Notes" }, permissions: { network: ["127.0.0.1"] } }, { mcp: { url: `${s.url}/mcp` }, auth });

const broker = (d: string) => {
  const log = openLog({ path: join(d, "ducter.db"), persona: "default" });
  stops.push(() => log.close());
  return openConnections({ dataDir: d, log, oo: noOo });
};

// ---------- the parser ----------

test("a connector manifest parses: its url, its auth and an optional dialect", () => {
  const m = parseManifestV2(manifest());
  expect(m.kind).toBe("connector");
  expect(m.connector).toEqual({ mcp: { url: "https://mcp.tuwa.example/mcp" }, auth: "oauth" });
  expect(parseManifestV2(manifest({}, { mcp: { url: "https://mcp.tuwa.example/mcp" }, auth: "token", dialect: "openconnector" })).connector?.dialect).toBe("openconnector");
  for (const auth of ["none", "token", "oauth"]) expect(parseManifestV2(manifest({}, { mcp: { url: "https://mcp.tuwa.example/mcp" }, auth })).connector?.auth).toBe(auth as never);
  // http only on this computer.
  expect(parseManifestV2(manifest({ permissions: { network: ["127.0.0.1"] } }, { mcp: { url: "http://127.0.0.1:9/mcp" }, auth: "none" })).connector?.mcp).toEqual({ url: "http://127.0.0.1:9/mcp" });
});

test("a connector's host must be in permissions.network, and only https leaves this computer", () => {
  expect(() => parseManifestV2(manifest({ permissions: {} }))).toThrow(/permissions.network must name connector.mcp.url's host \(mcp.tuwa.example\)/);
  expect(() => parseManifestV2(manifest({ permissions: { network: ["other.example"] } }))).toThrow(/permissions.network must name/);
  expect(() => parseManifestV2(manifest({ permissions: { network: ["evil.example"] } }, { mcp: { url: "http://evil.example/mcp" }, auth: "none" }))).toThrow(/must be https/);
  expect(() => parseManifestV2(manifest({}, { mcp: { url: "https://mcp.tuwa.example/mcp?key=abc" }, auth: "none" }))).toThrow(/no user, key, query/);
  expect(() => parseManifestV2(manifest({}, { mcp: { url: "https://me:pw@mcp.tuwa.example/mcp" }, auth: "none" }))).toThrow(/no user, key, query/);
  expect(() => parseManifestV2(manifest({}, { mcp: { url: "not a url" }, auth: "none" }))).toThrow(/connector.mcp.url/);
  expect(() => parseManifestV2(manifest({ permissions: { network: ["mcp.tuwa.example"], exec: ["sh"] } }))).toThrow(/may not read files or run programs/);
});

test("a local connector (mcp.command) parses; a program from PATH is refused with a clear message (connector-local.test.ts has the rest)", () => {
  expect(parseManifestV2(manifest({ permissions: {} }, { mcp: { command: ["bun", "server.ts"] }, auth: "none" })).connector?.mcp).toEqual({ command: ["bun", "server.ts"] });
  expect(() => parseManifestV2(manifest({}, { mcp: { command: ["node", "server.ts"] }, auth: "none" }))).toThrow(/never one from PATH/);
});

test("unknown keys, a bad auth, a bad dialect and a missing object are refused", () => {
  expect(() => parseManifestV2(manifest({}, { mcp: { url: "https://mcp.tuwa.example/mcp" }, auth: "oauth", tools: ["send"] }))).toThrow(/unknown connector key "tools"/);
  expect(() => parseManifestV2(manifest({}, { mcp: { url: "https://mcp.tuwa.example/mcp", headers: {} }, auth: "oauth" }))).toThrow(/unknown connector.mcp key "headers"/);
  expect(() => parseManifestV2(manifest({}, { mcp: { url: "https://mcp.tuwa.example/mcp" }, auth: "password" }))).toThrow(/connector.auth is none, token or oauth/);
  expect(() => parseManifestV2(manifest({}, { mcp: { url: "https://mcp.tuwa.example/mcp" } }))).toThrow(/connector.auth is none, token or oauth/);
  expect(() => parseManifestV2(manifest({}, { mcp: { url: "https://mcp.tuwa.example/mcp" }, auth: "none", dialect: "zapier" }))).toThrow(/connector.dialect/);
  expect(() => parseManifestV2({ ...manifest(), connector: undefined })).toThrow(/a connector plugin has a connector object/);
  expect(() => parseManifestV2({ ...manifest(), theme: { file: "theme.json" } })).toThrow(/may not carry a theme object/);
  // The kinds still owed a phase are refused, named.
  for (const kind of ["ui", "channel", "memory"]) expect(() => parseManifestV2({ ...manifest(), kind, connector: undefined })).toThrow(/is not read yet/);
});

// ---------- the store ----------

test("install adds one connection through the broker (via plugin, its id on it) and a ledger record; remove takes both and the key", async () => {
  const d = dir();
  const s = server(KEY);
  const c = broker(d);
  const cs = openConnectors({ dataDir: d, connections: c });
  // A key-signed connector needs its key; nothing is added without it.
  expect(await cs.install(localManifest(s, "token"))).toMatchObject({ ok: false, error: "needs_token" });
  expect(c.view()).toEqual([]);

  const r = await cs.install(localManifest(s, "token"), { token: KEY });
  expect(r).toMatchObject({ ok: true, id: "notes", connectionId: expect.stringMatching(/^conn_/) });
  const conns = c.view();
  expect(conns).toHaveLength(1);
  expect(conns[0]).toMatchObject({ id: r.ok ? r.connectionId : "", name: "Notes", url: `${s.url}/mcp`, via: "plugin", plugin: "notes", state: "ok" });
  const rec = readInstalledLedger(d).notes!;
  expect(rec).toMatchObject({ pluginKind: "connector", version: "1.0.0", connectionId: conns[0]!.id, connector: { auth: "token" } });
  // The key lives where every key lives, never in the ledger.
  expect(readFileSync(join(d, "plugins.json"), "utf8")).not.toContain(KEY);
  expect(readFileSync(join(d, "connection-tokens.json"), "utf8")).toContain(KEY);
  expect(cs.rows()).toEqual([{ id: "notes", name: { en: "Notes" }, version: "1.0.0", url: `${s.url}/mcp`, auth: "token", connectionId: conns[0]!.id }]);
  // Installing again changes nothing.
  expect(await cs.install(localManifest(s, "token"), { token: KEY })).toEqual({ ok: true, id: "notes", connectionId: conns[0]!.id });
  expect(c.view()).toHaveLength(1);

  expect(cs.remove("notes")).toEqual({ ok: true, id: "notes" });
  expect(c.view()).toEqual([]);
  expect(readInstalledLedger(d).notes).toBeUndefined();
  expect(existsSync(join(d, "connection-tokens.json")) ? readFileSync(join(d, "connection-tokens.json"), "utf8") : "").not.toContain(KEY);
  expect(cs.remove("notes")).toMatchObject({ ok: false, error: "not_installed" });
});

test("a connection added by hand is never touched: the same server is a plain duplicate, and remove leaves others", async () => {
  const d = dir();
  const a = server();
  const b = server();
  const c = broker(d);
  const store = openConnectors({ dataDir: d, connections: c });
  const hand = await c.add({ url: a.url });
  expect(hand.ok).toBe(true);
  // The same server by plugin: refused as a duplicate, the hand-added one left as it is, no record.
  expect(await store.install(localManifest(a, "none"))).toMatchObject({ ok: false, error: "duplicate" });
  expect(c.view()).toEqual([expect.objectContaining({ url: `${a.url}/mcp`, via: "manual" })]);
  expect(c.view()[0]!.plugin).toBeUndefined();
  expect(readInstalledLedger(d).notes).toBeUndefined();
  // Another server by plugin; removing the plugin removes only its own connection.
  expect(await store.install(localManifest(b, "none", "other"))).toMatchObject({ ok: true, id: "other" });
  expect(c.view().map((v) => v.via).sort()).toEqual(["manual", "plugin"]);
  expect(store.remove("other").ok).toBe(true);
  expect(c.view()).toEqual([expect.objectContaining({ id: hand.ok ? hand.id : "", url: `${a.url}/mcp`, via: "manual" })]);
});

test("an OAuth connector opens the sign-in and records the plugin; the connection that lands carries its id and goes with it", async () => {
  const d = dir();
  const views: ConnectionView[] = [];
  const removed: string[] = [];
  const added: unknown[] = [];
  const fake = {
    async add(input: Parameters<ReturnType<typeof openConnections>["add"]>[0]) {
      added.push(input);
      return { ok: false as const, reason: "signing_in" as const };
    },
    remove(id: string) {
      removed.push(id);
      return true;
    },
    view: () => views,
  };
  const cs = openConnectors({ dataDir: d, connections: fake, now: () => Date.parse("2026-12-09T10:00:00Z") });
  expect(await cs.install(manifest())).toEqual({ ok: true, id: "tuwa", signingIn: true });
  expect(added).toEqual([{ url: "https://mcp.tuwa.example/mcp", name: "Tuwa", via: "plugin", plugin: "tuwa" }]);
  expect(readInstalledLedger(d).tuwa).toMatchObject({ pluginKind: "connector", installedAt: "2026-12-09T10:00:00.000Z" });
  expect(readInstalledLedger(d).tuwa!.connectionId).toBeUndefined();
  // The sign-in finishes: the connection carries the plugin's id. A hand-added one sits beside it.
  views.push({ id: "conn_hand", name: "Tuwa", url: "https://mcp.tuwa.example/mcp", source: "mcp", addedAt: "", via: "manual", state: "ok" });
  views.push({ id: "conn_plug", name: "Tuwa", url: "https://mcp.tuwa.example/mcp", source: "mcp", addedAt: "", via: "plugin", plugin: "tuwa", state: "ok" });
  expect(cs.rows()[0]).toMatchObject({ id: "tuwa", auth: "oauth", connectionId: "conn_plug" });
  expect(cs.remove("tuwa").ok).toBe(true);
  expect(removed).toEqual(["conn_plug"]);
});

test("install refuses what isn't a connector, a range this build doesn't cover, and an id another kind holds", async () => {
  const d = dir();
  const cs = openConnectors({ dataDir: d, connections: { add: async () => ({ ok: false, reason: "unreachable" }), remove: () => false, view: () => [] } });
  expect(await cs.install({ ...manifest(), connector: { mcp: { command: ["x"] }, auth: "none" } })).toMatchObject({ ok: false, id: "tuwa", error: "bad_manifest", detail: expect.stringContaining("never one from PATH") });
  expect(await cs.install({ ...manifest(), permissions: {}, connector: { mcp: { command: ["bun", "s.ts"] }, auth: "none" } })).toMatchObject({ ok: false, id: "tuwa", error: "needs_folder" });
  expect(await cs.install(manifest({ ducter: ">=99.0.0" }))).toMatchObject({ ok: false, error: "needs_newer" });
  expect(await cs.install(manifest())).toMatchObject({ ok: false, error: "unreachable" });
  expect(readInstalledLedger(d).tuwa).toBeUndefined();
});

// ---------- the ws op ----------

test("ws: connector_install adds the connection and the record; connector_remove takes them away", async () => {
  const d = dir();
  const s = server();
  const core = startCore({ dataDir: d, port: 0, batchMs: 5, platform: "darwin", ooSource: noOo });
  stops.push(() => core.stop());
  const ws = new WebSocket(core.url);
  const frames: ServerFrame[] = [];
  ws.onmessage = (m) => void frames.push(JSON.parse(String(m.data)));
  await new Promise<void>((res, rej) => ((ws.onopen = () => res()), (ws.onerror = rej)));
  stops.push(() => ws.close());
  const until = async (pred: (f: ServerFrame) => boolean, ms = 4000) => {
    const end = Date.now() + ms;
    for (;;) {
      const hit = frames.find(pred);
      if (hit) return hit;
      if (Date.now() > end) throw new Error(`timeout; got ${JSON.stringify(frames.map((f) => f.t))}`);
      await new Promise((r) => setTimeout(r, 20));
    }
  };
  ws.send(JSON.stringify({ t: "hello" }));
  await until((f) => f.t === "welcome");

  ws.send(JSON.stringify({ t: "connector_install", manifest: { ...localManifest(s, "none"), kind: "memory", connector: undefined } }));
  expect(await until((f) => f.t === "connector_answer")).toMatchObject({ op: "install", ok: false, error: "bad_manifest" });
  frames.length = 0;

  ws.send(JSON.stringify({ t: "connector_install", manifest: localManifest(s, "none") }));
  const a = (await until((f) => f.t === "connector_answer")) as Extract<ServerFrame, { t: "connector_answer" }>;
  expect(a).toMatchObject({ id: "notes", op: "install", ok: true, connectionId: expect.stringMatching(/^conn_/) });
  expect(core.connections.view()).toEqual([expect.objectContaining({ id: a.connectionId, via: "plugin", plugin: "notes" })]);
  expect(core.connectors.rows().map((r) => r.id)).toEqual(["notes"]);
  frames.length = 0;

  ws.send(JSON.stringify({ t: "connector_plugins" }));
  expect(await until((f) => f.t === "connector_plugins")).toMatchObject({ rows: [{ id: "notes", connectionId: a.connectionId }] });

  ws.send(JSON.stringify({ t: "connector_remove", id: "notes" }));
  expect(await until((f) => f.t === "connector_answer")).toEqual({ t: "connector_answer", id: "notes", op: "remove", ok: true });
  expect(core.connections.view()).toEqual([]);
  expect(readInstalledLedger(d).notes).toBeUndefined();
});

// ---------- D955: a connector whose server signs in only in the browser ----------

test("ws: an OAuth connector whose server signs in only in the browser comes back to the address the client dialed; it lands with the plugin's id", async () => {
  const d = dir();
  const f = fakeBrowserMcp();
  stops.push(() => f.stop());
  const core = startCore({ dataDir: d, port: 0, batchMs: 5, platform: "darwin", ooSource: noOo });
  stops.push(() => core.stop());
  const base = `http://127.0.0.1:${core.port}`;
  // A native client says the address it dialed as its Origin (the Mac app, `ducter plugin add`).
  const ws = new WebSocket(core.url, { headers: { origin: base } } as never);
  const frames: ServerFrame[] = [];
  ws.onmessage = (m) => void frames.push(JSON.parse(String(m.data)));
  await new Promise<void>((res, rej) => ((ws.onopen = () => res()), (ws.onerror = rej)));
  stops.push(() => ws.close());
  const until = async (pred: () => boolean, ms = 6000) => {
    const end = Date.now() + ms;
    while (!pred()) {
      if (Date.now() > end) throw new Error(`timeout; got ${JSON.stringify(frames.map((x) => x.t))}`);
      await new Promise((r) => setTimeout(r, 20));
    }
  };
  ws.send(JSON.stringify({ t: "hello" }));
  await until(() => frames.some((x) => x.t === "welcome"));

  const m = manifest({ id: "notes", name: { en: "Notes" }, permissions: { network: ["127.0.0.1"] } }, { mcp: { url: f.url }, auth: "oauth" });
  ws.send(JSON.stringify({ t: "connector_install", manifest: m }));
  await until(() => frames.some((x) => x.t === "connector_answer"));
  expect(frames.find((x) => x.t === "connector_answer")).toMatchObject({ id: "notes", op: "install", ok: true, signingIn: true });
  const v = core.connections.signInView()!;
  expect(v).toMatchObject({ kind: "browser", state: "waiting" });
  expect(new URL(v.verifyUrl!).searchParams.get("redirect_uri")).toBe(`${base}/oauth/callback`);

  // The person signs in on the server's page and comes back to the home.
  expect((await fetch(f.approve(v.verifyUrl!))).status).toBe(200);
  await until(() => core.connections.view().length === 1);
  expect(core.connections.view()).toEqual([expect.objectContaining({ via: "plugin", plugin: "notes", state: "ok" })]);
  expect(core.connectors.rows()).toEqual([expect.objectContaining({ id: "notes", connectionId: core.connections.view()[0]!.id })]);
});

test("removed while its sign-in is still open: the sign-in ends too, so nothing lands later", async () => {
  const d = dir();
  const f = fakeBrowserMcp();
  stops.push(() => f.stop());
  const core = startCore({ dataDir: d, port: 0, batchMs: 5, platform: "darwin", ooSource: noOo });
  stops.push(() => core.stop());
  const base = `http://127.0.0.1:${core.port}`;
  const m = manifest({ id: "notes", name: { en: "Notes" }, permissions: { network: ["127.0.0.1"] } }, { mcp: { url: f.url }, auth: "oauth" });
  expect(await core.connectors.install(m, { callbackBase: base })).toEqual({ ok: true, id: "notes", signingIn: true });
  const v = core.connections.signInView()!;
  expect(core.connectors.remove("notes").ok).toBe(true);
  expect(core.connections.signInView()).toBeUndefined();
  // A late return from the page finds no sign-in waiting: nothing is added.
  await fetch(f.approve(v.verifyUrl!));
  await new Promise((r) => setTimeout(r, 200));
  expect(core.connections.view()).toEqual([]);
  expect(readInstalledLedger(d).notes).toBeUndefined();
});

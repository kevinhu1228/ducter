// D-PENDING-XCHAT (D941 phase 2b): a local connector server that stays. Started once and shared by
// every call (a caller's close leaves it running), restarted after a crash with a backoff, its own
// state folder kept across restarts and removed with the plugin, stopped when the plugin is removed or
// its connection is, and its "something new" notice turning into a look by the armed event waits on
// that connection (the read itself through the broker's event path). The server is a tiny JSON-RPC
// script with no dependencies; the plumbing runs through an injected plan, as connector-local.test.ts.
import { afterEach, expect, test } from "bun:test";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { PLUGIN_FORMAT_V2 } from "@ducter/protocol/src/plugins.ts";
import { FakeClock } from "../src/clock.ts";
import { ooSource, openConnections } from "../src/connections.ts";
import { sandboxAvailable, type PluginRun, type SandboxPlan } from "../src/imports/sandbox.ts";
import { openLog } from "../src/log.ts";
import { lookOnEvents, openConnectors } from "../src/plugins/connector.ts";
import { parseManifestV2 } from "../src/plugins/manifest.ts";
import { createWaiters } from "../src/waiters.ts";
import { tempDir } from "./helpers.ts";

const KEY = "fake-kept-key-not-a-real-one";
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

/**
 * A stdio MCP server that stays: counts its starts in its HOME (the state folder), answers `ping`,
 * `die` (exits after answering), `emit` (a new item and the events notice) and `events_read` (the
 * items after a checkpoint; none for a null one, which only sets where to start).
 */
const SERVER = `
const fs = require("node:fs");
const path = require("node:path");
const countFile = path.join(process.env.HOME, "starts.txt");
const starts = (fs.existsSync(countFile) ? Number(fs.readFileSync(countFile, "utf8")) : 0) + 1;
fs.writeFileSync(countFile, String(starts));
const key = process.env.DUCTER_KEY ?? "";
const items = [];
const send = (m) => process.stdout.write(JSON.stringify(m) + "\\n");
const answer = (id, v) => send({ jsonrpc: "2.0", id, result: { content: [{ type: "text", text: JSON.stringify(v) }] } });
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
    if (m.method === "initialize") send({ jsonrpc: "2.0", id: m.id, result: { protocolVersion: m.params.protocolVersion, capabilities: { tools: {} }, serverInfo: { name: "kept-fake", version: "1" } } });
    else if (m.method === "tools/list") send({ jsonrpc: "2.0", id: m.id, result: { tools: [
      { name: "ping", inputSchema: { type: "object" }, annotations: { readOnlyHint: true } },
      { name: "die", inputSchema: { type: "object" }, annotations: { readOnlyHint: true } },
      { name: "emit", inputSchema: { type: "object" }, annotations: { readOnlyHint: true } },
      { name: "events_read", inputSchema: { type: "object" }, annotations: { readOnlyHint: true } },
      { name: "reply_send", inputSchema: { type: "object", properties: { text: { type: "string" } } } },
    ] } });
    else if (m.method === "tools/call") {
      const name = m.params.name;
      const a = m.params.arguments ?? {};
      if (name === "ping") answer(m.id, { pid: process.pid, home: process.env.HOME, starts, keyed: key === ${JSON.stringify(KEY)} });
      else if (name === "die") { answer(m.id, { bye: true }); setTimeout(() => process.exit(1), 5); }
      else if (name === "emit") {
        items.push({ seq: items.length + 1, id: "m" + (items.length + 1), text: "Lina: the deck looks good" });
        answer(m.id, { ok: true });
        send({ jsonrpc: "2.0", method: "notifications/ducter/events", params: { trigger: "chat.received" } });
      }
      else if (name === "events_read") {
        const cp = a.checkpoint;
        const at = items.length;
        const fresh = typeof cp === "number" ? items.filter((x) => x.seq > cp) : [];
        answer(m.id, { items: fresh.map((x) => ({ id: x.id, text: x.text })), checkpoint: at });
      }
      else answer(m.id, { tool: name });
    }
    else send({ jsonrpc: "2.0", id: m.id, error: { code: -32601, message: "no" } });
  }
});
`;

const manifest = (mcp: Record<string, unknown> = { command: ["bun", "server.js"], stays: true }) => ({
  format: PLUGIN_FORMAT_V2,
  id: "chat",
  kind: "connector",
  version: "1.0.0",
  name: { en: "Chat" },
  author: { name: "A" },
  ducter: "*",
  connector: { mcp, auth: "token" },
  permissions: {},
});

function folder(root: string): string {
  const d = join(root, "src", "chat");
  mkdirSync(d, { recursive: true });
  writeFileSync(join(d, "ducter-plugin.json"), JSON.stringify(manifest()));
  writeFileSync(join(d, "server.js"), SERVER);
  return d;
}

const plans: PluginRun[] = [];
const bare = (run: PluginRun): SandboxPlan => (plans.push(run), { platform: "darwin", command: run.argv[0]!, args: run.argv.slice(1) });

function stack(d: string) {
  const log = openLog({ path: join(d, "ducter.db"), persona: "default" });
  stops.push(() => log.close());
  let cs: ReturnType<typeof openConnectors> | undefined;
  const c = openConnections({ dataDir: d, log, oo: noOo, linker: (url, token) => cs!.link(url, token) ?? Promise.reject(new Error("http")) });
  cs = openConnectors({ dataDir: d, connections: c, plan: bare, backoffMs: 20 });
  stops.push(() => cs!.stop());
  return { c, cs, log };
}

const until = async (pred: () => boolean | Promise<boolean>, what: string, ms = 5000) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await pred()) return;
    await Bun.sleep(10);
  }
  throw new Error(`timed out waiting for ${what}`);
};
const alive = (pid: number) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};
type Ping = { pid: number; home: string; starts: number; keyed: boolean };
const ping = async (c: ReturnType<typeof stack>["c"], id: string): Promise<Ping> => {
  const r = await c.read({ role: "partner" }, id, "ping", {});
  if (!r.ok) throw new Error(`ping: ${JSON.stringify(r)}`);
  return (r as { result: Ping }).result;
};

test("the parser: stays only on a server the plugin ships, and only true or false", () => {
  expect(parseManifestV2(manifest()).connector?.mcp).toEqual({ command: ["bun", "server.js"], stays: true });
  expect(parseManifestV2(manifest({ command: ["bun", "server.js"], stays: false })).connector?.mcp).toEqual({ command: ["bun", "server.js"] });
  expect(() => parseManifestV2(manifest({ command: ["bun", "server.js"], stays: "yes" }))).toThrow(/true or false/);
  const online = { ...manifest({ url: "https://mcp.example.com/mcp", stays: true }), permissions: { network: ["mcp.example.com"] } };
  expect(() => parseManifestV2(online)).toThrow(/server the plugin ships/);
});

test("started once and shared: every call reaches the same process, in its own state folder, with the key in env only", async () => {
  const d = dir();
  const { c, cs } = stack(d);
  const before = plans.length;
  const r = await cs.install(undefined, { dir: folder(d), token: KEY });
  expect(r).toMatchObject({ ok: true, id: "chat" });
  const id = (r as { connectionId: string }).connectionId;
  const a = await ping(c, id);
  const b = await ping(c, id);
  const e = await ping(c, id);
  expect(plans.length - before).toBe(1); // the add's own check started it; three calls started nothing
  expect(new Set([a.pid, b.pid, e.pid]).size).toBe(1);
  expect(a).toMatchObject({ starts: 1, keyed: true, home: join(d, "plugin-state", "chat") });
  expect(plans.at(-1)).toMatchObject({ tempDir: join(d, "plugin-state", "chat"), env: { DUCTER_KEY: KEY } });
  expect(plans.at(-1)!.argv.join(" ")).not.toContain(KEY);
  expect(cs.kept()).toEqual([{ id: "chat", state: "up", restarts: 0, pid: a.pid }]);
});

test("a crash: started again after a backoff, its state folder kept; removing stops it and takes the folder", async () => {
  const d = dir();
  const { c, cs } = stack(d);
  const r = await cs.install(undefined, { dir: folder(d), token: KEY });
  const id = (r as { connectionId: string }).connectionId;
  const first = await ping(c, id);
  expect((await c.read({ role: "partner" }, id, "die", {})).ok).toBe(true);
  await until(() => !alive(first.pid), "the server to exit");
  await until(() => cs.kept()[0]?.state === "up" && cs.kept()[0]?.restarts === 1, "the restart");
  const second = await ping(c, id);
  expect(second.pid).not.toBe(first.pid);
  expect(second.starts).toBe(2); // the same state folder: what it wrote survived its crash
  expect(readFileSync(join(d, "plugin-state", "chat", "starts.txt"), "utf8")).toBe("2");

  expect(cs.remove("chat").ok).toBe(true);
  await until(() => !alive(second.pid), "the server to stop on remove");
  expect(existsSync(join(d, "plugin-state", "chat"))).toBe(false);
  expect(existsSync(join(d, "plugins", "chat"))).toBe(false);
  await Bun.sleep(80); // longer than the backoff: nothing starts it again
  expect(cs.kept()).toEqual([]);
});

test("its connection removed in Accounts: the server stops; the home stopping stops it too", async () => {
  const d = dir();
  const { c, cs } = stack(d);
  const r = await cs.install(undefined, { dir: folder(d), token: KEY });
  const id = (r as { connectionId: string }).connectionId;
  const p1 = await ping(c, id);
  expect(c.remove(id)).toBe(true);
  await until(() => !alive(p1.pid), "the server to stop with its connection");

  const again = await cs.install(undefined, { dir: folder(d), token: KEY });
  const p2 = await ping(c, (again as { connectionId: string }).connectionId);
  expect(alive(p2.pid)).toBe(true);
  await cs.stop();
  await until(() => !alive(p2.pid), "the server to stop with the home");
});

test("after a restart of the home: startKept starts each installed server that stays through the broker", async () => {
  const d = dir();
  const s1 = stack(d);
  const r = await s1.cs.install(undefined, { dir: folder(d), token: KEY });
  const id = (r as { connectionId: string }).connectionId;
  const p1 = await ping(s1.c, id);
  await s1.cs.stop();
  await until(() => !alive(p1.pid), "the first home's server to stop");

  const log = openLog({ path: join(d, "ducter2.db"), persona: "default" });
  stops.push(() => log.close());
  let cs: ReturnType<typeof openConnectors> | undefined;
  const c = openConnections({ dataDir: d, log, oo: noOo, linker: (url, token) => cs!.link(url, token) ?? Promise.reject(new Error("http")) });
  cs = openConnectors({ dataDir: d, connections: c, plan: bare, backoffMs: 20 });
  stops.push(() => cs!.stop());
  expect(cs.kept()).toEqual([]);
  cs.startKept((cid) => c.warm(cid));
  await until(() => cs!.kept()[0]?.state === "up", "the server to start with the home");
  expect((await ping(c, id)).starts).toBe(2);
});

test("something new: the server's notice makes the armed event wait on it look now, and the read goes through the broker", async () => {
  const d = dir();
  const { c, cs, log } = stack(d);
  const r = await cs.install(undefined, { dir: folder(d), token: KEY });
  const id = (r as { connectionId: string }).connectionId;
  expect(c.watchable("Chat")).toEqual({ ok: true });

  const clock = new FakeClock(Date.parse("2026-12-11T09:00:00Z"));
  const waiters = createWaiters({ log, clock, readEvent: (spec, cp) => c.readTrigger(spec.connection, spec.service, spec.trigger, spec.config, cp), minEveryMs: 1000 });
  stops.push(() => waiters.stop());
  const heard: string[] = [];
  cs.onEvent((e) => void heard.push(`${e.plugin} ${e.trigger} ${e.connectionId === id}`));
  lookOnEvents(cs, c, waiters);
  const w = waiters.arm({ reason: "Lina 回 X 私信了", event: { connection: "Chat", service: "chat", trigger: "chat.received" }, everyMs: 5 * 60_000 });
  // Its first look only sets where to start (nothing old counts).
  expect(await waiters.look(w.waiterId)).toBe(true);
  expect(waiters.views().find((v) => v.waiterId === w.waiterId)?.state).toBe("armed");

  expect((await c.read({ role: "partner" }, id, "emit", {})).ok).toBe(true);
  await until(() => heard.length > 0, "the notice");
  expect(heard).toEqual(["chat chat.received true"]);
  // No clock moved: the notice alone made it look, and the new message met it.
  await until(() => waiters.views().find((v) => v.waiterId === w.waiterId) === undefined, "the wait to be met");
  const ended = log.read().filter((e) => e.kind === "waiter" && (e.body as { waiterId?: string }).waiterId === w.waiterId).at(-1);
  expect(JSON.stringify(ended?.body)).toContain("Lina: the deck looks good");
});

test("a server that doesn't stay is still started per call (phase 2a unchanged)", async () => {
  const d = dir();
  const src = join(d, "src", "chat");
  mkdirSync(src, { recursive: true });
  writeFileSync(join(src, "ducter-plugin.json"), JSON.stringify(manifest({ command: ["bun", "server.js"] })));
  writeFileSync(join(src, "server.js"), SERVER);
  const { c, cs } = stack(d);
  const r = await cs.install(undefined, { dir: src, token: KEY });
  const id = (r as { connectionId: string }).connectionId;
  const a = await ping(c, id);
  const b = await ping(c, id);
  expect(a.pid).not.toBe(b.pid);
  expect(a.home).toContain("plugin-tmp-");
  expect(cs.kept()).toEqual([]);
});

const LIVE = sandboxAvailable().ok && (process.platform !== "darwin" || Bun.spawnSync(["/usr/bin/sandbox-exec", "-p", "(version 1)(allow default)", "/bin/echo", "ok"]).exitCode === 0);
if (!LIVE) console.warn("kept connector live sandbox run skipped: this host can't apply a sandbox profile");

test.skipIf(!LIVE)("live: a server that stays runs inside this platform's sandbox, writes its state folder, and survives a crash", async () => {
  const d = dir();
  const log = openLog({ path: join(d, "ducter.db"), persona: "default" });
  stops.push(() => log.close());
  let cs: ReturnType<typeof openConnectors> | undefined;
  const c = openConnections({ dataDir: d, log, oo: noOo, linker: (url, token) => cs!.link(url, token) ?? Promise.reject(new Error("http")) });
  cs = openConnectors({ dataDir: d, connections: c, backoffMs: 20 });
  stops.push(() => cs!.stop());
  const r = await cs.install(undefined, { dir: folder(d), token: KEY });
  expect(r).toMatchObject({ ok: true });
  const id = (r as { connectionId: string }).connectionId;
  const first = await ping(c, id);
  expect(first).toMatchObject({ starts: 1, keyed: true });
  await c.read({ role: "partner" }, id, "die", {});
  await until(() => cs!.kept()[0]?.state === "up" && cs!.kept()[0]?.restarts === 1, "the restart");
  expect((await ping(c, id)).starts).toBe(2);
});

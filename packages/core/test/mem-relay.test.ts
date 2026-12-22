// D393: the Mem relay on the home (core/src/mem-relay.ts): the home's credential read the way nmem
// reads it, never written; a task key that opens only the relay and dies with the task; the
// plugin's copy as a zip any unzip reads. The flow through a task is in runner/test/mem-carried.
import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startCore } from "../src/core.ts";
import { seedOld } from "./fixtures/keeps-old.ts";
import { createMemRelay, dataPath, homeClaudeMemPlugin, MEM_LOCAL_DEFAULT, RATE, readMemCredential, recordsCall, recordsFolderOf, storeZip, TASK_KEY_MS, whoamiCall } from "../src/mem-relay.ts";

let dir: string;
let stops: (() => Promise<void> | void)[] = [];
beforeEach(() => (dir = mkdtempSync(join(tmpdir(), "ducter-mem-relay-"))));
afterEach(async () => {
  for (const s of stops.reverse()) await s();
  stops = [];
  rmSync(dir, { recursive: true, force: true });
});

test("through the home's server: a request from off this machine with only a task key reaches Mem with the home's key; nothing else opens", async () => {
  const seen: { url: string; auth: string | null }[] = [];
  const core = startCore({
    dataDir: join(dir, "home"),
    port: 0,
    batchMs: 5,
    platform: "linux",
    deviceProbes: { cua: async () => undefined, native: async () => undefined, harnesses: async () => [], kind: async () => "server" },
    memPlugins: { inspectLocal: async () => undefined, everyMs: 0, connected: () => true },
    memRelay: {
      credential: () => ({ url: "https://mem.example.test/remote-api", key: "home-key-for-tests" }),
      fetch: (async (u: string, init?: RequestInit) => (seen.push({ url: String(u), auth: new Headers(init?.headers).get("authorization") }), Response.json({ memories: [] }))) as typeof fetch,
    },
  });
  stops.push(() => core.stop());
  core.setPartner({ onTrigger: () => {} });
  core.log.append({ stream: "task:tsk1", origin: "partner", kind: "task_open", body: { taskId: "tsk1", title: "x", project: "", place: { kind: "none", device: "haswell" }, harness: "claude-code", brief: "x" } });
  const env = core.memCarry!.envFor("tsk1", `http://127.0.0.1:${core.port}`)!;
  expect(env.NMEM_API_URL).toBe(`http://127.0.0.1:${core.port}/mem`);
  const REMOTE = { "x-forwarded-for": "198.51.100.7" }; // not this machine: the device gate would refuse it
  const ok = await fetch(`${env.NMEM_API_URL}/memories/search?q=x`, { headers: { ...REMOTE, authorization: `Bearer ${env.NMEM_API_KEY}` } });
  expect(ok.status).toBe(200);
  expect(seen).toEqual([{ url: "https://mem.example.test/remote-api/memories/search?q=x", auth: "Bearer home-key-for-tests" }]);
  // The task key opens nothing else on the home.
  for (const path of ["/mcp", "/devices/online", "/ws"]) expect((await fetch(`http://127.0.0.1:${core.port}${path}`, { method: "POST", headers: { ...REMOTE, authorization: `Bearer ${env.NMEM_API_KEY}` } })).status).toBe(401);
  // One line on the task's stream says it reached Mem through the home; never what it asked.
  const lines = core.log.read({ stream: "task:tsk1", kinds: ["task_event"] }).map((e) => (e.body as { text?: string; raw?: unknown }));
  expect(lines).toEqual([{ taskId: "tsk1", role: "system", from: "runner", text: "Nowledge Mem reached through the home", raw: { memory: "relay" } } as any]);
  expect(JSON.stringify(lines)).not.toContain("q=x");
});

test("the home's credential: env over Mem's credential home; Mem's local default with none; the file untouched", () => {
  const cfg = join(dir, "nm");
  mkdirSync(cfg);
  writeFileSync(join(cfg, "config.json"), JSON.stringify({ apiUrl: "https://mem.example.test/remote-api/", apiKey: "file-key-for-tests" }));
  const before = readFileSync(join(cfg, "config.json"), "utf8");
  expect(readMemCredential({ NMEM_CLI_CONFIG_DIR: cfg }, dir)).toEqual({ url: "https://mem.example.test/remote-api", key: "file-key-for-tests" });
  expect(readMemCredential({ NMEM_CLI_CONFIG_DIR: cfg, NMEM_API_URL: "https://other.example.test", NMEM_API_KEY: "env-key-for-tests" }, dir)).toEqual({ url: "https://other.example.test", key: "env-key-for-tests" });
  expect(readMemCredential({}, join(dir, "nobody"))).toEqual({ url: MEM_LOCAL_DEFAULT });
  expect(readFileSync(join(cfg, "config.json"), "utf8")).toBe(before);
});

test("a task key: valid while the task lives and memory is on, never past its age, never forged", async () => {
  let t = 1_000;
  let live = true;
  let on = true;
  const r = createMemRelay({ secret: "s", credential: () => ({ url: "https://mem.example.test" }), on: () => on, taskLive: () => live, now: () => t });
  const k = r.keyFor("tsk1");
  expect(r.verify(k)).toBe("tsk1");
  expect(createMemRelay({ secret: "other", credential: () => undefined, on: () => true, taskLive: () => true }).verify(k)).toBeUndefined();
  on = false;
  expect(r.verify(k)).toBeUndefined();
  on = true;
  live = false;
  expect(r.verify(k)).toBeUndefined();
  live = true;
  t += TASK_KEY_MS + 1;
  expect(r.verify(k)).toBeUndefined();
  // No credential on the home: nothing to carry.
  expect(createMemRelay({ secret: "s", credential: () => undefined, on: () => true, taskLive: () => true }).envFor("tsk1", "http://127.0.0.1:7777")).toBeUndefined();
});

test("forwarding: the task key off, the home's on; no cookies back; a local Mem with no key gets none", async () => {
  const seen: Headers[] = [];
  const r = createMemRelay({
    secret: "s",
    credential: () => ({ url: "http://127.0.0.1:14242" }),
    on: () => true,
    taskLive: () => true,
    fetch: (async (_u: string, init?: RequestInit) => (seen.push(new Headers(init?.headers)), new Response("{}", { headers: { "set-cookie": "a=b", "content-type": "application/json" } }))) as typeof fetch,
  });
  const res = await r.handle(new Request("http://127.0.0.1:7777/mem/memories/search", { headers: { "x-nmem-api-key": r.keyFor("t"), "x-ducter-device": "dvc.x" } }));
  expect(res!.status).toBe(200);
  expect(res!.headers.get("set-cookie")).toBeNull();
  expect(seen[0]!.get("authorization")).toBeNull();
  expect(seen[0]!.get("x-nmem-api-key")).toBeNull();
  expect(seen[0]!.get("x-ducter-device")).toBeNull();
  expect(await r.handle(new Request("http://127.0.0.1:7777/other"))).toBeUndefined();
});

test("the plugin's copy is a zip unzip reads; the home's Claude Code cache gives its newest version", async () => {
  const zip = storeZip([{ name: ".claude-plugin/plugin.json", data: new TextEncoder().encode('{"name":"nowledge-mem"}') }, { name: "hooks/hooks.json", data: new TextEncoder().encode("{}") }]);
  const f = join(dir, "k.zip");
  writeFileSync(f, zip);
  const p = Bun.spawnSync(["unzip", "-t", f]);
  expect(p.exitCode).toBe(0);
  expect(p.stdout.toString()).toContain("No errors detected");
  const root = join(dir, ".claude", "plugins", "cache", "nowledge-community", "nowledge-mem");
  for (const v of ["0.7.9", "0.7.37", "0.7.4"]) {
    mkdirSync(join(root, v, ".claude-plugin"), { recursive: true });
    writeFileSync(join(root, v, ".claude-plugin", "plugin.json"), "{}");
  }
  expect(homeClaudeMemPlugin(dir)).toBe(join(root, "0.7.37"));
  expect(homeClaudeMemPlugin(join(dir, "none"))).toBeUndefined();
});

// D393 security pass: what a task key reaches, how fast, how keys compare.
test("only Mem's data paths, as nmem and the plugin call them; Mem's own administration and its job triggers never", () => {
  for (const p of ["/health/details", "/capabilities", "/agent/feed/events", "/threads", "/threads/claude-code-x", "/memories/search", "/context/bundle", "/api/memories/search", "/agent/working-memory/history", "/spaces", "/mailbox/x"]) expect(dataPath(p)).toBe(true);
  for (const p of ["/", "/settings", "/remote-access/status", "/license", "/models", "/agent-keys/x", "/agent-team/cloud/setup", "/key", "/export", "/import", "/plugins", "/agent/trigger/kg-extraction", "/agent/tools/call", "/api/settings", "/config.toml"]) expect(dataPath(p)).toBe(false);
});

// D918 (research/300): every `nmem artifacts` call goes to /sources; a task reads the library, never writes it.
test("Mem's library: a task finds and reads it through the relay, and never writes or deletes there", async () => {
  for (const p of ["/sources", "/sources/src_0a1b", "/sources/src_0a1b/content", "/api/sources/src_0a1b"]) expect(dataPath(p, "GET")).toBe(true);
  for (const p of ["/sources/search", "/sources/discover", "/sources/download/plan", "/sources/download", "/api/sources/search"]) expect(dataPath(p, "POST")).toBe(true);
  for (const [m, p] of [["POST", "/sources/ingest/file"], ["POST", "/sources/src_0a1b"], ["PUT", "/sources/src_0a1b"], ["PATCH", "/sources/src_0a1b"], ["POST", "/api/sources/ingest/file"]] as const) expect(dataPath(p, m)).toBe(false);
  const seen: string[] = [];
  const r = createMemRelay({ secret: "s", credential: () => ({ url: "https://mem.example.test" }), on: () => true, taskLive: () => true, fetch: (async (u: string | URL | Request) => (seen.push(String(u)), Response.json({ sources: [] }))) as typeof fetch });
  const k = r.keyFor("t1");
  const call = (method: string, path: string) => r.handle(new Request(`http://127.0.0.1/mem${path}`, { method, headers: { authorization: `Bearer ${k}` }, ...(method === "GET" ? {} : { body: "{}" }) })).then((x) => x!.status);
  expect(await call("GET", "/sources?limit=5")).toBe(200);
  expect(await call("POST", "/sources/search")).toBe(200);
  expect(await call("POST", "/sources/ingest/file")).toBe(403);
  expect(await call("DELETE", "/sources/src_0a1b")).toBe(403);
  expect(seen).toHaveLength(2);
});

// D927 (amends D393): `nmem team whoami` (GET /members/me) is the one team read a task makes.
test("a task may ask who the home's key acts as (nmem team whoami), and nothing else of Mem's team; never a write", async () => {
  const seen: { url: string; method: string; auth: string | null }[] = [];
  const r = createMemRelay({
    secret: "s",
    credential: () => ({ url: "https://mem.example.test/remote-api", key: "home-key-for-tests" }),
    on: () => true,
    taskLive: () => true,
    fetch: (async (u: string, init?: RequestInit) => (seen.push({ url: String(u), method: init?.method ?? "GET", auth: new Headers(init?.headers).get("authorization") }), Response.json({ name: "wey", role: "member" }))) as typeof fetch,
  });
  const key = r.keyFor("tsk1");
  const call = (path: string, method = "GET") => r.handle(new Request(`http://127.0.0.1:7777/mem${path}`, { method, headers: { authorization: `Bearer ${key}` }, ...(method === "GET" || method === "HEAD" ? {} : { body: "{}" }) })).then((x) => x!.status);
  expect(whoamiCall("GET", "/members/me")).toBe(true);
  expect(await call("/members/me")).toBe(200);
  expect(await call("/api/members/me")).toBe(200);
  expect(seen.map((s) => [s.method, s.url, s.auth])).toEqual([
    ["GET", "https://mem.example.test/remote-api/members/me", "Bearer home-key-for-tests"],
    ["GET", "https://mem.example.test/remote-api/api/members/me", "Bearer home-key-for-tests"],
  ]);
  // Any other team path is still refused, and so is every write to whoami itself.
  for (const p of ["/members", "/members/someone", "/members/me/keys", "/team", "/team/whoami", "/team/members", "/api/members", "/agent-team/cloud/setup", "/members/me/../keys"]) expect(await call(p)).toBe(403);
  for (const m of ["POST", "PUT", "PATCH", "DELETE"]) expect(await call("/members/me", m)).toBe(403);
  expect(seen).toHaveLength(2);
});

// D932 (narrows D923, D918): a task opened for an Auto reads and writes its own
// records folder, the Mem folder its file names, and nothing else of the library. The paths are
// nmem 0.10.131's own, seen against a local fake: `artifacts folders ls` is GET /library/folders,
// `artifacts add --folder` is POST /sources/ingest/file (multipart, `folder_id`), `artifacts update
// --base` is POST /sources/<id>/revisions (multipart, `base_revision`).
const RECORDS = "e4565ef2-36f9-4548-9be3-407ee1b02699";
const OTHER = "0b7c41d2-58a0-4c55-9f3e-2a6d1e0c9b11";
function recordsRelay(folderOf: (taskId: string) => string | undefined, listOnly?: (taskId: string) => boolean) {
  const seen: { method: string; url: string; body?: string; auth: string | null }[] = [];
  const docs: Record<string, string> = { "doc-own": RECORDS, "doc-other": OTHER };
  const r = createMemRelay({
    secret: "s",
    credential: () => ({ url: "https://mem.example.test", key: "home-key-for-tests" }),
    on: () => true,
    taskLive: () => true,
    recordsFolder: folderOf,
    ...(listOnly ? { recordsListOnly: listOnly } : {}),
    fetch: (async (u: string, init?: RequestInit) => {
      const url = new URL(String(u));
      const method = init?.method ?? "GET";
      const body = init?.body ? new TextDecoder().decode(init.body as ArrayBuffer) : undefined;
      seen.push({ method, url: url.pathname + url.search, ...(body ? { body } : {}), auth: new Headers(init?.headers).get("authorization") });
      if (url.pathname === "/library/folders" || url.pathname === "/api/library/folders")
        return Response.json({ folders: [{ folder_id: RECORDS, name: "release", space_id: "sp1", parent_folder_id: null }, { folder_id: OTHER, name: "salaries", space_id: "sp1", parent_folder_id: null }], folder_view: "tree", max_items: 1000 });
      const show = /^\/sources\/(doc-[^/]+)$/.exec(url.pathname);
      if (show && method === "GET") return docs[show[1]!] ? Response.json({ id: show[1], document_id: show[1], folder_id: docs[show[1]!], space_id: "sp1" }) : Response.json({ error: "not found" }, { status: 404 });
      return Response.json({ ok: true });
    }) as typeof fetch,
  });
  const call = (taskId: string, method: string, path: string, body?: BodyInit) =>
    r.handle(new Request(`http://127.0.0.1:7777/mem${path}`, { method, headers: { authorization: `Bearer ${r.keyFor(taskId)}` }, ...(body !== undefined ? { body } : {}) })).then(async (x) => ({ status: x!.status, json: x!.status === 200 && method !== "HEAD" ? await x!.json() : undefined }));
  return { seen, call };
}
const fileForm = (fields: Record<string, string | string[]>) => {
  const f = new FormData();
  f.append("file", new Blob(["version,state\n0.10.132,planned\n"], { type: "text/csv" }), "releases.csv");
  for (const [k, v] of Object.entries(fields)) for (const x of [v].flat()) f.append(k, x);
  return f;
};

test("an Auto's task lists, reads, adds to and updates its own records folder through the relay", async () => {
  const { seen, call } = recordsRelay((t) => (t === "auto1" ? RECORDS : undefined));
  // folders ls: Mem's whole list goes in, only the records folder comes back out.
  const ls = await call("auto1", "GET", "/library/folders?limit=1000&space_id=sp1");
  expect(ls.status).toBe(200);
  expect((ls.json as { folders: { folder_id: string }[] }).folders.map((f) => f.folder_id)).toEqual([RECORDS]);
  expect((ls.json as { folder_view: string }).folder_view).toBe("tree");
  expect((await call("auto1", "GET", "/api/library/folders?limit=1000")).status).toBe(200);
  // Reading what is in it (D918's reads, unchanged).
  expect((await call("auto1", "GET", `/sources/discover?limit=50&space_id=sp1&folder=${RECORDS}`)).status).toBe(200);
  expect((await call("auto1", "POST", "/sources/download/plan", JSON.stringify({ source_ids: ["s1"], space_id: "sp1" }))).status).toBe(200);
  // `artifacts download`'s second call fetches the file (hel 2026-12-09: refused, so the release couldn't read its CSV).
  expect((await call("auto1", "POST", "/sources/download", JSON.stringify({ source_ids: ["s1"], space_id: "sp1" }))).status).toBe(200);
  // add --folder <its folder>: the file goes on as it came, with the home's key.
  seen.length = 0;
  expect((await call("auto1", "POST", "/sources/ingest/file", fileForm({ space_id: "sp1", folder_id: RECORDS }))).status).toBe(200);
  expect(seen.map((s) => [s.method, s.url, s.auth])).toEqual([["POST", "/sources/ingest/file", "Bearer home-key-for-tests"]]);
  expect(seen[0]!.body).toContain("0.10.132,planned");
  expect(seen[0]!.body).toContain(RECORDS);
  // update --base: Mem says the document is in its folder, then the new version goes on.
  seen.length = 0;
  expect((await call("auto1", "POST", "/sources/doc-own/revisions?space_id=sp1", fileForm({ base_revision: "2" }))).status).toBe(200);
  expect(seen.map((s) => [s.method, s.url])).toEqual([
    ["GET", "/sources/doc-own?space_id=sp1"],
    ["POST", "/sources/doc-own/revisions?space_id=sp1"],
  ]);
});

// D935: hel 2026-12-08, mem-release's Ready check got 403 on `folders ls` though its
// rounds may list the folder (D932): the check's task wasn't the Auto's. It lists it now, and writes nothing.
test("an Auto's Ready check lists its records folder as a round would, and adds or updates nothing", async () => {
  const { seen, call } = recordsRelay((t) => (t === "check1" ? RECORDS : undefined), (t) => t === "check1");
  const ls = await call("check1", "GET", "/library/folders?limit=1000&space_id=sp1");
  expect(ls.status).toBe(200);
  expect((ls.json as { folders: { folder_id: string }[] }).folders.map((f) => f.folder_id)).toEqual([RECORDS]);
  seen.length = 0;
  expect((await call("check1", "POST", "/sources/ingest/file", fileForm({ space_id: "sp1", folder_id: RECORDS }))).status).toBe(403);
  expect((await call("check1", "POST", "/sources/doc-own/revisions", fileForm({ base_revision: "2" }))).status).toBe(403);
  expect(seen).toEqual([]);
});

test("another folder, the library at large, a folder made or a delete: refused for an Auto's task too", async () => {
  const { seen, call } = recordsRelay(() => RECORDS);
  expect((await call("auto1", "POST", "/sources/ingest/file", fileForm({ space_id: "sp1", folder_id: OTHER }))).status).toBe(403);
  expect((await call("auto1", "POST", "/sources/ingest/file", fileForm({ space_id: "sp1" }))).status).toBe(403);
  expect((await call("auto1", "POST", "/sources/ingest/file", fileForm({ folder_id: [RECORDS, OTHER] }))).status).toBe(403);
  expect((await call("auto1", "POST", "/sources/ingest/file", fileForm({ folder_id: RECORDS, folder_path: "salaries" }))).status).toBe(403);
  expect((await call("auto1", "POST", "/sources/ingest/file", "not a form")).status).toBe(403);
  expect((await call("auto1", "POST", "/sources/ingest/url", JSON.stringify({ url: "https://x.test", folder_id: RECORDS }))).status).toBe(403);
  expect(seen).toEqual([]);
  // A document in another folder (or none Mem knows): Mem is asked where it is, and the version never goes on.
  expect((await call("auto1", "POST", "/sources/doc-other/revisions?space_id=sp1", fileForm({ base_revision: "1" }))).status).toBe(403);
  expect((await call("auto1", "POST", "/sources/doc-gone/revisions", fileForm({ base_revision: "1" }))).status).toBe(403);
  expect(seen.filter((s) => s.method === "POST")).toEqual([]);
  // Folders are made, renamed, moved and dissolved by people, never by a task.
  for (const [m, p] of [["POST", "/library/folders"], ["PATCH", `/library/folders/${RECORDS}`], ["POST", `/library/folders/${RECORDS}/move`], ["GET", `/library/folders/${RECORDS}/settings`], ["GET", "/library/folders/../settings"]] as const) expect((await call("auto1", m, p, m === "GET" ? undefined : "{}")).status).toBe(403);
  // Never a delete: not a document in its folder, not the folder.
  for (const p of ["/sources/doc-own", `/library/folders/${RECORDS}`, "/sources/doc-own/revisions"]) expect((await call("auto1", "DELETE", p)).status).toBe(403);
  // Moving a document out of its folder is not an update.
  expect((await call("auto1", "PATCH", "/sources/doc-own", JSON.stringify({ folder_id: OTHER }))).status).toBe(403);
  expect(seen.filter((s) => s.method !== "GET")).toEqual([]);
});

test("a task that isn't an Auto's (or an Auto whose file names no folder) lists and writes nothing; whoami still answers", async () => {
  const { seen, call } = recordsRelay((t) => (t === "auto1" ? RECORDS : undefined));
  expect((await call("plain", "GET", "/library/folders?limit=1000&space_id=sp1")).status).toBe(403);
  expect((await call("plain", "POST", "/sources/ingest/file", fileForm({ space_id: "sp1", folder_id: RECORDS }))).status).toBe(403);
  expect((await call("plain", "POST", "/sources/doc-own/revisions", fileForm({ base_revision: "2" }))).status).toBe(403);
  expect(seen).toEqual([]);
  // D927's one team read is the same for both.
  expect((await call("plain", "GET", "/members/me")).status).toBe(200);
  expect((await call("auto1", "GET", "/members/me")).status).toBe(200);
  expect((await call("auto1", "POST", "/members/me", "{}")).status).toBe(403);
});

test("through the home: the task of an Auto whose file names its records reaches that folder; another task of the home doesn't", async () => {
  const home = join(dir, "home");
  mkdirSync(home, { recursive: true });
  seedOld(home);
  const core = startCore({
    dataDir: home,
    port: 0,
    batchMs: 5,
    platform: "linux",
    keeps: { endAsk: async () => ({}) },
    deviceProbes: { cua: async () => undefined, native: async () => undefined, harnesses: async () => [], kind: async () => "server" },
    memPlugins: { inspectLocal: async () => undefined, everyMs: 0, connected: () => true },
    memRelay: {
      credential: () => ({ url: "https://mem.example.test", key: "home-key-for-tests" }),
      fetch: (async () => Response.json({ folders: [{ folder_id: RECORDS, name: "release" }, { folder_id: OTHER, name: "salaries" }] })) as typeof fetch,
    },
  });
  stops.push(() => core.stop());
  core.setPartner({ onTrigger: () => {} });
  core.log.append({ stream: "task:plain", origin: "partner", kind: "task_open", body: { taskId: "plain", title: "x", project: "", place: { kind: "none" }, harness: "claude-code", brief: "x" } });
  const k = core.keeps!.all().find((x) => x.from.kind === "loop" && x.from.taskId === "t_review")!;
  const ls = (taskId: string) => {
    const env = core.memCarry!.envFor(taskId, `http://127.0.0.1:${core.port}`)!;
    return fetch(`${env.NMEM_API_URL}/library/folders?limit=1000`, { headers: { authorization: `Bearer ${env.NMEM_API_KEY}` } });
  };
  // Before its file names a folder, the Auto's task is like any other.
  expect((await ls("t_review")).status).toBe(403);
  core.keeps!.bind(k.keepId, { repo: "nowledge-co/flow", path: "auto/mem-release.md", sha: "b1", at: new Date().toISOString(), neo: { owner: "wey-gu", records: `mem:${RECORDS}` } });
  const r = await ls("t_review");
  expect(r.status).toBe(200);
  expect(((await r.json()) as { folders: { folder_id: string }[] }).folders.map((f) => f.folder_id)).toEqual([RECORDS]);
  expect((await ls("plain")).status).toBe(403);
});

// D1039 (hel, 2026-12-15): the author answered a mem-release piece in Ducter, so it became theirs
// (D1028) and left the Auto's items; waiting in rounds then gave it a loop Keep of its own, and
// every ledger call of the release answered 403 "not for tasks". It still runs by the Auto's file:
// the folder is the Auto's it came in by.
test("an Auto's piece the person took, waiting in rounds, still reaches the Auto's records folder", async () => {
  const home = join(dir, "home-loop");
  mkdirSync(home, { recursive: true });
  seedOld(home);
  const core = startCore({
    dataDir: home,
    port: 0,
    batchMs: 5,
    platform: "linux",
    keeps: { endAsk: async () => ({}) },
    deviceProbes: { cua: async () => undefined, native: async () => undefined, harnesses: async () => [], kind: async () => "server" },
    memPlugins: { inspectLocal: async () => undefined, everyMs: 0, connected: () => true },
    memRelay: {
      credential: () => ({ url: "https://mem.example.test", key: "home-key-for-tests" }),
      fetch: (async () => Response.json({ folders: [{ folder_id: RECORDS, name: "release" }, { folder_id: OTHER, name: "salaries" }] })) as typeof fetch,
    },
  });
  stops.push(() => core.stop());
  core.setPartner({ onTrigger: () => {} });
  // As on hel: the Auto's Keep first (it names the folder), then a piece of it (the helper's
  // message out names the task), then that piece starts waiting in rounds: its own loop Keep.
  const auto = await core.keeps!.make({ title: "Mem release", said: "Cut releases asked for in #release.", brief: "Cut releases asked for in #release.", wake: { address: true }, inbox: "mem-release" });
  if (!auto.ok) throw new Error(auto.error);
  core.keeps!.bind(auto.keep.keepId, { repo: "nowledge-co/flow", path: "auto/mem-release.md", sha: "b1", at: new Date().toISOString(), neo: { owner: "wey-gu", records: `mem:${RECORDS}` } });
  const helperId = (auto.keep.from as { helperId: string }).helperId;
  core.log.append({ stream: "task:t_piece", origin: "partner", kind: "task_open", body: { taskId: "t_piece", title: "rc .139 then GA", project: "", place: { kind: "none" }, harness: "codex", brief: "x" } } as never);
  core.log.append({ stream: "channel", origin: "task", kind: "bridge_msg", body: { direction: "out", messageId: "m-piece", helper: helperId, taskId: "t_piece", text: "Taken", state: "sent" } } as never);
  const since = new Date().toISOString();
  core.log.append({ stream: "task:t_piece", origin: "user", kind: "task_owner", body: { taskId: "t_piece", owner: "person" } } as never);
  core.log.append({ stream: "task:t_piece", origin: "task", kind: "task_loop", body: { taskId: "t_piece", state: "on", reason: "wait for the builds", since, by: "rounds", rhythmBy: "task", everyMs: 600_000 } } as never);
  // What hel did: the task is no longer the Auto's by ofTask.
  await Bun.sleep(50);
  expect(core.keeps!.ofTask("t_piece")?.id).not.toBe(auto.keep.keepId);
  const env = core.memCarry!.envFor("t_piece", `http://127.0.0.1:${core.port}`)!;
  const r = await fetch(`${env.NMEM_API_URL}/library/folders?limit=1000`, { headers: { authorization: `Bearer ${env.NMEM_API_KEY}` } });
  expect(r.status).toBe(200);
  expect(((await r.json()) as { folders: { folder_id: string }[] }).folders.map((f) => f.folder_id)).toEqual([RECORDS]);
});

test("which folder is an Auto's own: the file's records, else the one folder its words name with --folder", () => {
  expect(recordsFolderOf({ records: `mem:${RECORDS}` })).toBe(RECORDS);
  expect(recordsFolderOf({ records: RECORDS.toUpperCase() })).toBe(RECORDS);
  // records wins over the words; one that isn't a folder id names none (never a guess).
  expect(recordsFolderOf({ records: `mem:${RECORDS}`, said: `ledger.py --folder ${OTHER} append` })).toBe(RECORDS);
  expect(recordsFolderOf({ records: "flow/release", said: `--folder ${OTHER}` })).toBeUndefined();
  // A skill's words: the literal id after --folder, however often, as long as it is one.
  expect(recordsFolderOf({ said: `Add it (\`python3 tools/ledger/ledger.py --table auto/tables/releases.md --folder ${RECORDS} append version=<v>\`); later \`--folder ${RECORDS} transition\`` })).toBe(RECORDS);
  expect(recordsFolderOf({ said: "--folder <the records folder id>" })).toBeUndefined();
  expect(recordsFolderOf({ said: `--folder ${RECORDS} and --folder ${OTHER}` })).toBeUndefined();
  expect(recordsFolderOf({ said: `a folder ${RECORDS} mentioned in passing` })).toBeUndefined();
  expect(recordsFolderOf({})).toBeUndefined();
  // The calls it opens, by nmem's own paths.
  expect(recordsCall("GET", "/library/folders")).toEqual({ kind: "folders" });
  expect(recordsCall("POST", "/api/sources/ingest/file")).toEqual({ kind: "add" });
  expect(recordsCall("POST", "/sources/doc-own/revisions")).toEqual({ kind: "revise", id: "doc-own" });
  for (const [m, p] of [["POST", "/library/folders"], ["DELETE", "/sources/doc-own"], ["GET", "/sources/doc-own/revisions"], ["POST", "/sources/../settings/revisions"], ["PUT", "/sources/ingest/file"]] as const) expect(recordsCall(m, p)).toBeUndefined();
});

test("a key is slowed past its burst, per task: another task is not", async () => {
  let t = 0;
  const r = createMemRelay({ secret: "s", credential: () => ({ url: "https://mem.example.test" }), on: () => true, taskLive: () => true, now: () => t, fetch: (async () => Response.json({})) as typeof fetch });
  const a = r.keyFor("a");
  const call = (k: string) => r.handle(new Request("http://127.0.0.1/mem/memories/search", { headers: { authorization: `Bearer ${k}` } })).then((x) => x!.status);
  for (let i = 0; i < RATE.burst; i++) expect(await call(a)).toBe(200);
  expect(await call(a)).toBe(429);
  expect(await call(r.keyFor("b"))).toBe(200);
  t += 1000;
  expect(await call(a)).toBe(200); // refilled
});

test("keys are compared in constant time, and the route never logs a key or a request", () => {
  const src = readFileSync(join(import.meta.dir, "../src/mem-relay.ts"), "utf8");
  expect(src).toContain("timingSafeEqual(want, got)");
  expect(src).not.toMatch(/console\.(log|warn|error)/);
});

test("archiving the task closes its key at once (no cache), and a dropped one too", async () => {
  const state = { live: true };
  const r = createMemRelay({ secret: "s", credential: () => ({ url: "https://mem.example.test" }), on: () => true, taskLive: () => state.live, fetch: (async () => Response.json({})) as typeof fetch });
  const k = r.keyFor("t");
  const call = () => r.handle(new Request("http://127.0.0.1/mem/memories/search", { headers: { authorization: `Bearer ${k}` } })).then((x) => x!.status);
  expect(await call()).toBe(200);
  state.live = false;
  expect(await call()).toBe(401);
  expect((await r.handle(new Request(`http://127.0.0.1/mem/kit/${k}/claude-code.zip`)))!.status).toBe(401);
});

// hel 2026-12-09: mem-release's `artifacts update` on the ledger got 403. The folder check asked
// Mem with the home's key alone; nmem's own headers (x-nmem-space-protocol says how space_id reads)
// go with the check as they go with the call it guards.
test("the folder check before a new version carries the caller's nmem headers and the home's key", async () => {
  const asked: Headers[] = [];
  const r = createMemRelay({
    secret: "s",
    credential: () => ({ url: "https://mem.example.test", key: "home-key-for-tests" }),
    on: () => true,
    taskLive: () => true,
    recordsFolder: () => RECORDS,
    fetch: (async (u: string, init?: RequestInit) => {
      const url = new URL(String(u));
      const h = new Headers(init?.headers);
      if ((init?.method ?? "GET") === "GET") {
        asked.push(h);
        // Like Cloud: a space alias reads only under nmem's space protocol.
        return h.get("x-nmem-space-protocol") ? Response.json({ source: { id: "doc-own", folder_id: RECORDS, space_id: "dev-team" } }) : Response.json({ error: "not found" }, { status: 404 });
      }
      return url.pathname.endsWith("/revisions") ? Response.json({ document_id: "doc-own", revision: 3 }) : Response.json({ ok: true });
    }) as typeof fetch,
  });
  const res = await r.handle(
    new Request("http://127.0.0.1:7777/mem/sources/doc-own/revisions?space_id=dev-team", {
      method: "POST",
      headers: { authorization: `Bearer ${r.keyFor("auto1")}`, "x-nmem-space-protocol": "2", "x-nmem-client": "nmem-cli", "x-nmem-api-key": r.keyFor("auto1") },
      body: fileForm({ base_revision: "2" }),
    }),
  );
  expect(res!.status).toBe(200);
  expect(asked[0]!.get("x-nmem-space-protocol")).toBe("2");
  expect(asked[0]!.get("authorization")).toBe("Bearer home-key-for-tests");
  expect(asked[0]!.get("x-nmem-api-key")).toBeNull();
});

// D1097 (reported privately, 2026-12-22): the rules read the path as sent, so
// an escaped letter, a doubled slash or an escaped `../` passed them and went on with the home's key.
test("a path written another way is judged as what it says: over a raw socket, nothing refused gets through", async () => {
  const { connect } = await import("node:net");
  const seen: string[] = [];
  const r = createMemRelay({ secret: "s", credential: () => ({ url: "https://mem.example.test", key: "home-key-for-tests" }), on: () => true, taskLive: () => true, recordsFolder: () => "11111111-2222-3333-4444-555555555555", fetch: (async (u: string) => (seen.push(String(u)), Response.json({}))) as typeof fetch });
  const srv = Bun.serve({ port: 0, hostname: "127.0.0.1", fetch: async (q) => (await r.handle(q)) ?? new Response("", { status: 404 }) });
  stops.push(() => srv.stop(true));
  const key = r.keyFor("t");
  const raw = (m: string, p: string) =>
    new Promise<number>((done, no) => {
      let b = "";
      const s = connect(srv.port!, "127.0.0.1", () => s.write(`${m} /mem${p} HTTP/1.1\r\nHost: x\r\nAuthorization: Bearer ${key}\r\nContent-Length: 0\r\nConnection: close\r\n\r\n`));
      s.on("data", (d) => (b += d));
      s.on("error", no);
      s.on("close", () => done(Number(b.split(" ")[1])));
    });
  for (const [m, p] of [
    ["POST", "/agent/%74rigger/kg-extraction"], ["POST", "/agent//trigger/kg-extraction"], ["POST", "/agent/Trigger/kg-extraction"], ["POST", "/agent/x%2f%2e%2e%2ftrigger/kg"], ["POST", "/agent/%2ftrigger/kg"], ["POST", "/agent%2ftrigger/kg"],
    ["GET", "/memories/%2e%2e/settings"], ["GET", "/memories/%2e%2e%2fsettings"], ["GET", "/memories/x%2f..%2f..%2fsettings"], ["GET", "/memories/%252e%252e%252fsettings"], ["GET", "/memories/%5c..%5csettings"], ["GET", "/memories/%zz"], ["GET", "/memories/a%00b"],
    ["POST", "/memories/%2e%2e/sources/ingest/file"], ["POST", "/sources/%69ngest/file"], ["POST", "/sources/doc1/%72evisions"], ["GET", "/library/%66olders"], ["GET", "/members/%6de"],
  ] as const) expect([p, await raw(m, p)]).toEqual([p, 403]);
  expect(seen).toEqual([]);
  // Ordinary names still pass, sent on exactly as they came.
  const ok = ["/threads/my%20thread", "/memories/%E8%AE%B0%E5%BF%86", "/resources/nowledgemem%3A%2F%2Fmemory%2Fabc", "/memories/search?q=a%2F..%2Fb//c"];
  for (const p of ok) expect([p, await raw("GET", p)]).toEqual([p, 200]);
  expect(seen).toEqual(ok.map((p) => `https://mem.example.test${p}`));
});

// (private research, 2026-11-28) phase 1 (D673): the `ducter-plugin/2` loader. v1 (`ducter-plugin/1`,
// D668/D670's importer) is read forever and mapped in memory to `kind: importer`; a v2 manifest
// has one `kind` and only that kind's object. It reads `importer`, `theme`, (D830) `source` and
// (D941) `connector`; `ui`, `channel` and `memory` are reserved and refused with a clear message.
//
// An importer has one manifest (D740, research/257 #2): `ducter-plugin/1`, which the sandbox,
// the run and the consent read unchanged (D668/D670). A v2 manifest of kind importer is refused at
// its format with that sentence. A v2 theme points at its one token file; it carries no permission.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  ACTIVE_KINDS,
  PLUGIN_FILE,
  PLUGIN_FORMAT_V1,
  PLUGIN_FORMAT_V2,
  RESERVED_KINDS,
  type ConnectorObject,
  type PluginAuthor,
  type PluginManifestV2,
  type PluginName,
  type PluginPermissions,
  type SourceObject,
  type SourceRead,
} from "@ducter/protocol/src/plugins.ts";
import { isVersion } from "@ducter/protocol/src/version.ts";
import { hostRangeOk, parseManifest as parseManifestV1, type PluginManifest } from "../imports/plugins.ts";

const ID_RE = /^[a-z0-9][a-z0-9-]{1,63}$/;
const SUMMARY_MAX = 140;

export class ManifestError extends Error {
  constructor(
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const str = (v: unknown): string => (typeof v === "string" ? v.trim() : "");

function name(v: unknown, what: string): PluginName {
  const o = isObj(v) ? v : {};
  const en = str(o.en);
  if (!en) throw new ManifestError("bad_manifest", `${what}.en is needed`);
  const zh = str(o.zh);
  const out: PluginName = { en };
  if (zh) out.zh = zh;
  return out;
}

function author(v: unknown): PluginAuthor {
  const o = isObj(v) ? v : {};
  const name = str(o.name);
  if (!name) throw new ManifestError("bad_manifest", "author.name says who made it");
  const url = str(o.url);
  return { name, ...(url ? { url } : {}) };
}

function strings(v: unknown, what: string, max: number, required = false): string[] {
  const arr = Array.isArray(v) ? v : undefined;
  if (arr === undefined) {
    if (required) throw new ManifestError("bad_manifest", `${what} is a list`);
    return [];
  }
  const out = arr.map((x) => str(x)).filter(Boolean);
  if (arr.some((x) => typeof x !== "string" || !x.trim())) throw new ManifestError("bad_manifest", `${what} is a list of strings`);
  if (out.length > max) throw new ManifestError("bad_manifest", `${what} is too long`);
  return out;
}

function relFile(v: unknown, what: string): string {
  const p = str(v);
  if (!p) throw new ManifestError("bad_manifest", `${what} is a file path`);
  if (p.startsWith("/") || /^[a-zA-Z]:[\\/]/.test(p) || p.split(/[\\/]/).includes("..")) throw new ManifestError("bad_manifest", `${what} must be inside the folder`);
  return p;
}

/** The top-level keys a v2 manifest may carry. A typo is a refusal, never silence. */
const TOP_KEYS = new Set(["format", "id", "kind", "version", "name", "summary", "icon", "author", "license", "repo", "ducter", "importer", "theme", "ui", "connector", "source", "channel", "memory", "permissions"]);
const PERM_KEYS = new Set(["files", "exec", "network"]);
const THEME_KEYS = new Set(["file"]);

function checkUnknown(o: Record<string, unknown>, keys: Set<string>, what: string): void {
  for (const k of Object.keys(o)) {
    if (!keys.has(k)) throw new ManifestError("bad_manifest", `unknown ${what} key "${k}"`);
  }
}

function permissions(v: unknown): PluginPermissions {
  const o = isObj(v) ? v : {};
  checkUnknown(o, PERM_KEYS, "permissions");
  const out: PluginPermissions = {};
  if (o.files !== undefined) {
    if (!isObj(o.files)) throw new ManifestError("bad_manifest", "permissions.files must be an object");
    checkUnknown(o.files, new Set(["read"]), "permissions.files");
    out.files = { read: strings(o.files.read, "permissions.files.read", 64) };
  }
  if (o.exec !== undefined) out.exec = strings(o.exec, "permissions.exec", 16);
  if (o.network !== undefined) out.network = strings(o.network, "permissions.network", 16);
  return out;
}

/** Refuses a reserved kind with a clear message (it is owed a later phase, not ignored). */
function reservedKind(kind: string): ManifestError {
  const which = { ui: "a page or panel", channel: "a chat app", memory: "the memory Ducter carries" }[kind as "ui" | "channel" | "memory"];
  return new ManifestError("reserved_kind", `kind "${kind}" (${which}) is not read yet; only importer, theme, source and connector plugins install in this version`);
}

const SOURCE_KEYS = new Set(["host", "perHour", "reads"]);
const READ_KEYS = new Set(["id", "description", "path", "params", "list", "fields", "query"]);
const PARAM_KEYS = new Set(["description", "required", "type"]);
const HOST_RE = /^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
const READ_ID_RE = /^[a-z][a-z0-9_]{0,39}$/;
const PARAM_RE = /^[A-Za-z][A-Za-z0-9_]{0,39}$/;

/**
 * D830: a source's object. One public host, named also in `permissions.network` (so the
 * consent line and the request can't disagree); each read a path on that host, never a URL of its
 * own, with only the query parameters it names. No files, no programs: a source runs no code.
 */
function sourceObject(o: Record<string, unknown>, p: PluginPermissions): SourceObject {
  checkUnknown(o, SOURCE_KEYS, "source");
  const host = str(o.host).toLowerCase();
  if (!HOST_RE.test(host)) throw new ManifestError("bad_manifest", "source.host is one public host name (no scheme, port or path)");
  const net = p.network ?? [];
  if (net.length !== 1 || net[0]!.toLowerCase() !== host) throw new ManifestError("bad_manifest", `permissions.network must name exactly source.host (${host}), and nothing else`);
  if ((p.files?.read ?? []).length || (p.exec ?? []).length) throw new ManifestError("bad_manifest", "a source may not read files or run programs");
  let perHour: number | undefined;
  if (o.perHour !== undefined) {
    if (typeof o.perHour !== "number" || !Number.isInteger(o.perHour) || o.perHour < 1) throw new ManifestError("bad_manifest", "source.perHour is a whole number");
    perHour = o.perHour;
  }
  if (!Array.isArray(o.reads) || !o.reads.length || o.reads.length > 16) throw new ManifestError("bad_manifest", "source.reads is a list of 1 to 16 reads");
  const reads: SourceRead[] = [];
  for (const r of o.reads) {
    if (!isObj(r)) throw new ManifestError("bad_manifest", "each read is an object");
    checkUnknown(r, READ_KEYS, "source.reads[]");
    const id = str(r.id);
    if (!READ_ID_RE.test(id) || reads.some((x) => x.id === id)) throw new ManifestError("bad_manifest", `read id "${id}" must be unique, lower-case letters, digits and _`);
    const description = str(r.description);
    if (!description || description.length > 300) throw new ManifestError("bad_manifest", `read ${id} needs a one-line description`);
    const path = str(r.path);
    // A path on the one host only: never a scheme, a host, a user, a "//", a "..", a query or a fragment.
    if (!path.startsWith("/") || path.startsWith("//") || /[?#@\\]|\.\.|:\/\/|\s/.test(path)) throw new ManifestError("bad_manifest", `read ${id}'s path must be a plain path on ${host}`);
    const params: SourceRead["params"] = {};
    const rawParams = r.params === undefined ? {} : r.params;
    if (!isObj(rawParams)) throw new ManifestError("bad_manifest", `read ${id}'s params is an object`);
    for (const [k, v] of Object.entries(rawParams)) {
      if (!PARAM_RE.test(k) || !isObj(v)) throw new ManifestError("bad_manifest", `read ${id} has a bad param "${k}"`);
      checkUnknown(v, PARAM_KEYS, `param ${k}`);
      const d = str(v.description);
      if (!d) throw new ManifestError("bad_manifest", `param ${k} needs a description`);
      const type = v.type === "number" ? "number" : "string";
      params[k] = { description: d, ...(v.required === true ? { required: true } : {}), type };
    }
    for (const m of path.matchAll(/\{([^}]*)\}/g)) {
      if (!params[m[1]!]?.required) throw new ManifestError("bad_manifest", `read ${id}'s path takes {${m[1]}}, a required param`);
    }
    const list = r.list === undefined ? undefined : str(r.list);
    if (list !== undefined && !PARAM_RE.test(list)) throw new ManifestError("bad_manifest", `read ${id}'s list names one key`);
    const fields = r.fields === undefined ? undefined : strings(r.fields, `read ${id}'s fields`, 40, true);
    if (fields && !list) throw new ManifestError("bad_manifest", `read ${id}'s fields need its list`);
    if (fields?.some((f) => !f.split(".").every((p) => /^[A-Za-z_][A-Za-z0-9_]{0,39}$/.test(p)) || f.split(".").length > 4)) throw new ManifestError("bad_manifest", `read ${id}'s fields are names, or dotted paths of at most 4 names`);
    // D1066: fixed query parameters: plain names and short plain values, none a param's name.
    let query: Record<string, string> | undefined;
    if (r.query !== undefined) {
      if (!isObj(r.query) || Object.keys(r.query).length > 8) throw new ManifestError("bad_manifest", `read ${id}'s query is an object of at most 8 names`);
      query = {};
      for (const [k, v] of Object.entries(r.query)) {
        if (!PARAM_RE.test(k) || typeof v !== "string" || !/^[A-Za-z0-9_.,-]{1,40}$/.test(v) || k in params) throw new ManifestError("bad_manifest", `read ${id}'s query "${k}" is a plain name with a short plain value, and not one of its params`);
        query[k] = v;
      }
    }
    reads.push({ id, description, path, params, ...(list ? { list } : {}), ...(fields ? { fields } : {}), ...(query ? { query } : {}) });
  }
  return { host, ...(perHour ? { perHour } : {}), reads };
}

const CONNECTOR_KEYS = new Set(["mcp", "auth", "dialect"]);
const MCP_KEYS = new Set(["url", "command", "stays"]);
const AUTHS = new Set(["none", "token", "oauth"]);
const DIALECTS = new Set(["openconnector", "oo"]);
const LOOPBACK = new Set(["localhost", "127.0.0.1", "[::1]", "::1"]);

/**
 * D941: a connector's object. One MCP server: a `url` (https, or http on this computer only) whose
 * host is named in `permissions.network` too, so the consent line and the address can't disagree;
 * no secret in the address. Or (phase 2) a `command`: a server the plugin ships, run on the home over
 * stdio inside the importer's sandbox (D668/D740): on Ducter's own Bun (`bun …`) or a program inside
 * the plugin's folder (`./…`), never one from the person's PATH; it reads only `permissions.files.read`
 * and goes online only when `permissions.network` names a host. What the server can do comes from the
 * server, so the object says nothing about reads or writes. D991 (phase 2b): `stays: true`
 * on a local server keeps it running between calls (a live connection, such as X Chat's event stream).
 */
function connectorObject(o: Record<string, unknown>, p: PluginPermissions): ConnectorObject {
  checkUnknown(o, CONNECTOR_KEYS, "connector");
  if (!isObj(o.mcp)) throw new ManifestError("bad_manifest", "connector.mcp is an object: { url } for a server online, or { command } for one the plugin ships");
  checkUnknown(o.mcp, MCP_KEYS, "connector.mcp");
  const auth = str(o.auth);
  if (!AUTHS.has(auth)) throw new ManifestError("bad_manifest", "connector.auth is none, token or oauth");
  let out: ConnectorObject;
  if (o.mcp.command !== undefined) {
    if (o.mcp.url !== undefined) throw new ManifestError("bad_manifest", "connector.mcp has a url or a command, not both");
    const command = strings(o.mcp.command, "connector.mcp.command", 32);
    const first = command[0];
    if (!first) throw new ManifestError("bad_manifest", "connector.mcp.command is the server's command line, like [\"bun\", \"server.ts\"]");
    if (first !== "bun" && !(first.startsWith("./") && !first.split("/").includes(".."))) {
      throw new ManifestError("bad_manifest", "connector.mcp.command runs on Ducter's own Bun (\"bun\") or a program inside the plugin (\"./…\"), never one from PATH");
    }
    if ((p.exec ?? []).length) throw new ManifestError("bad_manifest", "a local connector starts no other program: leave permissions.exec out");
    // A local server has no sign-in page of its own to discover: a key the person gives, or none.
    if (auth === "oauth") throw new ManifestError("bad_manifest", "a local connector signs in with none or token; oauth is for a server online");
    if (o.mcp.stays !== undefined && typeof o.mcp.stays !== "boolean") throw new ManifestError("bad_manifest", "connector.mcp.stays is true or false");
    out = { mcp: { command, ...(o.mcp.stays === true ? { stays: true } : {}) }, auth: auth as ConnectorObject["auth"] };
  } else {
    if (o.mcp.stays !== undefined) throw new ManifestError("bad_manifest", "connector.mcp.stays is for a server the plugin ships; one online is reached as it is");
    const raw = str(o.mcp.url);
    let u: URL;
    try {
      u = new URL(raw);
    } catch {
      throw new ManifestError("bad_manifest", "connector.mcp.url is the server's address (https://…)");
    }
    const host = u.hostname.toLowerCase();
    if (u.protocol !== "https:" && !(u.protocol === "http:" && LOOPBACK.has(host))) throw new ManifestError("bad_manifest", "connector.mcp.url must be https (http only on this computer)");
    if (u.username || u.password || u.search || u.hash) throw new ManifestError("bad_manifest", "connector.mcp.url carries no user, key, query or fragment (a key is pasted when it is added, never written here)");
    const net = (p.network ?? []).map((h) => h.toLowerCase());
    if (!net.includes(host)) throw new ManifestError("bad_manifest", `permissions.network must name connector.mcp.url's host (${host})`);
    if ((p.files?.read ?? []).length || (p.exec ?? []).length) throw new ManifestError("bad_manifest", "a connector online may not read files or run programs");
    out = { mcp: { url: u.toString() }, auth: auth as ConnectorObject["auth"] };
  }
  if (o.dialect !== undefined) {
    const d = str(o.dialect);
    if (!DIALECTS.has(d)) throw new ManifestError("bad_manifest", "connector.dialect is openconnector or oo, or absent");
    if ("command" in out.mcp) throw new ManifestError("bad_manifest", "connector.dialect is for a server online");
    out.dialect = d as NonNullable<ConnectorObject["dialect"]>;
  }
  return out;
}

/** Checks one `ducter-plugin/2` manifest and returns only the fields Ducter keeps. */
export function parseManifestV2(raw: unknown): PluginManifestV2 {
  if (!isObj(raw)) throw new ManifestError("bad_manifest", "the manifest must be a JSON object");
  checkUnknown(raw, TOP_KEYS, "manifest");
  if (raw.format !== PLUGIN_FORMAT_V2) throw new ManifestError("bad_manifest", `format must be ${PLUGIN_FORMAT_V2}`);
  const kind = str(raw.kind);
  if (!kind) throw new ManifestError("bad_manifest", "kind names what the plugin is");
  if (RESERVED_KINDS.includes(kind as never)) throw reservedKind(kind);
  if (!ACTIVE_KINDS.includes(kind as never)) throw new ManifestError("bad_manifest", `kind must be ${ACTIVE_KINDS.join(" or ")} (others are reserved)`);

  const id = str(raw.id);
  if (!ID_RE.test(id)) throw new ManifestError("bad_manifest", "id must be lower-case letters, digits and -");
  const version = str(raw.version);
  if (!isVersion(version)) throw new ManifestError("bad_manifest", "version must be a version");
  const ducter = str(raw.ducter);
  if (!ducter) throw new ManifestError("bad_manifest", "ducter is the Ducter range it needs");

  const m: PluginManifestV2 = {
    format: PLUGIN_FORMAT_V2,
    id,
    kind: kind as PluginManifestV2["kind"],
    version,
    name: name(raw.name, "name"),
    author: author(raw.author),
    ducter,
    permissions: permissions(raw.permissions),
  };

  // summary: one line, at most 140 characters, both languages for the curated list.
  if (raw.summary !== undefined) {
    const s = name(raw.summary, "summary");
    for (const k of ["en", "zh"] as const) {
      const v = s[k];
      if (v && v.length > SUMMARY_MAX) throw new ManifestError("bad_manifest", `summary.${k} is longer than ${SUMMARY_MAX}`);
    }
    m.summary = s;
  }
  const icon = str(raw.icon);
  if (icon) m.icon = relFile(icon, "icon");
  const license = str(raw.license);
  if (license) m.license = license;
  const repo = str(raw.repo);
  if (repo) m.repo = repo;

  // Exactly one kind object, named for the kind.
  const others = (["importer", "theme", "ui", "connector", "source", "channel", "memory"] as const).filter((k) => k !== kind && raw[k] !== undefined);
  if (others.length) throw new ManifestError("bad_manifest", `a ${kind} plugin may not carry a ${others.join(" / ")} object`);

  if (kind === "theme") {
    if (!isObj(raw.theme)) throw new ManifestError("bad_manifest", "a theme plugin has a theme object");
    checkUnknown(raw.theme, THEME_KEYS, "theme");
    m.theme = { file: relFile(raw.theme.file, "theme.file") };
    const p = m.permissions;
    const empty = (a: unknown[]) => !a || a.length === 0;
    if (!empty(p.files?.read ?? []) || !empty(p.exec ?? []) || !empty(p.network ?? [])) {
      throw new ManifestError("bad_manifest", "a theme may not read files, run programs or go online");
    }
    return m;
  }

  if (kind === "source") {
    if (!isObj(raw.source)) throw new ManifestError("bad_manifest", "a source plugin has a source object");
    m.source = sourceObject(raw.source, m.permissions);
    return m;
  }

  if (kind === "connector") {
    if (!isObj(raw.connector)) throw new ManifestError("bad_manifest", "a connector plugin has a connector object");
    m.connector = connectorObject(raw.connector, m.permissions);
    return m;
  }

  // D740 (research/257 #2): an importer has one manifest, ducter-plugin/1. It is the one the
  // runtime, the sandbox, the consent and every repository read, and the only one that can say an
  // online use; ducter-plugin/2 is a look's until the network list names hosts (research/257 #6).
  throw new ManifestError("bad_manifest", `format: an importer is written as ${PLUGIN_FORMAT_V1}; ${PLUGIN_FORMAT_V2} is for a look (kind theme)`);
}

/** Reads and checks one manifest, returning a v2 manifest or the v1 importer shape. */
export function readManifest(dir: string): { v1?: PluginManifest; v2?: PluginManifestV2 } {
  const file = join(dir, PLUGIN_FILE);
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(file, "utf8"));
  } catch {
    throw new ManifestError("bad_manifest", `no readable ${PLUGIN_FILE}`);
  }
  if (!isObj(raw)) throw new ManifestError("bad_manifest", "the manifest must be a JSON object");
  if (raw.format === PLUGIN_FORMAT_V2) return { v2: parseManifestV2(raw) };
  if (raw.format === PLUGIN_FORMAT_V1) {
    // v1 is the importer, read by the importer runtime's own parser (unchanged).
    return { v1: parseManifestV1(raw) };
  }
  throw new ManifestError("bad_manifest", `format must be ${PLUGIN_FORMAT_V1} or ${PLUGIN_FORMAT_V2}`);
}

/** Whether the host range covers this build (same check as the importer). */
export { hostRangeOk };

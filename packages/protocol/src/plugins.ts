// (private research, 2026-11-28) phase 1 (D673): the `ducter-plugin/2` manifest — one manifest for every kind,
// a closed permission vocabulary the host turns into literal consent lines. v1 (`ducter-plugin/1`,
// D668/D670's importer) is still read forever; a v2 manifest has one `kind` and only that kind's
// object. Phase 1 read `importer` and `theme`; D830 added `source` and D941 `connector`; `ui`,
// `channel` and `memory` are reserved and refused with a clear message.

/** The manifest formats. v1 is D668/D670's importer, kept forever. */
export const PLUGIN_FORMAT_V1 = "ducter-plugin/1";
export const PLUGIN_FORMAT_V2 = "ducter-plugin/2";
/** The manifest file at a plugin's root. */
export const PLUGIN_FILE = "ducter-plugin.json";

/** The kinds one manifest names. D941: `channel` and `memory` are named so they can be refused clearly. */
export type PluginKind = "importer" | "theme" | "ui" | "connector" | "source" | "channel" | "memory";

/** The kinds a v2 manifest is read as. D830: `source`, a public place Ducter reads (no account).
 *  D941: `connector`, an account reached through one MCP server the connections broker talks to. */
export const ACTIVE_KINDS: readonly PluginKind[] = ["importer", "theme", "source", "connector"];
/** The kinds a v2 manifest may name but this version refuses (they are owed a later phase). */
export const RESERVED_KINDS: readonly PluginKind[] = ["ui", "channel", "memory"];

export interface PluginName {
  en: string;
  zh?: string;
}

export interface PluginAuthor {
  name: string;
  url?: string;
}

/** The closed permission vocabulary. Only an importer may carry any; a theme's is all empty. */
export interface PluginPermissions {
  files?: { read: string[] };
  exec?: string[];
  network?: string[];
}

/** The v2 importer object (D668's reader, re-expressed: `files.read` is `reads`). */
export interface ImporterObject {
  run: string[];
  emits: string;
  starts: string[];
  detect: string[];
}

/** The v2 theme object: one token file, nothing else. */
export interface ThemeObject {
  file: string;
}

/**
 * D830: one read a source declares: a GET on its one host at `path`, with only the query
 * parameters it names (anything else is refused before a request is made). `list` and `fields`, when
 * given, keep only those keys of each item in that list of the answer (the rest is never handed on).
 */
export interface SourceRead {
  id: string;
  /** One line: what it reads, for a model choosing between reads. */
  description: string;
  /** A path on the source's host, starting with "/"; `{name}` takes a path parameter. */
  path: string;
  params: Record<string, { description: string; required?: boolean; type?: "string" | "number" }>;
  list?: string;
  fields?: string[];
  /** D1066: query parameters every request of this read carries as written (a host that answers nothing without one); never one of its params. */
  query?: Record<string, string>;
}

/**
 * D830: the source object: one public host, read by GET only, with no account and no key. No code
 * of the plugin's runs: Ducter makes each request itself. `perHour` is the host's own limit.
 */
export interface SourceObject {
  host: string;
  perHour?: number;
  reads: SourceRead[];
}

/**
 * D941 (design/plugins.md): a connector is one MCP server the connections broker reaches. A remote
 * server (`url`; its host also in `permissions.network`), or (phase 2) a local one the plugin ships
 * (`command`). `auth`: none, a key the person pastes (kept in connection-tokens.json, never in the
 * manifest), or MCP OAuth (D193). `dialect` names the two providers the broker already reads its own
 * way. What the server can do comes from the server, never from the manifest.
 * D991 (phase 2b): `stays` on a local server: Ducter starts it once and keeps it running
 * (restarted after a crash, stopped when the plugin is removed), for one that holds a live connection.
 */
export interface ConnectorObject {
  mcp: { url: string } | { command: string[]; stays?: boolean };
  auth: "none" | "token" | "oauth";
  dialect?: "openconnector" | "oo";
}

/** A `ducter-plugin/2` manifest. Exactly one kind object, named for `kind`. */
export interface PluginManifestV2 {
  format: typeof PLUGIN_FORMAT_V2;
  id: string;
  kind: PluginKind;
  version: string;
  name: PluginName;
  /** One line, ≤ 140 characters, both languages for the curated list. */
  summary?: PluginName;
  icon?: string;
  author: PluginAuthor;
  license?: string;
  repo?: string;
  /** The host range (caret/`>=`/exact), checked against this build. */
  ducter: string;
  importer?: ImporterObject;
  theme?: ThemeObject;
  source?: SourceObject;
  connector?: ConnectorObject;
  permissions: PluginPermissions;
}


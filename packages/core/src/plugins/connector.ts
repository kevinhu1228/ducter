// D941 (design/plugins.md): connector plugins. A connector is one MCP server the connections broker
// already knows how to reach (its tools, reads and writes, Go on every write, the log, MCP OAuth
// D193), so the manifest only says how to reach it and no code of the plugin runs:
//
//   - install parses the manifest with the one parser a third party's goes through, then adds that
//     connection through the broker (`via: "plugin"`, the plugin's id on it) and writes the installed
//     ledger (pluginKind "connector", the connection's id);
//   - auth `token` needs the person's key, which goes where every key goes (connection-tokens.json,
//     0600), never into the ledger or the manifest; auth `oauth` opens the provider's sign-in page,
//     and the connection lands with the plugin's id when it finishes;
//   - remove removes the plugin's connection (which revokes its token) and its ledger record;
//   - a connection the person added by hand is never touched: one to the same server makes the
//     install a plain `duplicate`, and remove only removes connections that carry the plugin's id.
//
// Phase 2 (a local connector): a server the plugin ships (`mcp.command`). Its folder, on the home's own
// computer, is copied under `plugins/<id>` and pinned by its content hash; the connection's address
// is `ducter-plugin://<id>`, which only this plugin can add, and each link starts the server over
// stdio inside the importer's sandbox (D668/D740): it reads its own folder and the paths it declared,
// writes only a temp folder, goes online only when it named a host, and gets the person's key (auth
// token) as DUCTER_KEY in its environment, never on its command line. Files changed after the pin:
// it isn't started. No sandbox on this computer: it isn't started either.
//
// Bundled connectors (OpenConnector hosted, oo, Tuwa) are next: their flows aren't faithfully a
// manifest yet.
import { createHash } from "node:crypto";
import { cpSync, existsSync, readFileSync, rmSync, statSync } from "node:fs";
import { isAbsolute, join, resolve } from "node:path";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import type { ConnectorPluginRow } from "@ducter/protocol/src/connector-plugins.ts";
import { PLUGIN_FILE, type PluginManifestV2 } from "@ducter/protocol/src/plugins.ts";
import { LinkError, localConnectorId, localConnectorUrl, normalizeUrl, transportLink, type ConnectionsStore, type Link } from "../connections.ts";
import { contentHash, hostRangeOk, PluginError } from "../imports/plugins.ts";
import { pluginArgv, pluginTempDir, removePluginTempDir, sandboxPlan, type PluginRun, type SandboxPlan } from "../imports/sandbox.ts";
import { parseManifestV2 } from "./manifest.ts";
import { readInstalledLedger, writeInstalledKind, type InstalledRecord } from "./ledger.ts";

export type ConnectorAnswer =
  | { ok: true; id: string; connectionId?: string; signingIn?: true }
  | { ok: false; id: string; error: string; detail?: string };

export interface ConnectorsStore {
  /** The installed connector plugins. */
  rows(): ConnectorPluginRow[];
  /**
   * Parses `raw` (a manifest as JSON) and adds its connection; `token` only for auth token.
   * `callbackBase` (D955): the address the client reached the home at, for a server that signs in
   * only in the browser (its page sends the person back there). `dir` (phase 2): a local connector's
   * folder on the home's computer; its manifest is read from there, never taken from the caller.
   */
  install(raw: unknown, o?: { token?: string; callbackBase?: string; dir?: string }): Promise<ConnectorAnswer>;
  /** Removes the plugin's connection (revoking its token) and its record (and a local one's folder). */
  remove(id: string): ConnectorAnswer;
  onChange(fn: () => void): () => void;
  /**
   * Phase 2: the link to a local connector's own server, for the broker; undefined when `url` isn't a
   * local connector's address (the broker then speaks HTTP as for any server).
   */
  link(url: string, token?: string): Promise<Link> | undefined;
}

const hashOf = (m: unknown) => createHash("sha256").update(JSON.stringify(m)).digest("hex");

type Broker = Pick<ConnectionsStore, "add" | "remove" | "view"> & Partial<Pick<ConnectionsStore, "signInView" | "cancelSignIn">>;

export function openConnectors(o: {
  dataDir: string;
  connections: Broker;
  now?: () => number;
  /** Tests: the sandbox plan (default: this platform's; none means the server isn't started). */
  plan?: (run: PluginRun) => SandboxPlan | undefined;
}): ConnectorsStore {
  const now = o.now ?? Date.now;
  const listeners: (() => void)[] = [];
  const changed = () => listeners.forEach((f) => f());

  const records = (): Record<string, InstalledRecord> => {
    const out: Record<string, InstalledRecord> = {};
    for (const [id, r] of Object.entries(readInstalledLedger(o.dataDir))) if (r.pluginKind === "connector") out[id] = r;
    return out;
  };
  /** The connections this plugin added: only those carrying its id (never one added by hand). */
  const connectionsOf = (id: string) => o.connections.view().filter((c) => c.via === "plugin" && c.plugin === id);

  return {
    rows() {
      return Object.values(records()).map((r) => {
        const conn = connectionsOf(r.id)[0];
        const url = r.connector && "url" in r.connector.mcp ? r.connector.mcp.url : localConnectorUrl(r.id);
        return { id: r.id, name: { en: r.name ?? r.id }, version: r.version, url, auth: r.connector?.auth ?? "none", ...(conn ? { connectionId: conn.id } : {}) };
      });
    },

    async install(raw, opts = {}) {
      let from: string | undefined;
      if (opts.dir !== undefined) {
        from = resolve(opts.dir);
        if (!isAbsolute(opts.dir) || !existsSync(join(from, PLUGIN_FILE)) || !statSync(from).isDirectory()) return { ok: false, id: "", error: "bad_dir", detail: "a folder, as a full path, with its ducter-plugin.json" };
        try {
          raw = JSON.parse(readFileSync(join(from, PLUGIN_FILE), "utf8"));
        } catch {
          return { ok: false, id: "", error: "bad_manifest", detail: "ducter-plugin.json is not valid JSON" };
        }
      }
      let m: PluginManifestV2;
      try {
        m = parseManifestV2(raw);
      } catch (e) {
        const rawId = raw && typeof raw === "object" && typeof (raw as { id?: unknown }).id === "string" ? (raw as { id: string }).id : "";
        return { ok: false, id: rawId, error: "bad_manifest", detail: (e as Error).message };
      }
      const id = m.id;
      if (m.kind !== "connector" || !m.connector) return { ok: false, id, error: "bad_manifest", detail: `kind "${m.kind}" is not a connector` };
      if (!hostRangeOk(m.ducter)) return { ok: false, id, error: "needs_newer", detail: `ducter: ${m.ducter}` };
      const c = m.connector;
      const local = "command" in c.mcp;
      if (local && !from) return { ok: false, id, error: "needs_folder", detail: "a connector that ships its own server is added from its folder on this computer" };
      const all = readInstalledLedger(o.dataDir);
      if (all[id] && all[id].pluginKind !== "connector") return { ok: false, id, error: "taken" };
      const recs = records();
      const have = recs[id] ? connectionsOf(id)[0] : undefined;
      if (have) return { ok: true, id, connectionId: have.id };
      const token = opts.token?.trim() || undefined;
      if (c.auth === "token" && !token) return { ok: false, id, error: "needs_token", detail: "this connector signs in with a key the person pastes" };
      const at = new Date(now()).toISOString();
      // A local connector's folder: copied under plugins/<id> and pinned, before the broker links it
      // (its first link is the add's own check of the tools).
      let dir = `manifest:${id}`;
      let hash = hashOf(raw);
      if (local) {
        dir = join(o.dataDir, "plugins", id);
        // Left by an install that didn't finish, or this plugin's own copy whose connection was removed
        // in Accounts: added again from the folder. (Another kind's id was refused above.)
        rmSync(dir, { recursive: true, force: true });
        try {
          cpSync(from!, dir, { recursive: true, filter: (src) => !/(^|\/)\.git(\/|$)/.test(src.slice(from!.length)) });
          hash = contentHash(dir); // refuses a symlink: the copy goes
          // The copy is what runs; nothing in the author's folder is read again.
        } catch (e) {
          rmSync(dir, { recursive: true, force: true });
          return { ok: false, id, error: e instanceof PluginError ? e.code : "bad_dir", detail: (e as Error).message };
        }
      }
      const rec: InstalledRecord = {
        id,
        pluginKind: "connector",
        dir,
        hash,
        version: m.version,
        installedAt: at,
        name: m.name.en,
        author: m.author.name,
        connector: c,
        // A local server's declared reads and whether it goes online: what its sandbox grants.
        ...(local ? { reads: m.permissions.files?.read ?? [], online: (m.permissions.network ?? []).length > 0 } : {}),
        consent: { reads: m.permissions.files?.read ?? [], online: local ? (m.permissions.network ?? []).length > 0 : true, at },
      };
      if (local) writeInstalledKind(o.dataDir, "connector", { ...recs, [id]: rec });
      const url = "url" in c.mcp ? c.mcp.url : localConnectorUrl(id);
      const added = await o.connections.add({ url, name: m.name.en, via: "plugin", plugin: id, ...(c.auth === "token" ? { token } : {}), ...(opts.callbackBase ? { callbackBase: opts.callbackBase } : {}) });
      const signingIn = !added.ok && added.reason === "signing_in";
      if (!added.ok && !signingIn) {
        if (local) {
          writeInstalledKind(o.dataDir, "connector", recs);
          rmSync(dir, { recursive: true, force: true });
        }
        return { ok: false, id, error: added.reason };
      }
      recs[id] = {
        ...rec,
        version: m.version,
        installedAt: at,
        name: m.name.en,
        author: m.author.name,
        connector: c,
        ...(added.ok ? { connectionId: added.id } : {}),
      };
      writeInstalledKind(o.dataDir, "connector", recs);
      changed();
      return added.ok ? { ok: true, id, connectionId: added.id } : { ok: true, id, signingIn: true };
    },

    remove(id) {
      const recs = records();
      const r = recs[id];
      if (!r) return { ok: false, id, error: "not_installed" };
      const conns = connectionsOf(id);
      // Removed while its sign-in is still open: that sign-in ends too, so no connection lands later
      // carrying the id of a plugin that is gone.
      const url = r.connector && "url" in r.connector.mcp ? normalizeUrl(r.connector.mcp.url) : undefined;
      if (!conns.length && url && o.connections.signInView?.()?.url === url) o.connections.cancelSignIn?.();
      for (const conn of conns) o.connections.remove(conn.id);
      delete recs[id];
      writeInstalledKind(o.dataDir, "connector", recs);
      if (r.dir === join(o.dataDir, "plugins", id)) rmSync(r.dir, { recursive: true, force: true });
      changed();
      return { ok: true, id };
    },

    link(url, token) {
      const id = localConnectorId(url);
      if (id === undefined) return undefined;
      return (async () => {
        const r = records()[id];
        const c = r?.connector;
        if (!r || !c || !("command" in c.mcp)) throw new LinkError("unreachable", `no local connector ${id}`);
        let now_: string;
        try {
          now_ = contentHash(r.dir);
        } catch (e) {
          throw new LinkError("blocked", `its files can't be read: ${(e as Error).message}`);
        }
        if (now_ !== r.hash) throw new LinkError("blocked", "its files changed after it was added");
        const [first, ...rest] = c.mcp.command;
        const tempDir = pluginTempDir(o.dataDir);
        const run: PluginRun = {
          id,
          dir: r.dir,
          argv: pluginArgv([first === "bun" ? "bun" : join(r.dir, first!), ...rest], { dir: r.dir }),
          reads: r.reads ?? [],
          starts: [],
          network: r.online === true,
          tempDir,
          ...(token ? { env: { DUCTER_KEY: token } } : {}),
        };
        const plan = (o.plan ?? sandboxPlan)(run);
        if (!plan) {
          removePluginTempDir(tempDir);
          throw new LinkError("blocked", "this computer can't run a plugin in its sandbox");
        }
        const transport = new StdioClientTransport({
          command: plan.command,
          args: plan.args,
          cwd: r.dir,
          stderr: "ignore",
          // Only what the run needs: never Ducter's own environment.
          env: { PATH: "/usr/local/bin:/usr/bin:/bin", HOME: tempDir, TMPDIR: tempDir, LANG: "en_US.UTF-8", ...(token ? { DUCTER_KEY: token } : {}) },
        });
        let l: Link;
        try {
          l = await transportLink(transport);
        } catch (e) {
          removePluginTempDir(tempDir);
          throw e;
        }
        return {
          ...l,
          close: async () => {
            await l.close();
            removePluginTempDir(tempDir);
          },
        };
      })();
    },

    onChange(fn) {
      listeners.push(fn);
      return () => void listeners.splice(listeners.indexOf(fn) >>> 0, 1);
    },
  };
}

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
// Bundled connectors (OpenConnector hosted, oo, Tuwa) are next: their flows aren't faithfully a
// manifest yet.
import { createHash } from "node:crypto";
import type { ConnectorPluginRow } from "@ducter/protocol/src/connector-plugins.ts";
import type { PluginManifestV2 } from "@ducter/protocol/src/plugins.ts";
import { normalizeUrl, type ConnectionsStore } from "../connections.ts";
import { hostRangeOk } from "../imports/plugins.ts";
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
   * only in the browser (its page sends the person back there).
   */
  install(raw: unknown, o?: { token?: string; callbackBase?: string }): Promise<ConnectorAnswer>;
  /** Removes the plugin's connection (revoking its token) and its record. */
  remove(id: string): ConnectorAnswer;
  onChange(fn: () => void): () => void;
}

const hashOf = (m: unknown) => createHash("sha256").update(JSON.stringify(m)).digest("hex");

type Broker = Pick<ConnectionsStore, "add" | "remove" | "view"> & Partial<Pick<ConnectionsStore, "signInView" | "cancelSignIn">>;

export function openConnectors(o: { dataDir: string; connections: Broker; now?: () => number }): ConnectorsStore {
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
        const url = r.connector && "url" in r.connector.mcp ? r.connector.mcp.url : "";
        return { id: r.id, name: { en: r.name ?? r.id }, version: r.version, url, auth: r.connector?.auth ?? "none", ...(conn ? { connectionId: conn.id } : {}) };
      });
    },

    async install(raw, opts = {}) {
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
      if (!("url" in c.mcp)) return { ok: false, id, error: "bad_manifest", detail: "local connectors come in phase 2" };
      const all = readInstalledLedger(o.dataDir);
      if (all[id] && all[id].pluginKind !== "connector") return { ok: false, id, error: "taken" };
      const recs = records();
      const have = recs[id] ? connectionsOf(id)[0] : undefined;
      if (have) return { ok: true, id, connectionId: have.id };
      const token = opts.token?.trim() || undefined;
      if (c.auth === "token" && !token) return { ok: false, id, error: "needs_token", detail: "this connector signs in with a key the person pastes" };
      const added = await o.connections.add({ url: c.mcp.url, name: m.name.en, via: "plugin", plugin: id, ...(c.auth === "token" ? { token } : {}), ...(opts.callbackBase ? { callbackBase: opts.callbackBase } : {}) });
      const signingIn = !added.ok && added.reason === "signing_in";
      if (!added.ok && !signingIn) return { ok: false, id, error: added.reason };
      const at = new Date(now()).toISOString();
      recs[id] = {
        id,
        pluginKind: "connector",
        dir: `manifest:${id}`,
        hash: hashOf(raw),
        version: m.version,
        installedAt: at,
        name: m.name.en,
        author: m.author.name,
        connector: c,
        ...(added.ok ? { connectionId: added.id } : {}),
        // The consent a connector has: the host it reaches, said before the tap; every write asks.
        consent: { reads: [], online: true, at },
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
      changed();
      return { ok: true, id };
    },

    onChange(fn) {
      listeners.push(fn);
      return () => void listeners.splice(listeners.indexOf(fn) >>> 0, 1);
    },
  };
}

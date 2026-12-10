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
// Phase 2b (D-PENDING-XCHAT): a local server that `stays` (`mcp.stays: true`) is started once and
// kept: every link shares its one MCP client (a caller's close leaves it running), a crash restarts it
// after a backoff (1 s doubling to 5 min; a run that lasted a minute starts the count again), a changed
// pin or no sandbox stops the restarts, and removing the plugin (or the home stopping) stops it. It has
// its own folder that survives restarts, `plugin-state/<id>` (its HOME and the one folder it may
// write, removed with the plugin), so a token it refreshed is not lost with the process. What it says
// is new (`notifications/ducter/events`, a trigger's name and nothing else) goes to `onEvent`; what is
// new is read through the broker's event path (connections.ts `readLocalEvents`).
//
// Bundled connectors (OpenConnector hosted, oo, Tuwa) are next: their flows aren't faithfully a
// manifest yet.
import { createHash } from "node:crypto";
import { chmodSync, cpSync, existsSync, mkdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { isAbsolute, join, resolve } from "node:path";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import type { ConnectorPluginRow } from "@ducter/protocol/src/connector-plugins.ts";
import { PLUGIN_FILE, type PluginManifestV2 } from "@ducter/protocol/src/plugins.ts";
import { LinkError, localConnectorId, localConnectorUrl, normalizeUrl, transportLink, type ConnectionsStore, type Link } from "../connections.ts";
import { contentHash, hostRangeOk, PluginError } from "../imports/plugins.ts";
import type { Waiters } from "../waiters.ts";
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
  /**
   * Phase 2b: starts every installed server that stays, through `warm` (the broker linking its
   * connection with the person's key: each start goes through `link`). Called once the home is up.
   */
  startKept(warm: (connectionId: string) => Promise<unknown>): void;
  /** Phase 2b: a server that stays said something new on one of its triggers. */
  onEvent(fn: (e: { plugin: string; connectionId?: string; trigger: string }) => void): () => void;
  /** Phase 2b: what each server that stays is doing now (for the views and tests). */
  kept(): { id: string; state: "starting" | "up" | "restarting" | "stopped"; restarts: number; pid?: number }[];
  /** Stops every server that stays (the home stopping). */
  stop(): Promise<void>;
}

/** Phase 2b: a crash restarts a server after this, doubling to KEEP_BACKOFF_MAX_MS. */
export const KEEP_BACKOFF_MS = 1_000;
export const KEEP_BACKOFF_MAX_MS = 5 * 60_000;
/** A run that lasted this long starts the backoff count again. */
export const KEEP_STEADY_MS = 60_000;
/** The notification a server that stays sends when one of its triggers has something new. */
export const EVENTS_NOTICE = "notifications/ducter/events";

/** One server that stays, as the keeper holds it. */
interface Kept {
  id: string;
  token?: string;
  link?: Link;
  starting?: Promise<Link>;
  state: "starting" | "up" | "restarting" | "stopped";
  restarts: number;
  failures: number;
  upAt?: number;
  timer?: ReturnType<typeof setTimeout>;
  pid?: number;
  /** Set while a close is ours (a restart for a new key, removal, the home stopping): no restart. */
  closing?: boolean;
}

const hashOf = (m: unknown) => createHash("sha256").update(JSON.stringify(m)).digest("hex");

type Broker = Pick<ConnectionsStore, "add" | "remove" | "view"> & Partial<Pick<ConnectionsStore, "signInView" | "cancelSignIn" | "onRemove">>;

export function openConnectors(o: {
  dataDir: string;
  connections: Broker;
  now?: () => number;
  /** Tests: the sandbox plan (default: this platform's; none means the server isn't started). */
  plan?: (run: PluginRun) => SandboxPlan | undefined;
  /** Tests: the restart backoff's first step (default KEEP_BACKOFF_MS). */
  backoffMs?: number;
}): ConnectorsStore {
  const backoffMs = o.backoffMs ?? KEEP_BACKOFF_MS;
  const kept = new Map<string, Kept>();
  const eventListeners = new Set<(e: { plugin: string; connectionId?: string; trigger: string }) => void>();
  /** A server that stays: its own folder, kept across restarts, removed with the plugin. */
  const stateDir = (id: string) => join(o.dataDir, "plugin-state", id);
  // Its connection removed in Accounts: a server that stays has nobody to answer, so it stops (added
  // again from the folder, it starts again).
  o.connections.onRemove?.(() =>
    void setTimeout(() => {
      for (const id of kept.keys()) if (!connectionsOf(id).length) void stopKept(id);
    }, 0),
  );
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

  /**
   * Starts a local connector's server over stdio in its sandbox and links it. Per call (phase 2a): a
   * fresh temp folder, removed when the link closes. A server that stays (phase 2b): its own state
   * folder, and `hooks` hear its notices and its end.
   */
  async function startServer(id: string, token: string | undefined, hooks?: { onNotice: (method: string, params: unknown) => void; onClose: () => void; onPid?: (pid: number | undefined) => void }): Promise<Link> {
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
    const stays = Boolean(hooks);
    let tempDir: string;
    if (stays) {
      tempDir = stateDir(id);
      mkdirSync(tempDir, { recursive: true, mode: 0o700 });
      chmodSync(tempDir, 0o700);
    } else tempDir = pluginTempDir(o.dataDir);
    const dropTemp = () => {
      if (!stays) removePluginTempDir(tempDir);
    };
    const run: PluginRun = {
      id,
      dir: r.dir,
      argv: pluginArgv([first === "bun" ? "bun" : join(r.dir, first!), ...rest], { dir: r.dir }),
      reads: r.reads ?? [],
      starts: [],
      network: r.online === true,
      tempDir,
      ...(stays ? { keepsTemp: true } : {}),
      ...(token ? { env: { DUCTER_KEY: token } } : {}),
    };
    const plan = (o.plan ?? sandboxPlan)(run);
    if (!plan) {
      dropTemp();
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
      l = await transportLink(transport, hooks ? { onNotice: hooks.onNotice, onClose: hooks.onClose } : {});
    } catch (e) {
      dropTemp();
      throw e;
    }
    hooks?.onPid?.(transport.pid ?? undefined);
    return {
      ...l,
      close: async () => {
        await l.close();
        dropTemp();
      },
    };
  }

  /** Phase 2b: the shared link to a server that stays, started if it isn't running (or its key changed). */
  async function keptLink(id: string, token: string | undefined): Promise<Link> {
    let k = kept.get(id);
    if (k && k.state !== "stopped" && k.token !== token) {
      // The person gave a new key (or signed in again): the server starts again with it.
      await closeKept(k);
      k = undefined;
    }
    if (!k || k.state === "stopped") {
      k = { id, token, state: "starting", restarts: k?.restarts ?? 0, failures: 0 };
      kept.set(id, k);
    }
    const link = k.link ?? (await (k.starting ?? beginKept(k)));
    // A caller's close leaves the server running: only the keeper ends it.
    return { ...link, close: async () => {} };
  }

  function beginKept(k: Kept): Promise<Link> {
    if (k.timer) clearTimeout(k.timer), (k.timer = undefined);
    k.closing = false;
    k.state = "starting";
    const p = startServer(k.id, k.token, {
      onNotice: (method, params) => {
        if (method !== EVENTS_NOTICE || kept.get(k.id) !== k) return;
        const trigger = params && typeof params === "object" && typeof (params as { trigger?: unknown }).trigger === "string" ? (params as { trigger: string }).trigger.slice(0, 120) : "";
        if (!trigger) return;
        const connectionId = connectionsOf(k.id)[0]?.id;
        for (const fn of eventListeners) {
          try {
            fn({ plugin: k.id, trigger, ...(connectionId ? { connectionId } : {}) });
          } catch (err) {
            console.warn(`[plugins] ${k.id} event: ${(err as Error).message}`);
          }
        }
      },
      onClose: () => {
        if (kept.get(k.id) !== k || k.closing) return;
        // It ended on its own: a crash, or the program exited. Started again after a backoff.
        k.link = undefined;
        k.pid = undefined;
        if (k.upAt !== undefined && now() - k.upAt >= KEEP_STEADY_MS) k.failures = 0;
        scheduleRestart(k, "it stopped on its own");
      },
      onPid: (pid) => void (k.pid = pid),
    })
      .then((l) => {
        k.starting = undefined;
        if (kept.get(k.id) !== k || k.state === "stopped") {
          void l.close();
          throw new LinkError("unreachable", "the plugin was removed");
        }
        k.link = l;
        k.state = "up";
        k.upAt = now();
        return l;
      })
      .catch((err) => {
        k.starting = undefined;
        const e = err instanceof LinkError ? err : new LinkError("unreachable", String((err as Error)?.message ?? err));
        // A changed pin or no sandbox doesn't mend itself: it stays stopped until added again.
        if (e.reason === "blocked") k.state = "stopped";
        else if (kept.get(k.id) === k && k.state !== "stopped") scheduleRestart(k, e.message);
        throw e;
      });
    k.starting = p;
    return p;
  }

  function scheduleRestart(k: Kept, why: string): void {
    if (k.state === "stopped" || k.timer) return;
    const wait = Math.min(KEEP_BACKOFF_MAX_MS, backoffMs * 2 ** k.failures);
    k.failures++;
    k.state = "restarting";
    console.warn(`[plugins] ${k.id}'s server: ${why}; starting it again in ${Math.round(wait / 1000)} s`);
    k.timer = setTimeout(() => {
      k.timer = undefined;
      if (kept.get(k.id) !== k || k.state === "stopped") return;
      k.restarts++;
      k.state = "starting";
      beginKept(k).catch(() => {});
    }, wait);
    (k.timer as { unref?: () => void }).unref?.();
  }

  async function closeKept(k: Kept): Promise<void> {
    k.closing = true;
    k.state = "stopped";
    if (k.timer) clearTimeout(k.timer), (k.timer = undefined);
    const l = k.link ?? (await k.starting?.catch(() => undefined));
    k.link = undefined;
    k.pid = undefined;
    await l?.close();
  }

  async function stopKept(id: string): Promise<void> {
    const k = kept.get(id);
    if (!k) return;
    await closeKept(k);
    kept.delete(id);
  }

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
          await stopKept(id);
          writeInstalledKind(o.dataDir, "connector", recs);
          rmSync(dir, { recursive: true, force: true });
          rmSync(stateDir(id), { recursive: true, force: true });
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
      // Phase 2b: a server that stays stops before its folder goes; its state folder goes with it.
      rmSync(stateDir(id), { recursive: true, force: true });
      void stopKept(id).finally(() => rmSync(stateDir(id), { recursive: true, force: true }));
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
      const r = records()[id];
      const c = r?.connector;
      if (r && c && "command" in c.mcp && c.mcp.stays) return keptLink(id, token);
      return startServer(id, token);
    },

    startKept(warm) {
      for (const r of Object.values(records())) {
        const c = r.connector;
        if (!c || !("command" in c.mcp) || !c.mcp.stays) continue;
        const conn = connectionsOf(r.id)[0];
        if (!conn) continue;
        void warm(conn.id).catch((e) => console.warn(`[plugins] ${r.id} didn't start: ${(e as Error).message}`));
      }
    },

    onEvent(fn) {
      eventListeners.add(fn);
      return () => void eventListeners.delete(fn);
    },

    kept() {
      return [...kept.values()].map((k) => ({ id: k.id, state: k.state, restarts: k.restarts, ...(k.pid !== undefined ? { pid: k.pid } : {}) }));
    },

    async stop() {
      await Promise.all([...kept.keys()].map((id) => stopKept(id)));
    },

    onChange(fn) {
      listeners.push(fn);
      return () => void listeners.splice(listeners.indexOf(fn) >>> 0, 1);
    },
  };
}

/**
 * D-PENDING-XCHAT (phase 2b): a server that stays says one of its triggers has something new; every
 * armed event wait on that connection (by id or name) and trigger looks now. The look reads through
 * the broker (`readTrigger`); the notice carries nothing. Without a notice a wait still looks on its
 * own rhythm (D112), so a notice lost is late, never missed.
 */
export function lookOnEvents(connectors: Pick<ConnectorsStore, "onEvent">, connections: Pick<ConnectionsStore, "view">, waiters: Pick<Waiters, "views" | "look">): () => void {
  return connectors.onEvent((e) => {
    const conn = e.connectionId ? connections.view().find((c) => c.id === e.connectionId) : undefined;
    if (!conn) return;
    for (const w of waiters.views()) {
      if (w.state !== "armed" || !w.event || w.event.trigger !== e.trigger) continue;
      const on = w.event.connection.trim().toLowerCase();
      if (on !== conn.id.toLowerCase() && on !== conn.name.toLowerCase()) continue;
      void waiters.look(w.waiterId).catch(() => {});
    }
  });
}

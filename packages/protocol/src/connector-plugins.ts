// D941 (design/plugins.md): connector plugins, an account Ducter reaches through one MCP server. A
// connector's manifest only tells the connections broker how to reach that server; installing it is
// adding that connection with the plugin's id on it, and removing it removes the connection and
// revokes its token. A connection the person added by hand is never touched by either.
//
// Phase 1 is the home and the command line (`ducter plugin add <folder>`); the Plugins shelf's card
// comes later with its shots.
import type { ConnectorObject, PluginName } from "./plugins.ts";

/** One installed connector plugin. */
export interface ConnectorPluginRow {
  id: string;
  name: PluginName;
  version: string;
  /** The server it reaches (no secret ever rides in it). */
  url: string;
  auth: ConnectorObject["auth"];
  /** The connection it added; absent while its sign-in is still open, or once that connection is gone. */
  connectionId?: string;
}

/** Why an install or a removal didn't happen. `duplicate`: a connection to that server is already
 *  there (one the person added by hand is left as it is); `needs_token`: auth token, and no key was
 *  given; the rest are the connection's own reasons (`unauthorized`, `unreachable`, …). */
export type ConnectorPluginError = "bad_manifest" | "needs_newer" | "taken" | "needs_token" | "needs_folder" | "bad_dir" | "symlink" | "not_allowed" | "duplicate" | "not_installed" | string;

export type ConnectorPluginsClientFrame =
  | { t: "connector_plugins" }
  /** The manifest as JSON; `token` only for `auth: token` (it goes to connection-tokens.json, never the ledger). */
  | {
      t: "connector_install";
      manifest?: unknown;
      token?: string;
      /** Phase 2: a local connector's folder on the home's computer (the CLI there only); its manifest is read from it. */
      dir?: string;
    }
  | { t: "connector_remove"; id: string };

export type ConnectorPluginsServerFrame =
  | { t: "connector_plugins"; rows: ConnectorPluginRow[] }
  | {
      t: "connector_answer";
      id: string;
      op: "install" | "remove";
      ok: boolean;
      connectionId?: string;
      /** auth oauth: the provider's sign-in page is open (the connections frame carries its code). */
      signingIn?: true;
      error?: ConnectorPluginError;
      detail?: string;
    };

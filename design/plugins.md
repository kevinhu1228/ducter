# Plugins: what Ducter connects to (D941)

> Design note · 2026-12-09 · Decided: D941 (extends D673's `ducter-plugin/2`, D830's sources) ·
> Phase 1 built (the `connector` kind on the home and the command line; bundled ones next); phase 2a
> (a connector that ships its own server) built; 2b (a server that stays, and X Chat on it) built as a
> preview, not yet run against X (D-PENDING-XCHAT, research/315); 3 is owed.

The author's call (2026-12-09): OpenConnector, oo, Tuwa and Nowledge Mem, and any new one (X DMs for a
GTM Auto), are plugins, not code paths each its own. One manifest, one place (Settings › 插件 /
Plugins), one trust story. Not more machinery than that.

## The one rule: plugins declare, Ducter acts

D830 already holds it for sources: no code of the plugin runs; Ducter makes each request itself. A
connector keeps it. Almost every account Ducter reaches is an MCP server (OpenConnector, oo's hosted
endpoint, Tuwa, GitHub's, Linear's), and the connections broker (`packages/core/src/connections.ts`)
already is the MCP client: it lists the tools, splits reads from writes, puts every write behind the
person's Go, logs each call, signs in by MCP OAuth (D193) and refreshes the token. So **a connector
plugin is a manifest that tells the broker how to reach one server**, nothing more. Only a connector
that needs code of its own (X's encrypted DMs need X's SDK on our side) ships a local MCP server,
run under the `exec` and `network` permissions its manifest names, the importer's sandbox (D740).

The floor stays in core and no plugin moves it: Go before anything that sends, pays or deletes
(principles), the push gate (D780), the relay's narrowing (D393/D938), the consent card's literal lines.

## The kinds

| kind | what it is | built |
|---|---|---|
| `theme` | a look: one token file | D673 |
| `source` | a public place read by GET, no account | D830 |
| `importer` | reads another app's history into Past tasks | D668/D740 (manifest v1) |
| **`connector`** | an account the partner and tasks read and, behind Go, write: one MCP server | **phase 1, built (D941)** |
| `memory` | the memory Ducter carries: Nowledge Mem | phase 3 (reserved until then) |
| `ui`, `channel` | reserved until a plugin needs one (a chat app stays core: its inbound loop isn't declarative) | — |

A reserved kind is named in the type so a manifest that says it is refused with a clear sentence,
never read as something else.

## The `connector` object

```json
{
  "format": "ducter-plugin/2", "id": "tuwa", "kind": "connector", "version": "1.0.0",
  "name": { "en": "Tuwa", "zh": "Tuwa" }, "author": { "name": "Tuwa" }, "ducter": ">=0.1.202",
  "connector": {
    "mcp": { "url": "https://mcp.tuwa.example/mcp" },
    "auth": "oauth"
  },
  "permissions": { "network": ["mcp.tuwa.example"] }
}
```

- `mcp`: either `{ "url" }` (a remote server; its host must be in `permissions.network`) or
  `{ "command": [...] }` (a local server the plugin ships, phase 2a: on Ducter's own Bun or a program in
  its folder, run on the home over stdio in the importer's sandbox; it reads `permissions.files.read`
  and goes online only when `permissions.network` names a host). With `"stays": true` (phase 2b) that
  local server is started once and kept running.
- `auth`: `none`, `token` (the person pastes a key; it lives in `connection-tokens.json`, 0600, never in
  the manifest), or `oauth` (D193's device code when the server has it, else D955's sign-in in the browser, back to
  the address the client reached the home at: the socket's Origin, which `ducter plugin add` sets to
  the loopback address it dialed).
- `dialect` (optional): `openconnector` or `oo`, for the two providers whose apps list and accounts the
  broker already reads its own way (`ocDialect`, `ooSource`). New connectors need none.

That is the whole object. What the server can do comes from the server (its tools and their
annotations), never from the manifest: a manifest can't call a write a read.

**Installing one** is the person adding that connection (`connections.add`), with the plugin's id on
it: the consent card says the literal lines (which host, what it can read, that every send asks first),
the connection shows in Settings › 账号 / Accounts as today, and removing the plugin removes the
connection and revokes its token. **Bundled** connectors (OpenConnector hosted, oo, Tuwa) are manifests
in the repo, parsed by the same parser a third party's is (as D830's built-in sources), shown on the
shelf as 随 Ducter 带的 / Comes with Ducter; a connection the person added by hand before stays as it is.

## Phases

1. **`connector` kind: built.** The type (`packages/protocol/src/plugins.ts`), the parser (a `url` must be
   https, or http on this computer, with no user, key or query in it, and its host named in
   `permissions.network`; a `command` is refused with "local connectors come in phase 2"), the store
   (`packages/core/src/plugins/connector.ts`: install adds the connection through the broker with
   `via: "plugin"` and the plugin's id on it, and writes the installed ledger with the connection's id;
   remove removes that connection, revoking its key, and the record; a connection added by hand to the
   same server makes the install a plain `duplicate` and is never touched), the home's
   `connector_plugins` / `connector_install` / `connector_remove` (`packages/protocol/src/connector-plugins.ts`),
   and the command line: `ducter plugin check <folder>`, `ducter plugin add <folder|git-url>` (the
   running home adds it; a key comes on stdin with `--with-token`, never on the command line; an OAuth
   one prints the sign-in page and code and waits, as `ducter git login` does) and `ducter plugin
   remove <id>`. **Bundled ones next:** OpenConnector hosted, oo and Tuwa aren't shipped as manifests
   yet, because their flows (OOMOL's key steps, oo's own CLI, Tuwa's phone card) aren't faithfully a
   manifest yet. The Plugins shelf's card for a connector comes with its shots (the UI bar).
2a. **A local connector: built (D962).** `mcp.command` runs on Ducter's own Bun (`bun …`)
   or a program inside the folder (`./…`), never from PATH, and starts nothing else (no `exec`); sign-in
   `none` or `token`. `ducter plugin add <folder>` on the home's computer is the only way in: the home
   reads the manifest from the folder, copies it under `plugins/<id>`, pins it by content hash, and adds
   the connection `ducter-plugin://<id>` (only that plugin may). Each link starts the server over stdio
   inside the importer's sandbox (D668/D740): its folder and declared reads, a temp folder as HOME, the
   network only if it named a host, the person's key as `DUCTER_KEY` and nothing of the home's
   environment. A file changed after the pin, or no sandbox here: not started. Removing takes the folder.
2b. **A server that stays, and X Chat on it: built as a preview (D-PENDING-XCHAT, research/315).**
   *The ground.* `mcp.stays: true` (with `command` only): the store
   (`packages/core/src/plugins/connector.ts`) starts the server once, when it is added and, through the
   broker's `warm`, when the home starts, and every link shares that one MCP client (a caller's close
   leaves it running). It exits or crashes: started again after 1 s, doubling to 5 min, the count reset
   after a minute up; a changed pin or no sandbox leaves it stopped. Removing the plugin, removing its
   connection in Accounts, or the home stopping stops it; it also ends itself when its stdin closes.
   Same sandbox, pin and key as 2a; its HOME and only writable folder is `plugin-state/<id>`, kept across
   restarts (X rotates its refresh tokens on use) and removed with the plugin.
   *Its events, through what exists.* The server sends `notifications/ducter/events { trigger }`, which
   carries nothing else, and every armed event wait (D112) on that connection and trigger looks at once
   (`lookOnEvents`). The look reads the server's `events_read` tool (a read:
   `{ trigger, config, checkpoint }` in, `{ items: [{ id, text }], checkpoint }` out; a null checkpoint
   is "from now") through the broker's `readTrigger`. The wait's own rhythm stays the backstop, so a
   notice lost is late, never missed. No new bus and no `channel` kind: X DMs are other people writing to
   the person, the connector/wait shape.
   *X Chat* (`plugins/x-chat/`): X's Chat API (`/2/chat/*`; the legacy DM endpoints end 2026-12-31),
   with X's `@xdevplatform/chat-xdk-server` installed in the plugin's folder for the encryption; the
   server itself depends on nothing else. Reads: `conversations_list`, `conversation_read` (decrypted
   on the person's computer), `spend_today`, `events_read`. One write, `message_send`: a Go card per
   message, refused where the other side never wrote (X allows an app's DM only after they write first,
   forbids bulk and welcome DMs, and keeps message requests for Enterprise), and done only on X's own
   answer. New DMs come on the app's activity stream (outbound, no public address; a subscription made
   once; deduplicated; five minutes of backfill on a reconnect) and are held in memory only. The key is
   one JSON line made by `setup.ts` in the person's own terminal (OAuth 2.0 PKCE on loopback with their
   own developer app; X Chat keys of a connected app's owner account, or an account's own fresh ones:
   never new keys on an account that already uses X Chat, and no PIN unlock, which X doesn't document
   for a program). A GTM Auto on it works replies, warm follow-ups and threads, one card per message.
   Cost, pay per use (research/315): about $0.01 a DM read or received and $0.015 a send, roughly
   $10–30 a month for one person's GTM use.
   *Owed:* the first live run against X (setup, the keys, X's SDK under Bun in the sandbox, the
   stream's framing, the events API's field names); catching up after more than five minutes away (the
   conversations' history, once); the account card's day spend (D828's `PAY_PER_USE`); the shelf's card
   and consent sheet with shots; shipping the plugin's folder with the app; the GTM Auto that sorts new
   DMs by default.
3. **`memory` kind, Nowledge Mem:** bundled and on by default (Mem is first-class); the manifest names
   what Ducter carries (the plugin in tasks, the relay, Bridge, Working Memory, artifacts) so each is a
   switch with one owner, and the code stays in core. Its depth is not cut by being a plugin.

## Not here

No payments or ratings on the shelf, no plugin that depends on another, no plugin code in the home for a
remote connector, no `channel` kind yet (hachi.im was weighed and not taken: research/private/303).

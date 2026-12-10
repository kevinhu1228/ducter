# 315: X's Chat API (encrypted DMs) for a person's own Ducter

**Question.** design/plugins.md owes phase 2b: X Chat as a connector plugin with a local MCP server,
for a GTM Auto that reads DMs, has the partner sort and draft, and sends each message behind a Go.
What does X's DM API look like on 2026-12-11, three weeks before the legacy endpoints end, and what
can a self-hosted person do with it today?

**Method.** Read 2026-12-11: docs.x.com pages (X Chat introduction, Migrate from legacy DMs, Real-time
events, Connected apps, Handling private keys, Send Chat Message, the X Activity introduction, Create
subscription, Activity stream, Rate limits, Pricing, Developer guidelines) and the published npm
package `@xdevplatform/chat-xdk-server@0.8.2` (its README and `.d.ts` files read as text; nothing run).
No X account, app or credential was used: nothing here was called live. research/private/303
(2026-12-09) covered the same docs and a cookie-based alternative; this report re-reads the API side
and adds what a server needs.

Tags: VERIFIED = read in X's own docs or the package itself; DOCUMENTED = a secondary source, or X's
docs saying something our reading couldn't check; INFERRED = our reading.

## 1. Two DM APIs, one of which ends in 20 days

| Claim | Tag | Source |
|---|---|---|
| "December 31, 2026 is the last day to move off legacy Direct Messages." From 2027-01-01 00:00 UTC X accepts no new unencrypted DMs, legacy webhooks stop carrying DM events, and `/2/chat/*` is the only send/read DM API. | VERIFIED | docs.x.com/xchat/migrate-from-legacy-dms |
| What retires: v1.1 `direct_messages/*`, v2 `/2/dm_events`, `/2/dm_events/{id}`, `/2/dm_conversations/*`, legacy DM media uploads, Account Activity DM events and X Activity `dm.*` events. | VERIFIED | same |
| X upgrades existing conversations itself; no history needs migrating. Reading history has no time limit. | VERIFIED | same |
| OAuth 1.0a retires 2027-03-31; until then it works on every X Chat endpoint with the "Read, Write and Direct Messages" permission. | VERIFIED | same; docs.x.com/xchat/introduction |
| Legacy DM limits: reads 15 per 15 min per user; sends 15 per 15 min and 1,440 per 24 h per user and per app. | VERIFIED | docs.x.com/x-api/fundamentals/rate-limits |

**So:** anything built on the legacy endpoints tonight dies on 2027-01-01. A legacy-DM plugin is not
worth building (INFERRED).

## 2. X Chat: what it is and what a client must do

| Claim | Tag | Source |
|---|---|---|
| "X routes ciphertext and cannot read plaintext content." Encryption, decryption and signing happen on the client with X's **Chat XDK**; X warns: "Do not hand-roll X Chat cryptography." | VERIFIED | xchat/introduction, migrate page |
| Chat XDK ships for Python, browser JS (WASM), a Node server package (`@xdevplatform/chat-xdk-server`), Go, Rust, .NET, JVM, Ruby, PHP. | VERIFIED | migrate page |
| `@xdevplatform/chat-xdk-server` 0.8.2: MIT, no dependencies, a WASM engine inside (2.25 MB unpacked), published 2026-12-10; `juicebox-sdk` is an optional peer needed only to unlock keys with the PIN. Its `ServerChat` adds `importKeys`/`exportKeys` so a server loads the keys once with no Juicebox round trip. | VERIFIED | npm registry; the package's README and `index.d.ts` |
| No forward secrecy: whoever gets an account's identity private key decrypts past and future conversation keys wrapped to it. | VERIFIED | migrate page |
| Endpoints: `GET /2/chat/conversations` (25–100 a page advised), `GET /2/chat/conversations/{id}/events` (`max_results` default 10, max 100), `POST /2/chat/conversations/{id}/messages` (body: `message_id`, `encoded_message_create_event`, `encoded_message_event_signature`, `xdk_version`; or a plaintext `content` only when the recipient is `unencrypted`), `POST …/keys`, `POST …/read`, media init/append/finalize and download (ciphertext). No global DM feed and no lookup by event id. | VERIFIED | migrate page; x-api/chat/send-chat-message |
| Send answers `201` with `encoded_message_event` and `is_message_request` (delivered as a message request, not to the inbox). Errors name their cause: `encryption-required`, `recipient-not-messageable`, `conversation-key-out-of-date`, `recipient-key-changed`, `too-many-requests`. | VERIFIED | send-chat-message |
| An encrypted payload is at most 20 KB (about 11,000 plaintext bytes). Conversation ids in paths are `A-B` (1:1) or `g…` (groups); events carry the colon form `A:B`. | VERIFIED | migrate page; real-time-events |
| The XDK's server flow: `createChat({ resolvePublicKeys })`, `importKeys`, `setIdentity`, then `decryptEventsAsync({ events })` to read and `encryptMessageAsync({ conversationId, text })`, whose `requestBody` and `restConversationId` are ready to POST. | VERIFIED | the package README and `chat.d.ts` |

## 3. Auth: whose keys, whose token

| Claim | Tag | Source |
|---|---|---|
| Chat routes need a **user-context** token (OAuth 2.0 with `dm.read` / `dm.write` plus `tweet.read`, `users.read`; `media` for media; `offline.access` for refresh). App-only bearer gets `403`. | VERIFIED | migrate page (scope matrix) |
| The one exception: `GET /2/activity/stream` takes **only an app-only bearer token**. | VERIFIED | migrate page; activity-stream spec |
| Two key models. **Connected apps** (for acting on *another* person's account): the app owner's own X Chat keys are added to the user's key record; the user never shares a PIN. **Holding your own keys** (for your own account): "unlock once, store the blob, and discard the PIN immediately"; load the `exportKeys` blob with `importKeys`. | VERIFIED | xchat/chat-xdk/connected-apps; xchat/handling-private-keys |
| A user must have set up X Chat once (a PIN in an official X app). Never register new keys on an account that already uses X Chat: it replaces the identity and old messages become unreadable. Never auto-retry a PIN: the backup has a small guess budget. | VERIFIED | connected-apps; handling-private-keys |
| Connected apps can't create or rotate group keys or change group members; "Self-DMs and unencrypted messages never include connected apps." | VERIFIED | connected-apps |
| A "Reset Chat" or forgotten-PIN recovery rotates `public_key_version`; a stored blob then stops matching. | VERIFIED | handling-private-keys |
| X's OAuth 2.0 access tokens last about two hours and a refresh hands back a new refresh token (the old one stops working). | DOCUMENTED (X's OAuth 2.0 docs as commonly described; not re-read tonight) | — |

| Unlocking an account's existing keys needs Juicebox realm auth tokens; the SDK takes a `getAuthToken(realmId)` hook, and X's getting-started example has it call "your backend". Which X endpoint issues realm tokens is not documented. | VERIFIED (the example and the package's types); the endpoint is a DOCUMENTED gap | xchat/getting-started; `chat.d.ts` `CreateChatOptions` |
| First-time setup for a server is documented: `generateKeypairs()`, POST the payload to `/2/users/{id}/public_keys`, then `exportKeys()` and keep the blob. | VERIFIED | xchat/getting-started; the package README |

**For one person on their own account (INFERRED from the above):** their own X developer app (the
app-only bearer the stream needs, and the OAuth client) and a user token for their own account from
that app. For the keys, the documented paths are: **connected apps**, where the app is owned by a
second account that has never used X Chat (fresh keys are generated, registered and exported for it)
and the person authorizes the app with their own account; or **fresh keys** for an account that has
never used X Chat. Unlocking the keys of an account that already uses X Chat (most people's main
account) needs a realm token X doesn't document for programs, so it is not offered.

## 4. Live events

| Claim | Tag | Source |
|---|---|---|
| `chat.received` ("Fired when a user receives an encrypted direct message"), `chat.sent`, `chat.conversation.join` and group events. Payloads carry **ciphertext** (`payload.encoded_event`), `event_uuid` for dedup, `payload.conversation_id` (colon form), `payload.sender_id`. | VERIFIED | xchat/real-time-events; x-api/activity/introduction |
| Delivery: webhooks (a registered HTTPS endpoint, CRC with the app's secret, replay endpoint) or `GET /2/activity/stream`. A subscription is made with `POST /2/activity/subscriptions` `{ event_type, filter: { user_id } }` and a **user-context** token with `dm.read`; without `webhook_id` it reaches the stream. | VERIFIED | real-time-events; create-x-activity-subscription |
| The stream: app bearer only; "Every open stream connection for an app receives every event", so run one consumer per app; `backfill_minutes` 0–5; rate limit 450 per 15 min per app, "2 connections". | VERIFIED | real-time-events; activity-stream spec; rate-limits |
| The stream's framing (one JSON object per line, keep-alive newlines) and how long a connection lives are not documented on the spec page. | DOCUMENTED gap; INFERRED newline-delimited like X's filtered stream | activity-stream spec |
| Polling conversation events "quickly exhausts per-user event rate limits (`429`)"; X recommends the real-time path. | VERIFIED | real-time-events |
| Self-serve accounts may hold 1,500 activity subscriptions. | VERIFIED | x-api/activity/introduction |

**For a laptop (INFERRED):** the stream is an outbound connection, so a home behind NAT needs no
public webhook. It must stay open, which is exactly the long-lived server phase 2a lacked. A gap
longer than five minutes (sleep, a crash) is not backfilled by the stream; the server catches up from
the conversations' event history on reconnect.

## 5. Cost and access

| Claim | Tag | Source |
|---|---|---|
| Pay-per-use, "No subscriptions", "subject to change": a DM event read $0.010 per resource, a DM create $0.015 per request, `chat.received` and `dm.received` events $0.010 each; `chat.sent` and `chat.conversation.join` not billed; an event is billed once per UTC day. | VERIFIED | x-api/getting-started/pricing |
| The pricing page has no separate line for `/2/chat/*` sends; we read "DM Interaction: Create" as covering them. | INFERRED | same |
| "Enterprise access is required for sending message requests" (a first message that lands as a request, not in the inbox). | VERIFIED (sentence); what counts as one is INFERRED: a DM to someone who hasn't accepted the person's DMs | migrate page |
| Testing X Chat before the cutover goes through "your X account representative"; whether every self-serve app reaches `/2/chat/*` on 2027-01-01 without a request is not said. | VERIFIED (sentence); DOCUMENTED gap | migrate page |
| X's rules for automated DMs: "Only after user DMs you first. Easy opt-out required."; bulk DMs are spam; welcome DMs to new followers are "Unsolicited, even to followers"; AI-generated replies "Cannot impersonate humans"; non-API automation is a permanent suspension. | VERIFIED | docs.x.com/developer-guidelines |

A person's own GTM use (20–60 DMs in and 10–30 out a day) costs roughly $10–30 a month at these
rates (INFERRED, as research/private/303).

## 6. What a self-hosted person can and cannot do today

**Can (INFERRED from the verified facts):**
- Read their own encrypted DMs and their history through `/2/chat/*` with their own developer app and
  user token, decrypting on their own computer with X's MIT-licensed XDK, using a connected app whose
  owner account (a second account of theirs) holds fresh keys.
- Get new DMs live over the activity stream, outbound only, no public address.
- Send a reply in a conversation the other person started, encrypted on their computer, at
  pay-per-use prices, one message at a time with their own approval.

**Cannot, or not yet:**
- Send first messages that become message requests without Enterprise access (VERIFIED sentence).
- Count on `/2/chat/*` access before 2027-01-01 without asking X (DOCUMENTED gap); during the cutover
  an account with an active legacy DM connection can get a misleading `403` on `…/keys` (VERIFIED).
- Read conversations encrypted under keys they lost (a Reset Chat, a forgotten PIN) (VERIFIED).
- Take their main account's existing X Chat keys into a program by PIN: the realm-token step isn't
  documented (DOCUMENTED gap); a connected app is the way instead.
- Know from the docs whether conversations that predate the app's connection decrypt for a connected
  app (not said; research/private/303 read an earlier version as "cannot") (DOCUMENTED gap).
- Use group key changes through connected apps (VERIFIED); with their own keys they can.
- Automate cold or bulk outreach at all, by X's rules, through any interface (VERIFIED).
- Rely on the stream after more than five minutes away (VERIFIED limit; the catch-up is ours).

## Implications for Ducter

1. **Build on `/2/chat/*`, not legacy DMs.** The legacy API ends 2026-12-31 and would be dead before
   anyone used it. The plugin targets X Chat; tests run against a fake X and a fake cipher because no
   live credential exists tonight, and the live run is owed.
2. **The server must stay up.** The stream is one long outbound connection; a server started per call
   (phase 2a) can't hold it. Phase 2b's ground is a connector server Ducter starts once, keeps, and
   restarts on a crash with backoff, in the same sandbox.
3. **It needs a place to keep state.** X rotates refresh tokens on use: a server that refreshed and
   crashed, then started again from the pasted key, would hold a dead token. A kept server gets its own
   folder that survives restarts (still the one folder it may write), removed with the plugin.
4. **Events reach Ducter through what exists.** A new DM is a new item of the server's trigger, read
   through the waiter's `event` path (D112) with a checkpoint; the server only says "something new"
   (the wake carries no content: the read goes through Ducter's own call, as Hachi's wake-by-id).
5. **The key is the person's, set up once on their own computer.** Their developer app, their token
   and the exported keys (a connected app owner's, usually) go in as one pasted key (D962's `token`),
   never into the manifest. No PIN is asked for: the documented paths don't need one.
6. **Sends are one Go card each, replies first.** X forbids automated first DMs; the plugin's send is a
   write (the broker's Go) and it refuses a first message to someone who never wrote (a message
   request), saying why.
7. **Spend is shown.** Each read and event costs a cent; the server counts the day's billable calls so
   the account card can say the day's spend (D828's pattern), owed in the UI.

## Summary

X's legacy DM endpoints end on 2026-12-31; from 2027-01-01 `/2/chat/*` (X Chat) is the only DM API.
Messages are end-to-end encrypted on the client with X's Chat XDK (the Node server package is MIT, no
dependencies, a WASM engine); a person uses a user-context OAuth 2.0 token from their own developer app,
and keys either of a connected app's owner account or of an account that never used X Chat (how a
program unlocks an existing account's keys by PIN is not documented). New DMs arrive as
ciphertext `chat.received` events through a webhook or the app-only activity stream (5 minutes of
backfill, one consumer per app). Pay-per-use: about $0.01 a read or received event and $0.015 a send.
Enterprise is required for message requests, and X's rules forbid automated cold and bulk DMs. So a
self-hosted person can read their DMs live and send reviewed replies today; Ducter needs a connector
server that stays up, keeps its own state, and wakes Ducter through the existing event path.

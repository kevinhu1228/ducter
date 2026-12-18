# X Chat (a Ducter connector plugin)

Your own X direct messages in Ducter: the partner reads them on your computer, hears new ones as they
arrive, and drafts replies; each reply goes out only after you say Go on its card. Built on X's
official X Chat API (`/2/chat/*`), the only DM API after 2026-12-31, with X's own Chat SDK doing the
encryption here. Facts and limits: `research/315-x-chat-api.md`. Design: `design/plugins.md` (phase 2b).

**Status: preview, not yet run against X.** Everything below is tested against a stand-in X and a
stand-in cipher; the first live run is owed.

## What it does and doesn't

- Reads: your conversations, a conversation's latest messages, today's X spend.
- Hears: new messages over X's activity stream, an outbound connection (no public address needed).
- Sends: one message per Go, only into a conversation where the other person wrote first. X's rules
  allow an app's DM only after they wrote first, and forbid bulk and welcome DMs; first messages
  from an app need X's Enterprise access anyway.
- Costs (X's pay-per-use prices on 2026-12-11): about $0.01 a message read or received, $0.015 a send,
  billed by X to your own developer account.

## Set it up

1. A developer app of your own at developer.x.com, with pay-per-use credits, OAuth 2.0 on, and
   `http://127.0.0.1:8765/callback` as a callback address.
2. X Chat keys. X documents two ways a program may hold them, and the setup asks which:
   - **Connected apps** (the usual way): the app is owned by an account that has never opened X Chat
     (a second account of yours). Setup makes that account's keys; when you authorize the app with
     your own account, X lets it read and send your messages without your PIN.
   - **Your own keys**: only for an account that has never used X Chat.

   Setup never makes new keys for an account that already uses X Chat: that would make its old
   messages unreadable.
3. In this folder:

   ```sh
   bun install
   bun setup.ts | ducter plugin add "$PWD" --with-token
   ```

   Setup signs you in through your browser and prints one line, your key, straight to Ducter, which
   keeps it with your other keys (never in this folder). Ducter then starts the plugin's server and
   keeps it running.

Removing it (`ducter plugin remove x-chat`) stops the server and deletes its folder and its saved
sign-in. To stop X too, remove the app from your X account's connected apps.

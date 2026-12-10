// X Chat's one-time setup, run by the person in their own terminal in this folder (`bun setup.ts`),
// never by Ducter. It signs in with their own X developer app (OAuth 2.0 with PKCE, back to this
// computer), makes the X Chat keys the plugin decrypts with, and prints the key to give Ducter:
//
//   bun setup.ts | ducter plugin add "$PWD" --with-token
//
// Keys (research/315 §3). X documents two ways for a program to hold X Chat keys:
//   - connected apps: the developer app's OWNER account has its own keys, X adds them to the person's
//     key record when the person authorizes the app; the person never gives a PIN. The usual way.
//   - the account's own keys, for an account that has never used X Chat: generated and registered here.
// Registering new keys on an account that already uses X Chat would replace its identity and make its
// old messages unreadable, so this script never does; and how a program unlocks keys an account
// already has (X's PIN backup) needs a realm token X doesn't document, so that is not offered.
//
// Not yet run against X (no live credentials when it was written): the steps follow docs.x.com.
import { createHash, randomBytes } from "node:crypto";
import { createInterface } from "node:readline/promises";

const API = "https://api.x.com";
const PORT = 8765;
const REDIRECT = `http://127.0.0.1:${PORT}/callback`;
const SCOPES = "tweet.read users.read dm.read dm.write offline.access";
const say = (s: string) => void process.stderr.write(s + "\n"); // stdout carries only the key

const rl = createInterface({ input: process.stdin, output: process.stderr });
const ask = async (q: string, optional = false): Promise<string> => {
  for (;;) {
    const a = (await rl.question(q)).trim();
    if (a || optional) return a;
  }
};

const b64url = (b: Buffer) => b.toString("base64").replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");

/** One account signs in to the app in its browser; its tokens and id come back here. */
async function signIn(who: string, clientId: string, secret: string): Promise<{ userId: string; access: string; refresh: string }> {
  const verifier = b64url(randomBytes(32));
  const challenge = b64url(createHash("sha256").update(verifier).digest());
  const state = b64url(randomBytes(16));
  const url = `https://x.com/i/oauth2/authorize?${new URLSearchParams({ response_type: "code", client_id: clientId, redirect_uri: REDIRECT, scope: SCOPES, state, code_challenge: challenge, code_challenge_method: "S256" })}`;
  const code = await new Promise<string>((resolve, reject) => {
    const server = Bun.serve({
      hostname: "127.0.0.1",
      port: PORT,
      fetch(req) {
        const u = new URL(req.url);
        if (u.pathname !== "/callback") return new Response("", { status: 404 });
        server.stop();
        if (u.searchParams.get("state") !== state || !u.searchParams.get("code")) {
          reject(new Error("X's answer didn't match this sign-in; run setup.ts again"));
          return new Response("That didn't match. Close this tab and run setup.ts again.");
        }
        resolve(u.searchParams.get("code")!);
        return new Response("Signed in. You can close this tab and go back to the terminal.");
      },
    });
    say(`\nSign in as ${who} (in a browser where that account is signed in to X):\n${url}\n`);
  });
  const headers: Record<string, string> = { "content-type": "application/x-www-form-urlencoded" };
  if (secret) headers.authorization = `Basic ${btoa(`${clientId}:${secret}`)}`;
  const res = await fetch(`${API}/2/oauth2/token`, { method: "POST", headers, body: new URLSearchParams({ grant_type: "authorization_code", code, redirect_uri: REDIRECT, code_verifier: verifier, client_id: clientId }) });
  const t = (await res.json()) as { access_token?: string; refresh_token?: string; error_description?: string };
  if (!res.ok || !t.access_token || !t.refresh_token) throw new Error(`X refused the sign-in: ${t.error_description ?? res.status}`);
  const me = (await (await fetch(`${API}/2/users/me`, { headers: { authorization: `Bearer ${t.access_token}` } })).json()) as { data?: { id?: string; username?: string } };
  if (!me.data?.id) throw new Error("X didn't say who signed in");
  say(`Signed in as @${me.data.username ?? me.data.id}.`);
  return { userId: me.data.id, access: t.access_token, refresh: t.refresh_token };
}

/** Keys for an account that has never used X Chat: generated, registered, exported. */
async function freshKeys(account: { userId: string; access: string }): Promise<{ keys: string; version: string }> {
  const auth = { authorization: `Bearer ${account.access}` };
  const had = (await (await fetch(`${API}/2/users/${account.userId}/public_keys`, { headers: auth })).json()) as { data?: unknown[] };
  if (Array.isArray(had.data) && had.data.length) {
    throw new Error(
      "This account already uses X Chat. Its keys can't be taken out by a program in a way X documents, and new ones would make its old messages unreadable. Use a developer app owned by an account that has never opened X Chat (connected apps), and sign in your own account as the one whose messages Ducter reads.",
    );
  }
  const name = "@xdevplatform/chat-xdk-server";
  const sdk = (await import(name)) as { createChat(): Promise<{ generateKeypairs(): unknown; exportKeys(): Uint8Array; free?(): void }> };
  const chat = await sdk.createChat();
  const payload = chat.generateKeypairs();
  const res = await fetch(`${API}/2/users/${account.userId}/public_keys`, { method: "POST", headers: { ...auth, "content-type": "application/json" }, body: JSON.stringify(payload) });
  const j = (await res.json()) as { data?: { public_key_version?: string | number } };
  if (!res.ok || j.data?.public_key_version === undefined) throw new Error(`X didn't register the keys (${res.status})`);
  const blob = chat.exportKeys();
  const keys = Buffer.from(blob).toString("base64");
  blob.fill(0);
  chat.free?.();
  return { keys, version: String(j.data.public_key_version) };
}

try {
  say("X Chat for Ducter: one-time setup. You need your own X developer app (developer.x.com) with");
  say(`OAuth 2.0 on, ${REDIRECT} as a callback address, and pay-per-use credits.\n`);
  const clientId = await ask("The app's OAuth 2.0 Client ID: ");
  const secret = await ask("Its Client Secret (Enter if it's a public client): ", true);
  const bearer = await ask("Its Bearer Token (for live messages): ");
  const appId = await ask("Its numeric App ID: ");
  const mine = await signIn("YOUR account (the one whose messages Ducter reads)", clientId, secret);
  const sameOwner = /^y/i.test(await ask("Is that account also the app's owner? (y/n) "));
  let key: Record<string, string>;
  if (sameOwner) {
    const k = await freshKeys(mine);
    key = { user_id: mine.userId, keys: k.keys, key_version: k.version };
  } else {
    const owner = await signIn("the app's OWNER account", clientId, secret);
    const k = await freshKeys(owner);
    key = { user_id: mine.userId, keys: k.keys, key_version: k.version, client_app_id: appId, owner_id: owner.userId };
  }
  process.stdout.write(JSON.stringify({ ...key, client_id: clientId, ...(secret ? { client_secret: secret } : {}), refresh_token: mine.refresh, app_bearer: bearer }) + "\n");
  say("\nDone. That line is your key: it holds your sign-in and X Chat keys. Give it only to Ducter.");
} catch (e) {
  say(`\n${(e as Error).message}`);
  process.exitCode = 1;
} finally {
  rl.close();
}

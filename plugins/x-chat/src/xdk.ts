// The real cipher: X's Chat XDK for servers (`@xdevplatform/chat-xdk-server`, MIT, a WASM engine),
// installed in this plugin's folder by `bun install` before the folder is added. The exported keys
// (the person's own, or a connected app owner's) are loaded once per start (no PIN here, ever);
// other people's public keys and the conversations' keys are fetched through X's API when the SDK
// asks for them. research/315.
//
// Not yet run against X: written from the package's README and types (0.8.2). The live run is owed.
import type { Cipher, Plain } from "./xchat.ts";
import type { XApi, XKey } from "./x-api.ts";

const PACKAGE = "@xdevplatform/chat-xdk-server";

// The SDK's surface this file uses (from its index.d.ts / chat.d.ts), kept narrow on purpose.
interface XdkEvent {
  type: string;
  id?: string;
  senderId?: string;
  conversationId?: string;
  createdAtMsec?: number;
  content?: { contentType?: string; text?: string };
}
interface ServerChat {
  importKeys(p: { keys: Uint8Array; signingKeyVersion?: string | null }): void;
  setIdentity(p: { userId: string; signingKeyVersion: string; clientAppId?: string | null }): void;
  decryptEventsAsync(p: { events: string[] }): Promise<{ events: { event: XdkEvent }[]; errors: Record<string, string> }>;
  encryptMessageAsync(p: { conversationId: string; text: string }): Promise<{ restConversationId: string; requestBody: Record<string, unknown> }>;
}
interface Xdk {
  createChat(o: {
    resolvePublicKeys?: (userIds: string[]) => Promise<Record<string, unknown[]>>;
    resolveConversationKeys?: (conversationId: string, keyVersions: string[]) => Promise<unknown[]>;
  }): Promise<ServerChat>;
}

/** Loads the SDK from this folder; a plain sentence when `bun install` wasn't run before adding it. */
async function loadXdk(): Promise<Xdk> {
  try {
    const name = PACKAGE; // a variable: the type checker doesn't need the package installed
    return (await import(name)) as Xdk;
  } catch {
    throw new Error(`X's Chat SDK isn't in this plugin's folder: run "bun install" in the plugin's folder, then add it again`);
  }
}

export async function xdkCipher(key: XKey, api: XApi): Promise<Cipher> {
  const sdk = await loadXdk();
  const chat = await sdk.createChat({
    resolvePublicKeys: async (ids) => {
      const out: Record<string, unknown[]> = {};
      for (const id of ids) {
        try {
          const j = await api.user<{ data?: unknown[] }>("GET", `/2/users/${encodeURIComponent(id)}/public_keys`);
          if (Array.isArray(j.data)) out[id] = j.data;
        } catch {
          /* dropped: the SDK asks again on the next batch */
        }
      }
      return out;
    },
    resolveConversationKeys: async (conversationId) => {
      const j = await api.user<{ data?: unknown[] }>("GET", `/2/chat/conversations/${encodeURIComponent(conversationId)}/keys`);
      return Array.isArray(j.data) ? j.data : [];
    },
  });
  const bytes = Uint8Array.from(atob(key.keys), (c) => c.charCodeAt(0));
  chat.importKeys({ keys: bytes, signingKeyVersion: key.key_version }); // the SDK zeroes its copy
  bytes.fill(0);
  // Connected apps: the identity is the app owner's, and the SDK signs for the person who authorized
  // the app in each 1:1 (docs.x.com/xchat/chat-xdk/connected-apps).
  chat.setIdentity(key.client_app_id && key.owner_id ? { userId: key.owner_id, signingKeyVersion: key.key_version, clientAppId: key.client_app_id } : { userId: key.user_id, signingKeyVersion: key.key_version });
  return {
    async decrypt(events) {
      if (!events.length) return { events: [], failed: 0 };
      const r = await chat.decryptEventsAsync({ events });
      const out: Plain[] = r.events.map(({ event: e }) => ({
        type: e.type,
        ...(e.id ? { id: e.id } : {}),
        ...(e.senderId ? { senderId: e.senderId } : {}),
        ...(e.conversationId ? { conversationId: e.conversationId } : {}),
        ...(e.type === "message" && typeof e.content?.text === "string" ? { text: e.content.text } : {}),
        ...(e.createdAtMsec ? { createdAt: e.createdAtMsec } : {}),
      }));
      return { events: out, failed: Object.keys(r.errors ?? {}).length };
    },
    async encrypt(conversationId, text) {
      const p = await chat.encryptMessageAsync({ conversationId, text });
      return { restConversationId: p.restConversationId, requestBody: p.requestBody };
    },
  };
}

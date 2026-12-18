// The server's start, with the cipher passed in: server.ts gives X's Chat SDK, the tests a stand-in.
// Its HOME is its own state folder (Ducter keeps it across restarts); the person's key is DUCTER_KEY.
import { mcpServer, serveStdio, type ToolDef } from "./mcp.ts";
import { parseKey, XApi, type XKey } from "./x-api.ts";
import { xChat, type Cipher } from "./xchat.ts";

export const VERSION = "0.1.0";
const INSTRUCTIONS =
  "The person's own X direct messages (X Chat, end-to-end encrypted, decrypted on their computer). Read freely; message_send sends as the person, one message, only where the other side wrote first. Never use it for first messages, bulk messages or anything X's automation rules forbid.";

export async function run(cipherFor: (key: XKey, api: XApi) => Promise<Cipher>): Promise<void> {
  const stateDir = process.env.HOME ?? process.cwd();
  let why: string | undefined;
  try {
    const key = parseKey(process.env.DUCTER_KEY);
    const api = new XApi({ key, stateDir });
    const cipher = await cipherFor(key, api);
    let notify: (method: string, params: Record<string, unknown>) => void = () => {};
    const chat = xChat({ api, cipher, userId: key.user_id, stateDir, notify: (trigger) => notify("notifications/ducter/events", { trigger }) });
    notify = serveStdio(mcpServer({ name: "x-chat", version: VERSION, instructions: INSTRUCTIONS, tools: chat.tools, call: chat.call })).notify;
    chat.start();
  } catch (e) {
    why = (e as Error).message;
  }
  if (why === undefined) return;
  // It couldn't start (no key, the SDK not installed): it still answers, so the person hears why.
  const reason = why;
  const status: ToolDef = { name: "status", title: "X Chat's state", description: "Why X Chat isn't working on this computer, in a sentence.", inputSchema: { type: "object", properties: {} }, annotations: { readOnlyHint: true } };
  serveStdio(mcpServer({ name: "x-chat", version: VERSION, instructions: INSTRUCTIONS, tools: [status], call: async () => ({ error: reason }) }));
  process.stderr.write(`[x-chat] ${reason}\n`);
}

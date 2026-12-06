// A fake ChatGPT export (never real data), shaped as research/292 describes: conversations with
// the hidden custom-instructions node, the memory tool's notes (`bio`), the tasks tool's schedules
// (`automations.create`), a picture part, and one line holding a made-up key. Used by the card's
// tests and by the demo home the shots are taken from.

const t = (s: string) => Date.parse(s) / 1000;

function conv(title: string, at: string, messages: Record<string, unknown>[]) {
  const mapping: Record<string, unknown> = { root: { id: "root", message: null, parent: null, children: messages.length ? ["n0"] : [] } };
  messages.forEach((m, i) => {
    mapping[`n${i}`] = { id: `n${i}`, message: { id: `m${i}`, create_time: t(at) + i, ...m }, parent: i ? `n${i - 1}` : "root", children: i + 1 < messages.length ? [`n${i + 1}`] : [] };
  });
  return { title, create_time: t(at), update_time: t(at) + messages.length, mapping, current_node: messages.length ? `n${messages.length - 1}` : "root", conversation_id: title };
}
const user = (text: string, picture = false) => ({ author: { role: "user" }, recipient: "all", content: { content_type: picture ? "multimodal_text" : "text", parts: [...(picture ? [{ content_type: "image_asset_pointer", asset_pointer: "file-service://file-fake" }] : []), text] } });
const reply = (text: string) => ({ author: { role: "assistant" }, recipient: "all", content: { content_type: "text", parts: [text] } });
const bio = (text: string) => ({ author: { role: "assistant" }, recipient: "bio", content: { content_type: "text", parts: [text] } });
const task = (a: Record<string, unknown>) => ({ author: { role: "assistant" }, recipient: "automations.create", content: { content_type: "code", text: JSON.stringify(a) } });
const instructions = (profile: string, how: string) => ({
  author: { role: "user" },
  content: { content_type: "user_editable_context", user_profile: `The user provided the following information about themselves.\nUser profile:\n\`\`\`${profile}\`\`\``, user_instructions: `The user provided the additional info about how they would like you to respond:\n\`\`\`${how}\`\`\`` },
  metadata: { is_visually_hidden_from_conversation: true },
});

/** The conversations list of a year with ChatGPT: notes, instructions, three scheduled tasks. */
export function fakeChatGptConversations(): unknown[] {
  return [
    conv("Something quick without meat", "2025-03-02T10:00:00Z", [user("Something quick for dinner without meat?"), bio("Is vegetarian."), reply("Try a chickpea curry.")]),
    conv("Mia's recital week", "2025-09-14T08:00:00Z", [
      instructions("I teach high-school chemistry in Hangzhou. My daughter Mia is nine and plays violin.", "Answer in Chinese unless I write English. Keep short answers short, no bullet lists."),
      user("Help me plan Mia's recital week", true),
      bio("Has a daughter named Mia (9) who plays violin; her recital is in late September."),
      bio("Teaches chemistry at a high school in Hangzhou."),
      bio("Their email password: Xq7vR2mP9kLw4tZbFAKE"),
      task({ title: "Morning news", prompt: "Give me three headlines about science education, in Chinese.", schedule: "BEGIN:VEVENT\nRRULE:FREQ=DAILY;BYHOUR=8;BYMINUTE=0\nEND:VEVENT" }),
      task({ title: "Violin practice check", prompt: "Remind me to ask Mia about violin practice.", schedule: "BEGIN:VEVENT\nRRULE:FREQ=WEEKLY;BYDAY=MO,WE,FR;BYHOUR=18;BYMINUTE=30\nEND:VEVENT" }),
      task({ title: "Water the plants", prompt: "Remind me to water the balcony plants.", schedule: "BEGIN:VEVENT\nRRULE:FREQ=WEEKLY;INTERVAL=2;BYDAY=SA;BYHOUR=9\nEND:VEVENT" }),
      reply("Here's a plan for the week."),
    ]),
    conv("Lab safety slides", "2026-10-20T13:00:00Z", [user("Make my lab safety slides shorter"), bio("Prefers slides with one idea each and large type."), reply("Here is a tighter version.")]),
  ];
}

/** An export with conversations but nothing to bring (no notes, no instructions, no tasks). */
export function emptyChatGptConversations(): unknown[] {
  return [conv("Translate a sentence", "2026-01-05T09:00:00Z", [user("Translate 'good morning' into French"), reply("Bonjour.")])];
}

/** A zip with every entry stored (no compression): enough for the reader, which never checks the CRC. */
export function storedZip(files: Record<string, string>): Uint8Array {
  const enc = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  for (const [name, text] of Object.entries(files)) {
    const n = enc.encode(name);
    const d = enc.encode(text);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint32(18, d.length, true);
    local.setUint32(22, d.length, true);
    local.setUint16(26, n.length, true);
    chunks.push(new Uint8Array(local.buffer), n, d);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true);
    c.setUint16(6, 20, true);
    c.setUint32(20, d.length, true);
    c.setUint32(24, d.length, true);
    c.setUint16(28, n.length, true);
    c.setUint32(42, offset, true);
    central.push(new Uint8Array(c.buffer), n);
    offset += 30 + n.length + d.length;
  }
  const size = central.reduce((s, c) => s + c.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, Object.keys(files).length, true);
  end.setUint16(10, Object.keys(files).length, true);
  end.setUint32(12, size, true);
  end.setUint32(16, offset, true);
  const all = [...chunks, ...central, new Uint8Array(end.buffer)];
  const out = new Uint8Array(all.reduce((s, c) => s + c.length, 0));
  let p = 0;
  for (const c of all) out.set(c, p), (p += c.length);
  return out;
}

/** The export as ChatGPT emails it: a zip with the conversations, the account file and a picture. */
export function fakeChatGptZip(list: unknown[] = fakeChatGptConversations()): Uint8Array {
  return storedZip({ "conversations.json": JSON.stringify(list), "user.json": JSON.stringify({ id: "user-fake" }), "file-fake.png": "never read" });
}

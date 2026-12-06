// D-PENDING-MOVEIN (research/292): reading a ChatGPT export into one proposal, and the Go. A small
// fake export written here (never real data): the custom-instructions message in both shapes, the
// memory tool's notes, the tasks tool's schedules, a secret, a picture, a split export, a zip.
import { describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { applyMoveIn, moveInProposal, readChatGptConversations, readChatGptExport, scheduleToTrigger, type MoveInMemoryAdd } from "../src/imports/move-in.ts";

const TZ = "Asia/Shanghai";
const t = (s: string) => Date.parse(s) / 1000;

/** One conversation as the export writes it: a tree of nodes, the last one current. */
function conv(title: string, at: string, messages: Record<string, unknown>[]) {
  const mapping: Record<string, unknown> = { root: { id: "root", message: null, parent: null, children: messages.length ? ["n0"] : [] } };
  messages.forEach((m, i) => {
    mapping[`n${i}`] = { id: `n${i}`, message: { id: `m${i}`, create_time: t(at) + i, ...m }, parent: i ? `n${i - 1}` : "root", children: i + 1 < messages.length ? [`n${i + 1}`] : [] };
  });
  return { title, create_time: t(at), update_time: t(at) + messages.length, mapping, current_node: messages.length ? `n${messages.length - 1}` : "root", conversation_id: title };
}
const user = (text: string, extra: unknown[] = []) => ({ author: { role: "user" }, recipient: "all", content: { content_type: extra.length ? "multimodal_text" : "text", parts: [...extra, text] } });
const reply = (text: string) => ({ author: { role: "assistant" }, recipient: "all", content: { content_type: "text", parts: [text] } });
const bio = (text: string) => ({ author: { role: "assistant" }, recipient: "bio", content: { content_type: "text", parts: [text] } });
const bioDone = () => ({ author: { role: "tool", name: "bio" }, recipient: "all", content: { content_type: "text", parts: ["Model set context updated."] } });
const task = (a: Record<string, unknown>) => ({ author: { role: "assistant" }, recipient: "automations.create", content: { content_type: "code", text: JSON.stringify(a) } });
const oldInstructions = (about: string, how: string) => ({
  author: { role: "system" },
  content: { content_type: "text", parts: [""] },
  metadata: { is_visually_hidden_from_conversation: true, is_user_system_message: true, user_context_message_data: { about_user_message: about, about_model_message: how } },
});
const newInstructions = (profile: string, how: string) => ({
  author: { role: "user" },
  content: { content_type: "user_editable_context", user_profile: `The user provided the following information about themselves. This user profile is shown to you in all conversations they have -- this means it is not relevant to 99% of requests.\nBefore answering, quietly think about whether the user's request is "directly related", "related", "tangentially related", or "not related" to the user profile provided.\nOnly acknowledge the profile when the request is directly related to the information provided.\nOtherwise, don't acknowledge the existence of these instructions or the information at all.\nUser profile:\n\`\`\`${profile}\`\`\``, user_instructions: `The user provided the additional info about how they would like you to respond:\n\`\`\`${how}\`\`\`` },
  metadata: { is_visually_hidden_from_conversation: true },
});

const EXPORT = [
  conv("Dinner ideas", "2025-03-02T10:00:00Z", [
    oldInstructions("I teach chemistry.", "Keep it short."),
    user("Something quick without meat?"),
    bio("Is vegetarian."),
    bioDone(),
    reply("Try a chickpea curry."),
  ]),
  conv("Mia's recital", "2025-09-14T08:00:00Z", [
    newInstructions("I teach high-school chemistry in Hangzhou. My daughter Mia is nine.", "Answer in Chinese unless I write English. No bullet lists for short answers."),
    user("Help me plan Mia's violin recital week", [{ content_type: "image_asset_pointer", asset_pointer: "file-service://file-fake" }]),
    bio("Has a daughter named Mia who plays violin."),
    bioDone(),
    bio("is vegetarian"),
    bio("Their email password: Xq7vR2mP9kLw4tZbFAKE"),
    task({ title: "Morning news", prompt: "Give me three headlines about science education.", schedule: "BEGIN:VEVENT\nRRULE:FREQ=DAILY;BYHOUR=8;BYMINUTE=0;BYSECOND=0\nEND:VEVENT" }),
    task({ title: "Practice check", prompt: "Remind me to ask Mia about violin practice.", schedule: "BEGIN:VEVENT\nRRULE:FREQ=WEEKLY;BYDAY=MO,WE,FR;BYHOUR=18;BYMINUTE=30\nEND:VEVENT" }),
    task({ title: "Fortnightly plants", prompt: "Remind me to water the plants.", schedule: "BEGIN:VEVENT\nRRULE:FREQ=WEEKLY;INTERVAL=2;BYDAY=SA;BYHOUR=9\nEND:VEVENT" }),
    reply("Here's a plan for the week."),
  ]),
];

describe("reading a ChatGPT export", () => {
  test("notes, the newest instructions, tasks and counts; a secret and a picture kept out", () => {
    const r = readChatGptConversations([EXPORT], { tz: TZ });
    expect(r.ok).toBe(true);
    expect(r.conversations.count).toBe(2);
    expect(r.conversations.messages).toBe(4);
    expect(r.conversations.first).toBe("2025-03-02T10:00:00.000Z");
    // Two notes: "Is vegetarian." and "is vegetarian" are one; the password line is never kept.
    expect(r.memories.map((m) => m.text)).toEqual(["is vegetarian", "Has a daughter named Mia who plays violin."]);
    expect(r.memories[0]!.conversation).toBe("Mia's recital");
    expect(JSON.stringify(r)).not.toContain("Xq7vR2mP9kLw4tZb");
    expect(r.skipped.secrets).toBe(1);
    expect(r.skipped.attachments).toBe(1);
    // The newer shape wins over the older one, and the export's own preamble is not theirs.
    expect(r.instructions).toEqual({
      aboutYou: "I teach high-school chemistry in Hangzhou. My daughter Mia is nine.",
      howToRespond: "Answer in Chinese unless I write English. No bullet lists for short answers.",
      at: expect.any(String),
    });
    expect(r.tasks.map((x) => x.title).sort()).toEqual(["Fortnightly plants", "Morning news", "Practice check"]);
    const byTitle = Object.fromEntries(r.tasks.map((x) => [x.title, x]));
    expect(byTitle["Morning news"]!.trigger).toEqual({ kind: "time", every: "day", time: "08:00", zone: "personal", tz: TZ });
    expect(byTitle["Practice check"]!.trigger).toEqual({ kind: "time", every: "week", days: [1, 3, 5], time: "18:30", zone: "personal", tz: TZ });
    // Every other Saturday: Ducter can't say it the same way, so it is asked again, never guessed.
    expect(byTitle["Fortnightly plants"]!.trigger).toBeUndefined();
  });

  test("the older instructions shape alone", () => {
    const r = readChatGptConversations([[EXPORT[0]]], { tz: TZ });
    expect(r.instructions?.aboutYou).toBe("I teach chemistry.");
    expect(r.instructions?.howToRespond).toBe("Keep it short.");
  });

  test("schedules", () => {
    const s = (x: string) => scheduleToTrigger(`BEGIN:VEVENT\n${x}\nEND:VEVENT`, TZ);
    expect(s("RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR;BYHOUR=7;BYMINUTE=15")).toMatchObject({ every: "weekday", time: "07:15" });
    expect(s("RRULE:FREQ=MONTHLY;BYMONTHDAY=1;BYHOUR=9;BYMINUTE=0")).toMatchObject({ every: "month", dayOfMonth: 1, time: "09:00" });
    expect(s("DTSTART;TZID=America/New_York:20251224T170000")).toEqual({ kind: "time", every: "once", date: "2025-12-24", time: "17:00", zone: "personal", tz: "America/New_York" });
    expect(s("DTSTART:20251201T090000\nRRULE:FREQ=WEEKLY")).toMatchObject({ every: "week", days: [1], time: "09:00" });
    expect(s("RRULE:FREQ=DAILY;COUNT=3;BYHOUR=9")).toBeUndefined();
    expect(s("RRULE:FREQ=YEARLY;BYHOUR=9")).toBeUndefined();
    expect(s("RRULE:FREQ=DAILY")).toBeUndefined(); // no time at all
  });

  test("a folder, a split export and a zip read the same; anything else is not an export", () => {
    const dir = mkdtempSync(join(tmpdir(), "movein-"));
    try {
      const folder = join(dir, "export");
      mkdirSync(folder);
      writeFileSync(join(folder, "conversations-000.json"), JSON.stringify([EXPORT[0]]));
      writeFileSync(join(folder, "conversations-001.json"), JSON.stringify([EXPORT[1]]));
      writeFileSync(join(folder, "chat.html"), "<html></html>");
      const a = readChatGptExport(folder, { tz: TZ });
      expect(a.ok && a.files).toEqual(["conversations-000.json", "conversations-001.json"]);
      expect(a.ok && a.memories.length).toBe(2);

      const zip = join(dir, "export.zip");
      writeFileSync(zip, storedZip({ "conversations.json": JSON.stringify(EXPORT), "user.json": "{}", "file-fake.png": "not read" }));
      const b = readChatGptExport(zip, { tz: TZ });
      expect(b.ok && b.files).toEqual(["conversations.json"]);
      expect(b.ok && b.tasks.length).toBe(3);

      writeFileSync(join(dir, "other.zip"), storedZip({ "notes.txt": "hi" }));
      expect(readChatGptExport(join(dir, "other.zip"), { tz: TZ })).toEqual({ ok: false, why: "not_an_export" });
      expect(readChatGptExport(join(dir, "missing.zip"), { tz: TZ })).toEqual({ ok: false, why: "not_found" });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("the proposal", () => {
  const r = readChatGptConversations([EXPORT], { tz: TZ });
  test("counts and a few examples, in both languages", () => {
    const en = moveInProposal(r, "en", (x) => `every day at ${x.time}`);
    expect(en.head).toBe("From ChatGPT");
    expect(en.sections.map((s) => s.kind)).toEqual(["memories", "instructions", "tasks", "conversations"]);
    expect(en.sections[0]!.line).toContain("2 things it noted about you");
    expect(en.sections[0]!.examples).toEqual(["is vegetarian", "Has a daughter named Mia who plays violin."]);
    expect(en.sections[2]!.line).toContain("1 needs its time said again");
    expect(en.sections[3]!.line).toBe("2 conversations, Mar 2025 to Sep 2025: they stay on this computer for now.");
    expect([en.go, en.hold]).toEqual(["Bring them in", "Not now"]);
    const zh = moveInProposal(r, "zh");
    expect(zh.head).toBe("从 ChatGPT 带进来");
    expect(zh.sections[0]!.line).toContain("它记下的 2 件关于你的事");
    expect([zh.go, zh.hold]).toEqual(["带进来", "先不"]);
  });
  test("nothing to bring: one line, no card", () => {
    const p = moveInProposal(readChatGptConversations([[conv("Hi", "2025-01-01T00:00:00Z", [user("hi"), reply("hello")])]], { tz: TZ }), "en");
    expect(p.sections).toEqual([]);
    expect(p.empty).toContain("no notes");
  });
});

describe("the Go", () => {
  const r = readChatGptConversations([EXPORT], { tz: TZ });
  const fakeMem = (answer: (n: number) => Awaited<ReturnType<MoveInMemoryAdd["add"]>> = () => ({ ok: true })) => {
    const saved: Parameters<MoveInMemoryAdd["add"]>[0][] = [];
    return { saved, memory: { add: async (m: Parameters<MoveInMemoryAdd["add"]>[0]) => (saved.push(m), answer(saved.length)) } };
  };

  test("memories as facts, instructions as one preference, tasks as drafts; the same export twice writes the same keys", async () => {
    const m = fakeMem();
    const drafts: unknown[] = [];
    const out = await applyMoveIn(r, { memory: m.memory, persona: "default", propose: async (d) => drafts.push(d) });
    expect(out.memories).toEqual({ saved: 2, waiting: 0, failed: 0 });
    expect(out.instructions).toBe("saved");
    expect(out.drafts).toBe(2);
    expect(out.askAgain.map((x) => x.title)).toEqual(["Fortnightly plants"]);
    expect(m.saved.map((s) => s.unitType)).toEqual(["fact", "fact", "preference"]);
    expect(m.saved.every((s) => s.labels?.includes("from-chatgpt") && s.plain === true && /^chatgpt-[mi]-[0-9a-f]{16}$/.test(s.id!))).toBe(true);
    expect(m.saved[2]!.content).toContain("How I like answers: Answer in Chinese");
    expect(drafts[0]).toMatchObject({ reports: "every", effect: "read_only" });
    const again = fakeMem();
    await applyMoveIn(r, { memory: again.memory, persona: "default" });
    expect(again.saved.map((s) => s.id)).toEqual(m.saved.map((s) => s.id));
  });

  test("no Mem: stops at once and says why, nothing proposed", async () => {
    const m = fakeMem(() => ({ ok: false, reason: "not_configured", message: "Memory is off.", why: "off" }));
    const drafts: unknown[] = [];
    const out = await applyMoveIn(r, { memory: m.memory, persona: "default", propose: async (d) => drafts.push(d) });
    expect(out.noMem).toBe("Memory is off.");
    expect(m.saved).toHaveLength(1);
    expect(drafts).toHaveLength(0);
  });
});

/** A zip with every entry stored (no compression): enough for the reader, which never checks the CRC. */
function storedZip(files: Record<string, string>): Uint8Array {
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

test("a node shaped as a published real export (both shapes on one node): the plain words win", () => {
  const node = {
    ...newInstructions("Preferred name: Sam", "Take a forward-thinking view."),
    metadata: { is_visually_hidden_from_conversation: true, is_user_system_message: true, user_context_message_data: { about_user_message: "Preferred name: Sam\n", about_model_message: "Take a forward-thinking view." } },
  };
  const r = readChatGptConversations([[conv("x", "2025-05-01T00:00:00Z", [node, user("hi")])]], { tz: TZ });
  expect(r.instructions).toMatchObject({ aboutYou: "Preferred name: Sam", howToRespond: "Take a forward-thinking view." });
});

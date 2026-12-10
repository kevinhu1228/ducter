// D959 (research/292 §2): reading a Claude.ai export into the same proposal as
// ChatGPT's, and the Go. A fake export (fake-claude-export.ts), never real data and never the real
// Mem: what Claude remembers split at its headings into facts, each project's instructions and
// memory as one fact (never a preference), the starter and empty projects left out, the account
// file never opened, a secret kept out, and ChatGPT's export still told apart.
import { afterAll, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { applyMoveIn, moveInProposal, projectNote, MOVE_IN_TEXT_MAX, type MoveInMemoryAdd } from "../src/imports/move-in.ts";
import { exportFrom, memorySections, readClaudeFiles, readMoveInExport } from "../src/imports/move-in-claude.ts";
import { CLAUDE_MEMORY, fakeClaudeConversations, fakeClaudeMemories, fakeClaudeProjects, fakeClaudeUsers, fakeClaudeZip } from "./fake-claude-export.ts";
import { fakeChatGptZip } from "./fake-chatgpt-export.ts";

const TZ = "Asia/Shanghai";
const dir = mkdtempSync(join(tmpdir(), "ducter-claude-export-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const files = (o: { memories?: unknown; projects?: unknown } = {}) => [
  { name: "conversations.json", json: fakeClaudeConversations() },
  { name: "memories.json", json: o.memories ?? fakeClaudeMemories() },
  { name: "projects.json", json: o.projects ?? fakeClaudeProjects() },
];

type Add = Parameters<MoveInMemoryAdd["add"]>[0];
function fakeMem(answer?: (m: Add) => Awaited<ReturnType<MoveInMemoryAdd["add"]>>) {
  const saved: Add[] = [];
  const memory: MoveInMemoryAdd = {
    async add(m) {
      saved.push(m);
      return answer ? answer(m) : { ok: true };
    },
  };
  return { saved, memory };
}

describe("telling the exports apart", () => {
  test("by their files, and a lone conversations file by its shape", () => {
    expect(exportFrom(["conversations.json", "memories.json", "projects.json", "users.json"])).toBe("claude");
    expect(exportFrom(["memories.json"])).toBe("claude");
    expect(exportFrom(["conversations.json", "users.json"])).toBe("claude");
    expect(exportFrom(["conversations.json", "user.json", "file-x.png"])).toBe("chatgpt");
    expect(exportFrom(["users.json"])).toBeUndefined();
    expect(exportFrom(["notes.txt"])).toBeUndefined();
    expect(exportFrom(["conversations.json"], () => JSON.stringify(fakeClaudeConversations()))).toBe("claude");
    expect(exportFrom(["conversations.json"], () => '[{"title":"x","mapping":{}}]')).toBe("chatgpt");
  });
});

describe("what Claude remembers, in sections", () => {
  test("one per heading, the heading its title; a bare heading is nothing", () => {
    const s = memorySections(CLAUDE_MEMORY);
    expect(s.map((x) => x.title)).toEqual(["Work context", "Personal context", "Top of mind", "Brief history"]);
    expect(s[0]!.text).toStartWith("**Work context**\n\nLin is a product designer");
    expect(memorySections("# Only a heading")).toEqual([]);
    expect(memorySections("## Work\nDesigns furniture.")).toEqual([{ title: "Work", text: "## Work\nDesigns furniture." }]);
  });

  test("no headings: one per paragraph; a long section cut at paragraphs, each within the kept maximum", () => {
    expect(memorySections("Likes tea.\n\nRuns on weekends.").map((x) => x.text)).toEqual(["Likes tea.", "Runs on weekends."]);
    const long = `**Notes**\n\n${Array.from({ length: 40 }, (_, i) => `Paragraph ${i} ${"word ".repeat(20)}`).join("\n\n")}`;
    const s = memorySections(long);
    expect(s.length).toBeGreaterThan(1);
    expect(s.every((x) => x.title === "Notes" && x.text.length <= MOVE_IN_TEXT_MAX)).toBe(true);
    expect(s.map((x) => x.text).join("\n\n")).toContain("Paragraph 39");
  });
});

describe("reading a Claude.ai export", () => {
  test("memory sections, projects with their instructions and memory, counts; starter and empty projects out", () => {
    const r = readClaudeFiles(files());
    expect(r.from).toBe("claude");
    expect(r.memories.map((m) => m.title)).toEqual(["Work context", "Personal context", "Top of mind", "Brief history"]);
    expect(r.instructions).toBeUndefined();
    expect(r.tasks).toEqual([]);
    expect(r.projects!.map((p) => p.name)).toEqual(["Meetup talk", "Shop redesign"]);
    const shop = r.projects!.find((p) => p.name === "Shop redesign")!;
    expect(shop.instructions).toStartWith("Answer as a senior UX reviewer.");
    expect(shop.memory).toContain("Checkout flow is in review");
    expect(shop.docs).toEqual(["brand-guide.md"]);
    expect(r.projects!.find((p) => p.name === "Meetup talk")!.instructions).toBeUndefined();
    expect(r.conversations).toMatchObject({ count: 2, messages: 4, first: "2025-11-03T07:12:00.000Z", last: "2026-10-21T13:30:00.000Z" });
    expect(r.skipped.attachments).toBe(2);
    // The knowledge file's words are never kept.
    expect(JSON.stringify(r)).not.toContain("never brought");
  });

  test("a section or a project instruction holding a secret is kept out whole", () => {
    const memories = fakeClaudeMemories(`${CLAUDE_MEMORY}\n\n**Accounts**\n\nHer email password: Xq7vR2mP9kLw4tZbFAKE`);
    const projects = [{ ...fakeClaudeProjects()[0]!, prompt_template: "Sign in to the shop admin. The password: Xq7vR2mP9kLw4tZbFAKE" }];
    const r = readClaudeFiles(files({ memories, projects }));
    expect(r.memories.map((m) => m.title)).not.toContain("Accounts");
    expect(r.projects!.find((p) => p.name === "Shop redesign")!.instructions).toBeUndefined();
    expect(r.skipped.secrets).toBe(2);
    expect(JSON.stringify(r)).not.toContain("Xq7vR2mP9kLw4tZb");
  });

  test("the zip, its folder and its memories.json alone; users.json never opened", () => {
    const zip = join(dir, "data-2026-12-08.zip");
    writeFileSync(zip, fakeClaudeZip());
    const a = readMoveInExport(zip, { tz: TZ });
    if (!a.ok) throw new Error(a.why);
    expect(a.from).toBe("claude");
    expect(a.files).toEqual(["conversations.json", "memories.json", "projects.json"]);
    expect(a.memories).toHaveLength(4);

    const folder = join(dir, "unzipped");
    mkdirSync(folder);
    writeFileSync(join(folder, "conversations.json"), JSON.stringify(fakeClaudeConversations()));
    writeFileSync(join(folder, "memories.json"), JSON.stringify(fakeClaudeMemories()));
    writeFileSync(join(folder, "projects.json"), JSON.stringify(fakeClaudeProjects()));
    // Not JSON at all: were it opened, the read would fail.
    writeFileSync(join(folder, "users.json"), "{ not json");
    const b = readMoveInExport(folder, { tz: TZ });
    expect(b.ok && b.from === "claude" && b.projects!.length === 2).toBe(true);

    const lone = join(dir, "media-1");
    writeFileSync(lone, JSON.stringify(fakeClaudeMemories()));
    const c = readMoveInExport(lone, { tz: TZ, name: "memories.json" });
    if (!c.ok) throw new Error(c.why);
    expect(c.memories).toHaveLength(4);
    // Without projects.json, a project's memory is kept unnamed; the card says so in its own language.
    expect(c.projects!.map((p) => p.name)).toEqual(["", ""]);
    const zhCard = moveInProposal(c, "zh").sections.find((x) => x.kind === "projects")!;
    expect(zhCard.examples.every((x) => x.startsWith("一个 Claude.ai 项目"))).toBe(true);
    expect(moveInProposal(c, "en").sections.find((x) => x.kind === "projects")!.examples[0]).toStartWith("A Claude.ai project");
    expect(projectNote(c.projects![0]!).title).toBe("A Claude.ai project");
    expect(fakeClaudeUsers()[0]!.email_address).toEndWith(".invalid");
  });

  test("ChatGPT's zip still reads as ChatGPT's", () => {
    const zip = join(dir, "chatgpt.zip");
    writeFileSync(zip, fakeChatGptZip());
    const r = readMoveInExport(zip, { tz: TZ });
    expect(r.ok && r.from).toBe("chatgpt");
  });

  test("a memories.json that is broken says so", () => {
    const zip = join(dir, "broken.zip");
    writeFileSync(zip, fakeClaudeZip({ memories: undefined }).slice(0, 10));
    expect(readMoveInExport(zip, { tz: TZ }).ok).toBe(false);
  });
});

describe("the proposal", () => {
  const r = readClaudeFiles(files());
  test("in English: Claude.ai named, its memory, its projects, its conversations", () => {
    const p = moveInProposal(r, "en");
    expect(p.head).toBe("From Claude.ai");
    expect(p.sections.map((s) => s.kind)).toEqual(["memories", "projects", "conversations"]);
    expect(p.sections[0]!.line).toBe("4 parts of what it remembered about you: they go to your memory, as written then.");
    expect(p.sections[0]!.examples[0]).toStartWith("Work context: Lin is a product designer");
    expect(p.sections[0]!.examples[2]).toStartWith("Top of mind: Preparing a talk");
    expect(p.sections[1]!.line).toBe("2 projects: what you asked it to do there and what it remembered there go to your memory, one note per project.");
    expect(p.sections[1]!.examples).toEqual(["Meetup talk: A 20-minute talk on accessible colour palettes. Key learnings: The audience is…", "Shop redesign: Answer as a senior UX reviewer. Product names stay in English; everything else…"]);
    expect(p.sections[2]!.line).toBe("2 conversations, Nov 2025 to Oct 2026: they stay on this computer for now.");
    expect(p.go).toBe("Bring them in");
  });
  test("in Chinese, and the nothing-found line", () => {
    const p = moveInProposal(r, "zh");
    expect(p.head).toBe("从 Claude.ai 带进来");
    expect(p.sections[0]!.line).toBe("它记得的关于你的 4 段：放进你的记忆，照当时写下的样子。");
    expect(p.sections[1]!.line).toBe("2 个项目：你让它在里面怎么做、它在里面记得的，放进你的记忆，每个项目一条。");
    const none = readClaudeFiles([{ name: "conversations.json", json: fakeClaudeConversations() }]);
    expect(moveInProposal(none, "zh").empty).toBe("这份导出里没有可以带进来的记忆或项目说明。");
    expect(moveInProposal(none, "en").empty).toBe("That export holds no memory or project instructions to bring in.");
  });
});

describe("the Go", () => {
  const r = readClaudeFiles(files());
  test("sections as facts, each project one fact (never a preference); twice writes the same keys", async () => {
    const m = fakeMem();
    const out = await applyMoveIn(r, { memory: m.memory, persona: "default" });
    expect(out.memories).toEqual({ saved: 4, waiting: 0, failed: 0 });
    expect(out.projects).toEqual({ saved: 2, waiting: 0, failed: 0 });
    expect(out.instructions).toBe("none");
    expect(m.saved.every((s) => s.unitType === "fact" && s.labels?.[0] === "from-claude" && s.plain === true && /^claude-[mp]-[0-9a-f]{16}$/.test(s.id!))).toBe(true);
    expect(m.saved[0]!.title).toBe("Work context");
    const shop = m.saved.find((s) => s.title === "Claude.ai project: Shop redesign")!;
    expect(shop.labels).toEqual(["from-claude", "claude-project"]);
    expect(shop.content).toContain('My Claude.ai project "Shop redesign": The studio\'s new online shop.');
    expect(shop.content).toContain("What I asked Claude to do in it:\nAnswer as a senior UX reviewer.");
    expect(shop.content).toContain("What Claude remembered there:\n**Purpose**");
    expect(shop.content).toContain("Its knowledge files (not brought over): brand-guide.md");
    const again = fakeMem();
    await applyMoveIn(r, { memory: again.memory, persona: "default" });
    expect(again.saved.map((s) => s.id)).toEqual(m.saved.map((s) => s.id));
  });

  test("no Mem: stops at once and says why", async () => {
    const m = fakeMem(() => ({ ok: false, reason: "not_configured", message: "Memory is off.", why: "off" }));
    const out = await applyMoveIn(r, { memory: m.memory, persona: "default" });
    expect(out.noMem).toBe("Memory is off.");
    expect(m.saved).toHaveLength(1);
  });
});

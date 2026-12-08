// D-PENDING-CLAUDEAIIN: a fake Claude.ai export, shaped as research/292 §2 describes a real one
// (conversations.json, memories.json, projects.json, users.json). Every word is invented for the
// tests; no one's real data.
import { storedZip } from "./fake-chatgpt-export.ts";

export const CLAUDE_MEMORY = `**Work context**

Lin is a product designer at a small furniture studio in Chengdu, leading the redesign of their online shop. She works mostly in Figma and reviews copy in both Chinese and English.

**Personal context**

Lin is learning to bake sourdough and keeps a starter called Bao. She runs on weekend mornings along the Jinjiang river.

**Top of mind**

- Preparing a talk on accessible colour palettes for a design meetup in January
- Choosing a new tent for a spring camping trip in Siguniang

**Brief history**

Earlier in the year Lin asked for help comparing standing desks and planning a week in Kyoto.`;

export function fakeClaudeConversations() {
  return [
    {
      uuid: "c0f1a2b3-0000-4000-8000-000000000001",
      name: "Sourdough schedule",
      created_at: "2025-11-03T07:12:00.000000Z",
      updated_at: "2025-11-03T07:40:00.000000Z",
      account: { uuid: "a0000000-0000-4000-8000-00000000fake" },
      chat_messages: [
        { uuid: "m1", sender: "human", text: "My starter peaks at about 6 hours. When should I mix?", content: [{ type: "text", text: "My starter peaks at about 6 hours. When should I mix?" }], attachments: [], files: [], created_at: "2025-11-03T07:12:00.000000Z" },
        { uuid: "m2", sender: "assistant", text: "Mix about an hour before the peak.", content: [{ type: "text", text: "Mix about an hour before the peak." }], attachments: [], files: [], created_at: "2025-11-03T07:12:20.000000Z" },
      ],
    },
    {
      uuid: "c0f1a2b3-0000-4000-8000-000000000002",
      name: "Palette contrast check",
      created_at: "2026-10-21T13:02:00.000000Z",
      updated_at: "2026-10-21T13:30:00.000000Z",
      account: { uuid: "a0000000-0000-4000-8000-00000000fake" },
      chat_messages: [
        { uuid: "m3", sender: "human", text: "Is this terracotta readable on cream?", content: [{ type: "text", text: "Is this terracotta readable on cream?" }], attachments: [{ file_name: "palette.txt", extracted_content: "never read" }], files: [{ file_name: "swatch.png" }], created_at: "2026-10-21T13:02:00.000000Z" },
        { uuid: "m4", sender: "assistant", text: "", content: [{ type: "thinking", thinking: "contrast ratio" }, { type: "text", text: "It reaches 4.8:1, fine for body text." }], attachments: [], files: [], created_at: "2026-10-21T13:02:30.000000Z" },
      ],
    },
  ];
}

export const PROJECT_SHOP = "p0000000-0000-4000-8000-000000000001";
export const PROJECT_TALK = "p0000000-0000-4000-8000-000000000002";

export function fakeClaudeProjects() {
  return [
    {
      uuid: PROJECT_SHOP,
      name: "Shop redesign",
      description: "The studio's new online shop",
      is_private: true,
      is_starter_project: false,
      prompt_template: "Answer as a senior UX reviewer. Product names stay in English; everything else in Chinese. Point out accessibility problems first.",
      created_at: "2026-03-10T09:00:00.000000Z",
      updated_at: "2026-11-02T10:00:00.000000Z",
      docs: [{ uuid: "d1", filename: "brand-guide.md", content: "never brought", created_at: "2026-03-10T09:05:00.000000Z" }],
    },
    {
      uuid: PROJECT_TALK,
      name: "Meetup talk",
      description: "",
      is_private: true,
      is_starter_project: false,
      prompt_template: "",
      created_at: "2026-10-01T09:00:00.000000Z",
      updated_at: "2026-11-20T10:00:00.000000Z",
      docs: [],
    },
    {
      uuid: "p0000000-0000-4000-8000-000000000003",
      name: "How to use Claude",
      description: "An example project",
      is_private: false,
      is_starter_project: true,
      prompt_template: "Explain features with examples.",
      created_at: "2025-01-01T00:00:00.000000Z",
      updated_at: "2025-01-01T00:00:00.000000Z",
      docs: [],
    },
    {
      uuid: "p0000000-0000-4000-8000-000000000004",
      name: "Empty notes",
      description: "Nothing in it yet",
      is_private: true,
      is_starter_project: false,
      prompt_template: "",
      created_at: "2026-05-01T00:00:00.000000Z",
      updated_at: "2026-05-01T00:00:00.000000Z",
      docs: [],
    },
  ];
}

export function fakeClaudeMemories(memory = CLAUDE_MEMORY) {
  return [
    {
      conversations_memory: memory,
      project_memories: {
        [PROJECT_SHOP]: "**Purpose**\nRedesigning the studio's online shop.\n\n**Current state**\nCheckout flow is in review; the product page is done.",
        [PROJECT_TALK]: "**Purpose**\nA 20-minute talk on accessible colour palettes.\n\n**Key learnings**\nThe audience is mostly junior designers.",
      },
      account_uuid: "a0000000-0000-4000-8000-00000000fake",
    },
  ];
}

export const fakeClaudeUsers = () => [{ uuid: "a0000000-0000-4000-8000-00000000fake", full_name: "Lin Example", email_address: "lin@example.invalid", verified_phone_number: null }];

/** The export as Claude.ai emails it: one zip of the four files. */
export function fakeClaudeZip(o: { memories?: unknown; projects?: unknown; conversations?: unknown } = {}): Uint8Array {
  return storedZip({
    "conversations.json": JSON.stringify(o.conversations ?? fakeClaudeConversations()),
    "memories.json": JSON.stringify(o.memories ?? fakeClaudeMemories()),
    "projects.json": JSON.stringify(o.projects ?? fakeClaudeProjects()),
    "users.json": JSON.stringify(fakeClaudeUsers()),
  });
}

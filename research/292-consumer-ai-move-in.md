# 292: What a consumer AI's export holds, for bringing the partner along (2026-12-07)

**Question.** A person moving to Ducter from ChatGPT, Claude.ai, Gemini or Grok wants their AI to
come with them: what it knew about them, the instructions they gave it, and the things it did for
them on a schedule. What does each service's own data export contain, how does a person get it,
and what is missing from it? Ducter reads these exports as inputs, so their shapes are facts it
depends on.

**Method.** Public web only (the vendors' help pages, one published real ChatGPT export, parser
projects' format notes), read on 2026-12-07; `nmem --help` pages at nmem 0.10.130 (help only,
nothing called). No third-party code was run. Tags: **VERIFIED** (seen in a real export or a
vendor's own sample), **DOCUMENTED** (a vendor help page says it), **INFERRED** (third party, or
reasoning). Several vendor pages show only "updated N days ago", so their exact age is unknown.

## 1. ChatGPT (OpenAI)

### 1.1 Getting it

- Settings › Data controls › Export data › Export › Confirm; or privacy.openai.com › Download my
  data. An email (or SMS) says when it is ready, "up to 7 days"; the link expires 24 hours after it
  arrives and needs the same signed-in account. **DOCUMENTED**
  ([help 7260999](https://help.openai.com/en/articles/7260999)).
- Business, Enterprise and Healthcare workspaces have no self-serve export. **DOCUMENTED**
  (7260999, [help 7943616](https://help.openai.com/en/articles/7943616)).
- Deleted conversations are not in it. **DOCUMENTED** (7260999).

### 1.2 The zip

- "Chat history and other relevant account data"; conversations as JSON, the rest JSON, CSV or
  other; an `index.html` viewer (older exports: `chat.html`). **DOCUMENTED** (7260999).
- A large export comes as numbered JSON files instead of one `conversations.json`. **DOCUMENTED**
  ([help 9106926](https://help.openai.com/en/articles/9106926)); the names seen are
  `conversations-000.json` (and `conversations-0.json`). **INFERRED**
  ([chatgpt-to-markdown notes](https://difegam.github.io/chatgpt-to-markdown/explanation/export-format)).
- `shared_conversations.json` lists shared links. **DOCUMENTED** (7943616). Also seen:
  `user.json` (id, email, phone, birth year, plan), `user_settings.json`, `message_feedback.json`,
  `model_comparisons.json`, `export_manifest.json`, picture folders and uploaded files named
  `file-<id>-<name>`. **INFERRED** (same notes).

### 1.3 `conversations.json`

- An array of conversations: `title`, `create_time`, `update_time` (Unix seconds), `mapping`,
  `current_node`, `conversation_id`, `gizmo_id`, `is_archived`, `memory_scope`, `default_model_slug`
  and more. **VERIFIED** against a published real export
  ([sanitized sample](https://raw.githubusercontent.com/adamkwhite/claude-memory-mcp/07d70bfac7653339c92e532f3682c51905f29988/scripts/sanitized_chatgpt.json),
  a user's, not OpenAI's).
- `mapping` is a tree: node id → `{id, message, parent, children}`, the root's message null; the
  conversation as last seen is the walk from `current_node` up `parent`; edits and regenerations
  are other branches. **VERIFIED** (sample).
- A message: `author.role` (system, user, assistant, tool), `author.name`, `recipient`,
  `content.content_type`, `content.parts` (strings, or objects for pictures and files), `create_time`,
  `metadata`. **VERIFIED** (sample: `text`, `multimodal_text`, `user_editable_context`). Other
  content types (`code` with `text`, `execution_output`, `thoughts`, `tether_quote`,
  `reasoning_recap`, …) **INFERRED** (third-party
  [data models](https://difegam.github.io/chatgpt-to-markdown/reference/data-models)).
- OpenAI does not document the schema and it has changed without notice. **INFERRED** (community).

### 1.4 Custom instructions: included, inside the conversations

- "Are custom instructions included in my ChatGPT data export? Yes." Where is not said.
  **DOCUMENTED** ([help 8096356](https://help.openai.com/en/articles/8096356)).
- In a real export they are a hidden node at the start of each conversation: `author.role: "user"`,
  `content: {content_type: "user_editable_context", user_profile, user_instructions}` where both
  strings wrap the person's words in OpenAI's own preamble and a ``` fence, and `metadata:
  {is_visually_hidden_from_conversation: true, is_user_system_message: true,
  user_context_message_data: {about_user_message, about_model_message}}` holding the person's words
  plain. **VERIFIED** (sample, 3 of 3 conversations).
- So the export holds the instructions **as they stood when each conversation was had**; the newest
  conversation's are the closest to current. A standalone current copy (in `user_settings.json`,
  or the newer personalization fields: nickname, occupation, personality) is unknown. **INFERRED**.

### 1.5 Memories, scheduled tasks, projects, GPTs

- **Saved memories are not in the export.** The export and Memory pages never list them, and the
  transfer article says uploading an export does not "transfer custom instructions, memories, GPTs,
  or other account settings". **DOCUMENTED** (absence: [help 8590148](https://help.openai.com/en/articles/8590148),
  9106926). Each conversation has a `memory_scope` key, no memory file. **VERIFIED** (sample).
- Where the model saved a memory during a conversation, the call itself may still be in that
  conversation: an assistant message with `recipient: "bio"` whose text is the note, followed by a
  `tool` message from `bio` ("Model set context updated."). **INFERRED**: widely described by parser
  projects; the published sample (no memory writes) cannot confirm it. Such a note is what was saved
  then: the person may have edited or deleted it since, and memories ChatGPT made in other ways
  (its newer "reference chat history") never appear.
- **Scheduled tasks are not in the export:** "Scheduled tasks, shared scheduled task links, and
  their saved snapshots are not currently included." **DOCUMENTED** (7943616). A task created in a
  conversation may leave the model's call there (`recipient: "automations.create"`, JSON with
  `title`, `prompt` and an iCalendar `schedule` such as `RRULE:FREQ=DAILY;BYHOUR=8;BYMINUTE=0`).
  **INFERRED**, unconfirmed by any sample; tasks made from the Tasks page leave nothing.
- Project instructions and custom GPT definitions: not documented either way; conversations carry
  `gizmo_id`. **INFERRED**.
- The only way out for memories is by hand: Settings › Personalization › Manage memories shows them
  (search, sort, history) with no export; people ask ChatGPT to list them, which is exactly what
  other vendors' import prompts do (§5). **DOCUMENTED** (8590148).

## 2. Claude.ai (Anthropic)

- Settings › Privacy › Export data, web or desktop (not phones); Team and Enterprise members only if
  an owner allows it. An emailed link after "a small delay", expiring after 24 hours and possibly
  single-use. **DOCUMENTED** ([support 9450526](https://support.claude.com/en/articles/9450526)).
- "An export contains your own conversations, projects, and memory"; project instructions are in
  it, project knowledge files and attachments are not. **DOCUMENTED**
  ([import docs](https://claude.com/docs/third-party/claude-desktop/import)).
- Files: `conversations.json` (`uuid`, `name`, `created_at`, `updated_at`, `chat_messages[]` with
  `sender` human/assistant, `text`, `content[]` blocks `text`/`thinking`/`tool_use`/`tool_result`,
  `attachments`, `files`), `memories.json` (`conversations_memory`, `project_memories` by project),
  `projects.json` (`name`, `description`, `prompt_template` = the instructions, `docs`),
  `users.json`. **INFERRED** (a third-party page checked against a real export, February 2026:
  [portable-ai-memory](https://portable-ai-memory.pages.dev/providers/anthropic/)).
- Personal preferences, styles and scheduled tasks: not documented. **INFERRED** unknown.
- Memory can be written out by asking ("write out your memories of me verbatim") or from Settings;
  Claude imports another AI's memory through a prompt run in that AI, whose answer is pasted back.
  It does not import other providers' conversations. **DOCUMENTED**
  ([12123587](https://support.claude.com/en/articles/12123587), [8114491](https://support.claude.com/en/articles/8114491)).

## 3. Google Gemini

- Google Takeout: "Gemini" for Gems; My Activity › Gemini Apps for prompts, responses, generated
  media and uploads. Delivered by an email link active for 7 days or to a drive, as .zip or .tgz,
  split when large; hours to days. **DOCUMENTED**
  ([16920332](https://support.google.com/gemini/answer/16920332)).
- The activity is HTML, or JSON with "multiple formats" (`header`, `title`, `time`, `products`,
  `details`, …). **DOCUMENTED** ([schema](https://developers.google.com/data-portability/schema-reference/my_activity)).
  In practice one flat list of single turns (`title` the prompt with a "Prompted" prefix, the
  response as HTML), no conversation id or order. **INFERRED**
  ([write-up, 2025-07](https://krausality-com-spa.pages.dev/blog/export-gemini-chats)).
- Saved info, memory and scheduled actions: not in the export documentation. **DOCUMENTED** absence
  ([13594961](https://support.google.com/gemini/answer/13594961)). Activity auto-deletes at 18
  months by default, and chats with activity off are absent.
- Gemini imports another AI's memory by a prompt, and a ChatGPT or Claude export zip as chats
  (≤ 5 GB, 5 files a day; personal accounts, 18+, not in the EEA, Switzerland or the UK).
  **DOCUMENTED** ([16868299](https://support.google.com/gemini/answer/16868299)).

## 4. Grok (xAI)

- Grok.com or the app › Settings › Data controls offers to download your data. **DOCUMENTED**
  (xAI's consumer FAQ, read through a search snippet; the page refuses automated reads).
- A zip of JSON; one file name seen is `prod-grok-backend.json`; the field layout published by a
  third party is labelled illustrative. Grok inside X is in X's own archive. **INFERRED**
  ([guide, 2026-03](https://univik.com/help/export-grok-chats.html)).
- Memory, custom instructions and tasks: unknown.

## 5. Nowledge Mem already reads these exports

- `nmem import` restores only Mem's own backups and says: "For ChatGPT, Claude, Google Takeout,
  DeepSeek, Alma, Raycast, or other conversation exports, use `nmem t import --file <path>`".
  **DOCUMENTED** (nmem 0.10.130 help). So the person's own memory can take the **conversations**
  as threads by itself; what it does with memories and instructions inside them is not said.
- `nmem rules upsert` keeps always-on guidance rules for the person's agents (scope global, agent
  or space; draft or active). **DOCUMENTED** (help). Ducter's partner reads the person's Mem
  preferences every session (D487), not Mem rules.

## Open questions (owed to a live export)

1. Whether a current ChatGPT export still writes `recipient: "bio"` and `automations.create` calls
   into conversations (§1.5), and how often a real person's export has them.
2. Whether the newer personalization fields are anywhere in a ChatGPT export.
3. Claude's exact file names in a December 2026 export and `memories.json`'s shape under the new
   memory.
4. Whether `nmem t import --file` takes a whole ChatGPT zip or only `conversations.json`, and what
   it answers (a live run on a throwaway Space).
5. Grok's format beyond "a JSON download exists".

## Implications for Ducter

1. **ChatGPT first, and by what the zip really holds.** The instructions are in it (VERIFIED shape);
   memories and scheduled tasks are not, except as traces in conversations (INFERRED). A proposal
   must say "as noted then" for memories and never claim it brought "all your memories".
2. **The missing parts come by asking, not by file.** Every vendor's own route for memories is a
   prompt the person runs in the old AI and pastes back. Ducter can do the same in the conversation:
   the partner gives the one line to paste into ChatGPT, and the answer the person pastes back is
   the person's own message, so the partner's existing grounded save (D490) already applies.
   Scheduled tasks are likewise said or pasted, and the partner proposes routines from them.
3. **Conversations belong to Mem's own importer**, not to a second Ducter reader: `nmem t import
   --file` takes ChatGPT, Claude and Takeout exports. Ducter offers it, off by default.
4. **Claude.ai's export is the richest** (memory and project instructions as files) and is the
   natural second reader; Gemini's has no memory or instructions to bring; Grok waits for a format.
5. **Everything is local until Go**, and Go writes only to the person's own Mem and to routine
   drafts; the zip itself is never uploaded anywhere.

## Summary

ChatGPT's export holds the conversations and (VERIFIED in a real export) the custom instructions
inside each conversation, but not saved memories or scheduled tasks (DOCUMENTED); traces of both
may remain as the model's tool calls in conversations (INFERRED). Claude.ai's export documents
conversations, projects with their instructions, and memory. Gemini's Takeout holds prompts and
responses and Gems, no saved info. Grok's is a JSON download of unknown shape. Every vendor's own
memory transfer is a prompt pasted into the old AI. Nowledge Mem's `nmem t import --file` already
takes these exports as threads. Ducter reads the ChatGPT export on the person's computer into one
proposal, brings memories and instructions to their Mem and tasks to routine drafts behind Go, and
asks for the rest in the conversation.

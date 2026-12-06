# 从别的 AI 带进来 / Bring your AI along (D869; phases 1 and 2 built 2026-12-07, D-PENDING-MOVEIN2)

> A person moving from ChatGPT (later Claude.ai, Gemini, Grok) brings their partner's side of it:
> what it knew about them, the instructions they gave it, and the things it did on a schedule.
> Evidence: research/292. Import of other apps' conversations into Past tasks is a different thing
> (`settings.md` › 导入 / Import); this note is about the partner, not the history.

## Who, what they feel, how it starts

- **Who.** Mostly the consumer personal-AI user (ChatGPT, Grok, Gemini) who wants the same powers
  with their own computers and stronger models, and the fresh user who has never heard of a memory
  store. The heavy developer meets it too, but rarely: their history is already in Mem.
- **Before.** 舍不得. A year of "it knows I'm vegetarian, it knows Mia plays violin, it says the
  news at eight" stays behind; switching feels like starting a relationship over, so they don't.
- **After.** 放心 and a small 惊喜: the first morning, Ducter already knows them; their own words
  about how they like answers hold from the first reply; the eight o'clock news is there as a draft
  waiting for one Go. Nothing was sent anywhere, nothing started by itself.
- **How it starts, with zero concepts.** They say "我以前用 ChatGPT" or drop the zip ChatGPT emailed
  them onto the conversation. The partner answers in one line and the card below. If they have no
  export yet, the partner gives the three steps (ChatGPT › Settings › Data controls › Export data;
  the email can take a while; its link lasts 24 hours) and nothing else. Settings › 导入 / Import
  has one row, **从 ChatGPT 带进来 / Bring in from ChatGPT**, that says the same and takes the file.

## What comes over, and where it goes

| From the export (research/292) | How sure | Goes to | As |
|---|---|---|---|
| Custom instructions (about you, how to answer): the newest conversation's hidden node | VERIFIED shape | the person's Mem | one **preference** (labels `from-chatgpt`, `custom-instructions`); the partner reads preferences every session (D487), so they are its own way of working from the next reply |
| Notes the model saved with its memory tool (`bio` calls left in conversations) | INFERRED | the person's Mem | one **fact** each (label `from-chatgpt`), "as noted then", deduplicated |
| Tasks the model created (`automations.create` calls left in conversations) | INFERRED | routines | one **routine draft** each (proposed: nothing runs until its own Go, D29); a rhythm Ducter can't say the same way (every other week, a count, an end date) is asked again in words, never guessed |
| Conversations | DOCUMENTED | stay on the person's computer | counted on the card; putting them in Mem as searchable conversations (`nmem t import --file`, Mem's own importer) is a later, separate choice, off by default |
| Pictures, files, a line holding a key or password | | nowhere | counted, never read or kept (D327's detector) |

**What the export doesn't hold, the partner asks for.** ChatGPT's export has no file of saved
memories and no scheduled tasks (DOCUMENTED). After the card, the partner says so in one line and
offers the one sentence to say to ChatGPT ("List everything you remember about me, one per line,
with the date") so the person can paste the answer back. A pasted answer is the person's own
message, so the partner's grounded save already applies (D490); it never becomes a card
(D-PENDING-MOVEIN2 (3)). Tasks are said the same way ("每天早上八点给我讲新闻" → routine_propose).

## The card

One partner-level decision card, never a dialog (zh and en designed together):

- **从 ChatGPT 带进来 / From ChatGPT** (the head).
- One line per kind with something in it, each with up to three examples under it:
  - **它记下的 {n} 件关于你的事：放进你的记忆，照当时记下的样子。 / {n} things it noted about
    you: they go to your memory, as noted then.**
  - **你告诉它的关于你、以及想要它怎么回答：记成你喜欢的做法。 / What you told it about you and
    how to answer: kept as how you like things done.** (examples **关于你 / About you**, **怎么回答 /
    How to answer**)
  - **{n} 个定时任务：带进来是草稿，每个都等你点「好」才开始；其中 {k} 个的时间要你再说一次。 /
    {n} scheduled tasks: each comes in as a draft and starts only after its own Go; {k} need their
    time said again.** (an example is the title and the time in Ducter's words)
  - **{n} 段对话（{from} 到 {to}）：先留在这台电脑上。 / {n} conversations, {from} to {to}: they
    stay on this computer for now.**
- The note, once: **只放进你自己的记忆，不发给任何人；你点「好」之前什么都不会跑。 / It goes only to
  your own memory. Nothing is sent to anyone, and nothing runs until you say Go.**
- **带进来 / Bring them in** and **先不 / Not now** (Import's own words). Nothing to bring: one line,
  **这份导出里没有可以带进来的记忆、说明或定时任务。 / That export holds no notes, instructions or
  scheduled tasks to bring in.**, and no card.

**While it reads**, one quiet line under the message that carried it, with a breathing dot:
**正在读这份 ChatGPT 导出… / Reading this ChatGPT export…**; the nothing-found line stands in the same
place. A zip that holds no conversations file is not an export: nothing is said and nothing waits.
The partner's turn for that message waits until the card (or that line) is in the Log, so it never
answers the file blind (D-PENDING-MOVEIN2 (1)).

**After Go**, the card folds to its head and one quiet line (**正在带… / Bringing them in…**, then
what went in, in the home's words): what was kept, what waits for Mem (the outbox,
D329), how many drafts wait for their Go. Memory off, missing or signed out: nothing is written,
the line says why with **去打开记忆 / Turn memory on** (Settings › 记忆 / Memory, D563), and the same
card comes again under it, answerable once memory is on. The answer wakes nobody.

## Rules

- **Read where it arrives, on the person's own computers.** The zip is read on the home; only the
  conversations files are opened. It is never uploaded anywhere else; what leaves is only what Go
  writes to the person's own Mem.
- **One Go for what is kept; each schedule its own Go.** A memory or a preference can be undone on
  Settings › 记忆 (D652) and never acts; a routine acts, so each shows its next firings and what it
  may touch before it starts (D29, D245).
- **Bringing the same export twice writes each thing once** (an upsert key per memory and per
  instructions text).
- **Never "all your memories".** The card says "as noted then", and the partner names what the file
  can't hold.

## Phases

1. **Built:** the ChatGPT reader (`packages/core/src/imports/move-in.ts`: a zip, a folder, a split
   export; instructions in both shapes; memory and task traces; schedules to triggers; secrets and
   pictures kept out), the proposal in zh and en, the Go over fakes (`applyMoveIn`), and `ducter
   import <export.zip|folder>`, which shows the proposal and writes nothing. Tests:
   `packages/core/test/import-move-in.test.ts`, `packages/cli/test/import-move-in.test.ts`.
2. **Built (D-PENDING-MOVEIN2):** the card in the conversation, Ducter's own (no partner tool):
   a sent zip or conversations.json is read on the home (`packages/core/src/imports/move-in-card.ts`;
   only the conversations entries are inflated), the card is a partner-level decision with
   `moveIn`, how it went is the `move_in` event (reading, empty, failed, ready, bringing, done), and
   Go writes through the partner's own Mem client (its switch, identity and outbox, D329) and
   `routines.propose`. The Settings row on the web, the phone and the Mac sends the chosen file as
   the person's own message. Shots: `.shots/consumer-import/`. Tests:
   `packages/core/test/move-in-card.test.ts`, `apps/desktop/internal/views/movein_test.go`.
   **Still owed:** a live check on a real export (research/292 open questions 1, 2); the card on
   another partner's conversation (preview) reads nothing yet.
3. **Later:** conversations into Mem through `nmem t import --file`; Claude.ai's export
   (`memories.json`, `projects.json`); Gemini's Gems; Grok when its format is known.

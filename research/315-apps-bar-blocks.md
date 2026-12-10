# 315. Apps that are really usable: Notion's custom blocks, artifacts, ChatGPT's apps, and our own apps lived with

Date: 2026-12-11. For D990 (the author's wish: 我希望我们的 mini apps 能做到真的好用可用，标准和上线高一些).
Sources: Notion's help page on custom blocks and its 3.6 release notes, Anthropic's help pages on
artifacts, OpenAI's Apps SDK UI guidelines (all read 2026-12-11); our own code at `56b177adf`;
twelve apps two real models made through the real `app` tool (the partner eval's real code path,
`DUCTER_EVAL_APPS_DIR`), rendered through the real `appDocument` in headless Chrome. Concepts only;
no other product's code was read.

## 1. Notion: custom blocks (beta) and HTML blocks (3.6)

- **Where a block lives** (DOCUMENTED, notion.com/help/custom-blocks): three places for one kind
  of thing: a **block on a page** (`/custom`), a **view of a database** (a tab beside table and
  board), or a **whole page** of its own. The same tool is placed where the work already is, rather
  than living in a separate shelf.
- **How it's made** (DOCUMENTED): described in words to Notion AI, built by an outside coding
  agent (Claude Code, Codex) and deployed, or written by hand with their CLI and kit. A Worker is
  deployed each time it is created or changed.
- **How it gets its data** (DOCUMENTED): it reads and writes the workspace's own databases, live,
  "with the viewer's own permissions", so each person sees only what they could already see. The
  data isn't in the block: the block is a view on data the person already keeps.
- **How it's shared** (DOCUMENTED): who can see it follows the page or database around it; guests
  can view and not change. A viewer **approves the access a block declares before it loads**; a
  block that reads nothing loads without asking. The help page itself warns to add blocks only
  from trusted makers.
- **What fails** (DOCUMENTED, partly INFERRED): blocks run in a sandbox on their own domain, which
  company security tools may block; mobile can view and not build; the network is the workspace
  owner's switch. The help page names no checks of a block's quality before it shows (INFERRED:
  quality is the maker's job).
- **HTML blocks** (DOCUMENTED, notion.com/releases/2026-07-01): Notion Agents make "interactive HTML
  blocks" (an ROI calculator, a quiz from a product doc, an org chart from a people database)
  that "live in Notion" so the team uses and revises them. No limits are documented.

## 2. Two more references

- **Claude artifacts** (DOCUMENTED, support.claude.com 9487310): an app made in the conversation,
  shown beside it; **storage is personal or shared** and the maker decides which; 20 MB per
  artifact; text only; unpublishing deletes its data. Sharing is a link. The lesson for us is the
  one we already took (D405, research/166): the app is one file the model writes, its data kept
  apart from the file.
- **ChatGPT apps** (DOCUMENTED, developers.openai.com/apps-sdk/concepts/ui-guidelines): one app,
  three **display modes**: **inline** in the conversation (a card that fits its content, **at most
  two actions**, no nested scrolling, no tabs or drill-ins), **fullscreen** for work that needs
  room (the composer stays), **picture-in-picture** for something live (a phone shows it full
  screen). Widget state persists between renders; system colors and fonts are required; text must
  meet WCAG AA and survive resizing. The lesson: an inline appearance is deliberately small, a
  glance and one or two actions, never the whole app in the stream.

## 3. Our own apps, lived with (VERIFIED, this machine, 2026-12-11)

Twelve apps made from one sentence by haiku (7) and sonnet (5) through the real tool: Beijing
trip costs (by day, a total), a habit tracker (three habits, ticks, streaks), "what I spend", baby
feeds (two feeds said), PRs waiting (from the conversation), the trip with known bookings, and an
edit (a big total on top). Each opened through the real `appDocument` at 320, 390 and 1400, light
and dark; the add fold filled and submitted as a person would; reopened with what it kept. Then all
six walked through the web client (conversation, shelf, sheet) from a scratch home. Shots
`.shots/apps-bar/audit-*`, `.shots/apps-bar/web/before-*`.

What held: no app threw on load; all lints passed; every prefilled item showed (12/12 PRs, 4/4
trip costs, both feeds); added items survived a reopen in 6 of 7 apps that have an add form; the
first state (D431) drew in every empty app. The tool's rules work for what they cover.

What was not 真的好用:

| # | Found | In | Why it matters |
|---|---|---|---|
| 1 | **Nothing checks an app runs before the person sees it.** The lint is text only; a page that throws or overflows is found by the person, on open (D422's "broke" state) | all | the person is the tester; "it said ready and it's broken" is the worst 惊喜 |
| 2 | **A tick has no kit control**, so each model invents one: haiku's PR page draws an *empty clay pill* as the tick (the floor styles a bare button); haiku's habits draw `k-check` circles of its own; sonnet's habits put days in `k-chip`s | PRs, habits | the most common app shapes (to-dos, habits, shopping, PRs) are tick lists; an empty pill reads as nothing |
| 3 | **The kit is restyled by the app.** Haiku's habit tracker redefines `.k-app`, `.k-sum`, `.k-row`, `.k-chip` with the system font, uppercase heads and its own greys; rows become clay buttons with ledges stacked on each other | habits | the app stops looking like Ducter; two apps from one sentence look like two products |
| 4 | **It doesn't fit a 320 phone**: a 7-day grid of `k-chip`s (the kit's chip has a min width) runs 30 px off the edge | habits | a small phone cuts the last day, today |
| 5 | **`k-from` never wraps**: sonnet used it for a hint sentence and the line runs off at 390 | habits | the words are cut mid-sentence |
| 6 | **The shelf line is joined and bleak**: 「4 PRs waiting · 0 landed」, 「2 笔,合计 ¥1,698」 (an ASCII comma in Chinese), 「0 笔，合计 ¥0.00」 for an empty trip | shelf | D291 and D431 hold inside the app but not in the line the shelf shows biggest |
| 7 | **Joined facts inside apps**: 「streak 0 · best 0」, 「repo · title」 | habits, PRs | D291 |
| 8 | Invalid input is ignored silently (a time typed wrong: 记下 does nothing) | baby | INFERRED from the walk; the model judges; said in the bar |

The conversation's card says the same sentence for every app (**Ducter 给你做的小应用，放在「你的小应用」里，
随时再打开。**), whatever the app holds; the shelf shows the app's own line, the card doesn't.

## Implications for Ducter

1. **A bar a made app clears before it's called ready, checked by code where code can check**
   (like D439's documents): the home opens the page itself in a headless browser where this
   computer has one, at 390 and 1400: no error, no page wider than the screen, what it was filled
   with shows, its script parses; what it finds goes back to the partner as `fix` in the same call.
   No browser: the script still parses (compile, never run). The model judges the rest.
2. **Grow the kit where models invent**: a tick (`k-check`) and a day strip (`k-days`), both
   fitting 320; `button.k-row` stays a row; `k-from` wraps as a line. The lint says when a file
   restyles the kit's own classes or joins facts with `·`.
3. **The shelf line holds to the same rules** as the app (no `·` joins, no 0 as the answer); a
   Chinese line gets its full-width comma.
4. **A block in the conversation, the Notion lesson, adapted:** Notion places one tool where the
   work is; ChatGPT keeps the inline form to a glance with at most two actions. Ducter's
   conversation is a messaging app (no live frames scrolling past), so the card shows the app's
   own live line (what the shelf shows) under its name, with Open: the glance where the person
   already is, the app itself one tap away. A live frame inside the conversation or a task's page
   is not built: it serves nobody the card doesn't, costs a frame per message, and splits "where is
   it" in two.

**Summary.** Notion's custom blocks put agent-made tools where the work is and read live data
with the viewer's permissions; ChatGPT keeps inline apps to a glance and two actions. Our apps
already open filled, sandboxed and kept on every device, and none of twelve real ones threw; what
fails is what nobody checks: invented ticks, a restyled kit, a cut 320 phone, joined and bleak
shelf lines. The fix is a checked bar before "ready", two kit controls, and the card showing the
app's own line.

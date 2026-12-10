# 300. One place for what every agent makes: Nowledge Mem Artifacts, with restraint

The author's ask (2026-12-08): "Can agents use unified artifacts, based on Nowledge Mem Artifacts?
Do it with restraint, cleverly and elegantly." When any agent (the partner, a task on any harness,
the person's own Claude Code or Codex) makes a document, page, report, deck, chart or file, it
should land in one place, findable, versioned, shareable and readable by every other agent, instead
of scattered local files or each vendor's own artifact service.

This builds on research/231 (Mem Artifacts, nmem 0.10.123, D566), private/282 (artifacts as an
organization's records) and private/294 (Mem documents for Autos). It re-reads the interface at
**nmem 0.10.131** and asks a narrower question: what is the *least* Ducter must add so that
"made by an agent" means "in the person's Mem library".

**Method (2026-12-08).** `nmem artifacts --help` and every subcommand's `--help` (`list`, `add`,
`save-attachment`, `show`, `read`, `search`, `search-chunks`, `update`, `history`, `move`,
`download`, `folders`, `folders mk`). Read-only calls against the connected Mem (Cloud):
`artifacts list -n 5`, `artifacts search -n 3 -- report`, `artifacts folders`, `status`; only key
names, counts and booleans were printed. The Mem MCP tools' schemas (`artifact_add`,
`artifact_read`, `artifact_search`, `artifact_update`) loaded and read, none called. The installed
Mem plugin for Claude Code (0.7.46) read for artifact guidance. A local probe: nmem pointed at a
throwaway HTTP listener on 127.0.0.1 (a fake key, no Mem contacted) to see which paths its artifact
commands call. Ducter's own code read: `packages/core/src/mem-files.ts`, `mem-relay.ts`, `made.ts`,
`packages/runner/src/brief.ts`, `packages/partner/src/persona.ts`. Nothing was added, updated,
moved or deleted in Mem.

Tags: **VERIFIED** (seen here, in a real answer, a help page, a schema or our code), **DOCUMENTED**
(Mem's docs or an earlier report's reading of them), **INFERRED** (reasoned; not seen working).

---

## 1. Mem's artifacts surface today (nmem 0.10.131)

### 1.1 Commands

| Need | CLI | MCP | Tag |
|---|---|---|---|
| Add | `add <file or URL>... [-c comment] [-l label]... [--space/--space-id] [--folder id or path]` | `artifact_add {filename, content or content_base64, folder_id, space_id}`: **no comment, no label** | VERIFIED |
| New version | `update <id> --base <rev> (--content \| --edit OLD=NEW \| --edits json \| --file path)`, "Refused when a newer version exists"; `--file` any type, PDFs too | `artifact_update {artifact_id, base_revision, content or edits}`: **text only**, no binary new version | VERIFIED |
| Versions | `history <id>` newest first, paged | **none** | VERIFIED |
| Read | `read <id> [--latest \| --revision N] [--offset --limit]` (parsed text); a version's id reads that exact version | `artifact_read {source_id or document_id, revision, offset, limit}` | VERIFIED |
| Find | `search [query] [--kind file\|url\|artifact] [--folder id\|root] [--since RFC3339] [--space]`; `--label` falls back to an older search that drops the other filters | `artifact_search {query, kind, folder, since, space_id, cursor}` | VERIFIED |
| Within one | `search-chunks <id> <query>` | none | VERIFIED |
| Folders | `folders ls\|mk\|rename\|mv\|rm` (rm dissolves, nothing deleted); `mk --id <uuid>` "repeating the same call is then safe" | **none** (by Mem's design: people own the tree, agents save into it, private/282) | VERIFIED / DOCUMENTED |
| Raw bytes | `download [ids] [--folder path]` as **one ZIP**; `--dry-run` | none | VERIFIED |
| Elsewhere | `move --to-space --folder`; `save-attachment` (a thread's attachment); `resources get nowledgemem://…` | none | VERIFIED |

- **Capability-gated, and honest about it.** With a server that reports no versions or folders,
  `update`/`history` say "This server does not keep artifact versions yet. Nothing was changed." and
  `folders` says "This server does not support Library folders yet…"; each asks `/capabilities`
  first. VERIFIED (local probe).
- **All artifact calls go to `/sources/...`** (`GET /sources`, `/sources/search`,
  `/sources/discover`, `/sources/<id>`, `/sources/<id>/content`, `POST /sources/ingest/file`,
  `POST /sources/download/plan`). VERIFIED (local probe; the old name survives in the API).

### 1.2 What the connected Mem holds (read-only, 2026-12-08)

- `list --json` → `{sources, total}`; 206 artifacts. Items now also carry `section_tree`, `version`,
  `has_original`, `summary`, `storage_id`. `metadata` is `{}` on all 5 read. VERIFIED.
- **Versions are on for this Cloud workspace**: of 5 rows, one document at revision 4 of 4 and one
  row at revision 3 of 4 with `is_latest: false` and `superseded_by` set. So **`list` returns
  superseded versions as their own rows**; a reader must keep `is_latest` (or dedupe by
  `document_id`). VERIFIED. (private/282 found Cloud versions off on 2026-12-05; private/294 found
  them on 2026-12-07; whether every Cloud workspace, Personal included, has them is not checked.)
- **Folders are on**: 12 folders (`kind: managed`) over 3 Spaces, each with `document_count`,
  `total_bytes`, `last_modified_at`, `created_by_member_id`, `created_by_agent_key_id`. Ducter's own
  「Ducter」 folder exists at a Space root with 2 documents (D566 at work). VERIFIED.
- `search --json` → `{hits, next_cursor, ranking: "lexical", incomplete}`; a hit has `document_id`,
  `source_id`, `revision`, `kind`, `title`, `excerpt`, `folder_id`, `space_id`, `author_member_id`,
  `author_agent_key_id`. In the 3 hits, `author_agent_key_id` was empty: writes through the owner's
  own connection record the member only, as private/294 §2 found. VERIFIED.

### 1.3 Formats, rendering, sharing, size

- **Parsed:** PDF (scanned pages by vision), DOCX, PPTX, XLSX/CSV, Markdown, HTML, text, code.
  DOCUMENTED (research/231 §4). `analyze` reads tabular files. VERIFIED (help).
- **Rendering:** `read` returns parsed text, not the page. An HTML page is stored and indexed as text;
  nothing in the CLI or MCP serves it as a page. VERIFIED by absence.
- **A link to view or share:** none. No `share`, `publish` or web URL in any artifacts help page or
  JSON field (`source_url` is the origin of a URL artifact). The only stable reference is
  `nowledgemem://source/<id>`, which the Mem Mac app registers (research/231). On the web, Mem's
  app root, not the artifact. VERIFIED by absence; deep landing INFERRED (research/231).
- **Size:** no limit in help or the binary's strings (again); a 17 MB PDF is known to work
  (research/231). Over MCP a file travels as `content_base64` inside the model's own call, so a large
  file through MCP is impractical (INFERRED).
- **Duplicates:** identical bytes added again return the existing document (DOCUMENTED, private/282).
  The same *name* with new bytes is a second artifact; `add` takes no document id (VERIFIED: no such
  flag). Only `folders mk` takes a client-chosen id.

## 2. How each agent reaches it

| Agent | Today | Tag |
|---|---|---|
| The person's Claude Code, Codex | Mem's **MCP** (`artifact_*`, configured by Mem's connect, an HTTP server on Cloud) and the `nmem` CLI. The Claude Code plugin (0.7.46) ships skills for search, distill, Working Memory, threads and Bridge, and **no word about artifacts** (0 mentions outside the changelog). So an agent saves a file to Mem only if it happens to pick `artifact_add` itself. | VERIFIED |
| A Ducter task on the home | The person's own `nmem` and Mem's plugin (D168, D393); the brief says nothing about artifacts (0 mentions in `brief.ts`). | VERIFIED |
| A Ducter task elsewhere (worker, sandbox) | Mem through Ducter's relay (D393): `NMEM_API_URL=<home>/mem`, a task key. The relay passes only paths whose first part is in its data set, which lists `artifacts` but **not `sources`**, and nmem calls `/sources/...`. So **every `nmem artifacts` call from a carried task is refused today.** | VERIFIED (code + probe); not seen live |
| Ducter itself (the home) | `mem-files.ts` (D566/D572/D575/D803): `add --folder 「Ducter」 -l ducter -c "Made by Ducter: {task}" --space-id`, then `update --base --file` per later version, keyed by (task, name); off by default for automatic keeping; a tap or the partner's `keep` otherwise. | VERIFIED |
| The partner | `made_find` over the Log and media store (D383), `keep` into Mem; it does not search Mem's library for things other agents made. | VERIFIED (persona.ts, made.ts) |

## 3. Gaps that block a smooth experience

Ducter-side (ours to fix):

- **G1. The relay refuses artifacts.** Add `sources` to the relay's data set (`DELETE` stays
  refused). One word, one test. VERIFIED.
- **G2. No task knows the library exists.** Neither brief nor Mem's plugin mentions it.
- **G3. Made for you never sees what other agents made**, and the partner can't find "the deck
  Codex made" (`made_find` reads only Ducter's Log).
- **G4. Automatic keeping is off by default** (D566), so for most people the one place is empty.

Mem-side (issues to file; each with the smallest change):

- **M1. No provenance for agent-made artifacts.** `add` has no source-app/agent field; MCP
  `artifact_add` has no comment or label; owner-connection writes leave `author_agent_key_id`
  empty. So "made by an agent, which one" cannot be read, and an agent's report cannot be told from
  the person's own upload. Ask: an optional `made_by` (app + agent identity) on add/update (CLI and
  MCP), returned in list, search and history; and `comment`/`labels` on MCP `artifact_add`.
- **M2. No idempotent add / upsert.** Two agents (or one agent twice) saving `report.md` make two
  artifacts. Ask: `add --id <uuid>` (client-chosen document id, as `folders mk --id`), where a repeat
  with new bytes is a new version (guarded by `--base` when given) and the same bytes are
  `unchanged`. That single flag lets every agent keep "one file, one artifact" with no state of its own.
- **M3. No viewable or shareable link.** An HTML page, deck or chart in Mem can be read as text but
  not opened as itself, and there is no link to send. Ask: a per-version view URL for the owner
  (Mem web renders HTML sandboxed, PDFs and images as themselves), then an opt-in share link with
  expiry. Until then the `nowledgemem://source/<id>` deep link should land on the artifact (todo
  from research/231, still unchecked).
- **M4. No raw bytes for one file.** `download` gives a ZIP only; MCP gives parsed text only. Ask:
  `download <id> --raw -o file` (exact version bytes), and on MCP a short-lived URL for the bytes,
  so a viewer (Ducter's, an agent's) can show the original.
- **M5. MCP is a second-class door.** No `artifact_history`, no folder listing or path → id, no
  binary new version (`artifact_update` is text only). Ask: `artifact_history`, read-only
  `artifact_folders` (tree, path → id), `content_base64` on `artifact_update`. (History and folders
  were already asked in private/294.)
- **M6. `list` mixes versions.** Superseded rows come back by default. Ask: `--latest-only` as the
  default for `list` (or document rows with `latest_revision`), matching `search`.
- **M7. Large files over MCP.** Base64 in a tool call is the only MCP path. Ask: an upload URL
  (`artifact_upload_url` → PUT the bytes → `artifact_add {upload_id}`), so a 20 MB PDF never passes
  through the model.
- **M8. No change notice** (already in private/294): poll `search --since` meanwhile.
- **M9. Mem's own plugins don't mention the library.** The Claude Code plugin's skills cover memories,
  threads, Working Memory and Bridge only. Ask: one small skill in Mem's plugins (Claude Code, Codex):
  "when you make a document for the user, save it with `artifact_add` into their library; before
  making one, search it". This is what makes the person's own agents use the one place, without Ducter.

## 4. A minimal design: one rule, one door, one reader

**First principles.** The person should never learn the word "artifact" or choose where a thing
goes. "One place" does not mean one writer per agent with its own conventions: N writers means N
ways to duplicate, mis-file or leak a key. Ducter already has the one careful writer (D566: folder,
Space choice, versions by key, secret check, plain failures). Mem already has the one library every
agent reads (MCP, CLI). So the design adds almost nothing: it turns the writer on by default for what
the person keeps, tells tasks the library is there, and lets the partner look in it.

### The four pieces

1. **The rule (brief, Mem on only).** One line in every task's brief when the task has Mem (plugin or
   relay): *"Work the user's agents made before (reports, documents, sheets, decks) is in their
   Nowledge Mem library: `nmem artifacts search <words>`, then `nmem artifacts read <id>`. Use it
   before making it again. Don't save files there yourself: show what you made in your report and
   Ducter keeps it."* Reading is open to every task; writing stays with Ducter, so a task never picks
   a Space, a folder or a name.
2. **The door (relay).** `sources` added to the relay's data set (G1), so carried tasks can read the
   library like home tasks; `DELETE` stays refused.
3. **The writer (D566, default changed).** 做好的文件也存进 Nowledge Mem / Also keep files I make in
   Nowledge Mem turns **on by default when the place is the person's own Space** (personal Space or
   the persona's), still off when Mem would only offer a shared Space (D575's question then waits for
   the first tap). Same kinds as today: a done report's documents only. This is the author's call
   (see §6). A document that came *from* Mem (the task read it with `nmem artifacts read`) and was
   changed is saved as the next version of *that* document: the task names its id beside the file in
   its report (`report.media[].mem`, one optional field), and Ducter's key for it becomes that
   document instead of (task, name).
4. **The reader (partner).** `made_find`, when nothing in the Log matches and Mem is connected, also
   searches Mem's library (`artifacts search` with the person's words, `--since` from their time
   words, latest versions only) and says where it came from in one line ("这是周二 Codex 存进 Mem 的
   部署清单。" once M1 gives the maker; until then "在你的 Nowledge Mem 里找到的"). It shows it as a
   file card that opens in the viewer (parsed text today; the original once M4 lands). Made for you's
   list itself stays Ducter's own (D71: a lens, not a second library); its existing **去看 / Open**
   goes to Mem for everything else.

### What not to build

- No Ducter artifact store, index, sync or mirror of Mem's library; no second library screen.
- No new word for people. Copy stays 存到 Nowledge Mem / 在 Nowledge Mem 里; "artifact" never shows.
- No task writes to Mem itself, no folder per task or per agent, no Ducter labels scheme beyond the
  existing `ducter` label. Folders are the person's (Mem's rule).
- No viewer link of our own for HTML in Mem (that is M3, Mem's). Apps (D405) stay in Ducter: an app
  is live code with data and a sandbox, not a document.
- Nothing for the person's own Claude Code/Codex in Ducter: they already have Mem's MCP and CLI. The
  one line they lack ("save what you make for the user with `artifact_add`, read before remaking")
  belongs in **Mem's plugin** as a small skill (Mem issue M9 below), not in Ducter.
- No polling of the library for news (M8); the partner looks only when asked.

## 5. The first hour, for the three people

- **A fresh user** (never heard of a subagent). Asks for a Kyoto three-day plan; a task makes a PDF;
  it appears in the conversation and in Made for you as today. If Mem is connected, a quiet
  **已存进 Nowledge Mem / In Nowledge Mem** sits under the card. They learn nothing; next week "上周
  那个行程发我" finds it. *Feels:* it simply keeps things. Zero setup beyond what they already did.
- **A consumer personal-AI user** (Grok bot, Muse) who also has Mem in another AI. Asks Ducter to
  "put together the visa checklist"; later, in their other AI connected to the same Mem, asks for
  "the visa checklist" and it is there, because Ducter kept it in their library. The other way round:
  "把 ChatGPT 昨天写的那封信发我" and the partner finds it in Mem (piece 4). *Feels:* one memory,
  whichever AI they talk to (positioning: one memory). No new place to learn.
- **The heavy multi-agent developer.** A Ducter task on a worker makes `load-test.md`; that evening
  their own Claude Code in a terminal runs `nmem artifacts search load test` and reads it. A task
  started next day is told the library exists, finds the report and changes it; Mem gets version 2
  of the same document, not a second file. In Mem's app the history shows both. *Feels:* no "which
  worktree was that in"; control stays theirs (Mem's own CLI, versions, folders).

Check against the north star: 好用 (ask, it's there) · 顺滑 (no step added) · 赏心悦目 (one quiet
line, nothing new on screen) · 放心 (only the person's own Space by default; shared Space asks once;
secrets never saved; tasks never write) · 惊喜 (a file another AI made shows up when asked).

## 6. Decisions for the author

1. **Default on for keeping a done report's documents in the person's own Space** (§4.3).
   Recommended: on. Tradeoff: Mem fills with every report a task makes (still only documents, never
   logs or code). Alternative: stay off, and offer it once after the third kept file.
2. **Tasks read the library; only Ducter writes** (§4.1). Recommended. Alternative: tasks write with
   `artifact_add` themselves, which needs M1 and M2 first and still duplicates.
3. **File the Mem issues M1–M9** (owner: Mem team), M1 and M2 first: they make "one place" true for
   agents outside Ducter.

## 7. Implementation plan (small steps for a builder; each with its test)

1. **Relay passes the library.** `packages/core/src/mem-relay.ts`: add `"sources"` to `DATA`.
   Test in `packages/core/test/mem-relay.test.ts`: `dataPath` true for `/sources`,
   `/sources/search`, `/sources/<id>/content`, `/sources/ingest/file`, `/api/sources/x`; a `DELETE`
   to `/sources/x` still refused (extend the existing DELETE case).
2. **Brief line.** `packages/runner/src/brief.ts`: when the task has Mem (`memory` = plugin, or
   carried), add the §4.1 line once, in the Mem paragraph; never when memory is off or in a browser
   task. Test in the runner's brief tests: present with Mem, absent without; the words
   `nmem artifacts search` and "Don't save files there yourself" present.
3. **A done report may name a Mem document.** `@ducter/protocol`: optional `mem?: string` on a
   report's media item (a Mem document id, `src_` + hex). Brief line in step 2 says "if you changed a
   file you read from Mem, put its id as `mem` beside it". Test: protocol schema accepts and rejects
   a malformed id.
4. **Ducter saves to that document.** `mem-files.ts`: when a saved media carries `mem`, its key is
   that document; save is `update <mem> --base <latest from history> --file`; a refusal (newer
   version) follows the existing D566 rule. Test in `mem-files.test.ts` over the fake nmem: a file
   with `mem` makes no `add`, one `update` with the right base; same bytes → `unchanged`.
5. **Default on in the person's own Space.** Settings default for automatic keeping becomes on when
   `placeFrom` resolves a personal or persona Space, off for a shared-only target (unchanged D575
   path). Test: settings default per place; an existing explicit choice is never changed.
6. **`made_find` looks in Mem when nothing else matches.** `packages/partner` and `core/made.ts`: on
   no match and Mem connected, `nmem --json artifacts search <words> [--since]`, keep latest
   versions, at most 3, shown as a file card read through `artifacts read` (parsed text) with one
   line saying it was found in Nowledge Mem. Tests: a fake nmem hit becomes a card; no Mem → today's
   "nothing found" line; a superseded row never shown. This changes a partner tool's description, so
   per D175 run `bun run eval:partner --model haiku --against latest`, add a scenario ("the letter my
   other AI wrote yesterday"), and commit the results and `LATEST.json`.
7. **Docs and design.** `design/made.md` "In Nowledge Mem" gains §4's four pieces; `memory.md` "Files
   in Nowledge Mem" the default and the `mem` key; `docs/` only if the Settings default's words change.
   `bun scripts/check-links.ts`.

## Implications for Ducter

- Mem already is the one library: versions, folders, search and every agent's door (MCP, CLI) exist
  and are on for this Cloud workspace. Ducter should not build a store; it should make its one
  careful writer the default and let every task and the partner *read* the library.
- A live bug blocks carried tasks today: the relay allows `artifacts` but nmem calls `/sources`.
- The gaps that matter for "every agent, one place" are Mem's: who made it (M1), one file = one
  artifact for any agent (M2), a page you can open and send (M3), the original bytes (M4), and MCP at
  parity with the CLI (M5, M7).

## Summary

nmem 0.10.131 gives a capability-gated library with guarded versions, folders, text search with
author fields, and MCP tools for add, read, search and text updates; versions and folders are on for
this Cloud workspace, and Ducter's 「Ducter」 folder is in use. Tasks are not told the library exists,
carried tasks can't reach it (the relay lacks `/sources`), Made for you and the partner never look
in it, and automatic keeping is off. The restrained design is one brief line (read, don't write),
one relay word, D566's writer on by default in the person's own Space with a `mem` key for documents
that came from Mem, and `made_find` falling back to Mem's search; no new store, screen or word. The
smooth version needs Mem to add provenance, an idempotent add, a view/share link, raw bytes, and MCP
parity.

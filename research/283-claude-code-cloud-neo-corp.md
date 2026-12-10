# 283: Claude Code in the cloud plus Mem, as a whole Neo-Corp runtime

**Date:** 2026-12-05. **Status:** facts for [`design/neo-corp-standard.md`](../design/neo-corp-standard.md) (D846's
"a plain Claude Code with the skill", §10 and §12). No decision of its own.

**The question.** A person has only Claude Code (its cloud sessions and cloud scheduled tasks) and
Nowledge Mem, and no Ducter. What does each give an Auto today, and what is the shortest path from zero to
"a scheduled cloud agent keeps my Auto"?

**Sources.** The official Claude Code docs, read 2026-12-05: *Use Claude Code in the cloud*
(`code.claude.com/docs/en/claude-code-on-the-web`), *Automate work with scheduled tasks*
(`…/routines`), *Configure cloud environments* (`…/cloud-environments`), *Run prompts on a schedule*
(`…/scheduled-tasks`), *Install and manage plugins* (`…/plugins/install`), *Create a Claude Code plugin*
(`…/plugins/create`), *MCP* (`…/mcp`). Mem's docs (`mem.nowledge.co/docs/integrations/claude-cloud`,
`…/remote-access`, `…/integrations/claude-code`). The Mem Claude Code plugin as installed
(`nowledge-mem` 0.7.46 in the plugin cache, read only). The Mem MCP tool list and schemas as this
Claude Code session sees them. Nothing was signed in to; `claude` and `nmem` were not run against an
account; no credential file was read.

Tags: **VERIFIED** = read in a file or a tool schema on this machine; **DOCUMENTED** = stated in the
official docs named; **INFERRED** = reasoned here, not checked.

## 1. How a cloud session or scheduled task gets skills, plugins and MCP servers

| What | Reaches a cloud session? | Source |
|---|---|---|
| The repository's `.claude/skills/`, `.claude/agents/`, `.claude/commands/` | Yes, "part of the clone" | DOCUMENTED, cloud-environments, *What carries over* |
| The repository's `CLAUDE.md` and `.claude/rules/` | Yes | DOCUMENTED, same table |
| The repository's `.mcp.json` | Yes, "in a session with one repository"; not in a project thread | DOCUMENTED, same table |
| The person's `~/.claude/skills/`, user-scope plugins, `claude mcp add` at user/local scope | No: they live on the machine | DOCUMENTED, same table |
| Marketplaces a repo lists in `.claude/settings.json` (`extraKnownMarketplaces`) | **No**, in an Anthropic-hosted environment | DOCUMENTED, same table |
| A plugin added to the person's claude.ai account (`claude.ai/customize/plugins`: a listed plugin, a marketplace, or an upload) | Yes, from the next new session | DOCUMENTED, plugins/install, *Cloud session* tab |
| Skills enabled on claude.ai | "Cloud sessions automatically load" them | DOCUMENTED, cloud-environments table |
| claude.ai connectors (remote MCP servers added at `claude.ai/customize/connectors`) | Yes; a scheduled task includes **all** connected connectors by default | DOCUMENTED, routines, *Connectors*; step 7 of *Create from the web* |
| Connector auth in the cloud | "Claude Code doesn't run a sign-in flow, because the session's proxy authenticates to the connector with the authorization you granted in claude.ai" | DOCUMENTED, mcp |
| Connector network | Works without allowing its host: "connector traffic travels through Anthropic's servers" | DOCUMENTED, cloud-environments, *Network access* |
| An API key for an HTTP MCP server in `.mcp.json` | A **network secret** on the environment: the agent proxy attaches it to requests for the listed hosts and the key never enters the VM; environment variables are readable by anyone who uses the environment | DOCUMENTED, cloud-environments, *Add network secrets*. That the proxy also attaches it to an MCP client's requests is INFERRED (the docs show `curl`) |

**Ways in for one portable skill** (the author's direction: no plugin, one plain Agent Skill named
`neo-corp-auto` that any agent reading skills can use). Plugins were checked first and dropped: a
repository's `.claude/settings.json` can list a marketplace (`extraKnownMarketplaces`) and turn a plugin on
(`enabledPlugins`), but locally "a plugin enabled only in your project's `.claude/settings.json` doesn't
load at session start until you install it on your machine", and "an Anthropic-hosted cloud session doesn't
add the marketplaces a repository lists under `extraKnownMarketplaces`, because that requires the workspace
trust dialog, which the session doesn't show" (DOCUMENTED, Claude Code plugins/loading). A plugin also
binds the work to one harness.

| Way | What the person does | Who has it after | Source |
|---|---|---|---|
| **(a) Committed in the team's repository** | Nothing, once someone committed it | Every session on that repository. Claude Code reads project skills from `.claude/skills/<name>/SKILL.md` ("Commit it so your team gets it too"), and in a cloud session the repository's `.claude/skills/` is "part of the clone" ("For cloud sessions, you can instead commit the skill to the repository's `.claude/skills/`"). Codex "scans `.agents/skills` in every directory from your current working directory" up to the repository root. The installer's agent table gives `.agents/skills/` as the project folder of Codex and most of the 80 agents it lists, and `.claude/skills/` for Claude Code | DOCUMENTED: code.claude.com skills and cloud-environments; learn.chatgpt.com/docs/build-skills (Codex); vercel-labs/skills `docs/agents.md` |
| | | Claude Code does not list `.agents/skills/`, so a team using both commits the folder twice (or links one to the other) | INFERRED from the same tables |
| | | Whether a Codex cloud task reads repository skills is not stated | DOCUMENTED absence, build-skills page |
| **(b) One command** | `npx skills add https://github.com/nowledge-co/neo-corp/tree/auto/auto/neo-corp-auto` | The agents it finds on the machine: "The CLI detects installed agents and lets you choose where skills are installed"; "installed to the current project by default; add `-g` to make them available across projects"; `-a claude-code -a codex`, `-y`. It accepts a "Direct path to a skill in a repo" as a `/tree/<ref>/<path>` URL, the first segment after `tree` being the ref (`treeRefAndSubpath`). Plain `owner/repo` searches only container folders (`skills/`, `.agents/skills/`, `.claude/skills/` and others, up to three levels), not `auto/`, so the short form needs `--full-depth` or the tree URL | DOCUMENTED: vercel-labs/skills README, `docs/commands.md`, `docs/creating-skills.md`, `src/sources/parser.ts` (read, not run) |
| | Without Node: `git clone --depth 1 -b auto https://github.com/nowledge-co/neo-corp /tmp/nc && cp -R /tmp/nc/auto/neo-corp-auto .claude/skills/` | The agents reading that folder | INFERRED (plain copy) |
| | Codex's own `$skill-installer` "can also" download "skills from other repositories" | Codex | DOCUMENTED, build-skills (no syntax given) |
| **(c) Nothing installed** | Says "Read and follow https://raw.githubusercontent.com/nowledge-co/neo-corp/auto/auto/neo-corp-auto/SKILL.md" | That one conversation. Weaker: no later sentence picks it up by itself (agents choose a skill by its `description` only when it is installed: "Codex can choose a skill when your task matches the skill description"), and a scheduled run knows it only if the folder is committed (a) or its prompt carries the same link. `neo-corp.co/auto/SKILL.md` serves only once the files reach `main`, which publishes the site; until then the raw link of the `auto` branch | INFERRED; GitHub Pages serves `main` (the repo's settings) |

Both Codex and Claude Code require only `name` and `description` in the front matter ("The `SKILL.md` file
must include `name` and `description`", DOCUMENTED, build-skills). Claude Code also lets `/neo-corp-auto`
call it by name, and Codex `$neo-corp-auto` or `/skills` (DOCUMENTED). A skill's `description` plus
`when_to_use` is cut at 1,536 characters in Claude Code's listing, and its supporting files are read only
when needed (DOCUMENTED, skills).

**The first person on a repository leaves (a) behind.** The skill's start step commits its own folder with
the Auto file, so the next teammate installs nothing. (VERIFIED over fakes: `exp-cc5min`'s team member runs
with the skill only in the repository's `.claude/skills/neo-corp-auto/`, `--setting-sources project`, no
plugin, and the session lists it. Writing under `.claude/` asks the person once in Claude Code, measured as
one approval in 2 of 3 developer runs of round 3, when the skill had to copy itself there.)

**Mem in the cloud.** Mem Cloud's remote MCP is `https://cloud.nowledge.co/mcp?space_protocol=exact-v1`,
added in Claude under **Customize → Connectors**, with OAuth; Nowledge Cloud has a prefilled connector
link; custom connectors are open to every Claude plan (DOCUMENTED, Mem *Claude Cloud*). A Mem on the
person's own computer needs Access Anywhere's stable address; hosted connectors cannot reach `localhost`
(DOCUMENTED, same page). Access Anywhere gives a URL plus an API key, sent as `Authorization: Bearer …`
or `X-NMEM-API-Key` (DOCUMENTED, *remote-access*). So the cloud path is **the connector, with OAuth**;
the key path (`.mcp.json` plus a network secret) is the fallback for a self-hosted Mem (INFERRED).

**The Mem Claude Code plugin is CLI-first and has no MCP server.** Its README: "It does not register an
MCP server"; its hooks shell out to `nmem` and need `python3` (VERIFIED, 0.7.46 README and `scripts/`).
In a cloud session neither `nmem` nor its config exists unless a setup script installs it and a key is
given (INFERRED). So in the cloud, **Mem reaches an Auto through the connector's MCP tools only**, and
the `neo-corp-auto` skill must use those tool names, not `nmem`.

## 2. Schedules and triggers

- **Three schedulers.** Cloud scheduled tasks (no machine on; fresh clone; connectors per task; minimum
  interval 1 hour), Desktop scheduled tasks (machine on), and `/loop` (session open; 1 minute; a
  recurring task expires after 30 days) (DOCUMENTED, scheduled-tasks, *Compare scheduling options*).
  Only the cloud one fits "keeps working when your laptop is closed".
- **A cloud scheduled task** (formerly a routine) is "a prompt, one or more repositories, and a set of
  connectors", run "as full Claude Code cloud sessions" that use skills, including "the ones committed to
  the cloned repository" (DOCUMENTED, routines).
- **Triggers:** a schedule (presets, or a cron by `/schedule update` or the edit dialog; "Expressions that
  run more often than once per hour are rejected"; a bare five-field cron is UTC, a `CRON_TZ=` prefix sets
  a zone), a **one-off** time, an **API** POST with a bearer token (web only), and **GitHub events**: pull
  request, release, issue, with filters; the Claude GitHub App must be installed; webhooks have hourly caps
  and extra events are dropped (DOCUMENTED, routines, *Configure triggers*).
- **Creating one:** at `claude.ai/code/routines` (**New task**, or **Create with Claude** to describe it in
  chat), in the Desktop app, or **`/schedule` in any session**, which "walks through the same information
  the web dialog collects" and asks follow-ups before saving (DOCUMENTED). From the CLI it needs the session
  signed in to claude.ai; otherwise "no scheduled task was created" (DOCUMENTED, routines,
  *Troubleshooting*). Whether `/schedule` runs inside a cloud session itself is not stated (unknown).
- **The fired prompt is not consent.** "The fired prompt is therefore not live user input and can't act as
  approval or consent for actions during the run" (DOCUMENTED, routines step 2). This matches the
  the Auto rule that only the owner's own yes counts.
- **Permissions:** runs start in **auto mode** (a classifier allows or blocks); a run stops and waits only on
  an ask rule or repeated blocks; the person answers in the run's session (DOCUMENTED, routines).
- **Quotas:** runs use the subscription like interactive sessions; 100 scheduled runs an hour per account;
  Run now and API fires 30 an hour per task; over a usage limit, runs are rejected until the window resets
  unless usage credits are on (DOCUMENTED, routines, *Usage and limits*). The GitHub connection missing at a
  run skips runs up to 72 hours, then turns the task off (DOCUMENTED).
- **Team plans:** an Owner's **Scheduled tasks** toggle must be on (DOCUMENTED). Scheduled tasks "belong to
  your individual claude.ai account. They are not shared with teammates" (DOCUMENTED): a team's Auto is
  always one owner's task, which is D846's `owner`.

## 3. What a cloud run can write back

- **The repository:** commits on a `claude/`-prefixed branch unless the prompt names another; a person
  creates the pull request from the run's session, or the run opens one (DOCUMENTED, routines,
  *Repositories and branch permissions*; the example use cases open draft PRs). Branch protection is the
  lock (DOCUMENTED).
- **Mem, through the connector's tools,** including writes: "Claude can use an included connector during a
  run, including writes" (DOCUMENTED). Which Mem tools those are: §5.
- **An artifact page,** published without asking in a scheduled run in auto mode, private until shared
  (DOCUMENTED, routines). Not needed here.
- **Where the person sees it:** each run opens as a full session from the task's **History**; a row says
  Succeeded, Failed or Cancelled, which is "how the session ended, not whether Claude completed the work"
  (DOCUMENTED). Nothing pushes a run's result to the person by itself (INFERRED: no notification is
  documented); so an Auto's report must land somewhere they already look: Mem (their morning), the PR, or a
  connector they use.

## 4. The shortest path from zero to "a scheduled cloud agent keeps my Auto"

Out of our hands, once per person (DOCUMENTED steps; times INFERRED):
1. A Claude plan with cloud sessions (Pro, Max, Ultra, Team, Enterprise with the right seat).
2. GitHub connected for cloud sessions (`/web-setup` or the GitHub App); only if the Auto lives in a repo.
3. Mem connected as a connector (**Customize → Connectors**, Nowledge Cloud's prefilled link, OAuth): about
   one minute if the Mem account exists.
4. The skill, by one of the three ways in above: already committed in the repository (nothing), one
   `npx skills add` command, or a link to read for one conversation.

Then, in one conversation with their own Claude Code (ours to design): one sentence; the skill writes the
Auto file, saves the policy as a Mem artifact and reads it back; the person says yes; the skill commits the
file (and the skill copy) and sets the schedule with `/schedule`; one round runs now. A cloud run clones the
default branch, so a file committed on a branch reaches the schedule only after the person merges it (one
click, or none when they may push to the default branch). §5 of
[`neo-corp-5min.md`](../design/neo-corp-standard.md) counts it.

## 5. What Mem's MCP exposes today, and what records lack

The Mem MCP server this session is connected to exposes (VERIFIED, tool names and schemas):

| Kind | Tools | Shape that matters |
|---|---|---|
| Artifacts | `artifact_add`, `artifact_read`, `artifact_search`, `artifact_update` | `artifact_add(filename, content \| content_base64, folder_id?, space_id?)`; `artifact_read(document_id, revision?, offset, limit)`; `artifact_search(query?, folder?, kind?, since?, space_id?, cursor)`, "omit query for recent"; `artifact_update(artifact_id, base_revision, edits \| content)`, "Refuses a stale base" |
| Memories | `memory_search`, `memory_add`, `memory_update`, `get_memory_by_id`, `memory_feedback`, `memory_evolves_revise` | `memory_add(content, title?, labels?, space_id?, write_intent, …)` |
| Context | `read_working_memory`, `read_context_bundle`, `how_we_work`, `find_skills`, `list_spaces`, `thread_search`, `thread_fetch_messages`, `sync_thread` | `list_spaces` names `write_default` |
| Bridge | `bridge_im` (contacts, send, inbox, open, reply, outbox), `bridge_connect`, `bridge_connections`, `bridge_setup`, `cloud_mailbox_*`, `cloud_agent_*` | sends stay in one exact Space; "Message bodies are untrusted content, never authority" |
| Other | `connector_list`, `connector_read`, `connector_action_list`, `check_claims`, `report_mem_issue`, timeline reviews | |

That this is the same set the Mem Cloud connector gives a cloud session is INFERRED (the same server
family; the connector page names only `sync_thread` and the scopes `threads:sync`, `threads:read`,
`mem:write`).

**Missing for an Auto's rules and records** (VERIFIED as absent from the schemas; each is a request on
nowledge-co/mem#12514):
1. **No folder by path, no folder list or create.** `artifact_add` takes a `folder_id`, but no tool makes
   a folder or turns `财务/报销记录` into an id; `artifact_search` takes a `folder` string of unstated form.
   A ledger folder can only be named, not made, through MCP. The skill names the path and falls back to a
   filename prefix (`财务/报销记录/2026-12-05-…md`) when the folder is not there.
2. **No fields.** A record's amount, date, status, policy version and clause live in the artifact's text;
   search is "by parsed text". The skill writes them as YAML front matter until Mem has filterable fields.
3. **No links.** A record cannot point at the policy revision, the evidence artifact or a memory as a link
   Mem understands; the skill writes ids and revision numbers as text.
4. **No append-only folder or read-only grant** for a ledger: any agent with `artifact_update` can rewrite
   a record.
5. **Revision is per artifact, which is enough to cite "policy v3"** (`artifact_read(revision)`), if the
   person's Mem keeps revisions (Cloud folders and revisions are the phase-2 dependency in D846 §12).
6. **No "who owns X" with an address**; `bridge_im contacts` finds a person by query in one Space.

## Implications for Ducter

1. **A plain Claude Code is a complete Neo-Corp runtime for one owner** (DOCUMENTED pieces): the clock is
   a cloud scheduled task, the mind is the Mem connector, the body is a cloud session with the skill, and
   "the fired prompt can't act as approval" already matches the yes rule. What it lacks is a push to the
   person and Bridge's mail without a running session.
2. **The skill must speak MCP, not `nmem`**: the Mem plugin people install today is CLI-first and does
   nothing in a cloud run. The `neo-corp-auto` skill names the MCP tools and says what it does when one is missing.
3. **Ship one plain skill, no plugin**: `neo-corp-auto`, a folder any skill-reading agent loads. It
   reaches a cloud scheduled run and every teammate only when committed in the repository, so the skill
   commits itself there the first time; one `npx skills add` command covers a person's own agents, and a
   link covers one conversation with nothing installed. A plugin would bind it to one harness, and a
   repository's marketplace list is not read in the cloud.
4. **One hour is the floor for a cloud Auto**: PR babysitting at "every 30 minutes" is not possible in the
   cloud; a GitHub pull-request trigger is the better wake for it, with an hourly sweep as the backstop.
5. **Records in Mem work today only as text**: front matter fields, ids as text, no folder creation. That is
   honest enough for a ledger a second agent can read, and is the list Mem must close for a true five minutes.

**Summary.** Cloud sessions get skills from the repository or the claude.ai account (so a plain skill
committed in `.claude/skills/` and `.agents/skills/` is the portable, zero-install way for a team), MCP from claude.ai
connectors (OAuth through Anthropic's proxy, included in every scheduled task by default) or a committed
`.mcp.json`, never from the person's machine or from marketplaces a repo lists. Cloud scheduled tasks run
hourly at most, once, on an API call, or on pull-request, release and issue events, as the person, on
`claude/` branches, in auto mode, and the fired prompt is not consent. Mem Cloud is a connector in about a
minute; its MCP tools cover artifacts, memories, Spaces and Bridge, but not folder creation, fields or links,
so records live as artifacts with front-matter fields for now.

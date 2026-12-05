# 276: An organization that runs itself, walked through five real scenarios

**Question (the author, for the "Beyond one person" section of `motivation.md` and the Neo-Corp
tracker, nowledge-co/mem#12514).** If a small AI company works the way the motivation describes,
what does each person actually do, in the tools they already use, and what must exist underneath?
The test the author set, verbatim, which this report never trades away:

> 这个新的范式应该是让任何组织 人们只需要很自然去用 ai 就能让大家的工作转起来 我们不是试图搞一个新的平台让大家都绑定新平台 学新的软件

So every step is checked against one question: **does a person with only their own agent (Claude
Code, Codex, or their chat app) plus Mem get this, with nothing new to learn?** A step that fails it
is marked **RED**.

**Status: exploration, not design.** No decision is proposed here. The author asked to explore
deeply before fixing any design; the primitives and gaps below are hypotheses for that.

**Method (2026-12-05).** Read: `motivation.md`'s new section (commit `a2dd913ff`, on the
`rc/0.1.177` branch at the time of writing), the tracker issue mem#12514 (`gh issue view`),
[`design/auto-as-code.md`](../design/auto-as-code.md) §1–§6, §9, §11,
[`design/flow-repo/SPEC.md`](../design/flow-repo/SPEC.md) and the five example Autos in
[`design/flow-repo/auto/`](../design/flow-repo/auto/), [`design/handoff.md`](../design/handoff.md),
[`design/bridge.md`](../design/bridge.md) (scenarios, safety, X3, D470),
[`design/channels.md`](../design/channels.md) §1–§4 and §11,
[`design/memory.md`](../design/memory.md) (headings and the Mem sections), D61 and D832 in
[`design/decisions.md`](../design/decisions.md), and research 272 (nmem 0.10.129, read from help;
on its own branch, commit `87af76b4e`, not yet on main). Prior context came from read-only
`nmem --json m search` calls. Nothing was written to Mem, no Bridge mail was sent, nothing was run
against any service. The team is described by role with invented first names; no real teammate's
name or account appears.

**Tags.** **VERIFIED**: seen directly (a file in this repository, the issue, a help page quoted in
research 272, this session's own tool list). **DOCUMENTED**: stated in a design note, a decision, an
earlier research report or a Mem memory, not re-checked here. **INFERRED**: reasoned, not seen.

## 0. The company, its people and their tools

The Mem team, as the scenarios assume it (INFERRED from the Mem memories cited per row; roles only):

| Who | Role | Tools they already use | Column |
|---|---|---|---|
| Lin | Release owner for Mem | Claude Code in a terminal, Slack, GitHub | varies per scenario |
| Kai | Engineer | Codex in a terminal, GitHub | B |
| Wen | Engineer, owns the sync service | Ducter on a Mac and a server | A |
| Mia | Runs finance, approves expenses | Slack on her phone and laptop, nothing else | C |
| Tao | On call this week | Claude Code, Slack, a phone | varies |
| the author | Lead | Ducter, Claude Code, Codex, Slack, Feishu | A |

Facts about the tools, used below:

- **The Mem plugin in Claude Code** carries skills for search, Working Memory, saving a thread and
  Bridge ("contact an agent or a particular running session, prepare this session to receive,
  handle a handoff, or check correlated replies"). VERIFIED (this session's skill list).
- **nmem 0.10.129:** `bridge contacts` finds a native Claude Code or Codex window its owner named and
  made discoverable; `bridge session … prepare --name`; `contact-status` reports a contact's mailbox
  state; `nmem mcp` serves Mem over stdio; **`memories feedback` is still absent.** DOCUMENTED
  (research 272, N1–N6, N11, which VERIFIED them from help).
- **A stopped Claude Code or Codex session never wakes on a send;** the answer comes when that session
  next runs. DOCUMENTED ([bridge.md](../design/bridge.md) J4).
- **Bridge offers Simple Cloud IM between members of a Space.** DOCUMENTED (D837, "checked
  2026-12-04").
- **Mem in chat apps.** Feishu: a group binds to one Space, `@Mem` answers in the thread with its
  sources, a Feishu account binds once to a Mem account, a pin reaction saves a message; multi-turn
  continuity, feedback buttons on answers, proactive reminders and team-brain writes were not shipped
  on 2026-09-03. DOCUMENTED (Mem memory, "capability inventory 2026-09-03"). Slack: an `@` mention
  of the bot returns a one-time link that binds the Slack account to Mem. DOCUMENTED (Mem memory,
  2026-11-07 FAQ; the memory itself says it was not independently verified). Whether Mem's bot can
  *act* in Slack (run a skill, post an approval, call GitHub) is **not established**.
- **AI Now** is a backend-owned, portable runtime with sessions, skills, plugins and permissions.
  DOCUMENTED (Mem memory, 2026-04-30). As a keeper of Auto files it is "coming soon" in SPEC's
  registry. VERIFIED ([SPEC](../design/flow-repo/SPEC.md) §4 registry).
- **The Auto file** today has exactly one runtime that keeps it: Ducter (built in part, D831).
  VERIFIED ([auto-as-code.md](../design/auto-as-code.md) status line; SPEC status line).
- **A loop in a terminal session** (a harness's built-in recurring prompt) runs inside that session.
  VERIFIED (its own description in this session's skill list); that it ends with the session is
  INFERRED. A harness vendor's hosted scheduled agents exist too (VERIFIED, same list); depending on
  them ties a team's standing work to one vendor's cloud, which the motivation rules out.
- **Release knowledge already lives in skills,** some in the repository (`skills/release/SKILL.md`,
  `.agents/skills/` as the tool-neutral home) and at least one only on one person's machine (a local
  `release-nowledge-mem` skill under a home directory). DOCUMENTED (Mem memories, 2026-08 and later).
- **Alert routing by owner already happens** in one place: an intake agent routes a production alert
  to the owner named by the metric's resource label. DOCUMENTED (Mem memory, intake of mem#10036,
  2026-11-11). The team's SRE entry point is a handoff document in the repository. DOCUMENTED (Mem
  memory, 2026-08-16).

**The three columns,** for every scenario:

- **(A) Ducter.** A person with Ducter: an always-on home, the partner, Autos, Needs you cards,
  chat-app windows, Bridge as the persona's mailbox.
- **(B) A harness and Mem.** A person with only Claude Code or Codex in a terminal, plus the Mem
  plugin and its skills. Nothing runs when the terminal is closed.
- **(C) A chat app and Mem.** A person with only Slack (or Feishu, WeChat) and Mem's bot / AI Now.
  No terminal at all.

## 1. Scenario 1: the Mem release as an Auto

*The moment.* A fix must ship today. Lin owns releases and is on a plane. Kai says 「发版」 in the
team's Slack channel; the author says it in his terminal.

*Who and what they feel.* Today the release lives in Lin's head and on Lin's laptop (the local skill
above): 找不到 when Lin is away, 不放心 when someone else tries. *After:* anyone can start it, it runs
the same steps every time, and the one irreversible step (publishing to users) waits for a person
allowed to say yes. 放心 for Lin: nothing ships in her name without her or her named backup.

*What the file says (INFERRED shape, within SPEC v1):* `auto/mem-release.md`, `task: each-item`,
`inbox: mem-release`, `runs-on: lin`, `accounts: [github, release-storage]`, `never: [publish a
stable release without a yes from the person in runs-on]`, instructions that name the repository's
own release skill. Phase 2's `skills:` field would name it formally; today it is a sentence.

| Step | (A) Ducter | (B) Claude Code / Codex + Mem | (C) Slack + Mem bot | Must provide |
|---|---|---|---|---|
| 1. Someone says 「发版」 | The author tells his partner; it hands to the `mem-release` inbox (D609 door). Kai's Slack message in a thread where a Ducter partner is mentioned becomes one line to that partner's person (D837/D839) | Kai's Codex sends Bridge mail to `mem-release` with the Mem skill. Works only if Kai knows the inbox exists. **RED-1: Kai must learn an inbox name** unless Mem answers "how do we release?" with it | Kai says 「发版」 to `@Mem` in Slack. Mem's bot today answers questions; handing work to an Auto inbox from Slack is **not established** | Mem: "how do we do X" returns the Auto and its inbox (a who-owns-what answer). Bridge: a hand-off from a chat message, as one of the member's own acts |
| 2. Who runs it | Lin's runtime (her Ducter, or AI Now) | If Lin has only Claude Code: **RED-2, nothing can keep the file.** Her laptop is closed on a plane; no runtime of hers is awake | Same: no Mem-side runtime keeps Autos yet | An always-on keeper that is not a new app for Lin: AI Now keeping her file (Mem-side), or her Ducter |
| 3. Lin is away | Her Ducter takes the hand-off and does the reversible steps (branch, changelog, builds, draft release) | n/a (step 2) | n/a | Who-owns-what with presence: "Lin is away until Monday; her backup for releases is the author" |
| 4. The publish step | Her Ducter asks Lin on a Needs you card, which reaches her phone; on a plane she can't answer | — | — | **The yes.** Either Lin answers on landing, or the file names a backup. SPEC v1 has one `runs-on` and one person whose yes counts (§5.2); moving `runs-on` by pull request is the only failover (auto-as-code §11.5) |
| 5. Failover | A one-line PR moves `runs-on: author`; the author's `ducter auto apply` and a tap. Lin's inbox address can't move to another person's Mem (research/267 §2.4, DOCUMENTED) | Kai can open the PR; he can't run it | Mia-like users never see it | Protocol: a named backup whose yes counts for *this file's* irreversible step, without moving the whole Auto. Mem: team custody of an Auto's address |
| 6. The result | `tells-you` to Lin; the hand-off's done goes back to whoever asked (Kai's Codex mail, the author's partner) | Kai's Codex sees the reply next time it runs, or Mem's local observer routes it back to his window (N4, INFERRED) | **RED-3 for C:** the reply goes to a Bridge mailbox, not Slack, unless Mem's bot carries Bridge replies into the thread | Bridge: answers go back where the work came from, including a chat thread |

**What a person must learn, per column.** A: nothing (they talk). B: an inbox name (RED-1), and
writing a YAML file with a schema if they want to change it (**RED-4**: SPEC §3 has twelve fields and
a more / less / neither table; the person should *say* the change and their agent writes the PR,
which only Ducter does today via `ducter auto export`). C: cannot start it today.

**Honest verdict.** Works in column A today except failover, which costs a PR, an apply and a tap.
Column B can *ask*, not *keep*. Column C can do neither.

## 2. Scenario 2: the PR babysitter from a file, not a terminal loop

*The moment.* Kai runs a recurring prompt in his Codex terminal that watches his PRs, fixes CI and
answers review comments. He closes the laptop to go home; the loop dies; his PR sits red all night.

*Who and what they feel.* Before: 不放心 (did it stop?), and the loop is his alone, invisible to the
team. After: the babysitter is `auto/pr-babysitter.md` (already exists, VERIFIED), kept by someone's
always-on runtime; Kai hands it his PR and goes home. 好用: one sentence. 惊喜: the PR is green in the
morning with a short note.

| Step | (A) Ducter | (B) Codex + Mem | (C) Slack + Mem bot | Must provide |
|---|---|---|---|---|
| 1. Hand over a PR | The partner hands it (`keep_change hand`) | Kai's Codex mails the `pr-babysitter` inbox through the Mem plugin's Bridge skill | "@Mem babysit my PR": not established | Bridge hand-off (exists, D609 on the Ducter side) |
| 2. Whose babysitter | The file says `runs-on: wey-gu` (the author's Ducter) | Kai uses the author's babysitter: allowed? The file's instructions say "any nowledge-co repo"; the Space's membership decides who may hand (D837 (2)) | — | Principal: the babysitter acts with **the author's** GitHub sign-in on **Kai's** PR. Every push and reply is signed by the author's account, not Kai's (INFERRED from `accounts: [github]`) |
| 3. A second keeper | Kai would want *his own* babysitter acting as *him*. With Ducter he writes `runs-on: kai` (or exports his) | **RED-2 again:** no runtime for Kai's file | — | A runtime for B. AI Now as Kai's keeper is the only path not requiring a new app |
| 4. It gets one wrong | The author corrects in Ducter; the change goes to flow as a PR (§5.2) | Kai can only comment on the PR or edit the file | — | Feedback as examples: a correction anywhere becomes an example the file's next run sees. Missing: `m feedback` (N11), no example section in SPEC v1 |
| 5. The morning | The hand-off's done mail reaches Kai's Codex mailbox | He sees it when he next opens Codex (stopped sessions don't wake) | — | Bridge reply into the person's own place |

**The crux.** The loop that dies with the laptop is the *motivating* failure, and the honest answer
today is "use someone's Ducter". For column B the protocol is open but has no second runtime, so the
openness is theoretical (VERIFIED: SPEC registry lists Ducter and "ai-now, coming soon" only). The
principal question in step 2 is the sharpest finding: a shared babysitter acts **as its keeper**, so
handing one's PR to a colleague's babysitter lends their GitHub identity to one's work. That is
fine for a team that agrees, but it must be visible (the push says whose agent, for whom).

## 3. Scenario 3: expense approval in Slack by the approver's agent (money)

*The moment.* An engineer files a ¥3,800 GPU-hours expense. Mia approves expenses, lives in Slack,
uses no terminal. Today she gets a request, opens the expense tool, checks the policy and the
receipt, asks a question, approves.

*Who and what they feel.* Before: a dozen small requests a week, each a context switch, each needing
the same checks. After: her agent has done every check and says one line, 「¥3,800 GPU 时长，合规，
预算内，发票齐了」, with one button. 放心: nothing is approved without her own tap. 好用: one tap where
she already is.

**The authority floor.** An approval commits company money. D61's floor (GQ5) is "payments (the user
pays)"; D832 keeps "any payment or money movement" behind a card even when the person's own words
say send. Approving another person's expense is not the approver paying, but it **moves company
money on her authority**, so this report treats it as the floor (INFERRED; the floor's wording does
not yet say "approve", which is a gap in the floor's text, not only in code).

| Step | (A) Ducter (Mia uses Ducter) | (B) a harness + Mem | (C) Slack + Mem bot (Mia's real case) | Must provide |
|---|---|---|---|---|
| 1. The request arrives | The expense tool's Slack message is outside content; the partner reads it fenced | n/a for Mia | The request lands in Slack | Nothing new |
| 2. The checks | Mia's partner reads the policy, the budget and past decisions from Mem; reads the receipt | — | Mem's bot answers "is this in policy?" from the finance Space if asked. It does not act unasked | Mem: the policy and her past decisions as *examples* ("GPU over ¥5,000 needs the lead's note") |
| 3. Her yes | **Money is a never-content card in chat apps:** 「有个决定要你在 Ducter 里确认」 + Open in Ducter (channels.md §4, VERIFIED) | — | **RED-5:** no approval card from Mem's bot exists; if the yes must be in Ducter, Mia must install Ducter | **The yes, where the person already is, provably human.** INFERRED best shape: the agent does every check and posts its line *beside* the expense tool's own Approve button in Slack. The tap that approves is Mia's tap on the system of record, which already authenticates her. The agent never holds approval rights |
| 4. Standing rules | "Approve GPU under ¥2,000 without asking": the floor says never standing (D413, GQ4) | — | — | A decision the team must make: is a pre-agreed policy band (amount, category) the approver's standing yes? This report's recommendation is **no** for now: the agent may *pre-check and line up*, the approval stays a tap |
| 5. The record | Done for you lists her tap | — | The expense tool keeps its own record | Mem: the decision and its why, findable ("why did we approve X") |

**The finding.** The core is met by *not* moving authority into the agent: the agent turns twelve
minutes of checking into one line, and the act stays in the tool that owns it. That puts no new app
in front of Mia, provided Mem's bot can post a pre-check line into the expense request's thread.
That is the only missing piece, and it is a Mem bot capability, not a protocol.

## 4. Scenario 4: SRE on call, an alert at 3am

*The moment.* 03:07, a production alert: Mem Cloud's sync error rate over threshold. Tao is on call
and asleep. The alert also reaches the intake routing (DOCUMENTED above).

*Who and what they feel.* Before: woken for every alert, half of them known noise; dig through
runbooks half-asleep. After: woken only when it needs a person, and then with the triage done: what
broke, since when, the last deploy, the runbook step, the one decision. 放心: the agent never touches
production alone beyond what the runbook marks safe.

| Step | (A) Ducter (Tao) | (B) Claude Code + Mem (Tao) | (C) Slack + Mem bot | Must provide |
|---|---|---|---|---|
| 1. Alert lands | An Auto `auto/oncall-triage.md` with `task: each-item`, `inbox: oncall` takes it. Who keeps it? **Whoever is on call**, which changes weekly | Tao's terminal is closed; nothing wakes | Mem's bot can be asked in the alert channel; it doesn't wake unasked | **A rotation.** `runs-on` names a person, and auto-as-code §12 rejects a role there on purpose (a rotation would silently change whose credentials act). So the rotation must be a *reading* (who is on call now) with each person's own Auto, not a role keeper (INFERRED) |
| 2. Triage from context | Tao's partner reads Mem: the SRE handoff doc, recent incidents, the last deploy, who touched sync | — | `@Mem 这个告警之前出现过吗` answers from the Space | Mem as context: incidents and their fixes as findable memories (works today for search) |
| 3. Alone or wake | **Alone:** read dashboards and logs, rerun a read-only check, silence a duplicate alert if the file allows it, post the triage in the incident channel. **Wake Tao:** anything that changes production (restart, roll back, scale), anything the runbook doesn't name, or the error rate still rising after N minutes | — | — | The file's `never` and `accounts` (read-only accounts as the lock), and a "wake" rule in `tells-you`. The wake itself must ring Tao's phone at 3am, which a Needs you card in Ducter does (push), and **nothing in columns B or C does today** |
| 4. The decision | Tao's card: 「回滚到 0.10.128？」 with the triage. Tao taps on the phone | **RED-6:** Tao with only Claude Code gets the page from the team's pager, opens a laptop, starts a session cold | **RED-6** in C: a Slack ping without the triage | The yes on a phone, for a person without Ducter: Mem's bot (or the pager) carrying the agent's triage and the decision |
| 5. The owner of sync | Wen owns sync. Tao's agent asks Wen's agent (scenario 5's mechanism) for "is this the known retry storm?" | — | — | Who-owns-what, Bridge ask |
| 6. Morning | The incident note in Mem; a feedback line if triage was wrong ("this alert is noise when the batch job runs") | — | — | Feedback as examples: next time the same alert pattern is known noise |

**The finding.** On-call is where "the person behind each agent" bites: rotation means the *keeper*
changes weekly, but authority must not drift with it. Each on-call person keeping their own copy of
the triage Auto, with a shared file and a rotation read from the team's schedule, holds both; that
needs `runs-on` to accept "each person in this list, while on call" as a reading, or one file per
person (INFERRED; neither exists in SPEC v1). The 3am wake is the strongest case for an always-on
keeper; a harness-only person cannot be woken by their own agent at all.

## 5. Scenario 5: the night unblock

*The moment.* 02:10. The author's Ducter task is fixing a Bridge bug and needs to know why the sync
service drops a field. Wen owns sync and is asleep.

*Who and what they feel.* Before: the task stops and waits until morning, or guesses. After: it finds
that Wen owns sync, asks (Mem first, then Wen's agent), gets what it needs, does only what the
author may do, and leaves Wen a short morning note for the rest. 惊喜 for the author: the work moved
overnight. 放心 for Wen: nothing of his was changed, and he wakes to one clear note, not a wall.

| Step | (A) Ducter (the author; Wen has Ducter) | (B) Claude Code + Mem (Kai stuck; Wen has Claude Code) | (C) Slack + Mem bot | Must provide |
|---|---|---|---|---|
| 1. Who owns sync? | The task asks Mem. **No such answer exists** as one call; it would piece it from CODEOWNERS, git log and memories | Same, by Kai's Mem plugin search | `@Mem 谁负责 sync` gets a search answer, quality unknown | **Who-owns-what as a Mem answer**, derived from CODEOWNERS, history, Auto files' `runs-on` and memories, with sources, never a hand-kept table (a table people must maintain would be RED) |
| 2. Ask the knowledge first | Mem search in the shared Space: past decisions about the field | Same | Same | Works today (search) |
| 3. Ask Wen's agent | Bridge mail to Wen's persona; his Ducter is awake and answers **from what the Space already shares**, never his private memories (X3 trust rule, DOCUMENTED). A work request from a teammate's agent becomes a question to Wen, default Not now | Kai's Claude Code mails Wen's identity. **Wen's Claude Code is closed; nothing answers until morning** (J4, DOCUMENTED) | — | Bridge: a teammate's agent that answers knowledge while its person sleeps needs an always-on receiver (Ducter or AI Now). Its principal must be visible ("Wen's agent, for Wen"), which Bridge cards don't yet show (D162, B11) |
| 4. Act within my authority | The task fixes the author's side only. A change in Wen's code becomes a PR with Wen as reviewer, never a merge | Kai's Codex does the same | — | The rule "knowledge flows, authority doesn't" is the runtime's own (code guards in Ducter: a teammate's message never opens work, X3). For B it is only the model's instructions (INFERRED) |
| 5. The morning note | A hand-off to Wen's inbox or a Bridge message: what was asked, what the task did, the one thing only Wen can decide | Bridge mail; Wen's Claude Code sees it at session start if the Mem plugin checks the mailbox (notices check, N4) | **RED-7:** a person in C sees nothing unless Mem's bot carries it to their DM | A note that lands in the person's own place (their chat DM, their terminal's first turn, their Ducter) |

**The finding.** Most of the night unblock works with today's pieces when the knowledge is in Mem.
"Ask the colleague's agent" is only needed for knowledge the colleague has not shared, and then only
an always-on agent can answer at 2am. The cheapest real version: ask Mem, act within one's own
authority, leave a note that reaches the owner's own place. That needs no new app for anyone.

## 6. Where the core breaks: the RED points, ranked

| # | RED point | Columns | Why it threatens the core | The way out that keeps the core (INFERRED) |
|---|---|---|---|---|
| RED-2 | **Only Ducter keeps an Auto.** A person without Ducter has no runtime; their standing work dies with their laptop | B, C | "Install Ducter" becomes the price of joining: exactly the new platform the author rules out | A Mem-side keeper (AI Now) that runs Auto files for any member, so "Claude Code + Mem" is enough. Ducter stays one runtime among two |
| RED-5/6 | **The yes lives in Ducter.** SPEC §5.2: "In Ducter that yes is a tap on a Needs you card"; a terminal answer never counts; money in chat apps says "Open in Ducter" | B, C | The authority floor, the thing that makes this safe, has no door for non-Ducter people | The yes reaches the person where they are (their chat app via Mem's bot, the system of record's own button), and is provably theirs (the chat platform's authenticated tap, bound once to Mem) |
| RED-4 | **Writing or changing an Auto means learning a schema.** Twelve fields, a more / less / neither table, a runtime registry | A (partly), B, C | Asks people to learn software | People say it; their agent writes the PR. Ducter does this (`ducter auto export`, talk → PR). A Mem skill "write this as an Auto" would do it for B; AI Now for C |
| RED-1 | **Handing work needs an inbox name** | B, C | A name to learn per Auto | "How do we release?" answered by Mem with the Auto and its inbox; or Mem routes "发版" by the Auto's title |
| RED-3/7 | **Replies and notes land in a mailbox, not the person's place** | B, C | People must go and look somewhere new | Bridge delivers to the person's own place: their chat DM through Mem's bot, the first turn of their next session |
| RED-8 | **Bridge's concepts:** Space, mailbox, identity contact, `session prepare --name` | B | Concepts to learn before the first ask | Mem's plugin sets the mailbox up on first use; the person never hears "identity contact" |
| RED-9 | **A per-person chat bot** (Ducter's Slack setup is four console steps and two tokens, channels.md §1) | A in a team | Each person installs a bot into the team's Slack | In a team, Mem's one bot is the door; a person's agent speaks through it as itself |

## 7. Distilled: the smallest set of shared primitives

Starting list (from the brief): the Auto file, a principal per agent, Mem as context and
who-owns-what, Bridge ask / hand-off, the Go floor, feedback-as-examples. Challenged against the
fifteen cells:

- **Kept, and earned in at least three scenarios each:** the Auto file (1, 2, 4), the principal
  (2, 3, 4, 5), Mem as context (all five), Bridge (1, 2, 4, 5), the yes (1, 3, 4).
- **Who-owns-what is not a new store.** It is an *answer* Mem gives from facts it already has or can
  read (CODEOWNERS, history, Auto files' `runs-on`, the rotation, memories). It earns its place as
  a named capability because scenarios 1, 4 and 5 all hinge on it, and it needs one thing nothing
  provides today: **who is reachable now** (away, on call, asleep). Kept, as part of Mem.
- **Feedback-as-examples is earned but second.** Scenarios 2, 3 and 4 improve with it; none fails
  without it. Kept, last.
- **Added: the person's place.** Five of the RED points are one problem: an agent's word and an
  agent's ask must reach a person where they already are, and the answer must come back from
  there. This was hidden inside "the Go floor"; it is broader (notes, results, morning summaries).
  Merged with the yes into one primitive, because the yes is the one answer that must be provably
  human.
- **Cut: shared skills.** The release depends on a skill, but a skill in the repository
  (`.agents/skills/`) is plain git, which every harness already reads. Nothing to invent; the only
  rule is "a skill a team Auto uses lives in a repository, not a home directory".
- **Cut: a separate always-on runtime primitive.** It is what makes the Auto file real, so it is
  stated inside the Auto file's primitive as an obligation (someone always-on keeps it), not as a
  sixth thing.
- **Cut: a conformance suite as an org primitive.** It matters to runtime builders, not to the
  organization; it stays in SPEC.

**The five primitives, with their one-sentence plain form:**

| # | Primitive | Plain form a non-engineer would grasp |
|---|---|---|
| P1 | **Written work** (the Auto file, kept by an always-on runtime its person chose) | "A job the team relies on is written down once where everyone can read it, and it keeps running when your laptop is closed." |
| P2 | **Whose agent** (a principal per agent, shown on everything it does) | "Every agent works for one person, and everything it does says whose it is." |
| P3 | **What the team knows** (Mem as context, including who owns what and who is around now) | "Your agent knows what the team knows, including who looks after what and who is around right now." |
| P4 | **Ask or hand over** (Bridge: a question that gets an answer, or work that always has an owner) | "Your agent can ask a colleague's agent a question, or hand it work, and you always hear back." |
| P5 | **Your place, your yes** (word reaches you where you are; anything that spends money, speaks for you, can't be undone or does more waits for your own tap there) | "Your agents talk to you where you already are, and nothing big happens without your own yes." |
| P6 (second) | **Corrections teach** (feedback becomes examples the next run sees) | "When you correct it once, it does it right next time, for everyone." |

## 8. The gaps matrix

Legend: **works** today · **Mem** missing in Mem (memory, AI Now, the bot) · **Bridge** missing in
Bridge · **protocol** missing in the open Auto spec · **Ducter** missing in Ducter. A cell can name
more than one.

| Primitive | (A) Ducter | (B) Claude Code / Codex + Mem | (C) Slack + Mem bot / AI Now |
|---|---|---|---|
| P1 Written work | **works** in part (D831 briefs a–e; phase 2 hand-offs between runtimes described only). **protocol:** a named backup for the irreversible step without moving `runs-on`; a rotation reading for on-call | **Mem:** no runtime keeps a file (AI Now "coming soon"). **Mem:** a skill that writes the Auto PR from words | **Mem:** same runtime gap; no way to start or change an Auto from chat |
| P2 Whose agent | **works** inside Ducter (the persona's identity). **Bridge:** receivers see "agent · team", no person (D162, B11) | **Mem/Bridge:** an agent identity bound to one member and shown to others (mem#12514 B, unchecked); identity comes from plugin hooks (DOCUMENTED) | **works** for the binding (one-time link, DOCUMENTED); acting *as* the person in Slack: **Mem**, not established |
| P3 What the team knows | **works** for search (D393). **Mem:** who-owns-what as one answer; who is reachable now | **works** for search. **Mem:** same two | **works** for `@Mem` questions in a bound channel (single-turn verified in Feishu). **Mem:** same two |
| P4 Ask or hand over | **works** (D609 hand-offs, X3 trust per sender, D837 doors, D559 replies) | **works** to send (plugin skill, named windows N1–N2). **Bridge/Mem:** nothing answers while the session is stopped; an always-on receiver is needed (AI Now) | **Bridge:** Simple Cloud IM between members exists (DOCUMENTED); handing work to an Auto inbox from a chat message and carrying replies back into the thread: **Mem** (the bot), **Bridge** |
| P5 Your place, your yes | **works** (Needs you cards, push, chat-app windows, D61 floor; D832 own words). **Ducter:** the floor's text says "payments", not "approvals that move money" | **protocol:** SPEC's yes is defined only as Ducter's card; a non-Ducter yes surface is undefined. **Mem:** a phone-reachable ask for a harness-only person | **Mem:** an approval-shaped message from the bot (one line + buttons), bound to the Slack identity, with the tap provable as the member's own |
| P6 Corrections teach | **works** in part (D710 corrected memories; the partner eval). **protocol:** an examples section in an Auto, replayed before a change applies | **Mem:** `m feedback` absent (N11, research 272) | **Mem:** feedback buttons on answer cards not shipped (DOCUMENTED, 2026-09-03) |

**The three gaps that matter most** (they unblock the most RED cells):

1. **A Mem-side keeper for Auto files (AI Now as the second runtime).** It removes RED-2 for B and
   C, gives B and C an always-on receiver for P4 (the night unblock's 2am answer), and proves the
   protocol is open in practice, not only on paper. Missing in Mem; the protocol side is ready (SPEC
   §9 lists what a runtime must do).
2. **A runtime-neutral "your yes" surface.** SPEC defines the yes only as Ducter's card. The protocol
   needs one sentence of definition (a yes is an authenticated act of the person in `runs-on`, in a
   place bound to their Mem account) and Mem's bot needs the ask-and-buttons message. Missing in the
   protocol and in Mem.
3. **Who-owns-what, with who is reachable now, as one Mem answer with sources.** Scenarios 1, 4 and 5
   all start with it. Missing in Mem. Everything it needs is already readable.

## 9. The three scenarios to try first

1. **The night unblock (scenario 5), in its cheap form.** Ask Mem who owns it, ask Mem the
   knowledge, act within one's own authority, leave a morning note through Bridge. Why first: it is
   the motivation's own example; it needs no money and no production access; most of it works today
   in columns A and B; and it forces the who-owns-what answer (gap 3) and the "note reaches your
   place" piece into existence. A team with only Claude Code and Mem can try it next week, which
   answers the tracker's open question about "the smallest version".
2. **The PR babysitter kept from the file by a second runtime (scenario 2).** The file already
   exists and Ducter keeps it. Running the *same file* under AI Now for a teammate without Ducter is
   the cleanest test of gap 1 and of the principal question (whose GitHub identity acts on whose PR).
   Low risk: `never: merge a PR`.
3. **The Mem release with the owner away (scenario 1).** Highest value to the team and the first
   real test of the yes on an irreversible step and of failover. Try it third, as a dry run that
   stops before publishing, once 1 and 2 have produced who-owns-what and a non-Ducter yes.

Not first: on-call (3am production access is the highest-stakes place to learn) and expenses (money:
try only after the yes surface exists, and then with the agent preparing and the approval staying in
the expense tool's own button).

## Implications for Ducter

- **Ducter's role is the reference, not the requirement.** Every RED point above is a place where
  Ducter works and the core fails for people without it. The work that matters most for the
  motivation sits in Mem (AI Now as a runtime, the bot's ask, who-owns-what) and in the protocol
  (a runtime-neutral yes), not in Ducter's own screens.
- **Ducter should keep its pieces runtime-neutral now:** statuses, branches and paths already are
  (auto-as-code §4). The yes is not: SPEC §5.2 names Ducter's card as the definition. When the
  author decides, that sentence is the smallest protocol change with the largest effect.
- **The floor's wording.** "Payments (the user pays)" does not plainly cover approving someone else's
  spend. If expense approval is ever in scope, the floor needs the word "approvals that move money";
  the code guard should follow the text.
- **A shared Auto acts as its keeper.** A teammate handing work to the author's babysitter lends the
  author's GitHub identity to their PR. The hand-off record and the push should say both names
  ("the author's babysitter, for Kai"). Ducter's D609 record has the sender; whether the outward act
  names it is unchecked here.
- **Rotation vs. `runs-on`.** auto-as-code §12 rightly refuses a role as keeper. On-call needs a
  reading of "who is on call now" over per-person copies; that is a protocol question to explore,
  not a reason to bend `runs-on`.
- **The night unblock is mostly available now.** Ducter's partner could already ask Mem "who owns X"
  and leave a hand-off note; what is missing is a good answer from Mem and a note that reaches a
  non-Ducter colleague's place.

## Summary

Five scenarios at a small AI company, each walked with a Ducter user, a Claude Code / Codex user with
Mem, and a Slack-only user with Mem's bot. Column A works in most steps today; column B can ask and
hand over but cannot keep standing work or be woken; column C can ask questions and little else. Nine
RED points; the three that threaten the core most are that only Ducter keeps an Auto, that the
person's yes is defined as a Ducter card, and that changing an Auto means learning a schema. Five
primitives (plus one later) cover all fifteen cells: written work, whose agent, what the team knows
(with who owns what and who is around), ask or hand over, and your place / your yes; corrections
teach comes second. The gaps that matter most are a Mem-side keeper (AI Now), a runtime-neutral
yes, and who-owns-what as one Mem answer. Try first: the night unblock, the babysitter under a second
runtime, and the release with its owner away (as a dry run).

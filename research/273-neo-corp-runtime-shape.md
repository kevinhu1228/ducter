# 273: The runtime shape for an organization that runs itself, and the experiments to run in Ducter first

**Date:** 2026-12-05. **Status:** exploration for the author, no decision. The author's scope: we
practise the paradigm fully in Ducter first; a memory service's own runtime follows later. So this
report names no internals of any other system and no other products. It builds on
[266](266-standing-work-as-code.md), [267](267-team-automation-as-code.md), the Auto file format
([SPEC](../design/flow-repo/SPEC.md)), [`design/auto-as-code.md`](../design/auto-as-code.md),
[`design/standing-work.md`](../design/standing-work.md), [`design/handoff.md`](../design/handoff.md)
and [`design/bridge.md`](../design/bridge.md).

**The core every experiment is weighed against** (the author): 「这个新的范式应该是让任何组织 人们只需要很
自然去用 ai 就能让大家的工作转起来 我们不是试图搞一个新的平台让大家都绑定新平台 学新的软件」. The test:
*does a person with only their own agent (a coding agent such as Claude Code or Codex, or a chat app)
plus the shared memory get this, with nothing new to learn?*

Tags: **DOCUMENTED** = stated in Ducter's design or the SPEC; **INFERRED** = reasoned here. Every
hypothesis below is INFERRED until its experiment runs.

## 1. The shape in one screen

| Layer | Holds | Owner |
|---|---|---|
| **The standing order** | The Auto file: what, when, bounds, examples, who keeps it | The open protocol, stored where the team reviews things (git for engineering teams) |
| **The mind** | What the team knows, who owns what, rulings with reasons, each round's outcome, corrections | The shared memory (Nowledge Mem), reached through MCP and a CLI, which every agent already has |
| **The addresses** | An Auto's inbox, each person's agents, the person behind each agent | The agent mailbox (Nowledge Bridge) |
| **The body and the clock** | Which agent runs a round, which process wakes it | A runtime the keeper picks: Ducter today, others later |

Three rules hold the shape together (INFERRED unless marked):

1. **The clock is a commodity.** The file, the knowledge and the address must not move with it. A
   keeper moves an Auto between runtimes by changing `runs-on` (SPEC §5.3, DOCUMENTED).
2. **Work travels, authority stays home.** Every act uses the keeper's sign-ins and only the keeper's
   own yes widens it (SPEC §5.2, D61, DOCUMENTED). A message is a request, never permission
   (bridge.md Safety, DOCUMENTED). To get something done on someone else's things, hand it to an Auto
   they keep: they already said yes to its file.
3. **Nothing is owned twice.** A runtime that keeps a private memory of the team breaks portability
   the next time someone switches agents; outcomes are written back to the shared memory.

## 2. Experiments to run in Ducter now, ranked

Ranked by value to the core test, then by what they teach a second runtime, then by cost. Each is
small enough to run on the author's team in a week or two.

### E1. Changing an Auto by talking, with no schema to learn (b)

- **Core weight: highest.** If a person must learn `when:`, `task:` or the more/less table, the
  paradigm is a new platform. Talking is how people already use AI.
- **Hypothesis.** Every change a keeper needs can be said in one sentence, in zh or en, in any door
  (Ducter, the terminal, a chat app), and the partner turns it into exactly the changed fields, says
  back what changes in plain words ("from now on it wakes every hour instead of every two; that does
  more, so it starts after your yes"), and carries it to the file as a pull request. Nobody reads
  the front matter unless they want to.
- **Build or change.** Take the five flow examples plus the author's real Autos; write 40 change
  requests as people would say them (cadence, quieter, a new `never`, a new account, a new inbox
  sender, "stop when #10932 merges"), including vague ones ("less noisy") and ones that can't be a
  field. Run them through `keep_change` and the line-preserving patch (auto-as-code §5.2). Add a
  read-back line in the person's words after each change. Add the scenarios to the partner eval
  (D175).
- **Worked if.** ≥ 36 of 40 land on the right fields with the right more/less class; zero changes
  that silently do more; the vague ones get one clarifying question, not a guess; the author and one
  teammate never open the file during two weeks of real changes.
- **Teaches a second runtime.** The talk-to-fields contract: the field list a model must map to, the
  read-back words, and the eval set itself, reusable as a fixture.

### E2. A yes given where the person already is (a)

- **Core weight: high.** Today the widening yes is a Needs you card in Ducter (SPEC §5.2). A person
  who lives in a terminal or a chat app shouldn't have to open Ducter to keep their own Auto moving.
- **Hypothesis.** A yes can be given in any door that proves it is the person and not their agent,
  and people will give it faster there without giving it carelessly.
- **The hard part.** The SPEC says a terminal answer or an agent typing "yes" is never a yes, because
  any agent with a shell can type it (auto-as-code §6.1). So the door must carry proof of the person:
  - a chat app: a button on the partner's message in the person's own paired Telegram, Slack or
    WeChat account (`design/channels.md`: buttons only for reversible cards today, so this widens
    that rule for widenings, one card at a time);
  - the terminal: a one-time code shown in a door that is already the person's (the phone, the chat
    app), typed back at `ducter auto apply`; a pipe or a non-TTY never counts.
- **Build or change.** The card's Yes and Not now on chat-app messages for Auto widenings only, with
  the card's own words; the code handshake at `ducter auto apply`; the Log records which door said
  yes. Nothing else changes.
- **Worked if.** Median time from a merged widening to its yes drops (measure it before and after on
  the author's Autos); zero yeses from an agent's shell in a test that tries (an agent session runs
  `ducter auto apply` with stdin piped and is refused); people can say where they said yes.
- **Teaches a second runtime.** "A yes is the person's, in a door that proves the person" as a
  protocol rule, with the list of doors that count and the ones that never do.

### E3. A teammate without Ducter served by someone's Auto (c)

- **Core weight: highest for the organization.** This is the core test itself: the teammate has only
  their own agent and the shared memory.
- **Hypothesis.** A teammate who never installs Ducter can (1) find an Auto by asking their own agent
  ("who babysits PRs here?"), (2) hand it work in plain words, and (3) hear back where they are,
  without learning a new noun beyond the Auto's name.
- **Build or change.**
  - Each Auto with an inbox publishes a plain card through the memory: its name, what it takes, whose
    it is, how long it usually takes. No new registry: the inbox's agent card is the listing.
  - A short shared skill for any agent, `hand-to-auto`: find the card, send the item with its key,
    and wait for taken, done or returned (D609's record, DOCUMENTED).
  - The teammate's door: their own Claude Code or Codex with the memory plugin, and the chat-app
    thread path that already exists (D837/D839, DOCUMENTED).
- **Worked if.** Two teammates without Ducter hand the PR babysitter five real PRs in a week; every
  hand-off is answered taken then done or returned; nobody asks "how do I use this"; the keeper's
  `max-per-day` and Go floor still hold.
- **Teaches a second runtime.** The inbox contract seen from the sender's side: what a card says, what
  an item carries, the three answers, and that a sender needs nothing but the mailbox.

### E4. The night unblock between two Ducters over Bridge (d)

- **Core weight: high, and the riskiest.** It is the image people remember ("my agent found yours at
  night"), and the place authority could leak.
- **Hypothesis.** When a round is stuck on something another person owns, the ladder below moves
  more work by morning than waiting, with zero acts done for the other person and nobody woken.
  1. Ask the memory who owns it and what was already decided.
  2. If the answer suffices, proceed acting only as oneself (rebase my PR, change my code), citing it.
  3. Else ask the owner's partner over Bridge, in a Space both are in.
  4. The owner's partner answers only from that Space's knowledge, opens no work (bridge.md X3's rule,
     DOCUMENTED), and if it needs its person, puts one line on their morning page.
  5. In the morning the owner's ruling is recorded with its reason; the asker's next round reads it
     and acts as itself.
- **Build or change.** A `stuck` step in a round's protocol; the answers-only mode for a teammate's
  partner made explicit (it exists as per-sender rules); a "for the morning" holding place in the
  partner's Needs you; the hop count carried in the message (SPEC §7). Run it between the author's
  home and one teammate's home for two weeks.
- **Worked if.** Count nights with a stuck round, nights it moved anyway, answers later judged wrong,
  acts done for the other person (must be 0), people woken (must be 0 unless their rule says so),
  morning minutes. An answer always carries its source and date.
- **Teaches a second runtime.** The ladder, the answers-only posture as a fact on every message, and
  what a morning ruling looks like as knowledge.

### E5. Feedback becoming examples (e)

- **Core weight: high and cheap.** People already correct their agents in words; the experiment is
  whether those words can become tests without anyone writing a test.
- **Hypothesis.** When a keeper corrects an Auto ("don't comment /test on my PRs"), the partner adds a
  `never` line (does less, applies at once) and also writes an example from the round that went
  wrong: the situation, what the person expected, and a check where one exists (posted nothing, told
  once, declined with a reason). Replaying the examples with effects off before a file change merges
  catches regressions people would otherwise meet in real life.
- **Build or change.** `auto/<name>.examples.md` beside the file (reviewed with it); the partner
  proposes an example with each correction; `ducter auto try` (auto-as-code §8.5) replays them with
  accounts withheld and "would have" lines; a disagreement is run twice more before it counts (D574's
  practice).
- **Worked if.** Over two weeks, each real correction yields an example the keeper accepts unedited
  most of the time; at least one later file change is caught by a replay before merge; no example
  needs the keeper to learn a format.
- **Teaches a second runtime.** The example format and the replay rule: the per-Auto half of
  conformance.

### E6. A runtime conformance suite from Ducter's own tests

- **Core weight: indirect.** People never see it; it is what keeps "any runtime" honest.
- **Hypothesis.** The protocol can be pinned by fixtures with expected event traces, no model: reading
  and refusing (SPEC §2, §8), change classes (§3), the apply table (§5.4), the identity check (§5.1),
  what is never a yes (§5.2), time (DST, missed wakes), hand-offs (duplicate keys, the 7th hop) and
  statuses (§6.1).
- **Build or change.** Lift Ducter's fake-GitHub home tests (auto-as-code §14) into a fixture folder
  in flow with a tiny adapter contract (`<runtime> auto conform <dir>` emitting a JSON trace).
- **Worked if.** Ducter passes its own suite from the fixtures alone, and the suite catches a
  deliberately broken rule (mutants).
- **Teaches a second runtime.** Everything it must agree on, as a pass list it can publish in SPEC's
  registry.

### E7. The same file kept without Ducter (the plain-agent body)

- **Core weight: high, but it proves the protocol more than Ducter.**
- **Hypothesis.** A read-only Auto (the Main CI watch) runs from its file with only a coding agent,
  the memory plugin and a clock the person already has (the agent's own scheduled task or repeat),
  through one shared skill, `run-auto`: read the file, stop unless `runs-on` is me, read the team
  context and the last round's note, do the instructions within `never` and the named accounts, write
  the round's note back, say what `tells-you` says or nothing. The person's one sentence ("every two
  hours on weekdays, run the main CI watch from our flow repo") is their yes.
- **Worked if.** Five days on one teammate: told once per broken commit, zero wrong, nothing new
  installed.
- **Teaches a second runtime.** The floor any runtime must meet, and what is lost without a real
  runtime (no wake on mail, no card, no status unless the round writes it).

## 3. How the experiments weigh against the core

| | Nothing new to learn for the keeper | For a teammate | Risk to "authority stays home" | Cost |
|---|---|---|---|---|
| E1 talk to change | removes the schema | — | low (does-more still waits) | low |
| E2 yes where you are | removes "open Ducter" | — | medium (door must prove the person) | medium |
| E3 teammate served | — | removes "install Ducter" | low (sender gets no authority) | medium |
| E4 night unblock | nothing new | nothing new | highest (answers must not act) | medium |
| E5 feedback → examples | removes "write a test" | — | none | low |
| E6 conformance | invisible | invisible | none | low |
| E7 plain-agent body | one sentence | — | medium (`never` is only words there) | low |

Suggested order: E1 and E5 together (same partner path), then E3, then E4, with E6 alongside; E2 when
E1 shows how often a yes is needed; E7 as the first proof that the file outlives Ducter.

## 4. Least sure

- **Git as the home for teams that don't use pull requests** (expense approval lives in a chat app).
  The file is the right format; its home may need to be the memory for them, and two homes would be
  two truths.
- **Words are brakes, not locks.** `never` steers; only a narrow sign-in locks. Money and production
  may need a lock vocabulary per account.
- **Is publishing a release on the Go floor?** "Anyone can trigger the release" needs the keeper's
  standing yes to cover it, or it isn't anyone.
- **Rotations.** An on-call Auto is kept by a person, not a role; who is on call is knowledge, and
  moving it each week by pull request may be too heavy.
- **The file has no cost budget**, and a missed wake has no rule (skip or run once).
- **The same words in different bodies** (different models) will behave differently; examples catch
  only some of it.

## Implications for Ducter

- Run E1 and E5 first: the partner's change path and its corrections are the paradigm's daily face,
  and both lower what a person must learn.
- E3 and E4 are where the organization appears; they need only Bridge, the memory and D609's record,
  plus an answers-only posture made explicit.
- Every Auto feature must keep a path for a plain agent with the memory plugin (E7), or it doesn't
  belong in the protocol. Ducter stays the reference body, never the requirement.
- Protocol candidates the experiments will test: `examples`, a yes-door rule, a missed-wake rule, a
  per-round budget, the hop count in message metadata, the conformance fixtures.

## Summary

The Auto file is the standing order, the shared memory is the mind, the mailbox is the address book,
and the body and clock are whatever runtime the keeper picks. Authority stays with each person; work
travels to the Auto its owner already said yes to. Seven experiments to run in Ducter now, ranked:
changing an Auto by talking, feedback becoming examples, a teammate without Ducter served by
someone's Auto, the night unblock between two Ducters, a conformance suite lifted from Ducter's own
tests, a yes given in the terminal or chat app with proof of the person, and the same file kept by a
plain agent with one shared skill. Each says what it teaches the second runtime that follows.

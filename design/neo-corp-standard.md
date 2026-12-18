# The Neo-Corp standard: an Auto is a skill that wakes itself

Decided by D909 (2026-12-08), which replaces the layered standard of D846, D850,
D852 and D864. Ducter's runtime for it is [auto.md](auto.md).
Design page of this note (what an Auto is, the format, the one rule, the wake ladder, the four levels,
where it lives, real Autos), a deck of 16:9 slides: [`neo-corp-auto.html`](neo-corp-auto.html); every number and
status sits in its `FACTS` block.

## The story, in three sentences

People use their own AI. Standing work is a skill that wakes itself (an **Auto**), kept where
skills live (Mem recommended). Mem holds the memory, the addresses and a group's in and out; the
runtime holds the clock, the work and the credentials.

## Who meets it, and how it starts

- **A heavy multi-agent developer** already has skills. Adding three metadata lines makes one wake by
  itself; nothing else changes, and the same file still works as a plain skill in every agent.
- **A consumer personal-AI user** says "every morning, check my flights" to their partner; the
  partner writes the skill. They never see the file unless they want to.
- **A fresh user** never learns the word: they see one plain line ("Runs every weekday at 9:00 and
  asks you before it sends anything new") and a Go.

## The form

An Auto is an ordinary [Agent Skill](https://agentskills.io): a folder with a `SKILL.md`. The only
additions live under the skill's own `metadata` map, all strings:

| Key | Says | Absent |
|---|---|---|
| `auto` | `"1"`: this skill is an Auto | an ordinary skill |
| `auto/owner` | the one person who decides | the person whose runtime keeps it |
| `auto/wakes` | one sentence: a time, something that happens, or both | it runs only when asked |

`compatibility` (the skill field) is optional: say which runtime wakes it. Nothing else is added.

```markdown
---
name: mem-pr-review
description: Reviews pull requests in nowledge-co/mem when someone requests a review or @-mentions the reviewer. An Auto: it also runs by itself.
compatibility: Wakes by itself under a runtime that supports neo-corp auto/1; otherwise a normal skill.
metadata:
  auto: "1"
  auto/owner: wey
  auto/wakes: someone requests my review or @-mentions me on a pull request in nowledge-co/mem
---
> This skill is an Auto (neo-corp auto/1). It wakes by itself when auto/wakes says, for auto/owner.
> To set it up, run one round, or make another, follow https://neo-corp.co/auto/1/SKILL.md. The words below always win over that page.
> Without that page: when asked, do what is below; before anything outward it doesn't cover, ask the owner where you were asked.

Review the pull request at its latest commit, once per commit. ...
```

The three lines at the top explain themselves to any agent that reads the file. The page they
point at (`https://neo-corp.co/auto/1/SKILL.md`) is a URL, never installed: we maintain it, it
teaches the method (how to set one up, run a round, write a new one), and it grants nothing. The
Auto's own words always win over it.

## The one rule

What the body describes is approved. Anything outward it doesn't cover waits for the person the
body names (the owner when it names nobody), asked in the place that woke it: the pull request, the
chat thread, the person's own conversation.

There is no other approval layer: no tiers, no standing yes, nothing the runtime adds. A team that
wants a rule writes it in the body, where every agent reads it, or in a document the body names (a
policy, a people table, a records ledger): those are the body's own words, and an agent reads them
the same way (D978).

- **Steps live where the thing ships.** How to do the work (cut a release, run a migration) is that
  repository's own skill, named by the body at the commit it read. The Auto and its documents say
  only the organization's part: who asks, whose yes, the limits, where it runs. The skill names the
  decisions it asks for; the policy says who answers each (D980).
- **Silence is a yes only when the body says so, and the ask says when.** A body (or its policy) may
  say that no word from the named person for a stated time is the yes for a named step that can
  still be stopped or undone. The ask then says that time where it is asked ("if nobody says wait
  within 5 minutes, I'll start"), the runtime wakes the round when it ends, any word before then is
  an answer, and the record says the yes was silence. Never for paying, deleting or writing to
  someone new (D1030).
- **Words for once stay once.** The named person's explicit words in the thread that let this one
  round past one named step are that round's exception: said back, recorded, no file changed. Only
  words that say "from now on" change a rule (D977).

## Waking

A runtime reads `auto/wakes` and turns it into one or more of:

- **a clock**: times ("every weekday at 9:00");
- **an address**: a chat channel or a Bridge door other people and agents write to;
- **a watch**: a check that prints only what is new; a round runs only on new items.

How it turns the sentence into those is the runtime's business (Ducter: by a prompt, never a
pattern; [auto.md](auto.md)). A runtime that can't wake it still runs it as a skill when asked.

## Choosing which Auto at a shared door

When several Autos listen at one door, which one takes a message may later be chosen by a decision
model. That waits for the routing research; until then each runtime keeps its own routing
(`todo.md`).

## What is left out, and why

Each of these was a layer a person or an agent had to learn before an Auto did anything, and none
was needed by the Autos that run today: a policy pin and gate, approval tiers and kinds, a standing
yes, a records lifecycle the runtime enforces, a folder package with a binding file, a
repository template and conformance suites. Their decisions are in the Superseded section of
D909. A team's own policy, people table or ledger, named by the body, is not one of these layers
(D978).

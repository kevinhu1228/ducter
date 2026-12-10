# 按你说过的答 / Answered as you said: the stand-in, phase 1

A task, an Auto's run or another of the person's agents asks the person something they already
answered. Today the question still waits for them. With this, the person's own partner, acting in
a role apart from the task that wants to finish, answers in the person's own words. It says so where
the answer shows, and the person can take it back. Anything only the person may give stays on the
card as before. Decided in D965. The evidence is `research/306-mem-release-second-run.md`
and `research/307-stand-in-replay.md`. Words are the glossary's (`product-model.md`). The look is
Pebble's (`ui.md`). The name is a working name until the author picks it (research/307 §5).

## The person first

- **The heavy developer** hands a release to an Auto and goes to dinner. At 21:40 the run asks
  "wait for Windows, or carry on once macOS checks out?" They said "macOS 验过就继续" at 19:10 in the
  same thread. *Before:* the question waits for them, and the release waits with it. *After:* it was
  answered at 21:40 with their own words under it. The run went on, and a quiet line in Done for you
  says so, with **撤回 / Take back**. What they feel: 放心. It didn't guess; it quoted them.
- **The consumer** asked a task to book a table "for four, not before 7". The task asks "4 people at
  7:30?" and gets their words back, quoted. They see it in the conversation the next time they look.
- **The fresh user** never meets a setting. The first time it happens they see their own sentence
  under an answered card and one word, **撤回 / Take back**. They learn two things there: Ducter
  remembers what they said, and it never pretends it was them.

**North star.** 好用: one fewer interruption, nothing to set up. 顺滑: the run never stalls on a
question already settled. 赏心悦目: the person's own words, quoted, as the whole explanation.
放心: labeled where it shows, in Done for you, undoable, and never anything on the never-list.
惊喜: "it remembered I said that".

## What it answers (the person's document)

Only what the person already answered: their own words to Ducter, their lines in the task's or the
Auto's thread, the rules they kept (不用问我的 / Without asking), and, as context only, their
Nowledge Mem. A memory alone is never enough: at least one ground must be the person's own words or
rule. The answer quotes the words it stands on, and code finds that quote verbatim in what it was
given (normalized for width and punctuation) or nothing is answered.

**Never**, by structure and by the verdict's own `touches`, whatever the words say:
- a policy's named OK (an Auto's gate stop, D946), and the D61 floor;
- money;
- secrets;
- deleting or moving something that can't be put back;
- waiving a check or accepting a risk;
- words to other people beyond the thread the question was asked in.

A general "you have my Go" never covers any of these. A question asked again after a take-back is
the person's: never answered for them again.

**On by default, the person's own switch.** Settings › 伙伴 › 要不要先问 / On my own, or ask you
first: **按你说过的答 / Answered as you said**, with one line saying what it never answers. Off: every
question waits for them as before.

**The guard.** If the person takes back 2 of its last 5 answers, it stops answering by itself. It
counts again from the moment they turn it on.

## How it goes

1. A task's plain question (D499's `plainAsk`: a needs-input question, not a Go card on a write, a
   key, a pay or a sign-in) is appended as a `decision`. Its card shows at once, as always (D499
   rejected hiding a card while it is judged).
2. The stand-in reads the grounds: the person's messages and card replies of the last 14 days (never
   relayed CLI words, D943); in an Auto's thread, the owner's lines (D939); the rules kept for this
   task; Mem's memories and the person's own lines in past conversations, when memory is on.
3. One model turn on the partner's own model (not the cheap one: research/307 found haiku cites real
   but irrelevant lines). Its session is isolated, so nothing of it is captured into Mem.
4. Code holds the verdict: outcome `already_answered`, no `touches`, the quote found, the card still
   open, the switch still on, the guard not tripped. Then `decision_resolved` `{by: "standin",
   option: "reply", standin: {quote, source, at, where}}`.
5. The task hears: "Ducter answered this for the user from what they already said ("…"): … They can
   take it back; if they do, you'll be told." In an Auto's run the D939 scope line follows.
6. In a team thread the run's post says **{owner} 的 Ducter 按 {owner} 说过的回：… / {owner}'s Ducter,
   going by what {owner} said: …**. It quotes them only when their words were said in that thread.
   Words they said to Ducter stay private: **…按 {owner} 之前说过的回 / …going by what {owner} said
   before**.

**Take back.** On the card, in Done for you, or (Mac, phase 1b) the Mac card. The task is told the
answer is withdrawn and to undo what it did on it where it can. The same question comes back as a
new card (`again`), with no default, and the task waits for the person. A finished task's answer
can't be taken back (Done for you says so).

## States and words

| Where | State | zh | en |
|---|---|---|---|
| under the card | answered | 按你说过的答了：{answer} | Answered as you said: {answer} |
| under it | the words | 你说过：「{quote}」 | You said: "{quote}" |
| under it | the action | 撤回 | Take back |
| under the card | taken back | 撤回了，这个问题等你自己答 | Taken back; this one is yours to answer |
| toast | taken back | 撤回了，任务在等你自己的回答 | Taken back. The task is waiting for your own answer. |
| Done for you | line | 替你回了「{task}」的提问 | Answered a question from "{task}" for you |
| Done for you | the go | 按你说过的：「{quote}」 | As you said: "{quote}" |
| Settings | row | 按你说过的答 | Answered as you said |
| Settings | its line | 任务问到你已经答过的事，就用你的原话替你答，标明是替你答的，随时能撤回。花钱、删东西、放过检查、要你本人点头的，从不替你答。 | When a task asks something you already answered, Ducter answers in your own words, says it answered for you, and you can take it back. It never answers spending, deleting, skipping a check, or anything that needs your own OK. |
| team thread | answered | {owner} 的 Ducter 按 {owner} 说过的回：{answer}（{owner} 说过：「{quote}」） | {owner}'s Ducter, going by what {owner} said: {answer} ({owner} said: "{quote}") |

Keys: web `i18n-standin.ts`, Mac `i18n/standin.go`, thread `channel-door.ts` WORDS.

## UI

- **Web and phone:** the answered line, then the quote as its own quiet line, then **撤回** as a text
  button, right-aligned on the person's side like every answered line. Each fact is its own element
  (D291). Done for you shows it as a Sent row with **撤回** as the row's secondary action. The switch
  is a shared `GRow` + `Switch` under the trust lists.
- **Mac (phase 1):** the answered words and the taken-back state on the card, and the Done for you
  go words. **Phase 1b (owed):** the Mac card's **撤回**, the Done for you row's take-back and the
  Settings switch.
- **Shots:** `.shots/stand-in/web` (390 and 1180, zh and en, light and dark).
- **User docs:** `docs/settings.md`, under On my own, or ask you first.

## What phase 1 is worth (research/307)

On two real release runs it settles 1 of the 12 avoidable questions with the shipped wording (2 before one tightening sentence that removed its only owner-only answer), not half. Most avoidable
questions were undoable next steps, not things the owner had literally said. Phase 1 is the safe
floor and the measured harness. Its numbers move as Mem and models change
(`packages/partner/eval/stand-in`).

## Later (todo)

- **Phase 2, the reversible default:** after a wait, take the stated undoable default. It needs the
  "a default moves forward" invariant first (research/307 §4: 13 of 60 owner-only runs offered a
  hold as a default).
- **Another agent's ask (X1, D170):** a peer's question to the person through Bridge.
- **The guard said:** when it trips, one line from the partner saying it stopped and why.
- **The final name** (the author's call; research/307 §5).

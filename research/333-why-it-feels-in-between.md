# 333: why talking to Ducter feels like talking through someone

**2026-12-27, for D1193.** The author: 「总感觉隔着点什么，我跟它说什么，它总是绕弯子」, and much of their work goes back
to Conductor. This report holds counts and causes only. Sources: the author's own Log on the home, 12-20 to 12-27
(98 messages from them), Conductor's local database since 12-13 (counts and times only), and naive readers who
are models (Haiku), no humans.

## 1. The same person in two tools

| | Conductor (two weeks) | Ducter (one week) |
|---|---|---|
| Messages from the person | 483 (upper bound: 16 of the 45 sessions since 11-01 were opened by another session, whose words count here too) | 98 in the conversation, 121 typed straight into a task |
| First words back, median / p90 | 6 s / 38 s | 21 s / 52 s, from the partner, usually saying what it will do |
| Their words reach the one doing it | at once, it is the one they talk to | 29 s / 63 s |
| Shape | few long talks: 100, 55, 49, 41, 41 … messages in one session | 6 pieces of work through one stream |

VERIFIED as counts. The two times aren't the same event: Conductor's is the worker's first text, Ducter's is
the partner's. That difference is the finding.

## 2. What happens to a sentence on its way

71 messages were passed on to a task within five minutes (VERIFIED). What arrived was a median 6.8 times as long.

- **The words are not lost.** 61 of 71 carried the person's sentence whole; 10 left something out or weakened it.
- **They are buried.** A model (Sonnet) compared each pair, with the person's six messages before it: a median of 6
  limits ("don't", "only", "first") and 6 further instructions that the person hadn't said. Every one of the 71 had
  some. An upper bound: some come from older words the judge didn't see.
- **They are split.** 27 of 71 went to more than one task, up to 7, each copy with its own additions.

So research/331's cause (words dropped at a compaction) is one half. The other half is before it: the worker's
first reading of the person is the partner's reading.

## 3. What comes back

- 995 messages from the partner to 98 of theirs. Between two of theirs: a median of 4, p90 37, from every piece of
  work mixed together. **765 of 995 didn't say which task they were about** (`aboutTask` missing), so no screen
  can sort them.
- 67 of 97 consecutive messages from the person stayed on the same piece of work as the one before. They talk in
  runs, about one thing; the stream answers about all of them.
- Two of the six pieces of work took 70 of the 98 messages. Serious work is few, long and deep.

## 4. Could Ducter tell which piece of work a sentence is about?

Hand labels for the 98 messages (one labeller), against Haiku with the eight messages before it: **86 right, 2 asked,
10 wrong** without saying so. The wrong ones are short or elliptical ("什么意思？有什么待处理的？"). VERIFIED on one person's
week. One in ten is too many for something silent, and fine for something shown that a tap can change. It is also
only needed in the conversation: words written on the work itself need no guess.

## 5. What naive readers understood (models, 30 and 48 runs)

Three shapes of the same made-up job, ten readers each: one task that grew parts, a project folder with tasks, a
project with its own coordinator.

- *Who answers me?* One task: Ducter, 10 of 10. Folder: Ducter in 9, one said the task's agent. Coordinator: the coordinator, or a thread's agent, 10 of 10.
- *Will the part on the other computer follow what I wrote?* **"Not sure" in 30 of 30.** The commonest doubt whatever
  the shape.

Then in Chinese, 12 readers each, with one line added under the sent words saying which part is already working to them:

| Shape | "It will follow" |
|---|---|
| Parts, with the line | 8 of 12 |
| 子任务 / subtasks, with the line | 8 of 12 |
| 项目 / project with tasks, with the line | 5 of 12 |
| Parts, without the line | 0 of 12 |

The wording tried, 「做完手上这一步就看」, was itself what most readers found unclear. To change what one part does, most would name it in the same box;
to put a stray task where it belongs, nearly all would tell Ducter, and a few thought of dragging.

## 6. Elsewhere

Other tools gather work under a coordinator conversation, a folder, or a parent conversation that can be attached
or detached later (private research, 2026-12-27). None that we read documents a correction reaching work already
running.

## 7. Telling it from more than the words (2026-12-27)

The same 98 messages and labels. This time the reader also sees which work had each of the last four messages, the last
five things shown with their task, and what a reply quotes; and it may say it isn't sure.

| Reader | Right | Unsure | Wrong and sure | Median time |
|---|---|---|---|---|
| Haiku, trial wording | 93 | 4 | 1 | 4.5 s |
| Sonnet, trial wording | 95 | 3 | 0 | 3.0 s |
| Haiku, the wording that ships | 88 | 9 | 1 | 3.7 s |
| gpt-6-luna (Codex's cheapest), the wording that ships | 89 | 5 | 4 | 7.0 s, seven at a time on a loaded Mac |

VERIFIED on one person's week, one labeller, a fresh `claude -p` or `codex exec` per read. Unsure costs only the old path. The wording that
ships was tried on the same messages it was made with, so expect somewhat less elsewhere.

How a task's agent answers with the note it gets (four made-up messages on a one-page site, Haiku and Sonnet, one run each):
the first words came after 2.2–3.2 s when it spoke before working, and after 4.5 s when it looked something up first. Each
was a direct answer in the person's language, except one of Haiku's, which began the result in Chinese under an English
message on a Chinese page.

**The whole path with real agents** (2026-12-27, `straight-live.test.ts`: a small page, Haiku at work on it, four messages).
The first run failed on all four: each read gave up at its 9 s limit, though the answer was there after 2 s. Ducter waited for
the reading session to close, which takes Claude Code 10 s. Every cheap look on Claude Code paid that until now. Without that wait:

| Said | Task has it | Task read it | First words |
|---|---|---|---|
| A change, while it worked | 2.6 s | 3.1 s | 5.2 s |
| A question, while it worked | 1.8 s | 4.0 s | 5.9 s |
| Something else (the weather) | the partner's at 1.8 s | | |
| A change, once it was done | 1.9 s | 2.8 s | 3.3 s |

One run of each: VERIFIED that it works, INFERRED that the times hold elsewhere. On the author's server, which reads with
gpt-6-luna, the last 40 reads for other doors took a median of 3–4 s and up to 22 s.

## Implications for Ducter

1. The middle voice is the fault, more than the wording of any one message. Better relaying shortens it; talking to
   the one who has the work's context removes it.
2. The person's words and Ducter's additions must be two things, seen as two things.
3. Every message must say what it is about, or no view can be calm.
4. Show who has read the words. No name for the thing matters as much.
5. A second kind of thing, "project", bought no understanding here. Tested on models only.

**Summary.** The author's words arrive, late and wrapped in about a dozen instructions they never gave; answers
return in one stream from all the work at once. In Conductor the one they talk to is the one doing it.

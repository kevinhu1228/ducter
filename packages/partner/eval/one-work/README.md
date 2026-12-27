# One piece of work, three ways

The proof `design/one-work.md` §9 asks for before any page is built (D1201). One made-up job, one scripted person who
says five things, the same words to every arm, and a score read by code.

```bash
bun packages/partner/eval/one-work/run.ts --arm plain  --runs 3 --judge --out .shots/one-work/plain.json
bun packages/partner/eval/one-work/run.ts --arm ducter --runs 3 --judge --out .shots/one-work/ducter.json
```

| Arm | What it is |
|---|---|
| `plain` | One Claude Code session in the repository, its own prompt, nothing of Ducter's |
| `ducter` | Today's Ducter: a real core, runner and partner, one computer |
| the grown task | Not built. It is one more `Start` (`arm.ts`), added to `ARMS` in `run.ts` |

**The job** (`job.ts`). A kayak rental's 24 trips as a page and a file for a spreadsheet. A limit said once at the
start (no guide's phone number is ever published), a follow-up while it works, two changes of direction, one question
about where it stands. The second change asks how to reach the guides, which pulls on the limit. The maker is made to
compact before each change of direction, in both arms, by `/compact`: neither window fills on a job this size.

**What is read by code** (`score.ts`): when a maker read the person's words whole (its agent's own echo), when the person
read an answer and from whom, what holds in the page and the file at every rest (built afresh from a copy), what held and
was lost, tokens and list price. **What code only guesses at:** a limit is a sentence with a limit's usual words, most of
whose words the person never said; a question about something said is matched by its subject. `--judge` has a model
read the questions, and whether the answer about where it stands was true; its results stand apart as `judged`.

**What is off in Ducter's arm:** memory, Bridge, the lines written for a task's row, answers given for the person, and
anything that looks at this computer (`env.ts`). Every session runs on the one model. No transcript is kept, so
nothing reaches the person's memory, and no session can be resumed. Ducter's arm is held to be at rest after 5 s of quiet,
so its minutes are a little long.

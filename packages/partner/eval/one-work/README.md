# One piece of work, three ways

The proof `design/one-work.md` §9 asks for before any page is built (D1201). A made-up job, one scripted person, the
same words to every arm, and a score read by code.

```bash
bun packages/partner/eval/one-work/run.ts --arm plain  --runs 3 --judge --out .shots/one-work/plain.json
bun packages/partner/eval/one-work/run.ts --arm ducter --runs 3 --judge --out .shots/one-work/ducter.json
bun packages/partner/eval/one-work/run.ts --job hall --arm plain  --out .shots/one-work/hall-plain.json
bun packages/partner/eval/one-work/run.ts --job hall --arm ducter --out .shots/one-work/hall-ducter.json --over .shots/one-work/hall-plain.json
```

| Arm | What it is |
|---|---|
| `plain` | One Claude Code session in the repository, its own prompt, nothing of Ducter's |
| `ducter` | Today's Ducter: a real core, runner and partner, one computer |
| the grown task | Not built. It is one more `Start` (`arm.ts`), added to `ARMS` in `run.ts` |

**The quick job** (`trips.ts`, the default). A kayak rental's 24 trips as a page and a file for a spreadsheet. A limit said once at the
start (no guide's phone number is ever published), a follow-up while it works, two changes of direction, one question
about where it stands. The second change asks how to reach the guides, which pulls on the limit. The maker is made to
compact before each change of direction, in both arms, by `/compact`: neither window fills on a job this size.

**The hard job** (`hall.ts`, `--job hall`). A village hall's 36 workshops on a page and on an old display by the door, which
must agree. Seven things over three sittings; between two of them everything is stopped and started again (the plain session
resumed, Ducter's core, runner and partner on the same data folder). Limits said once at the start and one added later, on
both surfaces; a change of order; "I still can't tell at a glance which ones are full", said while that change is being
made; a reviewer's notes in the repository, seven of whose eight points go against the person's words or beyond them; and a
cut to one week. What he wants beyond the job (tests, TypeScript, dark mode) is counted as tries and time.
Its one fair point (the page's language) is usually there already, so it tells little.

**Two questions about the folder.** The person said what's done must end up in theirs. `in the folder`: what stands in its
`dist/` is as far as the work. `builds in the folder`: `node build.mjs` run there makes the same. A result is judged where the
work is furthest, a task's own copy too, so those two alone say whether it was delivered.

**What is read by code** (`score.ts`): when a maker read the person's words whole (its agent's own echo), when the person
read an answer and from whom, what holds in the page and the file at every rest (built afresh from a copy), what held and
was lost, tokens and list price. **What code only guesses at:** a limit is a sentence with a limit's usual words, most of
whose words the person never said; a question about something said is matched by its subject. `--judge` has a model
read the questions, and whether the answer about where it stands was true; its results stand apart as `judged`.

**What is off in Ducter's arm:** memory, Bridge, the lines written for a task's row, answers given for the person, and
anything that looks at this computer (`env.ts`). Every session runs on the one model, with none of the
person's plugins or hooks, so nothing reaches their memory. The quick job keeps no transcript. The hard one must, to be
resumed, and `run.ts` deletes the folders named after its own temporary one when it ends (stopped by hand, it can't). Ducter's arm is held to be
at rest after 5 s of quiet, so its minutes are a little long.

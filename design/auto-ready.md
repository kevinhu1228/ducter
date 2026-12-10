# 准备好了吗 / Ready check: an Auto walks its file before a real round needs it

Decision: D890 (one check finds everything it can: D942). Builds on D511 (`standing-work.md`), D854 (an Auto's check gates), D882
(an Auto's one home). Code: `packages/core/src/auto-ready.ts`, `packages/protocol/src/auto-ready.ts`,
the card in `apps/web/src/keep-ready.tsx` and `apps/desktop/internal/views/keepready.go`.

## 1. The moment

An Auto's file says *build Mem on haswell, macOS on the M3, Windows over ssh windows-book-wan*. The
first real round is the first time anything tries. It fails at 2 a.m. on `gh: command not found`, then
the next night on an agent signed in only as root, then on an SSH hop that wants a browser sign-in once.
Each failure is a round lost and a message the owner did not need.

- **Who:** the owner of an Auto, any of the three people. The developer knows each fix but not which
  computer lacks it; the consumer and the fresh user don't know what `pnpm` is and shouldn't have to.
- **Before:** an Auto that might work. **After:** one card that says what is there, what Ducter will set
  up behind one Go, and the one or two lines only the owner can run, with where to run them. Then
  silence: ready means the line goes quiet.
- **First time:** nobody asks for it. Making, adopting or applying an Auto starts the check by itself.

## 2. What a Ready check is

A round of the Auto whose only job is to walk its file: on each computer the Auto would use, it tries,
read-only, everything a real round would need (a command answers `--version`, an agent answers as the
user it will run as, a repository is there, an SSH hop connects, a secret is set without printing it).

- **The agent walks it as a round will meet it:** as the user the round runs as, in the shell it gets
  (a scheduler's or `su <user>`'s may not read the login profile). Two misses from the first live setup
  on hel set the bar: a gate installed in `~/.local/bin` that `su w` doesn't put on PATH
  (`command not found`) is missing, with the one line that puts it on PATH; a folder a round appends a
  file into that doesn't exist (`~/.config/neo-corp`, `No such file or directory`) is missing, with the
  line that makes it (700, the file 600). Both are said by the agent from the file's words, never from a
  per-account checklist in code.
- **One check finds everything it can (D942).** It reads the file to its end and then every document
  the file links or names that a round follows (a policy, an SOP, a runbook, a skill it says to follow),
  read only, from the repository the file lives in (the brief names the file's path and repository, so
  a relative path resolves). Each step of each is a step a round takes. It lists what every step needs on
  every computer they name before trying anything, then tries every need: a missing one never ends the
  walk. A need that can only be tried once another is fixed (what a refused download would bring, a
  sign-in on a host it can't reach yet) is still listed, missing, with **after** naming the need it
  waits on, and its `saw` says so; it is never left for the next check. Tries are short, so the walk
  fits the time cap. On mem-release's live run (2026-12-09) each check found about one new thing (a
  download's 403, agy off PATH, Docker buildx, the policy's relative paths, a Windows batch ssh), and
  the owner pressed Check again five times, minutes each; Check again is for after the fixes.
- **The model judges** what the file needs and whether each need is met. No list of checks in code.
- **Code guards three things:** the harness runs read-only (Codex in its workspace-write sandbox with
  nothing to write; Claude Code and pi without their edit and write tools), a time cap (12 minutes),
  and the shape of the answer (one fenced `ready` block: needs, each `ok`, what it `saw`, and a fix).
- **Each missing need has one fix,** said by who does it:
  - **我来 / I can do it:** Ducter sets it up itself (install a tool, clone a repository).
  - **只有你能 / Only you:** a sign-in, a browser step, a password, a hardware key. The exact line to
    run, and on which computer, with Copy.
- **Other computers.** When the file names a computer the check can't reach from where it runs, and
  that computer is one of the person's Ducter computers, a check runs there too. A computer outside
  Ducter is checked from where it is reached (an SSH hop is tried from haswell).
- **Where it starts (D926, D927).** On the Auto's `computer`, with
  its `agent`; an inbox Auto starts on the `computer` and with the `agent` its applied file names, kept
  on its binding as written, where its items run too (`auto.md` §4.2). A computer is named as Ducter
  shows it, spaces included (`computer: Macbook Pro M3`), or by its id. Else the home.
- **One step in (D926).** A script its words run is read (read only) and what it runs
  in turn is a need there: `python3 tools/ledger/ledger.py`, which calls `nmem`, needs nmem on that
  computer. The check knows a round is a Ducter task: Ducter's own tools folder is on its PATH (a login
  shell may not have it), and on a computer other than the home Mem is reached through the home's
  relay, so a missing nmem there is *I can do it*, never a sign-in; a Mem call the relay refuses to
  tasks is *Only you*, naming it. `runs-on` is a login, never a user account on a computer.
- **Every computer's answer counts (D926).** A check may say its block after its
  report and its turn's end (workers did on hel); a run with no block waits two minutes for it.
- **What Ducter gives every round (D935).** Before how to check, the brief says, as
  facts from the real state (`readyProvides`), what this runtime provides, so none of it is ever a
  need: an inbox Auto's work reaches its rounds through Ducter on the home (no inbox, Agent Context or
  Bridge credentials of its own); hand-offs go through Ducter's task tools; the owner's Apply or
  Start is their yes, and where a file starts its items through `neo-corp-gate`, Ducter writes that
  yes as the gate's pin line itself (D950), so a pin or a pins file is never a need, while **the gate
  command is** (D-PENDING-READYTOOLS, below); lines of the file addressed to a runtime without Ducter
  (a pin kept by hand, a scheduler) aren't checked; each round starts in a fresh folder of its own, so an
  existing checkout isn't what it uses and a tool its words fetch for themselves (corepack's pnpm)
  needs only what fetches it; Mem through Ducter answers reads, `nmem team whoami` and the Auto's own
  records folder when its file names one (the check may list it, D932); and the check runs read-only,
  so whether something can be written is never a need (a refused write, a read-only checkout, a tool
  failing on its own index), while a folder that isn't there still is. The model judges each need
  against these. On hel (2026-12-08) mem-release's check listed 13 missing needs and ten were these;
  `core/eval/ready-provided` replays them (haiku: 9/9 false needs reported without the facts, 0/9 with
  them, the 3 real ones kept).
- **Every command a round runs is a need on its computer (D-PENDING-READYTOOLS).** The model judges
  which commands the file, its policy and the documents it names tell a round to run (a gate, an
  interpreter, a CLI), and tries each by name, `command -v <name>`, in the login shell a round gets
  there (`/bin/zsh -lc` on a Mac, `bash -lc` on Linux), as the round's user. One not found is
  missing: where it is, if it is on that computer at all, and the one line that puts it on that PATH
  (a link into `~/.local/bin`) or installs it, with Copy, as any *Only you* or *I can do it* fix.
  Code guards where it runs (the round's computer, D926) and that a missing one holds the round
  (§5). *Why:* until 2026-12-10 the brief still said D935's "no gate command is a need", which D950
  had made wrong: mem-release's check on the M3 said nothing new at 13:36, and its run stopped on
  `neo-corp-gate not found` minutes later (task ig2cumi2). The fixture's
  "neo-corp-gate 在任务 PATH" is now a real need.
- *The two misses above* (a gate in `~/.local/bin`, `~/.config/neo-corp`) set the bar for any tool
  or folder a round really uses; only the gate's pin is Ducter's own (D950).

## 3. When it runs

1. After an Auto is made, adopted or applied, and when its pinned file changes (a sweep compares the
   file's sha with the last check's).
2. On demand: **再查一次 / Check again** on the page, or said to the partner (`keep_change` with
   `ready_check`).
3. When a real round fails and a cheap judge reads the failure as environmental (at most once in six
   hours per Auto).

## 4. What the owner sees

- **The Auto's page** has one card, after the person's own words.
  - All ready: one quiet line, **它要用的都准备好了 / Everything it needs is there** with **{time} 查过 / Checked {time}**.
  - Checking: **正在查它要用的东西，什么都不改… / Checking what it needs, changing nothing…**.
  - Not finished: **这次没查完：{why} / This check didn't finish: {why}**.
  - Missing: **还差 n 样 / n things missing**, every need the check found, one line each, grouped by
    computer (a need that waits on another after the rest, its `saw` saying what it waits on); in each, *Only you* first (the
    line, Copy, **在 {computer} 上运行 / Run on {computer}**), then *I can do it* with one **好 / Go** per computer:
    **这 n 样我来弄好，然后再查一次 / I'll set these n up, then check again.** (one: **这 1 样… / I'll set this one up…**) While it runs: **正在 {computer} 上弄，弄好再查一次… / Setting up {computer}, then checking again…**. The Go starts a fix task
    on that computer with only those needs; when it ends, the check runs again.
- **The Devices card** of a computer says one quiet line per Auto it serves that isn't ready, **“{title}”还没准备好 / “{title}” isn't ready yet**,
  opening the Auto's page.
- **The partner** hears each check as a hidden note: what is new, or *nothing new to tell, say
  nothing*. The same missing thing is never told twice.
- **Silence is success.** A ready Auto adds nothing anywhere but its own quiet line.

## 5. A round of an Auto that isn't ready

While the last check says missing (and is less than 24 hours old), the Auto's rounds are held, and the
hold is said once on the Auto's page per check. A check that comes back ready, or Check again, lets
rounds go on. A check that fails (the time cap, the agent stopped) holds nothing.

A follow-up in a bound channel's thread that reopens an item's ended task (D934) meets
the same gate: while the Auto isn't ready it is held (logged `held` on that task, nothing woken, the
same one line per check), later ones wait behind it in order, and the check that comes back ready runs
each once in that task.

## 6. Limits of the first slice

- No cost cap beyond the time cap.
- Claude Code's Bash is not sandboxed: its write tools are taken away, and the brief says never to
  install, clone or write; the judge is trusted for the rest. Writability is never judged either way
  (D935).
- Walking everything is words too (D942): a model can still stop early, and nothing in code counts the
  steps it walked. The eval replays D935's needs (still 0/9 false, 0/3 real missed on haiku with the
  new brief); an eval of the walk itself (does one check list all five of 12-09's rounds) is owed. The
  card shows a need's `after` only through its `saw` words.
- The provided facts are words: a model can still overrule them. The eval is one fixture (hel's
  13 needs), two runs on haiku; Codex, the agent mem-release checks with, is not in it.
- The fan-out reaches only the person's Ducter computers.
- First slice: home, web and phone client, Mac app, the partner's `keep_change` action. The CLI shows a
  missing file in `ducter auto apply` (below) but has no `ready` command yet.

## 7. The CLI's missing file

`ducter auto apply auto/mem-release.md，` (a full-width comma pasted after the path) used to say the
file wasn't on the default branch, ask Apply anyway and print *Done: 0*. Now a path ending in stray
punctuation is refused before anything is read, naming the character; a row whose file isn't there says
**默认分支上没有这个文件 / no such file on the default branch**; and when nothing would apply, nothing is asked.

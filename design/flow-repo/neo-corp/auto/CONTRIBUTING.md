# Contributing

Thank you for helping. This folder holds four things: the skill (`neo-corp-auto/`), the file format
(`spec/1.md`), the gate (`gate/`) and a worked example (`example/`). They describe one behaviour, so a
change to one usually touches the others.

## Run the gate's tests

```sh
sh gate/test.sh
```

They need `git` and `ssh-keygen`, work only in throwaway repositories, and end with
`gate tests: N pass, 0 fail`. Keep the gate POSIX `sh`: the tests also pass under `dash`. A change that
lets something through must come with a test that shows it still stops what it should.

## Propose a change to the format

Open an issue first, saying:

1. **The situation:** what a person tried to have done, and what went wrong or was missing.
2. **The change:** the smallest edit to `spec/1.md` that fixes it.
3. **What it costs a person:** a new field, word or step a person would meet. The bar is high; most fixes
   belong in the skill's instructions, not in the format.
4. **Safety:** whether it widens what an Auto can do without asking. A change never widens the floor
   (`spec/1.md` §5).

A reader ignores fields it doesn't know, so new optional fields stay compatible within version 1. A
change that an existing reader would get wrong is a new version, `spec/2.md`.

## Change the skill

Keep `neo-corp-auto/SKILL.md` short: it is read on every use. Put detail in `references/`, and link every
reference from `SKILL.md` or another reference. Test the change by running the five-minute start in the
README with your own agent, in a scratch repository.

## Writing

Plain English, short sentences, and the words a person already uses. Name people in examples with
made-up names, and never use real receipts, credentials or private notes.

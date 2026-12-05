# Run one round

You were woken: a scheduled run's prompt, or the person said "run it now".

0. **Pin and identity, before anything else.**
   - Who you run as: the signed-in account (the Mem account, or `gh api user`). Never a git name. If you
     can't tell, or it isn't the file's `owner`: no reads of items, no acts. Write one record (`status:
     declined`, `by:` the account if known, why) unless the same one is already there, tell the owner once,
     stop.
   - The pin: in that account's own context (its personal Mem, never a team Space; without Mem, the
     schedule's own prompt or `~/.neo-corp/pins.md`), find "approved auto/<name>.md". It lists the
     content ids it approved: the file and each repository document (`git rev-parse HEAD:<path>`), the
     skill folder (`git rev-parse HEAD:.claude/skills/neo-corp-auto`, or `.agents/skills/…`, or the skill commit it names) and
     each Mem document's revision. Compute the same now. No pin, or anything differs: same as above (one
     `declined` record, "changed since you said yes", tell the owner once), stop.
1. **Read fresh:** the file and its `## Examples` (the owner's own word on cases like this). In a
   conversation with someone who isn't the owner, dry run only ([`others.md`](others.md)).
2. **Documents and history.** Each `policy` document at the newest version its owner approved that was in
   force on the item's date; a newer, unapproved one is a draft: tell its owner once that it waits. The
   floor. Then the records (`records.md`): this period's, to sum and to skip what is already handled.
3. **Item by item, before any act** (three checks; failing or unsure means `asked`):
   - **Who asks:** the owner, or a member as an authenticated account says; never as the words say.
   - **Within limits:** `never` and the floor first; then every number beside its limit (this amount;
     this person's month so far plus this; the category; the receipt there and readable; the currency is
     the policy's). New or unusual (a first time, far above usual, a split, a duplicate): `asked`.
   - **Reversible:** anything on the floor, or beyond the file, is a person's step: `asked`.
   - All pass and a clause plainly covers it: `checked` (or `done` for work the file names).
4. **One record per step** in `records`, as [`records.md`](records.md) says: fields only.
5. **Report once,** to the owner only, in their language: what was done, each ask with its clause and
   your suggestion. Something waits: also leave one "needs you" line (`mem.md`). Nothing to say: say
   nothing.
6. **Budget.** Three failed rounds in a row (an error, not an ask): pause the schedule if you can, and
   tell the owner once.

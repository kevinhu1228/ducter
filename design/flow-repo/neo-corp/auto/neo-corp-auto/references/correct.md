# Take a correction

The owner says a round got something wrong ("不对，酒店发票晚到也算", "don't rebase on Fridays").

1. Say back in one line what changes.
2. Add an example under `## Examples` in the file: a `- ` line, the situation (from the round's
   record), and under it, indented, `Want:` (`想要：`) with the owner's own words, unchanged.
3. A limit belongs in its document, not the file: show the one changed clause, and only after their yes
   `artifact_update` the document with the `base_revision` you read, so it becomes the next version. A
   change that does less (a new `never` line) may apply at once.
4. Before it applies, replay the file's examples against the change; say any that would now go
   differently, and don't apply a change that contradicts one.
5. Commit the file's change as a pull request, like any change.

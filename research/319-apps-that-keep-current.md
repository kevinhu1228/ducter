# 319. Apps that keep themselves current: Muse's Spaces, and why ours were opened once

Date: 2026-12-12. For D1013 (the author: "我的野心就像 Muse 的 Spaces…基于 Artifact 的小 APP，能够有一些可执行的和获取一些适当的状态…可交互的小 Application…视觉上要足够好，体验上也要足够好，真的能用起来").
Follows research/316 (D990: the bar a made app clears, the kit grown) and research/169 (D410: the
apps' place). Sources: Meta's announcement of Spaces (about.fb.com, 2026-11-06), TechCrunch's launch
story, Gizmodo Japan's hands-on guide (read 2026-12-12 through a fetch; Digital Citizen refused the
fetch); our own code at `origin/main` 2026-12-12; hel's home, read only. Concepts only; no other
product's code was read.

Tags: **DOCUMENTED** = what a source page says; **VERIFIED** = read in our code or on hel here;
**INFERRED** = judgment.

## 1. What Spaces is

- **Made from a sentence, changed by talking** (DOCUMENTED, Meta): "a custom experience you create
  inside Muse by describing your idea"; afterwards the person asks Muse to add what's missing, change
  the look or change how it works.
- **Interactive and kept** (DOCUMENTED, Meta): people "check things off, add notes, and make edits
  right in your space", and it is all there when they come back.
- **It keeps itself current** (DOCUMENTED, Meta): with connected apps, Spaces "keep themselves up to
  date in the background": new concert dates, price changes, savings progress. Gizmodo Japan's own
  apartment-search Space searches twice a day and collects matching listings (DOCUMENTED). No source
  gives the cadence model, the jobs behind it, or its cost.
- **Where it shows** (DOCUMENTED, Meta, TechCrunch): in the sidebar or the main tabs, hidden, or
  scheduled to appear (a workweek planner that gives way to weekend plans on Saturday).
- **Examples** (DOCUMENTED): a shopping hub, a school dashboard that puts events from email on the
  calendar, a music tracker, a wedding planner, a trivia game, an order tracker, a trip planner; Mark
  Zuckerberg's own BBQ game, event tracker and home-control dashboard.
- **Not said** (DOCUMENTED absence): how a Space is rendered, what an outward step needs before it
  happens, notifications. Sharing is "exploring", not launched.
- **Reception** (DOCUMENTED, Gizmodo Japan): the most enjoyable feature the author tried; "an app you
  want to open every day"; easy for people unsure about AI. No complaint about Spaces found.

## 2. Ours, lived with (VERIFIED, 2026-12-12)

- **Most of it is built:** one sentence makes an app (D405) that opens filled from what the partner
  knows (D410), on the kit and the bar a made app clears (D990); changed by talking or by pointing at a
  part (D704); asks the partner from inside (D405); opens a task or a filled New task (D1012); lives on
  its own shelf, the Dock or the Home Screen (D410, D562).
- **Keeping one current was possible but never joined:** a Keep (D511) can be given an app, and its
  rounds then write the app's data (`app_data`, D612), with quiet rounds and the app's states (D422).
  But the partner made the Keep and the app in two separate calls only if it thought of it, and the
  tool's words never said when to. A new app was a snapshot.
- **hel, the author's own home:** one app in `~/.ducter/apps` (a PR board of 865 characters, made
  2026-11-26, last opened 2026-12-04). Nothing kept it current after D624 retired boards.

## 3. The gap, and what closes it (INFERRED)

What makes Spaces worth opening every day is the one thing ours lacked: **it's new each time you look**.
The rest (one sentence, interactive, kept, changed by talking) we have, and in some ways more
(pointing at a part, the bar, the home's own data on every device, Go before anything outward).

Joining the two pieces in one call is what closes it, because a model only thinks of a second call it
is told about, and two calls mean two receipts for one thing the person asked for. Which apps keep
themselves current is a judgment about meaning (flats change out there; glasses of water don't), so
the model makes it, with eval scenarios on both sides.

## Implications for Ducter

1. **`updates` on the app tool** (D1013): a new app showing what changes out in the world makes its
   own Keep in the same call; its first look runs now; its rounds are quiet.
2. **The app's states speak as the app**, never naming a Keep the person didn't make by hand.
3. **Deleting the app rests its Keep; Undo wakes it.** A Keep never runs for an app the person can't see.
4. **The eval checks the outcome on the home**, since a long call's recorded input is clipped.
5. **Next:** acting from inside (add to calendar, reply) as a Go card; when and where an app shows.

## Summary

Spaces' pull is freshness: a page that updated itself before you opened it. Ours had every part but
the join, so apps stayed snapshots and the author's one app went unopened. D1013 makes one sentence
produce the app and its own quiet Keep together, its first look at once.

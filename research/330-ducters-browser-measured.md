# 330: Ducter's own browser, measured

2026-12-27, for D-PENDING-BROWSER. Our own measurements, on made-up pages, on one Mac. Nothing here ran on a real site.

## The benchmark

`packages/core/eval/browser`: 15 tasks a person would ask for (renew a library card, hold a train, fill in a permit),
on pages served on this computer. The page is on `127.0.0.1` and its widgets on `localhost`, so a widget is a real
cross-site frame. A cheap model (Haiku, through `claude -p` with no settings, session or other tools) works through the very
tools a task gets, over the home's own MCP. Code scores each run from what the pages' server received, never from the
model's word. One run over 5 minutes would fail; none came near it.

```
DUCTER_TEST_CHROME=<a Chrome for Testing> bun packages/core/eval/browser/run.ts --runs 8
```

## Before and after

VERIFIED, 8 runs a task in each column (120 runs), the three run side by side on the same Mac on Chrome for Testing 152:

| | Before (main, 0.1.304) | Frames read and pressed | and `browser_do` |
|---|---|---|---|
| Passed, work in another site's frame (4 tasks) | **0 of 32** | **32 of 32** | **32 of 32** |
| Passed, the rest (11 tasks) | 87 of 88 | 88 of 88 | 87 of 88 |
| Model turns, frame tasks / the rest | 8.5 / 7.2 | 5.4 / 7.1 | 4.6 / **4.7** |
| Tool calls, frame tasks / the rest | 7.5 / 6.2 | 4.4 / 6.1 | 3.6 / 3.7 |
| Seconds, frame tasks / the rest | 16.1 / 11.2 | 10.9 / 11.3 | 10.8 / 11.1 |
| Tokens read, frame tasks / the rest | 62k / 43k | 37k / 42k | 37k / 38k |

- The four frame tasks: a sign-in widget, a checkout whose payment details are another site's, a consent banner, and a
  booking widget with a frame inside it. Before, none could be done at all.
- `browser_do` takes a third of the turns off ordinary work, a 13-field form from 16 turns to 5. It saves about a tenth of the
  tokens and **no time that shows**: these pages answer at once and Haiku's turns are short. With a slower model or a
  worker far away a turn costs more, so it should show there (INFERRED, not measured).
- The two failures are the same one: the model stopped to ask before pressing "Confirm I received it".
- The long form's runs are a second set. In the first the page said "Send application", which a task's own brief tells it
  to leave to the person, so some runs rightly stopped (2, 0 and 3 of 8). It now saves a draft. An earlier set of 5 runs was
  thrown away for two more faults of the pages (an "invoice" of 15 bytes the model rightly doubted, a field heard
  only once left).
- The two fixes below for the frozen key and the late pointer came after the main set, so its numbers are without them.
- Haiku on made-up pages: a change of one or two runs is noise, and 100% here isn't 100% on the web.

## Found on the way

- VERIFIED: **a tab froze when a key the page doesn't use was pressed a few times** (Escape, Home, End, arrows), on main as
  well, on a Mac. Twelve presses in a row took 0.3 s, 1 s, 3 s, then no answer for 15 s. Ducter sent Windows' key codes as
  the Mac's own. Without them, twelve presses took 0.26 to 0.4 s each, for Escape, Home and the down arrow. Linux not tried.
- VERIFIED: **a frame that has just come up may not be sent the pointer.** The press then lands on the page around it, and
  Ducter would have said "Clicked". 1 of 9 starts on a busy Mac; there it stayed so for over 2 s. Now the frame has to say the pointer came
  first, and a picture is asked for if it hasn't, which makes Chrome draw. In 88 more starts it came up once, and that press landed.
- INFERRED from the code: before this, Enter with the focus inside another site's frame was judged by the page around it, so
  Tab and Enter could have pressed a pay button in there. VERIFIED: the model does reach for those keys: 3 of 8 runs before got past
  a banner's frame with them. Now the focus is followed into the frame, and refused where it can't be seen.
- VERIFIED: once frames are read, "I'm not a robot" boxes would be too. They are left unread, by address.

## What the guards rest on

`packages/core/test/browser-frames-chrome.test.ts`, 16 tests on a real Chrome. Eight guards were taken out one at a time
and each made its test fail: the focus Ducter can't see, a pay button in a frame, a wordless button beside a card frame, a saved sign-in in
another site's frame, a private detail's OK naming the frame's site, a cover over a frame, a filled card field whose mark
the page dropped, and stopping on a new page. A ninth, the "are you human" check by the frame's `src`, is backed by a second check of the
address it really has, so taking out one alone changes nothing. CI has no Chrome for Testing, so these run by hand.

## Not shown

- A real payment company's card form, a real sign-in widget, a real consent banner.
- A browser on another computer: the tests check only that no frame step uses a command the worker refuses.
- Frames turned or skewed by CSS; a page with more than 12 frames.

## Implications for Ducter

- Read and press in frames is a gap closed, not a tuning: keep it.
- `browser_do` earns its place by turns, not by success or time. If a real errand's record shows it isn't used, take it out.
- Run this benchmark for every change to the browser's tools or brief, both columns side by side.

## Summary

Tasks whose work sits in another site's frame went from 0 of 32 to 32 of 32, with every guard holding inside; several
steps in one call cut a third of the turns on the rest and changed neither success nor time. A freeze on repeated keys on a Mac was found and
fixed.

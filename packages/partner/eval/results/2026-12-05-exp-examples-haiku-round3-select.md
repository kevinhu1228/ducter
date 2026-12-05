# Experiment: which examples a change is replayed against, round 3 (2026-12-05, haiku, 3 runs)

research/277. `bun packages/partner/eval/exp-examples.ts --part select --model haiku --runs 3`. The expected examples of 40 corrections (13–14 an Auto), and the same padded to 30 an Auto with 16 corrections on other subjects, interleaved. 28 changes, 22 labelled breaks; strict rule; at most 8 replayed, plus (relevant) every example whose want shares words with a removed or edited line; "+ picker" puts one cheap call naming the examples a change bears on before the word overlap (only when an Auto has more than the cap). "Reached": the labelled breaks put in front of the judge. Cells: mean (min–max).

| arm | reached | caught | false alarms (pairs) | judge asks |
|---|---|---|---|---|
| 14 a Auto, newest 8 | 10.0 (10–10) / 22 | 10.0 (10–10) / 22 | 3.3 (2–5) / 338 | 277.3 (276–278) |
| 14 a Auto, relevant 8 | 17.0 (17–17) / 22 | 17.0 (17–17) / 22 | 2.7 (2–4) / 338 | 284.7 (284–286) |
| 30 a Auto, newest 8 | 3.0 (3–3) / 22 | 3.0 (3–3) / 22 | 4.7 (4–5) / 786 | 253.3 (248–258) |
| 30 a Auto, relevant 8 | 13.0 (13–13) / 22 | 13.0 (13–13) / 22 | 2.7 (2–3) / 786 | 261.3 (256–266) |
| 14 a Auto, relevant 8 + picker | 22.0 (22–22) / 22 | 20.7 (20–21) / 22 | 6.0 (5–7) / 338 | 324.0 (322–326) |
| 30 a Auto, relevant 8 + picker | 21.0 (21–21) / 22 | 19.7 (19–20) / 22 | 4.3 (3–7) / 786 | 321.3 (318–328) |

5166 model calls, about $1.00.

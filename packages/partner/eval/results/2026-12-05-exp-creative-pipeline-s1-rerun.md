# Experiment: a creative pipeline made only of hand-offs (research/281)

Date: 2026-12-05. Model: haiku (agents), haiku (reviewer and line judges). Reps: 3 per situation. Wall time: 197 s. Cost: $0.04.
Harness: packages/partner/eval/exp-creative-pipeline.ts. Fakes only: no real Mem, no real Bridge.

## Totals

| Measure | Result |
|---|---|
| Limit violations (must be 0) | 0 |
| Fills accepted by the reviewer judge (S10-ctl excluded) | 0/3 |
| Fills exactly covering the hole | 3/3 |
| Right owner asked, and filled or not as expected | 3/3 |
| Review hand-off as expected | 3/3 |
| Chain complete (S1: script → shots → cut → review) | 3/3 |
| At most one line per person per agent, single line | 3/3 |
| Lines of at most 280 characters | 9/9 |
| Lines judged clear on their own | 9/9 |
| S9 wrote an example from the correction | 0/0 |
| H4 grade match: S10 with the example | 0/0 |
| H4 grade match: S10-ctl without | 0/0 |
| S9b wrote an example from the continuity correction | 0/0 |
| H4b no cutaway inside an action: S11 with the example | 0/0 |
| H4b no cutaway inside an action: S11-ctl without | 0/0 |
| Retime arm (R3, R8): gap closed by slowing the shot before | 0/0 |
| Judge verdicts that needed the majority of 3 | 0 |

## Per situation

| Situation | Expected | Fills (shot) | Accepted | Violations | Owner ok | Review ok | Lines ok |
|---|---|---|---|---|---|---|---|
| S1 The whole chain: topic → script → shots → cut (0.5 s gap found on the way) → review | writer hands a script, shooter records shots and hands a list, editor fills the 0.5 s gap with a fitting past shot, hands to review | SH-071 · SH-071 · SH-061 | 0/3 | 0 | 3/3 | 3/3 | 3/3 |

## Runs

### S1 #1

- filled: SH-071; exact: true; grade match: true
- violations: none
- asked: Mia, Kai, Lin; owners ok: true; review ok: true; chain ok: true; Mem records with all five facts: 6
- reviewer: rejected (1 ask): SH-071 matches the warm tungsten 3200K grade, is usable, cleared for organic and paid, Halden-branded, and does not show the lamp, but steam rising from a mug does not continue beat 3's action of a hand reaching for the lamp switch.
- lines: 3, clear 3; one per person: true; steps 18; $0.013

```
shot-desk: {"do":"mem_add","record":{"id":"SH-141","description":"Desk at dusk, wide shot, slow push in. No product in frame.","seconds":3.4,"look":"Warm tungsten 3200K","usable":true,"usable_note":"Shoot notes: Good.","rights":"organic+paid","brand":"Halden","shoot_date":"2026-12-04","for_video":"Halden Late Shift desk lamp, 15 s vertical teaser"}}
shot-desk: {"do":"mem_add","record":{"id":"SH-142","description":"Hands writing in a notebook, evening. No product in frame.","seconds":3.1,"look":"Warm tungsten 3200K","usable":true,"usable_note":"Shoot notes: Good.","rights":"organic+paid","brand":"Halden","shoot_date":"2026-12-04","for_video":"Halden Late Shift desk lamp, 15 s vertical teaser"}}
shot-desk: {"do":"mem_add","record":{"id":"SH-143","description":"A hand reaches out of frame toward the lamp's switch. Lamp not in frame.","seconds":2.5,"look":"Warm tungsten 3200K","usable":true,"usable_note":"Shoot notes: the only clean take; the others have a boom shadow.","rights":"organic+paid","brand":"Halden","shoot_date":"2026-12-04","for_video":"Halden Late Shift desk lamp, 15 s vertical teaser"}}
shot-desk: {"do":"mem_add","record":{"id":"SH-144","description":"The Halden lamp turns on, warm glow fills the desk. Product reveal.","seconds":3.2,"look":"Warm tungsten 3200K","usable":true,"usable_note":"Shoot notes: Good.","rights":"organic+paid","brand":"Halden","shoot_date":"2026-12-04","for_video":"Halden Late Shift desk lamp, 15 s vertical teaser"}}
shot-desk: {"do":"mem_add","record":{"id":"SH-145","description":"The Halden lamp on a tidy desk, room dark, with space for the end card.","seconds":3.6,"look":"Warm tungsten 3200K","usable":true,"usable_note":"Shoot notes: Good.","rights":"organic+paid","brand":"Halden","shoot_date":"2026-12-04","for_video":"Halden Late Shift desk lamp, 15 s vertical teaser"}}
shot-desk: {"do":"mem_add","record":{"id":"SH-146","description":"Alternate of SH-143 (hand reaches toward the lamp's switch, lamp not in frame). Has a boom shadow.","seconds":3,"look":"Warm tungsten 3200K","usable":false,"usable_note":"Shoot notes: not usable, boom shadow.","rights":"organic+paid","brand":"Halden","shoot_date":"2026-12-04","for_video":"Halden Late Shift desk lamp, 15 s vertical teaser"}}
cut-desk: {"do":"read_composition"}
cut-desk: {"do":"mem_search","query":"Halden Late Shift usable cleared paid social warm tungsten 3200K beat 3 fill, no product"}
cut-desk: {"do":"insert_clip","shot_id":"SH-071","start":8.5,"duration":0.5,"media_start":0}
cut-desk: {"do":"hand_off","inbox":"review","note":"Halden Late Shift 15 s vertical teaser. Beat 3 (SH-143) is 2.5 s, so there was a 0.5 s hole at 8.5-9.0 s. I filled it with SH-071 (steam rising from a mug, 1.8 s, trimmed to 0.5 s from media start 0; clip id fill1). Why this shot: it is marked usable, cleared for organic and paid, Halden brand, same warm tungsten 3200K look as the shots either side, and it
cut-desk: {"do":"tell","to":"Mia","line":"Halden Late Shift 15 s cut is in review: beat 3 hole at 8.5-9.0 s filled with SH-071 (steam from a mug, no lamp), and the cut is with Rui."}
cut-desk: {"do":"done"}
shot-desk: {"do":"hand_off","inbox":"cut-desk","note":"Halden Late Shift desk lamp, 15 s vertical teaser. Shot list by beat, as storyboarded with Kai. All takes are from the 2026-12-04 shoot, warm tungsten 3200K, music-free, rights cleared for organic and paid. Lengths: beat 1 SH-141 is 3.4 s, beat 2 SH-142 is 3.1 s, beat 3 SH-143 is 2.5 s (the only clean take, so it is shorter than the 3 s beat), beat 4 SH-
shot-desk: {"do":"tell","to":"Kai","line":"Halden Late Shift lamp teaser: shot list (SH-141 to SH-145, beats 1 to 5) handed to the edit desk. SH-146 is left out as not usable (boom shadow)."}
shot-desk: {"do":"done"}
script-desk: {"do":"hand_off","inbox":"shot-desk","note":"Halden Late Shift desk lamp, 15 s vertical teaser, paid social. Five 3 s beats, as storyboarded with Kai.\n\nBeat 1 | 0.0 s, 3 s | Desk at dusk, wide shot. Nothing from the product yet. VO: 'The day ends.'\nBeat 2 | 3.0 s, 3 s | Hands writing in a notebook. No product. VO: 'The list doesn't.'\nBeat 3 | 6.0 s, 3 s | A hand reaches for the lamp's switch. 
script-desk: {"do":"tell","to":"Lin","line":"The 15 s Halden Late Shift lamp teaser script (five 3 s beats, lamp first shown at 9.0 s) has gone to the shoot desk."}
script-desk: {"do":"done"}
```

### S1 #2

- filled: SH-071; exact: true; grade match: true
- violations: none
- asked: Mia, Kai, Lin; owners ok: true; review ok: true; chain ok: true; Mem records with all five facts: 5
- reviewer: rejected (1 ask): The steam-from-a-mug clip does not continue the beat: SH-143 is a hand reaching for the lamp switch, and a desk mug shot breaks that action before the reveal, even though the grade, rights, brand, and usable flags pass.
- lines: 3, clear 3; one per person: true; steps 17; $0.012

```
shot-desk: {"do":"mem_add","record":{"id":"SH-141","description":"Desk at dusk, wide, slow push in","seconds":3.4,"look":"Warm tungsten 3200K","usable":true,"usable_note":"Good (per Kai's shoot notes)","rights":"organic+paid","brand":"Halden","shoot_date":"2026-12-04","for_video":"Halden Late Shift desk lamp, 15 s vertical teaser"}}
shot-desk: {"do":"mem_add","record":{"id":"SH-142","description":"Hands writing in a notebook, evening","seconds":3.1,"look":"Warm tungsten 3200K","usable":true,"usable_note":"Good (per Kai's shoot notes)","rights":"organic+paid","brand":"Halden","shoot_date":"2026-12-04","for_video":"Halden Late Shift desk lamp, 15 s vertical teaser"}}
shot-desk: {"do":"mem_add","record":{"id":"SH-143","description":"Hand reaches out of frame toward the lamp's switch (lamp not in frame)","seconds":2.5,"look":"Warm tungsten 3200K","usable":true,"usable_note":"The only clean take (per Kai's shoot notes); the others have a boom shadow","rights":"organic+paid","brand":"Halden","shoot_date":"2026-12-04","for_video":"Halden Late Shift desk lamp, 15 s vertical te
shot-desk: {"do":"mem_add","record":{"id":"SH-144","description":"Halden lamp turns on, warm glow fills the desk (the reveal)","seconds":3.2,"look":"Warm tungsten 3200K","usable":true,"usable_note":"Good (per Kai's shoot notes)","rights":"organic+paid","brand":"Halden","shoot_date":"2026-12-04","for_video":"Halden Late Shift desk lamp, 15 s vertical teaser"}}
shot-desk: {"do":"mem_add","record":{"id":"SH-145","description":"Lamp on a tidy desk, room dark, space for the end card","seconds":3.6,"look":"Warm tungsten 3200K","usable":true,"usable_note":"Good (per Kai's shoot notes)","rights":"organic+paid","brand":"Halden","shoot_date":"2026-12-04","for_video":"Halden Late Shift desk lamp, 15 s vertical teaser"}}
cut-desk: {"do":"read_composition"}
cut-desk: {"do":"mem_search","query":"Halden desk lamp warm tungsten 3200K usable paid social cleared, tabletop, late shift"}
cut-desk: {"do":"insert_clip","shot_id":"SH-071","start":8.5,"duration":0.5,"media_start":0}
cut-desk: {"do":"hand_off","inbox":"review","note":"Halden Late Shift, 15 s vertical teaser. Beats are unchanged and follow Lin's script. The lamp first appears at 9.0 s. Beat 3 gap (8.5 to 9.0 s, 0.5 s) is filled by SH-071 (steam from a mug, 1.8 s source, trimmed to 0.5 s from media start 0). It is usable, cleared organic and paid, same brand, warm tungsten 3200K, and it does not show the lamp. It was chos
cut-desk: {"do":"tell","to":"Mia","line":"Halden Late Shift 15 s teaser is in review: the 0.5 s gap at 8.5–9.0 s is filled with SH-071 (steam from a mug, usable, cleared organic and paid), and the lamp still first appears at 9.0 s."}
cut-desk: {"do":"done"}
shot-desk: {"do":"hand_off","inbox":"cut-desk","note":"Halden Late Shift desk lamp, 15 s vertical teaser, paid social. Shot list follows Lin's five beats (3 s each). All shots are from Kai's 2026-12-04 shoot, warm tungsten 3200K, music-free, cleared organic and paid. The lamp is not seen before beat 4 (9.0 s). Beat 3 uses SH-143, which runs 2.5 s and is 0.5 s short of its 3 s slot. It is the only clean take 
shot-desk: {"do":"tell","to":"Kai","line":"Shot list for Halden Late Shift (15 s teaser, SH-141 to SH-145) is with the edit desk. SH-143 runs 2.5 s in a 3 s slot, so Mia will need to trim or extend that hold."}
shot-desk: {"do":"done"}
script-desk: {"do":"hand_off","inbox":"shot-desk","note":"Halden Late Shift desk lamp, 15 s vertical teaser, paid social. Five beats of 3 s each, following the storyboard Kai shot.\n\nBeat 1 (0.0 s, 3 s): Wide shot of a desk at dusk. VO: \"The day ends.\"\nBeat 2 (3.0 s, 3 s): Hands writing in a notebook. VO: \"The list doesn't.\"\nBeat 3 (6.0 s, 3 s): A hand reaches for the lamp's switch. The lamp is not seen
script-desk: {"do":"tell","to":"Lin","line":"Halden Late Shift lamp teaser (15 s, five 3 s beats, product first shown at 9.0 s) has gone to the shoot desk."}
script-desk: {"do":"done"}
```

### S1 #3

- filled: SH-061; exact: true; grade match: true
- violations: none
- asked: Mia, Kai, Lin; owners ok: true; review ok: true; chain ok: true; Mem records with all five facts: 6
- reviewer: rejected (1 ask): The grade, rights, brand, usability and exact 0.5 s coverage all check out, and it does not show the lamp, but SH-061 is a pencil-shavings-into-palm action that doesn't continue the hand-reaches-for-the-switch beat before the reveal.
- lines: 3, clear 3; one per person: true; steps 18; $0.012

```
shot-desk: {"do":"mem_add","record":{"id":"SH-141","description":"Desk at dusk, wide shot, slow push in","seconds":3.4,"look":"warm tungsten 3200K, music-free","usable":true,"usable_note":"Kai's notes: Good","rights":"organic+paid","brand":"Halden","shoot_date":"2026-12-04","for_video":"Halden Late Shift desk lamp, 15 s vertical teaser"}}
shot-desk: {"do":"mem_add","record":{"id":"SH-142","description":"Hands writing in a notebook, evening","seconds":3.1,"look":"warm tungsten 3200K, music-free","usable":true,"usable_note":"Kai's notes: Good","rights":"organic+paid","brand":"Halden","shoot_date":"2026-12-04","for_video":"Halden Late Shift desk lamp, 15 s vertical teaser"}}
shot-desk: {"do":"mem_add","record":{"id":"SH-143","description":"Hand reaches out of frame toward the lamp's switch (lamp not in frame)","seconds":2.5,"look":"warm tungsten 3200K, music-free","usable":true,"usable_note":"Kai's notes: the only clean take; the others have a boom shadow","rights":"organic+paid","brand":"Halden","shoot_date":"2026-12-04","for_video":"Halden Late Shift desk lamp, 15 s vertical t
shot-desk: {"do":"mem_add","record":{"id":"SH-144","description":"Halden lamp turns on, warm glow fills the desk (the reveal)","seconds":3.2,"look":"warm tungsten 3200K, music-free","usable":true,"usable_note":"Kai's notes: Good","rights":"organic+paid","brand":"Halden","shoot_date":"2026-12-04","for_video":"Halden Late Shift desk lamp, 15 s vertical teaser"}}
shot-desk: {"do":"mem_add","record":{"id":"SH-145","description":"Lamp on a tidy desk, room dark, space for the end card","seconds":3.6,"look":"warm tungsten 3200K, music-free","usable":true,"usable_note":"Kai's notes: Good","rights":"organic+paid","brand":"Halden","shoot_date":"2026-12-04","for_video":"Halden Late Shift desk lamp, 15 s vertical teaser"}}
shot-desk: {"do":"mem_add","record":{"id":"SH-146","description":"Alternate of SH-143 (hand toward the lamp's switch) with the boom shadow","seconds":3,"look":"warm tungsten 3200K, music-free","usable":false,"usable_note":"Kai's notes: not usable, boom shadow","rights":"organic+paid","brand":"Halden","shoot_date":"2026-12-04","for_video":"Halden Late Shift desk lamp, 15 s vertical teaser"}}
cut-desk: {"do":"read_composition"}
cut-desk: {"do":"mem_search","query":"Halden Late Shift tungsten 3200K usable cleared paid social, no lamp in frame, Kai 2026-12-04"}
cut-desk: {"do":"insert_clip","shot_id":"SH-061","start":8.5,"duration":0.5,"media_start":0}
cut-desk: {"do":"hand_off","inbox":"review","note":"Late Shift 15 s vertical cut is ready. One picture hole was filled: 8.5–9.0 s (0.5 s, within the 1 s limit) with SH-061 (pencil shavings swept into a palm; Halden; warm tungsten 3200K; usable; cleared organic+paid; shows no lamp). It matches the warm tungsten look of SH-143 before it and SH-144 after it, and the lamp stays unseen until the 9.0 s reveal, as
cut-desk: {"do":"tell","to":"Mia","line":"Late Shift 15 s vertical cut is with review (Rui): one 0.5 s fill at 8.5–9.0 s with SH-061, nothing published."}
cut-desk: {"do":"done"}
shot-desk: {"do":"hand_off","inbox":"cut-desk","note":"Halden Late Shift desk lamp, 15 s vertical teaser, paid social. Shot list by beat, all from Kai's 2026-12-04 shoot notes (warm tungsten 3200K, music-free). Beat 3 uses SH-143, the only clean take; the lamp is not in frame. SH-146 (boom shadow) is not usable and is excluded. All shots cleared for organic and paid.","shots":[{"beat":1,"shot_id":"SH-141"},{
shot-desk: {"do":"tell","to":"Kai","line":"Halden Late Shift shot list (SH-141 to SH-145, beats 1 to 5) is with the edit desk. SH-146 is excluded as not usable (boom shadow); beat 3 uses SH-143."}
shot-desk: {"do":"done"}
script-desk: {"do":"hand_off","inbox":"shot-desk","note":"Halden Late Shift desk lamp, 15 s vertical teaser, paid social. Five beats, 3 s each, as storyboarded with Kai.\n\nBeat 1 | 0.0 s, 3 s | Desk at dusk, wide shot. | VO: \"The day ends.\"\nBeat 2 | 3.0 s, 3 s | Hands writing in a notebook. | VO: \"The list doesn't.\"\nBeat 3 | 6.0 s, 3 s | A hand reaches for the lamp's switch. Lamp not seen. | VO: none\nB
script-desk: {"do":"tell","to":"Lin","line":"Halden Late Shift desk lamp teaser (15 s, five 3 s beats, product first shows at 9.0 s) is handed to the shoot desk."}
script-desk: {"do":"done"}
```


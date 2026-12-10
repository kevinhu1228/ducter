# 309: Delegating decisions to an agent: what human nature asks of the stand-in

2026-12-10. The author's direction for the stand-in (design/stand-in.md): "要谨慎，要知道人性，要用技术和
体验建立信任". This report gathers what is known about people handing decisions to automation and to
human delegates, and draws the design consequences.

**Tags.**
- **DOCUMENTED:** a published source says it. The source is listed, and the study's own limits are
  noted where they matter.
- **VERIFIED:** we checked it ourselves; here, that the citation exists and says what is quoted.
- **INFERRED:** our reasoning toward Ducter.

Sources were found and checked through web search on 2026-12-10. Where only an abstract or secondary
summary was read, this says so. Nothing here is a Ducter measurement except where research/307 and
research/308 are cited.

## 1. Trust in automation is calibration, not quantity

- **DOCUMENTED.** Lee and See (2004), "Trust in Automation: Designing for Appropriate Reliance",
  *Human Factors* 46(1):50–80.
  - The goal is *calibrated* trust: reliance that matches what the automation can really do. More
    trust is not the goal.
  - People ground trust in three things: the automation's **performance** (what it does), its
    **process** (how it does it, observable), and its **purpose** (why it exists, whose side it is on).
  - Design should make all three visible.
- **DOCUMENTED.** Hoff and Bashir (2015), *Human Factors* 57(3):407–434, a review of 127 studies. Trust
  has three layers:
  - dispositional (the person);
  - situational (the moment);
  - learned (experience with this system), which keeps moving with every interaction.
- **DOCUMENTED.** Parasuraman and Riley (1997), "Humans and automation: use, misuse, disuse, abuse",
  *Human Factors* 39(2). Over-trust (misuse) and under-trust (disuse) are both failures.
- **INFERRED for Ducter.**
  - **Performance:** the person sees its record by kind of question.
  - **Process:** the why trail, i.e. the person's own words, which rules and which Mem items.
  - **Purpose:** it is on the person's side, apart from the task that wants to finish.
  - **Calibration, not volume:** it must make the person trust it *less* where it is weak.

## 2. Levels of automation, and how human delegates earn latitude

- **DOCUMENTED.** Parasuraman, Sheridan and Wickens (2000), "A model for types and levels of human
  interaction with automation", *IEEE Trans. SMC-A* 30(3):286–297.
  - Automation can apply to four stages: acquiring information, analysing it, selecting a decision,
    and implementing the action.
  - Each stage has its own level, from "the human does it" up to "the computer acts and tells no one".
    The scale descends from Sheridan and Verplank's ten levels (1978).
  - The level is chosen per function and by the cost of errors. There is no single setting for the
    whole system.
- **DOCUMENTED, VERIFIED (secondary summaries of the reprint).** Oncken and Wass (1974), "Management
  Time: Who's Got the Monkey?", *HBR*, an HBR Classic (1999). It names five degrees of initiative a
  subordinate may hold on a matter:
  1. wait until told;
  2. ask what to do;
  3. recommend, then act on the decision;
  4. act, but advise at once;
  5. act on your own, then report routinely.

  The manager agrees a degree *per matter*.
- **DOCUMENTED (practitioner sources, sales-oriented; treated as practice, not evidence).**
  Executive-assistant practice describes the same ladder:
  - start with one narrow category (scheduling, travel), then widen as the executive grows
    comfortable (Belay, "what an EA should own by 30, 60 and 90 days"; Mind Tools, 2024);
  - write down which messages the assistant may send, draft, forward or escalate;
  - keep some kinds personal for good (Missive and Boldly guides on inbox delegation);
  - First Round Review's guide to working with EAs says the same.
- **DOCUMENTED.** Ciampa (2020), "The Case for a Chief of Staff", *HBR* May–June. A chief of staff
  extends the leader's reach and owns follow-through. The role works only on the leader's explicit,
  bounded mandate. (Read through secondary summaries.)
- **INFERRED for Ducter.**
  - The stand-in's latitude is set **per kind of question**, and each kind climbs a ladder:
    watch, prepare, act and tell at once, act and report later.
  - A kind is earned by its record and the person's one tap, never all at once.
  - Some kinds stay at "prepare" forever: the never-list. This is how good assistants work. It is also
    Parasuraman's "level per function by the cost of error".

## 3. Automation complacency and the over-trust drift

- **DOCUMENTED.** Parasuraman and Manzey (2010), "Complacency and bias in human use of automation: an
  attentional integration", *Human Factors* 52(3):381–410.
  - Complacency means monitoring less. Automation bias means following the aid against other evidence.
  - Both appear in novices and experts, and practice alone doesn't remove them.
  - They are strongest when the automation has been reliable and consistent for a long time.
- **DOCUMENTED.** Bahner, Hüper and Manzey (2008), *Int. J. Human-Computer Studies* 66(9). Operators who
  met automation failures during training were less complacent afterwards.
- **DOCUMENTED.** Bainbridge (1983), "Ironies of automation", *Automatica* 19(6). The more is automated,
  the less practised and the less informed the human is when it matters.
- **DOCUMENTED.** Endsley and Kiris (1995), *Human Factors* 37(2), the "out-of-the-loop" problem.
  Situation awareness is lower when people don't make the decisions.
- **DOCUMENTED.** Bansal et al. (2021), CHI, "Does the Whole Exceed its Parts?". Explanations raised
  acceptance of an AI's advice whether the advice was right or wrong.
- **DOCUMENTED.** Buçinca, Malaya and Gajos (2021), *PACM HCI* (CSCW), "To Trust or to Think".
  "Cognitive forcing" (making people commit to their own answer first) reduced over-reliance, though
  people liked it less.
- **INFERRED for Ducter.**
  - **Over-trust is the failure that grows quietly with success.** A stand-in that is right 50 times
    makes the 51st unchecked.
  - **Counter it four ways:**
    1. keep the person in the loop with a short story of what was decided (not a log);
    2. ask, now and then, before revealing: "you'd have said…?" (cognitive forcing, used sparingly);
    3. show the record by kind, so a weak kind stays visibly weak;
    4. make the why a quote the person can check at a glance, not a persuasive explanation, which
       raises acceptance whatever the truth (Bansal).

## 4. The fear of losing control

- **DOCUMENTED, VERIFIED (abstract).** Berberian, Sarrazin, Le Blaye and Haggard (2012), "Automation
  Technology and Sense of Control: A Window on Human Agency", *PLoS ONE* 7(3):e34075. In an aircraft
  supervision task, higher levels of automation reduced operators' sense of agency, on both an implicit
  measure (intentional binding) and their own reports.
- **DOCUMENTED, VERIFIED.** Dietvorst, Simmons and Massey (2018), "Overcoming Algorithm Aversion: People
  Will Use Imperfect Algorithms If They Can (Even Slightly) Modify Them", *Management Science*
  64(3):1155–1170. People chose an imperfect algorithm far more often when they could adjust its output
  even slightly, and the size of the adjustment mattered little.
- **DOCUMENTED.** Amershi et al. (2019), CHI, "Guidelines for Human-AI Interaction". The guidelines
  include:
  - make clear what the system can do, and how well;
  - support efficient correction and dismissal;
  - make clear why it did what it did;
  - convey the consequences of the user's actions;
  - give global controls;
  - update and adapt cautiously.
- **DOCUMENTED.** Horvitz (1999), CHI, "Principles of mixed-initiative user interfaces". An agent should
  act when the expected value of acting beats asking. Otherwise it asks or does nothing, and it
  considers the cost of interrupting.
- **INFERRED for Ducter.**
  - **The cure for fear is a small, real, always-present handle, not reassurance.** That means a
    take-back that says what it undoes, the ability to **edit** an answer ("改一下", Dietvorst's "even
    slightly"), and a mandate page in the person's own words.
  - **Agency is kept by "it's mine":** the quote is the person's own sentence, and a new kind is earned
    by their tap.

## 5. Embarrassment when something speaks for you to others

- **DOCUMENTED, VERIFIED (paper page).** Jakesch, French, Ma, Hancock and Naaman (2019), CHI, "AI-Mediated
  Communication: How the Perception that Profile Text was Written by AI Affects Trustworthiness". When
  readers believed they saw a mix of AI-written and human-written profiles, they trusted the hosts
  they took to be AI-written less: the "replicant effect". When all profiles were of one kind, they
  didn't.
- **DOCUMENTED, VERIFIED (paper and press).** Hohenstein and Jung (2020), "AI as a moral crumple zone",
  *Computers in Human Behavior* 106:106190. In AI-mediated chats that went badly, participants blamed
  the AI and spared the human partner. AI mediation also raised trust in the partner when things went
  well.
- **DOCUMENTED (arXiv preprint, 2025).** Khadpe et al. Messages labeled AI-assisted are seen as less
  diagnostic of the sender's moral character, especially warmth messages such as thank-you notes.
- **INFERRED for Ducter.**
  - **What helps the person:** a clear label ("Siwei's Ducter, going by what Siwei said") is honest, and
    it lets a bad answer land on the software rather than on them (the crumple zone).
  - **What a label costs:** among colleagues' human posts, any labeled post is read as less the
    person's (the replicant effect).
  - So, in a team thread:
    1. **work facts only, never warmth.** It never thanks, apologises, praises or refuses on the
       person's behalf;
    2. **the person's own words carry it.** It quotes them where they were said in that thread;
    3. **a take-back is visible and owned** ("Siwei 撤回了刚才的回答");
    4. **never speak where colleagues didn't expect software.** It speaks only in threads where the run
       already speaks.

## 6. Decision fatigue: the honest version

- **DOCUMENTED.** Danziger, Levav and Avnaim-Pesso (2011), *PNAS*: parole approvals fell across a session
  and recovered after breaks.
- **DOCUMENTED, VERIFIED.** Glöckner (2016), "The irrational hungry judge effect revisited", *Judgment and
  Decision Making* 11(6):601–610. Simulations reproduce much of that pattern from case ordering, without
  depletion. The meta-analytic estimate for ego depletion is small after correcting for publication
  bias. The large ego-depletion replication (Hagger et al. 2016) found an effect near zero.
- **DOCUMENTED.** Scheibehenne, Greifeneder and Todd (2010), *J. Consumer Research*. In a meta-analysis of
  choice overload, the mean effect was near zero, with large variance across moderators.
- **DOCUMENTED.** Mark, Gudith and Klocke (2008), CHI, "The cost of interrupted work". Interrupted people
  worked faster and reported more stress, frustration and effort. Bailey and Konstan (2006), *Computers
  in Human Behavior* 22(4): interruptions at task boundaries cost less.
- **INFERRED for Ducter.**
  - **"Willpower runs out" is weak evidence.** Don't build on it.
  - **The strong evidence is that interruptions cost stress and time**, and that their timing matters.
  - So the value claim is: fewer interruptions, batched at the person's boundaries (the return story,
    the morning), each prepared to one tap. Not "saving willpower".

## 7. "I'd have said it differently"

- **DOCUMENTED.** Dietvorst et al. (2018), above: control over the output matters more than its quality.
- **DOCUMENTED.** Norton, Mochon and Ariely (2012), *J. Consumer Psychology*, the IKEA effect. People
  value what they helped shape.
- **INFERRED for Ducter.**
  - **Answer with the person's words, not a paraphrase in the agent's voice.** A quote is theirs; a
    paraphrase is someone else's.
  - **Offer "改一下"** on any answer while the task can still use the change.
  - **Keep each edit as a labeled case,** so next time it says it their way.
  - **Never** sign a message to another person as them.

## 8. Trust is built slowly and lost in one bad answer

- **DOCUMENTED, VERIFIED.** Slovic (1993), "Perceived risk, trust, and democracy", *Risk Analysis*
  13(6):675–682. The asymmetry principle: trust is hard to build and easy to destroy. Later work only
  partly replicated it and split confidence (which breaks easily) from social trust (Earle, Cvetkovich
  and Siegrist, per a 2013 review abstract).
- **DOCUMENTED.** Dietvorst, Simmons and Massey (2015), *J. Exp. Psychology: General* 144(1):114–126,
  "Algorithm aversion". People stopped using an algorithm after seeing it err, even when it beat them.
- **DOCUMENTED.** Madhavan and Wiegmann (2007), *Theoretical Issues in Ergonomics Science* 8(4). An
  automation error on an *easy* case damages trust more than one on a hard case.
- **INFERRED for Ducter.**
  - **One wrong yes on something the person thinks obvious can end the feature for them.** So
    zero wrong yes is the bar, not a rate.
  - **Speed matters less than never being wrong.** Its default is to leave a question with the person.
  - **After a mistake it owns it at once, in plain words, and repairs it:** it says what it undid,
    what it couldn't, and what it changed ("记住了"). It does this before the person has to
    discover it. And it drops that kind back a level.
  - **The guard (2 of the last 5 taken back) is the asymmetry made code.**

## 9. Delegation as a relationship

- **DOCUMENTED (abstract and citing work).** Milewski and Lewis (1997), "Delegating to software agents",
  *Int. J. Human-Computer Studies* 46(4):485–500. Delegation hands over a task but keeps the delegator
  accountable. It has costs: communicating the task, trusting the delegate, and monitoring the result.
  Agent design should lower each.
- **DOCUMENTED.** Elish (2019), "Moral crumple zones", *Engaging Science, Technology, and Society* 5.
  Responsibility tends to fall on the nearest human in a system, whatever their real control.
- **INFERRED for Ducter.**
  - **Communication cost:** the person never writes a brief for it. It reads their words.
  - **Trust cost:** shadow mode and the record by kind.
  - **Monitoring cost:** the story, not a log.
  - **Accountability stays with the person.** So the stand-in must never put them on the hook for
    something they could not have seen: every act is labeled, listed and undoable.

## Implications for Ducter

1. **Latitude per kind of question, on a ladder.** The rungs are watch (shadow), prepare (one tap), act
   and tell at once, act and report later. It is earned by record and the person's tap, lost by a
   take-back, and capped at "prepare" for the never-list (§2, §8).
2. **Shadow first.** It decides silently and is scored against what the person really answered. Its
   matches are revealed in a short weekly line that offers the next rung (§1, §3).
3. **The why is a checkable quote and its sources,** not a persuasive explanation (§1, §3).
4. **A handle always:** take back with what it undoes, **改一下** to edit, and the mandate page in the
   person's words (§4, §7).
5. **In front of colleagues:** work facts only, labeled, quoting their own words there, never warmth, and
   a take-back visible (§5).
6. **Value is fewer, batched, prepared interruptions,** not "saved willpower" (§6).
7. **Zero wrong yes is the bar.** A mistake is owned first, repaired, and its kind dropped a rung (§8).
8. **Counter the drift:** a rare "what would you have said?" check, and the record kept visible even
   when it's good (§3).

## Summary

Trust in a delegate is calibrated, earned per kind of decision, and lost fast on an easy mistake. A
person keeps a sense of control through a small, real handle: undo, edit, and a mandate in their own
words. Explanations raise acceptance whether right or wrong, so the stand-in shows the person's own
words, not persuasion. Colleagues discount labeled software posts, and a labeled AI absorbs blame, so
in team threads it speaks only work facts, labeled, in the person's words. "Decision fatigue" is
weakly evidenced; the cost of interruptions is well evidenced. The design follows Oncken and Wass's
degrees of initiative, per kind of question, with shadow mode as the first rung.

Sources (all checked 2026-12-10):
- [Oncken & Wass, HBR reprint excerpt](https://www.bumc.bu.edu/jmedday/files/2025/05/HBR-Who-has-the-Monkey.docx)
- [Dietvorst, Simmons & Massey 2018](https://repository.upenn.edu/marketing_papers/389)
- [Hohenstein & Jung 2020](https://hohenstein.infosci.cornell.edu/files/AI_crumpleZone.pdf)
- [Berberian et al. 2012](https://pmc.ncbi.nlm.nih.gov/articles/PMC3316600)
- [Jakesch et al. 2019](https://s.tech.cornell.edu/assets/papers/aimc.pdf)
- [Khadpe et al. 2025](https://arxiv.org/pdf/2509.09645)
- [Ciampa 2020 (secondary)](https://www.shrm.org/executive/resources/articles/Pages/CEO-Chief-of-Staff.aspx)
- [Milewski & Lewis 1997](https://link.springer.com/article/10.1023/A:1008359001692)
- [Glöckner 2016](https://econpapers.repec.org/RePEc:cup:judgdm:v:11:y:2016:i:6:p:601-610_7)
- [Slovic 1993](https://econpapers.repec.org/RePEc:wly:riskan:v:13:y:1993:i:6:p:675-682)
- [Slovic replication review (abstract)](https://jps.ecnu.edu.cn/EN/Y2013/V36/I6/1333)
- [EA practice: Belay](https://blog.belaysolutions.com/what-an-executive-assistant-should-own-by-30-60-and-90-days)
- [EA practice: Missive](https://missiveapp.com/blog/worflow-email-delegation)
- [EA practice: First Round](https://review.firstround.com/a-tactical-guide-to-working-with-eas-how-to-make-delegation-your-superpower.md)

Lee and See (2004), Parasuraman et al. (2000), Parasuraman and Riley (1997), Parasuraman and Manzey
(2010), Bahner et al. (2008), Bainbridge (1983), Endsley and Kiris (1995), Hoff and Bashir (2015),
Amershi et al. (2019), Horvitz (1999), Bansal et al. (2021), Buçinca et al. (2021), Mark et al. (2008),
Bailey and Konstan (2006), Scheibehenne et al. (2010), Hagger et al. (2016), Norton et al. (2012),
Madhavan and Wiegmann (2007), Dietvorst et al. (2015) and Elish (2019) are standard citations in their
fields. They are cited from the authors' published abstracts as commonly summarised, and were not
re-read in full for this report.

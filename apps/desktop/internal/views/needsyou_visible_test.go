package views

// D915: the author's 0.1.196 report. The conversation said 「1 个待你处理」, its door
// opened 任务, whose head said 「有一个待你处理。」, and nothing on the page said which thing or what
// to do: the one count was core's needs-you list, but 待你处理 was drawn from the Mac's own split, so
// a stop the person had opened once stood under 一天多没有动静 and an Auto Ducter paused stood only in
// Auto as a paragraph. Now 待你处理 draws the count's items and only them, each saying what is asked.

import (
	"strings"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// needsWhy is the system pause's own words: long, as Ducter writes them.
const needsWhy = "PR Babysitter 连续三轮没能读到 wey-gu/ducter 的检查结果：haswell 上的 gh 登录过期了。我先暂停了它，免得它一直空转。你可以在 haswell 上重新登录 gh 再恢复，或者让它换到 hel 上跑。"

// needsText is the fixture's words in one language (the author's own board, zh; its en twin).
type needsText struct{ stop, stopLine, ask, q, vault, remind, waitName, why string }

func needsWords(lang i18n.Lang) needsText {
	if lang == i18n.EN {
		return needsText{
			stop: "Export the Wrapped share cards as images", stopLine: "It stopped without saying what it waits for.",
			ask: "Tidy the edge cases of the Mem import", q: "Merge PR #512 into main?",
			vault: "Build the full Wrapped 2026 from the real Vault", remind: "Remind me Friday to file the quarter's expenses",
			waitName: "Friday 9:00",
			why:      "PR Babysitter couldn't read the checks on wey-gu/ducter three rounds in a row: the gh sign-in on haswell expired. I paused it so it doesn't spin. Sign in to gh on haswell again and resume it, or move it to hel.",
		}
	}
	return needsText{
		stop: "把 Wrapped 的分享卡片导出成图片", stopLine: "它停下了，没说在等什么。",
		ask: "整理 Mem 导入的边界情况", q: "PR #512 要合并到 main 吗？",
		vault: "用真实 Vault 做完整 Wrapped 2026", remind: "周五提醒我交季度报销",
		waitName: "周五早上 9 点", why: needsWhy,
	}
}

// needsFixture is the author's board, every kind that counts: a stop opened three days ago, a
// question, an Auto Ducter paused, and beside them a task at work and a wait.
func needsFixture(t *testing.T, lang i18n.Lang) *App {
	t.Helper()
	w := needsWords(lang)
	now := time.Now()
	iso := func(d time.Duration) string { return now.Add(-d).UTC().Format(time.RFC3339) }
	stop := decorate(snapshotCard("stop3d", protocol.Blocked, ""), protocol.TruthNeedsYou, w.stopLine)
	stop.Title = w.stop
	stop.Truth.Needs = "stopped"
	stop.UpdatedAt, stop.OpenedAt = iso(72*time.Hour), iso(80*time.Hour)
	ask := decorate(snapshotCard("asks", protocol.NeedsYou, ""), protocol.TruthNeedsYou, w.q)
	ask.Title = w.ask
	ask.Truth.Needs = "question"
	ask.WaitsFor = w.q
	work := decorate(snapshotCard("vault", protocol.Working, ""), protocol.TruthWorking, "")
	work.Title = w.vault
	work.Residency = "hot"
	wait := decorate(snapshotCard("remind", protocol.Blocked, ""), protocol.TruthWaiting, "")
	wait.Title = w.remind
	wait.Truth.Wait = &protocol.TruthWait{Name: w.waitName, Back: now.Add(70 * time.Hour).UTC().Format(time.RFC3339)}
	keep := protocol.KeepSheet{ID: "k_babysit", Title: "PR Babysitter", Life: "paused", Run: "perItem", PausedWhy: w.why, PausedBy: "system", Since: iso(96 * time.Hour), RoundsRun: 9}
	truth := &protocol.OnHandTruth{
		NeedsYou: []protocol.TruthItem{
			{TaskTruth: protocol.TaskTruth{State: protocol.TruthNeedsYou, Needs: "stopped", WaitsFor: w.stopLine}, TaskID: "stop3d"},
			{TaskTruth: protocol.TaskTruth{State: protocol.TruthNeedsYou, Needs: "question", WaitsFor: w.q}, TaskID: "asks"},
			{TaskTruth: protocol.TaskTruth{State: protocol.TruthNeedsYou, Needs: "routine", WaitsFor: w.why}, KeepID: "k_babysit", Line: w.why},
		},
		Working: []protocol.TruthItem{{TaskTruth: protocol.TaskTruth{State: protocol.TruthWorking}, TaskID: "vault"}},
		Waiting: []protocol.TruthItem{{TaskTruth: protocol.TaskTruth{State: protocol.TruthWaiting}, TaskID: "remind"}},
	}
	app, _ := iaApp(t, lang)
	app.LocaleFixed = true
	// The asking task's question, with its choices, as the home logs it.
	ask.PendingDecisionID = "d_merge"
	goLabel := map[i18n.Lang]string{i18n.ZH: "合并", i18n.EN: "Merge it"}[lang]
	app.Receive(protocol.ServerFrame{T: "events", Events: []protocol.LogEvent{
		protocol.NewEvent(1, iso(10*time.Minute), "default", "channel", protocol.OriginSystem, protocol.KindTaskOpen, protocol.TaskOpen{TaskID: "asks", Title: w.ask, Place: protocol.Place{Kind: "none"}}),
		protocol.NewEvent(2, iso(5*time.Minute), "default", "channel", protocol.OriginSystem, protocol.KindDecision, protocol.Decision{DecisionID: "d_merge", TaskID: "asks", Question: w.q, GoLabel: goLabel, DefaultOption: "hold", Reversible: true}),
	}})
	waiter := protocol.Waiter{WaiterID: "w_remind", TaskID: "remind", At: now.Add(70 * time.Hour).UTC().Format(time.RFC3339), Reason: w.waitName, State: protocol.WaiterArmed, Kind: "timer", ArmedAt: iso(2 * time.Hour)}
	app.Receive(protocol.ServerFrame{T: "on_hand", OnHand: &protocol.OnHand{Tasks: []protocol.TaskCard{stop, ask, work, wait}, Keeps: []protocol.KeepSheet{keep}, Waiters: []protocol.Waiter{waiter}, Truth: truth}})
	// The person opened the stop once, three days ago: a look never answers it.
	app.markOpenSeen(app.S.Task("stop3d"))
	return app
}

// needsSection is the text of 待你处理 on the drawn board: from its head to the next section's.
func needsSection(t *testing.T, app *App, w int) (string, string) {
	t.Helper()
	app.Route = RouteOnHand
	tt := ui.NewTesterWith(app.View, w, 1400, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
	tt.Frame()
	tt.Frame()
	texts := tt.Texts()
	all := strings.Join(texts, " | ")
	head := app.L.T("lane.needs_you")
	from := -1
	for i, s := range texts {
		if s == head {
			from = i
			break
		}
	}
	if from < 0 {
		return "", all
	}
	to := len(texts)
	for i := from + 1; i < len(texts) && to == len(texts); i++ {
		switch texts[i] {
		case app.L.T("lane.working"), app.L.T("lane.waiting"), app.L.T("keep.section"), app.L.T("lane.done"):
			to = i
		}
	}
	return strings.Join(texts[from:to], " | "), all
}

func TestNeedsYouCountIsWhatIsDrawn(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		app := needsFixture(t, lang)
		app.oh.sb.hidden = true // D966: the board alone (the sidebar names each task again)
		items := app.needsYou()
		n := app.stateCounts(app.S.Board(), "")
		if len(items) != 3 || n[0] != 3 {
			t.Fatalf("%s: the count: items %d, head %d; want 3", lang, len(items), n[0])
		}
		sec, all := needsSection(t, app, 1150)
		if sec == "" {
			t.Fatalf("%s: counted 3, no 待你处理 on the board: %s", lang, all)
		}
		w := needsWords(lang)
		for _, want := range []string{w.stop, w.ask, "PR Babysitter"} {
			if !strings.Contains(sec, want) {
				t.Fatalf("%s: %q is counted but not under 待你处理:\n%s\n\nall: %s", lang, want, sec, all)
			}
		}
		// The paused Auto says what is asked and offers its way on, in the card itself.
		for _, want := range []string{app.L.T("needs.keep.paused"), app.L.T("keep.resume"), app.L.T("needs.keep.look")} {
			if !strings.Contains(sec, want) {
				t.Fatalf("%s: the paused Auto's card lacks %q:\n%s", lang, want, sec)
			}
		}
		// The stop opened three days ago is not also under 一天多没有动静.
		if strings.Count(all, w.stop) != strings.Count(sec, w.stop) {
			t.Fatalf("%s: the stop stands twice:\n%s", lang, all)
		}
	}
}

// Every kind core's list can hold stands under 待你处理, the decision and the ask included: a
// question this Mac holds no card for is a card that says it and where to answer.
func TestNeedsYouEveryKindIsDrawn(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		app := snapshotApp(t, lang, snapshotCards(), snapshotTruth())
		items := app.needsYou()
		if n := app.stateCounts(app.S.Board(), ""); n[0] != len(items) || len(items) != 4 {
			t.Fatalf("%s: head %d, items %d; want 4", lang, n[0], len(items))
		}
		sec, all := needsSection(t, app, 1150)
		for _, want := range []string{"任务 pr-ready", "任务 ask-me", "选哪一个？", "小玛问你。"} {
			if !strings.Contains(sec, want) {
				t.Fatalf("%s: %q is counted but not under 待你处理:\n%s\n\nall: %s", lang, want, sec, all)
			}
		}
		// A failure is a fact, not in the count: it is not under 待你处理 either.
		if strings.Contains(sec, "任务 failed") {
			t.Fatalf("%s: a failure stands under 待你处理 but is not counted:\n%s", lang, sec)
		}
	}
}

// One item: the conversation's door names it, so the person knows which before the tap.
func TestNeedsYouDoorNamesTheOne(t *testing.T) {
	app, _ := iaApp(t, i18n.ZH)
	app.LocaleFixed = true
	keep := protocol.KeepSheet{ID: "k_babysit", Title: "PR Babysitter", Life: "paused", Run: "perItem", PausedWhy: needsWhy, PausedBy: "system"}
	truth := &protocol.OnHandTruth{NeedsYou: []protocol.TruthItem{
		{TaskTruth: protocol.TaskTruth{State: protocol.TruthNeedsYou, Needs: "routine", WaitsFor: needsWhy}, KeepID: "k_babysit"},
	}}
	app.Receive(protocol.ServerFrame{T: "on_hand", OnHand: &protocol.OnHand{Keeps: []protocol.KeepSheet{keep}, Truth: truth}})
	items := app.doorItems("")
	if len(items) != 1 {
		t.Fatalf("items %d, want the Auto alone", len(items))
	}
	if got, want := app.doorLineWords(items), "「PR Babysitter」在等你"; got != want {
		t.Fatalf("door %q, want %q", got, want)
	}
	// The door lands on its card: On hand, the card found.
	app.openDoor("")
	if app.Route != RouteOnHand || app.door.target != "k:k_babysit" {
		t.Fatalf("the door went to %v / %q", app.Route, app.door.target)
	}
}

// A routine's own question is its card: the paused Auto whose question this Mac holds is drawn as
// that question, once, with its choices, and the count stays the cards.
func TestNeedsYouRoutineQuestionIsItsCard(t *testing.T) {
	app := needsFixture(t, i18n.ZH)
	q := "「自动评审」这个月的用量到了上限（2M）。要放宽到 11M 吗？"
	app.S.OnHand.Keeps[0].RoutineID = "r_review"
	app.Receive(protocol.ServerFrame{T: "events", Events: []protocol.LogEvent{
		protocol.NewEvent(30, time.Now().Add(-time.Minute).UTC().Format(time.RFC3339), "default", "channel", protocol.OriginSystem, protocol.KindDecision, protocol.Decision{DecisionID: "q_budget", RoutineID: "r_review", Question: q, GoLabel: "好，放宽到 11M", DefaultOption: "hold", Reversible: true}),
	}})
	b := app.S.Board()
	items := app.needsYouIn(b, true)
	if len(items) != 3 {
		t.Fatalf("items %d, want 3", len(items))
	}
	if n := app.stateCounts(b, ""); n[0] != 3 {
		t.Fatalf("count %d, want 3", n[0])
	}
	pds, _, rest := app.needsLoose(b)
	if len(pds) != 1 || pds[0].DecisionID != "q_budget" || len(rest) != 0 {
		t.Fatalf("pds %d rest %d: the question should be the Auto's one card", len(pds), len(rest))
	}
	sec, all := needsSection(t, app, 1150)
	if strings.Count(sec, " | "+q+" | ") != 1 {
		t.Fatalf("the question once with its Go in 待你处理: %s\n%s", sec, all)
	}
	if strings.Contains(sec, app.L.T("needs.keep.paused")) {
		t.Fatalf("the paused card is drawn beside its own question: %s", sec)
	}
}

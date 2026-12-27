package views

import (
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// rosterHome is a home with three Autos (one asks, one failed, one paused)
// and one task that follows a PR.
func rosterHome(t *testing.T, lang i18n.Lang) (*App, *[]any) {
	app, sent := pastApp(t, lang)
	at := func(d time.Duration) string { return pastNow.Add(d).UTC().Format(time.RFC3339) }
	app.Receive(protocol.ServerFrame{T: "on_hand", OnHand: &protocol.OnHand{
		Tasks: []protocol.TaskCard{{TaskID: "t1", Title: "Follow atlas#201", Attention: protocol.Blocked, OpenedAt: at(-time.Hour), UpdatedAt: at(-time.Hour)}},
		Keeps: []protocol.KeepSheet{
			{ID: "k_b", Title: "Backups", Life: "on", Duty: "standing", Purpose: "Check the backup.", FailedAt: at(-time.Hour), NextAt: at(time.Hour), Wakes: []protocol.KeepWake{{Kind: "at"}}},
			{ID: "k_a", Title: "Releases", Life: "on", Asks: 1, Asking: "Ship 2.4.0 now?", Purpose: "Ship what is ready.", Wakes: []protocol.KeepWake{{Kind: "arrives"}}},
			{ID: "k_p", Title: "Watering", Life: "paused", PausedBy: "user"},
			{ID: "k_f", Title: "Follow atlas#201", Life: "on", Duty: "following", EveryMs: 15 * 60_000, RoundsRun: 3, TaskIDs: []string{"t1"}, Wakes: []protocol.KeepWake{{Kind: "every"}}},
		},
	}})
	return app, sent
}

func rosterTester(app *App) *ui.Tester {
	tt := ui.NewTesterWith(app.View, 1280, 900, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
	tt.Frame()
	return tt
}

// The page says who is on duty: what asks first, the wrong said in words, the paused folded.
func TestAutoPage(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		app, _ := rosterHome(t, lang)
		if n := app.ongoingCount(); n != 2 {
			t.Errorf("%d on duty, want 2: a task that follows one thing is not an Auto, nor a paused one on duty", n)
		}
		app.OpenOngoing()
		tt := rosterTester(app)
		texts := tt.Texts() // the page alone: the sidebar lists the Autos too
		texts = texts[slices.IndexFunc(texts, func(s string) bool {
			return strings.HasPrefix(strings.ReplaceAll(s, "\u00a0", " "), pastWord(lang, "2 个", "2 on duty"))
		}):]
		all := unautospace(strings.Join(texts, " | "))
		for _, want := range []string{
			pastWord(lang, "2 个 Auto 在岗", "2 on duty"), pastWord(lang, "1 个在等你", "1 needs you"),
			"Ship 2.4.0 now?", pastWord(lang, "那一轮没跑成", "round failed"), pastWord(lang, "已暂停 1 个", "1 paused"),
		} {
			if !strings.Contains(strings.ReplaceAll(all, "\u00a0", " "), want) {
				t.Errorf("%s: no %q in %q", lang, want, all)
			}
		}
		if a, b := slices.Index(texts, "Releases"), slices.Index(texts, "Backups"); a < 0 || a > b {
			t.Errorf("%s: what asks comes first: %q", lang, texts)
		}
		for _, no := range []string{"Watering", "Ship what is ready.", app.L.T("past.made")} {
			if slices.Contains(texts, no) {
				t.Errorf("%s: %q is on the page", lang, no)
			}
		}
	}
}

// Going up from an Auto leads back to the page it was opened from; a task's rounds lead to the task.
func TestAutoPageWaysBack(t *testing.T) {
	app, _ := rosterHome(t, i18n.EN)
	app.OpenOngoing()
	app.openKeep("k_a")
	app.keepUp()
	if app.oh.keep.open != autosID {
		t.Errorf("from the Auto page, up led to %q", app.oh.keep.open)
	}
	app.closeKeep()
	app.openKeep("k_a")
	app.keepUp()
	if app.oh.keep.open != "" {
		t.Errorf("from Tasks, up led to %q", app.oh.keep.open)
	}
	app.openKeep("k_f")
	app.keepUp()
	if app.oh.keep.open != "" || app.Route != RouteTask {
		t.Errorf("a task's rounds went up to route %v, keep %q", app.Route, app.oh.keep.open)
	}
}

// A task that follows one thing has its rhythm, rounds and pause on its own page.
func TestFollowStrip(t *testing.T) {
	app, sent := rosterHome(t, i18n.EN)
	app.OpenTask("t1")
	tt := rosterTester(app)
	for _, want := range []string{"Every 15 minutes", "3 rounds", "Pause"} {
		if !hasText(tt, want) {
			t.Errorf("no %q in %q", want, tt.Texts())
		}
	}
	click(t, tt, app.L.T("keep.look"))
	if f, ok := lastPast[protocol.KeepAct](*sent); !ok || f.ID != "k_f" || f.Action != "look_now" {
		t.Errorf("Run now sent %+v", f)
	}
}

// With none yet: what one can do and three examples, each kept with a draft already typed.
// The place's lantern is lit while an Auto is on duty, and out when none is (D1185).
func TestAutoPlaceLamp(t *testing.T) {
	app, _ := rosterHome(t, i18n.EN)
	if got := app.autoPlaceLife(); got != "on" {
		t.Errorf("two on duty: the lantern is %q, want on", got)
	}
	app.Receive(protocol.ServerFrame{T: "on_hand", OnHand: &protocol.OnHand{Keeps: []protocol.KeepSheet{{ID: "k_p", Title: "Watering", Life: "paused", PausedBy: "user"}}}})
	if got := app.autoPlaceLife(); got != "stopped" {
		t.Errorf("only a paused one left: the lantern is %q, want out", got)
	}
}

func TestAutoPageEmpty(t *testing.T) {
	app, _ := pastApp(t, i18n.EN)
	app.draft = "Half a thought"
	app.OpenOngoing()
	tt := rosterTester(app)
	click(t, tt, app.L.T("auto.eg.clock"))
	if want := "Half a thought\n" + app.L.T("auto.eg.clock"); app.draft != want || app.Route != RouteConversation {
		t.Errorf("route %v, draft %q", app.Route, app.draft)
	}
}

// A home from before Autos keeps its list as Past tasks' third tab.
func TestOldHomeKeepsItsTab(t *testing.T) {
	app, _ := pastApp(t, i18n.EN)
	homeBeforeAutos(app)
	app.OpenOngoing()
	if app.Route != RoutePast || app.oh.keep.open == autosID {
		t.Errorf("route %v, keep %q", app.Route, app.oh.keep.open)
	}
}

// An Auto whose computer sleeps can be moved to an awake one from its row: by its routine, else its task.
func TestAutoMove(t *testing.T) {
	app, sent := pastApp(t, i18n.EN)
	late := &protocol.OngoingHealth{State: "late", Why: "asleep", LateMin: 75, Fix: "move", MoveTo: &protocol.OngoingMoveTo{Device: "local", Name: "Air"}}
	for _, k := range []protocol.KeepSheet{
		{ID: "k1", Life: "on", RoutineID: "r1", Health: late},
		{ID: "k2", Life: "on", TaskIDs: []string{"t1"}, Health: late},
	} {
		app.autoMove(&k)()
		f, ok := lastPast[protocol.OngoingAct](*sent)
		if want := k.RoutineID + strings.Join(k.TaskIDs, ""); !ok || f.Action != "move" || f.Device != "local" || f.ID != want {
			t.Errorf("%s: sent %+v", k.ID, f)
		}
	}
	if app.autoMove(&protocol.KeepSheet{Life: "paused", TaskIDs: []string{"t1"}, Health: late}) != nil {
		t.Error("a paused one is not moved")
	}
}

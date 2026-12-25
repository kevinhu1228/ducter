package views

// D1154's shots: All tasks in its arrangements, a task alone, a group in columns, the list ⌘\ opens,
// a row carried, what is said with Undo, an empty home.
// DUCTER_ONEPLACE_SHOTS=<dir> go test ./internal/views -run OnePlaceShots

import (
	"os"
	"path/filepath"
	"strconv"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/client"
	"github.com/wey-gu/ducter/apps/desktop/internal/hints"
	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

func TestOnePlaceShots(t *testing.T) {
	dir := os.Getenv("DUCTER_ONEPLACE_SHOTS")
	if dir == "" {
		t.Skip("DUCTER_ONEPLACE_SHOTS=<dir> to write the shots")
	}
	_ = os.MkdirAll(dir, 0o755)
	type look struct {
		w    int
		lang i18n.Lang
		dark bool
	}
	for _, l := range []look{{1000, i18n.EN, false}, {1000, i18n.ZH, true}, {1000, i18n.ZH, false}, {1400, i18n.EN, false}, {1400, i18n.ZH, true}, {1150, i18n.ZH, false}, {1150, i18n.EN, true}, {1400, i18n.ZH, false}, {1400, i18n.EN, true}} {
		paper := "light"
		if l.dark {
			paper = "dark"
		}
		at := strconv.Itoa(l.w) + "-" + string(l.lang) + "-" + paper + ".png"
		stage := func(app *App) *ui.Tester {
			tt := ui.NewTesterWith(app.View, l.w, 860, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
			tt.SetScale(2)
			tt.SetDark(l.dark)
			tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
			sbSettle(tt)
			return tt
		}
		save := func(name string, tt *ui.Tester) { goingShot(t, tt, filepath.Join(dir, name+"-"+at), nil) }
		cut := func(name string, tt *ui.Tester, r ui.Rect) {
			goingShot(t, tt, filepath.Join(dir, "crop-"+name+"-"+at), &r)
		}
		for _, page := range []string{"state", "project", "compact", "project-compact"} {
			app, _, _ := listApp(t, l.lang, false)
			app.Local.SetBoardByProject(page == "project" || page == "project-compact")
			app.setCompact(page == "compact" || page == "project-compact")
			app.Route = RouteOnHand
			tt := stage(app)
			save("all-"+page, tt)
			if page == "state" {
				cut("bar", tt, ui.Rect{X: float32(l.w) - 700, Y: 0, W: 700, H: 150})
				cut("sidebar", tt, ui.Rect{X: 0, Y: 0, W: app.sideW(float32(l.w)) + 40, H: 560})
			}
		}
		autos := autosHome(t, l.lang)
		autos.Route = RouteOnHand
		save("all-with-autos", stage(autos))
		asks, _ := asksApp(t, l.lang)
		save("asks", stage(asks))
		asks.replyOpen["d_iter"] = true
		save("asks-reply", stage(asks))
		autos.OpenOngoing()
		autos.oh.autosPaused = true
		save("auto", stage(autos))
		none := autosHome(t, l.lang)
		oh := *none.S.OnHand
		oh.Keeps = []protocol.KeepSheet{}
		none.Receive(protocol.ServerFrame{T: "on_hand", OnHand: &oh})
		none.OpenOngoing()
		save("auto-none", stage(none))

		app, _ := focusApp(t, l.lang)
		app.OpenTask("f1")
		save("one", stage(app))

		app, _ = focusApp(t, l.lang)
		app.OpenTask("p1")
		tt := stage(app)
		save("group-2", tt)
		app, _ = focusApp(t, l.lang)
		app.S.Task("t2").Card.ProjectName = "site"
		app.S.Task("t1").Card.ProjectName = "talk"
		app.OpenTask("t1")
		tt = stage(app)
		save("group-3", tt)
		cut("tabs", tt, ui.Rect{X: app.sideW(float32(l.w)) - 20, Y: 0, W: float32(l.w) - app.sideW(float32(l.w)) + 20, H: 190})
		cut("sidebar-group", tt, ui.Rect{X: 0, Y: 0, W: app.sideW(float32(l.w)) + 40, H: 620})
		cut("column-foot", tt, ui.Rect{X: app.sideW(float32(l.w)) - 20, Y: 640, W: float32(l.w) - app.sideW(float32(l.w)) + 20, H: 220})

		app, _ = focusApp(t, l.lang)
		app.OpenTask("f1")
		tt = stage(app)
		app.PickBeside()
		sbSettle(tt)
		save("pick", tt)

		app, _ = focusApp(t, l.lang)
		app.OpenTask("f1")
		tt = stage(app)
		carry(t, app, tt, "sub:task:p2", float32(l.w)-60, 420)
		save("drag-edge", tt)
		tt.Release(float32(l.w)-60, 420)
		deskSettled(app, tt)
		save("undo", tt)

		app, _ = focusApp(t, l.lang)
		app.OpenTask("t2")
		tt = stage(app)
		for _, s := range app.dsk.tabs {
			if s.id == "t2" {
				carry(t, app, tt, "task:f1", s.r.X+s.r.W-6, s.r.Y+s.r.H/2)
				break
			}
		}
		save("drag-tabs", tt)

		app, _ = iaApp(t, l.lang)
		app.Local, app.Status, app.LocaleFixed = hints.Open(t.TempDir()), client.Connected, true
		app.Route = RouteOnHand
		save("empty", stage(app))
	}
	// All tasks from top to bottom.
	for _, compact := range []bool{false, true} {
		app, _, _ := listApp(t, i18n.EN, false)
		app.setCompact(compact)
		app.Route = RouteOnHand
		tt := ui.NewTesterWith(app.View, 1400, 1900, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
		tt.SetScale(2)
		tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
		sbSettle(tt)
		goingShot(t, tt, filepath.Join(dir, map[bool]string{false: "all-full-1400-en-light.png", true: "all-full-compact-1400-en-light.png"}[compact]), nil)
	}
	// Three columns stand from about 1500.
	app, _ := focusApp(t, i18n.ZH)
	app.OpenTask("t1")
	tt := ui.NewTesterWith(app.View, 1600, 900, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
	tt.SetScale(2)
	tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
	sbSettle(tt)
	goingShot(t, tt, filepath.Join(dir, "group-3-1600-zh-light.png"), nil)
}

// autosHome is a week with its Autos: one asks, one didn't get its round done, one at work, one paused.
func autosHome(t *testing.T, lang i18n.Lang) *App {
	app, _, _ := listApp(t, lang, false)
	w := func(zh, en string) string {
		if lang == i18n.ZH {
			return zh
		}
		return en
	}
	now := app.Now()
	at := func(d time.Duration) string { return now.Add(d).UTC().Format(time.RFC3339) }
	oh := *app.S.OnHand
	clock := []protocol.KeepWake{{Kind: "at"}}
	oh.Keeps = []protocol.KeepSheet{
		{ID: "a1", Title: w("早上的新闻", "Morning news"), Life: "on", Duty: "standing", Wakes: clock, NextAt: at(18 * time.Hour), Brought: &protocol.KeepLine{Text: w("五条：开源数据库的新许可证，还有东京的两个活动。", "Five stories: a new license for an open source database, and two events in Tokyo."), At: at(-6 * time.Hour)}},
		{ID: "a2", Title: w("备份检查", "Backup check"), Life: "on", Duty: "standing", Wakes: clock, NextAt: at(4 * time.Hour), FailedAt: at(-3 * time.Hour), Brought: &protocol.KeepLine{Text: w("昨天的备份能完整恢复。", "Yesterday's backup restores in full."), At: at(-27 * time.Hour)}},
		{ID: "a3", Title: w("发版", "Releases"), Life: "on", Duty: "standing", Asks: 1, Asking: w("2.4.0 现在发吗？", "Ship 2.4.0 now?"), Wakes: []protocol.KeepWake{{Kind: "arrives"}}, Brought: &protocol.KeepLine{Text: w("2.3.9 发出去了，没有人报问题。", "2.3.9 went out; nobody has reported a problem."), At: at(-50 * time.Hour)}},
		{ID: "a4", Title: w("盯里斯本的机票", "Flights to Lisbon"), Life: "on", Duty: "standing", Running: true, Wakes: []protocol.KeepWake{{Kind: "every"}}, Purpose: w("四月直飞低于 600 欧就告诉我。", "Tell me when a direct flight in April drops under 600 euros.")},
		{ID: "a5", Title: w("浇花提醒", "Watering the plants"), Life: "paused", PausedBy: "user", Duty: "standing", Wakes: clock, Purpose: w("每三天提醒一次。", "A reminder every three days.")},
	}
	th := &protocol.OnHandTruth{NeedsYou: []protocol.TruthItem{{KeepID: "a3", WaitsFor: w("2.4.0 现在发吗？", "Ship 2.4.0 now?"), Needs: "asks"}}}
	for _, x := range oh.Tasks {
		if x.Attention == protocol.NeedsYou {
			th.NeedsYou = append(th.NeedsYou, protocol.TruthItem{TaskID: x.TaskID, Needs: "asks"})
		}
	}
	oh.Truth = th
	app.Receive(protocol.ServerFrame{T: "on_hand", OnHand: &oh})
	return app
}

package views

// D1154's shots: All tasks in its arrangements, a task alone, a group in columns, the list ⌘\ opens,
// a row carried, what is said with Undo, an empty home.
// DUCTER_ONEPLACE_SHOTS=<dir> go test ./internal/views -run OnePlaceShots

import (
	"os"
	"path/filepath"
	"strconv"
	"testing"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/client"
	"github.com/wey-gu/ducter/apps/desktop/internal/hints"
	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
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
	for _, l := range []look{{1000, i18n.EN, false}, {1000, i18n.ZH, true}, {1150, i18n.ZH, false}, {1150, i18n.EN, true}, {1400, i18n.ZH, false}, {1400, i18n.EN, true}} {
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
	// Three columns stand from about 1500.
	app, _ := focusApp(t, i18n.ZH)
	app.OpenTask("t1")
	tt := ui.NewTesterWith(app.View, 1600, 900, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
	tt.SetScale(2)
	tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
	sbSettle(tt)
	goingShot(t, tt, filepath.Join(dir, "group-3-1600-zh-light.png"), nil)
}

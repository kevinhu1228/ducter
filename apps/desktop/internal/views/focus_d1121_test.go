package views

import (
	"testing"

	"github.com/egoist/mygo/ui"
	"github.com/wey-gu/ducter/apps/desktop/internal/hints"
	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
)

func radio(t *testing.T, app *App, tt *ui.Tester, key, where string) ui.Rect {
	t.Helper()
	sbSettle(tt)
	n, ok := tt.AccessByRole(ui.RoleRadio, app.L.T(key))
	if !ok {
		t.Fatalf("%s: no %s", where, app.L.T(key))
	}
	return n.Bounds
}

// D1121: the ways of looking stand in the window's bar, in one place in every view, so 专注 is seen
// without looking for it and the way back is never gone: with few tasks, with the sidebar folded,
// inside an opened task, beside its workbench.
func TestLooksStandInTheBar(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		for _, w := range []int{1000, 1150, 1400} {
			for _, folded := range []bool{false, true} {
				app, tt, _ := goingApp(t, lang)
				tt.SetSize(w, 860)
				tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
				app.oh.sb.hidden = folded
				at := radio(t, app, tt, "onhand.overview", "overview")
				if at.Y+at.H > ChromeH {
					t.Fatalf("%s %d: the choice is not in the bar: %v", lang, w, at)
				}
				for _, look := range []string{lookList, lookFocus, lookOverview} {
					if err := tt.Click(app.L.T("onhand." + look)); err != nil {
						t.Fatal(err)
					}
					b := radio(t, app, tt, "onhand.overview", look)
					if d := b.X - at.X; d > 3 || d < -3 || b.Y != at.Y {
						t.Errorf("%s %d folded %v: in %s the choice moved from %v to %v", lang, w, folded, look, at, b)
					}
					if app.lookNow() != look {
						t.Errorf("%s %d: pressed %s, drawn %s", lang, w, look, app.lookNow())
					}
				}
				app.OpenTask("g1")
				for _, bench := range []bool{false, true} {
					if bench {
						app.benchShow(app.S.Task("g1"), "")
					}
					b := radio(t, app, tt, "onhand.focus", "an opened task")
					if b.Y+b.H > ChromeH || b.X+b.W > float32(w) {
						t.Errorf("%s %d bench %v: Focus is off the bar: %v", lang, w, bench, b)
					}
					// The task keeps room for its name after the choice.
					more, ok := tt.AccessByRole(ui.RoleButton, spoken(app.L, app.L.T("info.about"), "ducter/wrapped"))
					if !ok || more.Bounds.X-(b.X+b.W) < 110 {
						t.Errorf("%s %d bench %v: %v left for the task's name", lang, w, bench, more.Bounds.X-(b.X+b.W))
					}
				}
				if err := tt.Click(app.L.T("onhand.focus")); err != nil {
					t.Fatal(err)
				}
				sbSettle(tt)
				if !app.focusEmptyOn() {
					t.Errorf("%s %d: Focus from a task: route %v", lang, w, app.Route)
				}
			}
		}
	}
}

// Focus with pins, opened again in Focus: every other view is one press away, and each comes back.
func TestFocusHasItsWayBack(t *testing.T) {
	dir := t.TempDir()
	first, _ := focusApp(t, i18n.ZH)
	first.Local = hints.Open(dir)
	first.setLook(lookFocus)

	app, _ := focusApp(t, i18n.ZH) // Ducter opened again on this Mac
	app.Local = hints.Open(dir)
	for _, w := range []int{1000, 1150, 1400} {
		tt := focusTester(app, w)
		app.goTasks()
		focus := radio(t, app, tt, "onhand.focus", "reopened")
		if app.lookNow() != lookFocus {
			t.Fatalf("%d: reopened on %q", w, app.lookNow())
		}
		if err := tt.Click("概览"); err != nil {
			t.Fatal(err)
		}
		back := radio(t, app, tt, "onhand.focus", "overview")
		if app.Route != RouteOnHand || app.lookNow() != lookOverview {
			t.Fatalf("%d: 概览 from Focus: route %v, %q", w, app.Route, app.lookNow())
		}
		if d := back.X - focus.X; d > 3 || d < -3 {
			t.Errorf("%d: 专注 moved from %v to %v", w, focus, back)
		}
		if err := tt.Click("专注"); err != nil {
			t.Fatal(err)
		}
		sbSettle(tt)
		if app.deskNow() == nil {
			t.Fatalf("%d: 专注 did not come back to the desk", w)
		}
	}
}

// 列表 answers its press under a project of a few tasks too.
func TestListUnderASmallProject(t *testing.T) {
	app, tt, _ := goingApp(t, i18n.EN)
	app.Local.SetLens("hawdb")
	sbSettle(tt)
	if err := tt.Click("List"); err != nil {
		t.Fatal(err)
	}
	sbSettle(tt)
	if app.lookNow() != lookList || !app.listOn() || app.oh.lens != "hawdb" {
		t.Fatalf("List under a project: %q lens %q", app.lookNow(), app.oh.lens)
	}
}

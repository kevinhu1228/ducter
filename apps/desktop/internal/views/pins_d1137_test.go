package views

// D1137: the left always says what is open on the right: one row raised, the opened task always with a
// row, and a press in 专注 never leaves it. The web's sidebar-model-d966.test.ts reads the same rules.

import (
	"image/png"
	"os"
	"path/filepath"
	"slices"
	"testing"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

func sbKeys(parts []sbPart, part string) (out []string) {
	for _, p := range parts {
		if part == "" || p.key == part {
			for _, r := range p.rows {
				out = append(out, r.rowKey())
			}
		}
	}
	return out
}

func TestOpenedTaskHasTheRaisedRow(t *testing.T) {
	app, _ := focusApp(t, i18n.EN)
	app.setLook(lookOverview)
	now := func() ([]sbPart, string) { p := app.sidebarParts(app.S.Board()); return p, app.sbRaisedIn(p) }

	// What was pressed last is not what is open.
	app.oh.focus = "group:post"
	if _, r := now(); r != "" {
		t.Errorf("nothing is open, %q is raised", r)
	}
	app.OpenTask("f1")
	if _, r := now(); r != "task:f1" {
		t.Errorf("f1 is open, %q is raised", r)
	}
	// In a pinned group: the group's one row stands for it.
	app.OpenTask("t3")
	if p, r := now(); r != "group:talk" || slices.Contains(sbKeys(p, ""), "task:t3") {
		t.Errorf("t3 is open, %q is raised", r)
	}
	// Its PR stands under another row: open, it still has a row of its own.
	x := app.S.Task("f1")
	app.S.OnHand.Sidebar.Pins = app.S.OnHand.Sidebar.Pins[:2]
	x.Card.HeldUnder = &protocol.HeldUnder{Ref: "acme/app#1", TaskID: "t2"}
	app.OpenTask("f1")
	if p, r := now(); r != "task:f1" || !slices.Contains(sbKeys(p, "recent"), "task:f1") {
		t.Errorf("a task off the board is open, %q is raised", r)
	}
	app.OpenTask("t1")
	if p, _ := now(); slices.Contains(sbKeys(p, ""), "task:f1") {
		t.Error("it keeps the row after it is left")
	}
}

func TestFocusStaysInFocus(t *testing.T) {
	app, _ := focusApp(t, i18n.EN)
	oh := app.S.OnHand
	oh.Groups = append(oh.Groups, protocol.TaskGroup{ID: "none", Name: "Launch", By: "you", Persona: "default"})
	oh.Sidebar.Pins = append(oh.Sidebar.Pins, protocol.SidebarRef{Kind: "group", ID: "none"}, protocol.SidebarRef{Kind: "task", ID: "t1"})
	app.setLook(lookFocus)
	tt := ui.NewTesterWith(app.View, 1400, 900, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
	sbSettle(tt)
	parts := app.focusParts(app.sidebarParts(app.S.Board()), app.deskNow())
	if slices.Contains(sbKeys(parts, ""), "group:none") {
		t.Error("a group with nothing in it stands in Focus, and would open the board")
	}
	for _, r := range parts[0].rows {
		app.sbOpen(nil, r)
		if app.deskNow() == nil {
			t.Fatalf("%s left Focus", r.rowKey())
		}
		p := app.focusParts(app.sidebarParts(app.S.Board()), app.deskNow())
		n := 0
		for _, k := range sbKeys(p, "") {
			if k == app.sbRaisedIn(p) {
				n++
			}
		}
		if n != 1 {
			t.Errorf("%s open: %d rows raised", r.rowKey(), n)
		}
	}
}

// DUCTER_ROW_SHOTS=<dir> go test ./internal/views -run OpenRowShots
func TestOpenRowShots(t *testing.T) {
	dir := os.Getenv("DUCTER_ROW_SHOTS")
	if dir == "" {
		t.Skip("DUCTER_ROW_SHOTS")
	}
	for _, lang := range []i18n.Lang{i18n.EN, i18n.ZH} {
		for _, dark := range []bool{false, true} {
			for _, w := range []int{1000, 1400} {
				for _, s := range []string{"own", "group", "off", "folded", "focus"} {
					app, _ := focusApp(t, lang)
					app.S.Welcomed = true
					app.setLook(lookOverview)
					app.oh.focus = "group:post" // pressed before
					switch s {
					case "own":
						app.OpenTask("f1")
					case "group":
						app.OpenTask("t1")
					case "off", "folded":
						app.S.OnHand.Sidebar.Pins = app.S.OnHand.Sidebar.Pins[:2]
						app.S.Task("f1").Card.HeldUnder = &protocol.HeldUnder{Ref: "acme/app#1", TaskID: "t2"}
						app.OpenTask("f1")
						if s == "folded" {
							app.S.OnHand.Sidebar.Folded = []string{"recent"}
						}
					case "focus":
						app.setLook(lookFocus)
					}
					tt := focusTester(app, w)
					tt.SetScale(2)
					tt.SetDark(dark)
					sbSettle(tt)
					name := s + "-" + string(lang) + map[bool]string{false: "-light-", true: "-dark-"}[dark] + map[int]string{1000: "1000", 1400: "1400"}[w] + ".png"
					f, err := os.Create(filepath.Join(dir, name))
					if err != nil {
						t.Fatal(err)
					}
					if err := png.Encode(f, tt.Image()); err != nil {
						t.Fatal(err)
					}
					f.Close()
				}
			}
		}
	}
}

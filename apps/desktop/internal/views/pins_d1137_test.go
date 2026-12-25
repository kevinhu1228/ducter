package views

// D1137: the left always says what is open on the right: one row raised, the opened task always with a
// row. The web's sidebar-model-d966.test.ts reads the same rules.

import (
	"image/png"
	"os"
	"path/filepath"
	"slices"
	"testing"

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
	app.Route = RouteOnHand
	now := func() ([]sbPart, string) { p := app.sidebarParts(app.S.Board()); return p, app.sbRaisedIn(p) }

	// What was pressed last is not what is open.
	app.oh.focus = "group:post"
	if _, r := now(); r != sbAll { // D1154: All tasks is, and its row says so
		t.Errorf("All tasks is open, %q is raised", r)
	}
	app.OpenTask("f1")
	if _, r := now(); r != "task:f1" {
		t.Errorf("f1 is open, %q is raised", r)
	}
	// In a pinned group: its own row under the group's; folded, the group's (D1154).
	app.OpenTask("t3")
	if p, r := now(); r != "sub:task:t3" || slices.Contains(sbKeys(p, ""), "task:t3") {
		t.Errorf("t3 is open, %q is raised", r)
	}
	app.S.OnHand.Sidebar.Folded = []string{"group:talk"}
	if _, r := now(); r != "group:talk" {
		t.Errorf("t3 is open in a folded group, %q is raised", r)
	}
	app.S.OnHand.Sidebar.Folded = nil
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

// DUCTER_ROW_SHOTS=<dir> go test ./internal/views -run OpenRowShots
func TestOpenRowShots(t *testing.T) {
	dir := os.Getenv("DUCTER_ROW_SHOTS")
	if dir == "" {
		t.Skip("DUCTER_ROW_SHOTS")
	}
	for _, lang := range []i18n.Lang{i18n.EN, i18n.ZH} {
		for _, dark := range []bool{false, true} {
			for _, w := range []int{1000, 1400} {
				for _, s := range []string{"own", "group", "off", "folded", "all"} {
					app, _ := focusApp(t, lang)
					app.S.Welcomed = true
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
					case "all":
						app.Route = RouteOnHand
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

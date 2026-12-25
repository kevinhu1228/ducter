package views

import (
	"fmt"
	"os"
	"path/filepath"
	"testing"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// D1152's shots, before and after over one fixture:
// DUCTER_ONEROW_SHOTS=<dir> DUCTER_ONEROW_TAG=after go test ./internal/views -run TestOneRowShots
func TestOneRowShots(t *testing.T) {
	dir, tag := os.Getenv("DUCTER_ONEROW_SHOTS"), os.Getenv("DUCTER_ONEROW_TAG")
	if dir == "" || tag == "" {
		t.Skip("DUCTER_ONEROW_SHOTS=<dir> DUCTER_ONEROW_TAG=<before|after> to write the shots")
	}
	_ = os.MkdirAll(dir, 0o755)
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		for _, w := range []int{1000, 1400} {
			for sc, scene := range []string{"calm", "asks"} {
				for _, look := range []string{"overview", "list", "layout"} {
					if look == "layout" && scene == "asks" {
						continue
					}
					app := oneRowApp(t, lang, sc)
					h := 1000
					if look == "overview" {
						h = 1500
					}
					tt := oneRowTester(app, w, h)
					app.setCompact(look == "list")
					if look == "layout" {
						app.OpenTask(app.lastFront())
					}
					app.oh.wayOn = true
					sbSettle(tt)
					tt.SetScale(2)
					for _, dark := range []bool{false, true} {
						tt.SetDark(dark)
						sbSettle(tt)
						theme := map[bool]string{true: "dark", false: "light"}[dark]
						goingShot(t, tt, filepath.Join(dir, fmt.Sprintf("%s-%s-%s-%d-%s-%s.png", tag, look, scene, w, lang, theme)), nil)
						if look == "overview" && !dark {
							crop := func(name string, r ui.Rect) {
								goingShot(t, tt, filepath.Join(dir, fmt.Sprintf("%s-crop-%s-%s-%d-%s.png", tag, name, scene, w, lang)), &r)
							}
							crop("bar", ui.Rect{X: float32(w) - 560, Y: 0, W: 560, H: 60})
							crop("sidebar", ui.Rect{X: 0, Y: 48, W: 240, H: 560})
							crop("board", ui.Rect{X: 220, Y: 48, W: float32(w) - 220, H: 560})
						}
					}
				}
			}
		}
	}
}

// The states a still board doesn't show: a finished and a stopped row under the pointer, a helper's
// sheet, an Auto's rounds opened.
func TestOneRowStates(t *testing.T) {
	dir, tag := os.Getenv("DUCTER_ONEROW_SHOTS"), os.Getenv("DUCTER_ONEROW_TAG")
	if dir == "" || tag == "" {
		t.Skip("DUCTER_ONEROW_SHOTS=<dir> DUCTER_ONEROW_TAG=<before|after> to write the shots")
	}
	for _, dark := range []bool{false, true} {
		theme := map[bool]string{true: "dark", false: "light"}[dark]
		shot := func(tt *ui.Tester, name string, r ui.Rect) {
			goingShot(t, tt, filepath.Join(dir, fmt.Sprintf("%s-state-%s-%s.png", tag, name, theme)), &r)
		}
		app := oneRowApp(t, i18n.EN, oneRowAsks)
		app.oh.wayOn = true
		tt := oneRowTester(app, 1000, 1500)
		tt.SetScale(2)
		tt.SetDark(dark)
		for _, h := range []struct{ name, id string }{{"hover-going", "index"}, {"hover-working", "goal"}, {"hover-failed", "fail"}} {
			var row ui.Rect
			for _, n := range tt.AccessAll() {
				if n.Name == app.S.Task(h.id).Title() && n.Role == ui.RoleLink && n.Bounds.X > 260 {
					row = n.Bounds
				}
			}
			tt.Move(row.X+row.W/2, row.Y+row.H/2)
			sbSettle(tt)
			shot(tt, h.name, ui.Rect{X: row.X - 12, Y: row.Y - 40, W: row.W + 24, H: row.H + 80})
		}
		app = oneRowApp(t, i18n.EN, oneRowCalm)
		app.setCompact(true)
		app.oh.tbl.rounds = map[string]bool{"k_pr": true}
		tt = oneRowTester(app, 1400, 1300)
		tt.SetScale(2)
		tt.SetDark(dark)
		sbSettle(tt)
		shot(tt, "rounds-open", ui.Rect{X: 290, Y: 500, W: 1110, H: 700})
		app, _ = d508Board(t, i18n.ZH)
		app.S.OnHand.Helpers = []protocol.HelperWork{{
			HelperView: protocol.HelperView{ID: "h1", Name: "PR babysitter", State: "on", Mem: "ready", Open: 2},
			Items: []protocol.HelperItem{
				{TaskID: "t_11019", Title: "x", At: "ready", PR: "acme/api#11064", Said: &protocol.PRSaid{Phase: "ready", By: []string{"mei"}}},
				{TaskID: "t_11031", Title: "y", At: "work", PR: "acme/api#11068", Said: &protocol.PRSaid{Phase: "review", By: []string{"lin"}}},
			},
		}}
		app.Route = RouteOnHand
		tt = oneRowTester(app, 1000, 1100)
		tt.SetScale(2)
		tt.SetDark(dark)
		sbSettle(tt)
		shot(tt, "helper", ui.Rect{X: 260, Y: 60, W: 740, H: 900})
	}
}

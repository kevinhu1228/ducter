package views

import (
	"fmt"
	"os"
	"testing"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
)

// D1056 (2026-12-16, the author's shot): at a narrow board the toolbar squeezed 概览 / 列表 and
// its two options wrapped inside the track, List under Overview. The switch keeps one line at
// every width; Find gives way first.
func TestBoardModeOneLine(t *testing.T) {
	for _, z := range []float32{1, 1.25, 1.5} {
		for _, lang := range []i18n.Lang{i18n.EN, i18n.ZH} {
			for _, w := range []int{760, 860, 1000, 1150, 1400} {
				app, tt, _ := listApp(t, lang, false)
				app.Local.SetZoom(z)
				tt.SetSize(w, 1000)
				app.winW = float32(w)
				tt.Frame()
				tt.Frame()
				n, ok := tt.AccessByRole(ui.RoleRadioGroup, app.L.T("onhand.view.label"))
				if !ok {
					t.Fatalf("%v %d: no Overview/List switch", lang, w)
				}
				one := (app.T.ControlSM+2*app.T.S1)*z + 1
				if n.Bounds.H > one {
					t.Errorf("zoom %v %v %d: the switch is %v tall (one line is %v): its options wrapped", z, lang, w, n.Bounds.H, one)
				}
				if r := n.Bounds.X + n.Bounds.W; r > float32(w) {
					t.Errorf("zoom %v %v %d: the switch runs to %v", z, lang, w, r)
				}
			}
		}
	}
}

// The shots: DUCTER_SHOTS_DIR=<dir> go test ./internal/views -run BoardModeShots
func TestBoardModeShots(t *testing.T) {
	if os.Getenv("DUCTER_SHOTS_DIR") == "" {
		t.Skip("DUCTER_SHOTS_DIR=<dir> to write the shots")
	}
	for _, s := range []struct {
		z    float32
		w    int
		lang i18n.Lang
		dark bool
	}{{1.5, 760, i18n.EN, false}, {1.5, 860, i18n.ZH, false}, {1.25, 760, i18n.EN, true}, {1, 1000, i18n.ZH, false}, {1, 1150, i18n.EN, true}} {
		app, _, _ := listApp(t, s.lang, false)
		app.Local.SetZoom(s.z)
		tt := ui.NewTesterWith(app.View, s.w, 700, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
		tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
		tt.SetScale(2)
		tt.SetDark(s.dark)
		app.winW = float32(s.w)
		tt.Frame()
		tt.Frame()
		paper := ""
		if s.dark {
			paper = "-dark"
		}
		writeShot(t, tt, fmt.Sprintf("mac-boardmode-z%v-%d-%s%s", s.z, s.w, s.lang, paper))
	}
}

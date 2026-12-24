package views

import (
	"fmt"
	"os"
	"path/filepath"
	"testing"

	"github.com/egoist/mygo/ui"
	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
)

// TestFocusWayBackShots (D1121): the ways of looking in every place they stand.
//
//	DUCTER_FOCUS_SHOTS=<dir> go test ./internal/views -run TestFocusWayBackShots
func TestFocusWayBackShots(t *testing.T) {
	dir := os.Getenv("DUCTER_FOCUS_SHOTS")
	if dir == "" {
		t.Skip("set DUCTER_FOCUS_SHOTS")
	}
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		for _, w := range []int{1000, 1150, 1400} {
			for _, dark := range []bool{false, true} {
				shot := func(tt *ui.Tester, name string) {
					tt.SetDark(dark)
					sbSettle(tt)
					th := "light"
					if dark {
						th = "dark"
					}
					looksShot(t, tt, filepath.Join(dir, fmt.Sprintf("mac-%s-%d-%s-%s.png", name, w, lang, th)))
				}
				app, tt, _ := goingApp(t, lang)
				app.winW = float32(w)
				tt.SetSize(w, 860)
				tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
				shot(tt, "overview")
				app.setLook(lookList)
				shot(tt, "list")
				app.setLook(lookFocus)
				shot(tt, "focus-empty")
				app.setLook(lookOverview)
				app.OpenTask("g1")
				shot(tt, "task")
				app.benchShow(app.S.Task("g1"), "")
				shot(tt, "task-bench")

				fapp, _ := focusApp(t, lang)
				ft := ui.NewTesterWith(fapp.View, w, 860, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
				ft.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
				fapp.winW = float32(w)
				sbSettle(ft)
				fapp.setLook(lookFocus)
				shot(ft, "focus")
				fapp.oh.sb.hidden = true
				shot(ft, "focus-folded")
			}
		}
	}
}

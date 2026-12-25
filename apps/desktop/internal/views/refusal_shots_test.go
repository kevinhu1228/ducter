package views

// D1159: a no with its ways on, on the Mac, against apps/web/demo-refusals.ts (a new demo per
// language: the taps change it):
//
//	DUCTER_PORT=7559 DEMO_LANG=zh bun apps/web/demo-refusals.ts
//	DUCTER_SHELL_URL=ws://127.0.0.1:7559/ws DUCTER_SHELL_LANG=zh DUCTER_SHOTS_DIR=<.shots/refusals/mac> \
//	  go test ./internal/views -run RefusalShots -count=1
import (
	"fmt"
	"os"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
)

func TestRefusalShots(t *testing.T) {
	url := os.Getenv("DUCTER_SHELL_URL")
	if url == "" {
		t.Skip("DUCTER_SHELL_URL not set")
	}
	lang := i18n.ZH
	if os.Getenv("DUCTER_SHELL_LANG") == "en" {
		lang = i18n.EN
	}
	h := dial(t, url, lang)
	h.until("welcome", func() bool { return h.app.S.Welcomed && h.app.S.OnHand != nil && len(h.app.S.OnHand.Tasks) >= 5 })
	h.app.LocaleFixed, h.app.L = true, i18n.New(lang)
	h.tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
	h.tt.SetPreferences(ui.Preferences{ReduceMotion: true})
	settle := func() {
		for i := 0; i < 8; i++ {
			start := time.Now()
			h.until("frames", func() bool { return time.Since(start) > 60*time.Millisecond })
			h.tt.Advance(120 * time.Millisecond)
		}
	}
	snap := func(name string) {
		settle()
		for _, w := range []int{1000, 1400} {
			for _, dark := range []bool{false, true} {
				h.tt.SetSize(w, 860)
				h.tt.SetDark(dark)
				h.tt.Frame()
				h.tt.Frame()
				writeShot(t, h.tt, fmt.Sprintf("%s-%d-%s%s", name, w, lang, map[bool]string{true: "-dark"}[dark]))
			}
		}
		h.tt.SetDark(false)
	}
	for _, s := range []struct{ name, task, tap string }{
		{"keys", "t_notes", h.app.L.T("result.pr")},
		{"conflict", "t_notes", h.app.L.T("result.merge", "main")},
		{"later", "t_checks", ""},
		{"waiting", "t_waits", ""},
		{"stopped", "t_stopped", ""},
		{"elsewhere", "t_elsewhere", ""},
		{"signedout", "t_ready", h.app.L.T("onhand.prs.merge")},
	} {
		h.app.OpenTask(s.task)
		settle()
		if s.tap != "" {
			if err := h.tt.Click(s.tap); err != nil {
				t.Errorf("%s: %v", s.name, err)
			}
			settle()
		}
		snap(s.name)
	}
	h.app.S.Task("t_ready").Acted = nil
	h.app.Route = RouteOnHand
	settle()
	if err := h.tt.Click(h.app.L.T("onhand.prs.merge")); err != nil {
		t.Error(err)
	}
	snap("list")
}

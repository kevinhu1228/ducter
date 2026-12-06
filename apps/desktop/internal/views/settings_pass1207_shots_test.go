package views

import (
	"fmt"
	"image/png"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
)

// TestSettingsPass1207Shots walks every Settings pane on the Mac for the settings pass of
// 2026-12-07 (D-PENDING-SET8) against a demo core (DUCTER_SHELL_URL, apps/web/demo-settings-real.ts
// with DEMO_PARTNERS=1 DEMO_USAGE=1 DEMO_AUTOUPDATE=0). Headless (the test window, never the screen).
//
//	DUCTER_SHELL_URL=ws://127.0.0.1:7951/ws DUCTER_SHOTS_DIR=.shots/settings-pass-1207/after/mac \
//	  DUCTER_SHOTS_SCALE=2 go test ./internal/views -run TestSettingsPass1207Shots
func TestSettingsPass1207Shots(t *testing.T) {
	url := os.Getenv("DUCTER_SHELL_URL")
	if url == "" {
		t.Skip("DUCTER_SHELL_URL not set")
	}
	lang := i18n.ZH
	if os.Getenv("DUCTER_SHELL_LANG") == "en" {
		lang = i18n.EN
	}
	dir := shotsDir(t)
	h := dial(t, url, lang)
	h.until("welcome", func() bool { return h.app.S.Welcomed && h.app.S.OnHand != nil })
	h.app.LocaleFixed, h.app.L = true, i18n.New(lang)
	h.tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
	if os.Getenv("DUCTER_SHOTS_SCALE") == "2" {
		h.tt.SetScale(2)
	}
	paper := "light"
	if os.Getenv("DUCTER_SHOTS_DARK") != "" {
		h.tt.SetDark(true)
		paper = "dark"
	}
	settle := func() {
		for i := 0; i < 8; i++ {
			start := time.Now()
			h.until("frames", func() bool { return time.Since(start) > 60*time.Millisecond })
			h.tt.Advance(200 * time.Millisecond)
		}
	}
	shoot := func(state string, w, height int) {
		h.tt.SetSize(w, height)
		settle()
		name := fmt.Sprintf("mac-%s-%d-%s-%s", state, w, lang, paper)
		f, err := os.Create(filepath.Join(dir, name+".png"))
		if err != nil {
			t.Fatal(err)
		}
		_ = png.Encode(f, h.tt.Image())
		f.Close()
		_ = os.WriteFile(filepath.Join(dir, name+".txt"), []byte(strings.Join(h.tt.Texts(), "\n")), 0o644)
	}
	only := os.Getenv("SHOT_ONLY")
	for _, tab := range settingsTabs {
		if only != "" && !strings.Contains(","+only+",", ","+tab+",") {
			continue
		}
		h.app.openTab(tab)
		settle()
		for _, w := range []int{1000, 1400} {
			shoot(tab, w, 1700)
		}
	}
}

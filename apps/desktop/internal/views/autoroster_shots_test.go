package views

import (
	"fmt"
	"image/png"
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
)

// D1153: the Auto page against the demo homes (apps/web/demo-auto.ts), at 1000 and 1400, light and
// dark; the empty page; and a task that follows one thing, opened. A live demo core only:
//
//	DUCTER_SHELL_URL=ws://127.0.0.1:7971/ws DUCTER_NONE_URL=ws://127.0.0.1:7973/ws DUCTER_SHELL_LANG=zh \
//	  DUCTER_SHOTS_TAG=after DUCTER_SHOTS_DIR=<.shots/auto-roster> go test ./internal/views -run AutoPageShots -count=1
func TestAutoPageShots(t *testing.T) {
	url := os.Getenv("DUCTER_SHELL_URL")
	if url == "" {
		t.Skip("DUCTER_SHELL_URL not set")
	}
	lang := i18n.ZH
	if os.Getenv("DUCTER_SHELL_LANG") == "en" {
		lang = i18n.EN
	}
	dir, tag := shotsDir(t), os.Getenv("DUCTER_SHOTS_TAG")
	shoot := func(url string, dark bool, do func(h *liveHarness, save func(name string, w int))) {
		h := dial(t, url, lang)
		h.until("welcome", func() bool { return h.app.S.Welcomed && h.app.S.OnHand != nil })
		h.app.LocaleFixed, h.app.L = true, i18n.New(lang)
		h.tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
		h.tt.SetPreferences(ui.Preferences{ReduceMotion: true})
		h.tt.SetScale(2)
		h.tt.SetDark(dark)
		paper := "light"
		if dark {
			paper = "dark"
		}
		do(h, func(name string, w int) {
			h.tt.SetSize(w, 900)
			h.tt.Move(2, 2)
			for i := 0; i < 10; i++ {
				start := time.Now()
				h.until("frames", func() bool { return time.Since(start) > 60*time.Millisecond })
				h.tt.Advance(200 * time.Millisecond)
			}
			f, err := os.Create(filepath.Join(dir, fmt.Sprintf("mac-%s-%s-%d-%s-%s.png", tag, name, w, lang, paper)))
			if err != nil {
				t.Fatal(err)
			}
			_ = png.Encode(f, h.tt.Image())
			f.Close()
		})
	}
	for _, dark := range []bool{false, true} {
		shoot(url, dark, func(h *liveHarness, save func(string, int)) {
			h.app.OpenOngoing()
			save("page", 1000)
			save("page", 1400)
			if !dark {
				h.app.OpenTask("t_f0")
				save("follow", 1400)
			}
		})
	}
	if none := os.Getenv("DUCTER_NONE_URL"); none != "" {
		shoot(none, false, func(h *liveHarness, save func(string, int)) {
			h.app.OpenOngoing()
			save("none", 1400)
		})
	}
}

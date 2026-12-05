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

// D850 addendum: Done for you's standing acts on the Mac against the shots demo core
// (.shots/d850b/demo.ts): 撤回同意 offered, 已撤回 with its time, paid (the bank's), and
// the amount in its one place, at 1000 and 1400, light and dark:
//
//	DUCTER_SHELL_URL=ws://127.0.0.1:7971/ws DUCTER_SHELL_LANG=zh DUCTER_SHOTS_DIR=<.shots/d850b/mac> \
//	  go test ./internal/views -run D850bShots
func TestD850bShots(t *testing.T) {
	url := os.Getenv("DUCTER_SHELL_URL")
	if url == "" {
		t.Skip("DUCTER_SHELL_URL not set")
	}
	lang := i18n.ZH
	if os.Getenv("DUCTER_SHELL_LANG") == "en" {
		lang = i18n.EN
	}
	dir := shotsDir(t)
	for _, dark := range []bool{false, true} {
		for _, w := range []int{1000, 1400} {
			h := newLive(t, url, lang)
			h.app.LocaleFixed, h.app.L = true, i18n.New(lang)
			h.tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
			paper := "light"
			if dark {
				h.tt.SetDark(true)
				paper = "dark"
			}
			h.tt.SetSize(w, 900)
			h.until("connected", func() bool { return len(h.app.S.Decisions) > 0 })
			h.app.OpenDid()
			h.app.did.focusField = false
			h.until("did", func() bool { return h.app.S.Did.Result != nil && len(h.app.S.Did.Result.Items) > 0 })
			for i := 0; i < 10; i++ {
				h.until("frames", func() bool { return true })
				h.tt.Advance(200 * time.Millisecond)
			}
			f, err := os.Create(filepath.Join(dir, fmt.Sprintf("mac-%d-%s-%s-did.png", w, lang, paper)))
			if err != nil {
				t.Fatal(err)
			}
			if err := png.Encode(f, h.tt.Image()); err != nil {
				t.Fatal(err)
			}
			f.Close()
		}
	}
}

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

// D846 phase 2 (D-PENDING-NC2): the standing desk on the Mac, against the shots demo core
// (.shots/neo-corp-p2/demo.ts): the conversation with a held ask and the 以后这类都照这样办 /
// Do this from now on card, and Settings › Partner's 准则以内的同事请求，直接替你办 row, at 1000 and 1400:
//
//	DUCTER_SHELL_URL=ws://127.0.0.1:7981/ws DUCTER_SHELL_LANG=zh DUCTER_SHOTS_DIR=<.shots/neo-corp-p2/mac> \
//	  go test ./internal/views -run NeoCorpP2Shots
func TestNeoCorpP2Shots(t *testing.T) {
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
			settle := func() {
				for i := 0; i < 8; i++ {
					h.until("frames", func() bool { return true })
					h.tt.Advance(200 * time.Millisecond)
				}
			}
			save := func(name string) {
				f, err := os.Create(filepath.Join(dir, fmt.Sprintf("mac-%d-%s-%s-%s.png", w, lang, paper, name)))
				if err != nil {
					t.Fatal(err)
				}
				defer f.Close()
				if err := png.Encode(f, h.tt.Image()); err != nil {
					t.Fatal(err)
				}
			}
			h.tt.SetSize(w, 900)
			// The offer card follows the Go's draft by a moment.
			h.until("offer", func() bool {
				for _, d := range h.app.S.Decisions {
					if d.Standing != nil && d.Standing.Kind == "offer" {
						return true
					}
				}
				return false
			})
			settle()
			save("conv")
			// Done for you: the acts, each titled by what was done.
			h.app.OpenDid()
			h.app.did.focusField = false
			settle()
			save("did")
			h.app.openTab(TabPartner)
			h.until("settings", func() bool { return h.app.S.Settings != nil })
			h.tt.SetSize(w, 2400)
			settle()
			save("partner")
		}
	}
}

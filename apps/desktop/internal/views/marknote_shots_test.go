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

// D1198's pictures: the person's words and the partner's note on an opened task, against a home that
// holds one (DUCTER_SHELL_URL, DUCTER_SHELL_LANG, DUCTER_SHOTS_DIR). A live run only.
func TestMarkedNoteShots(t *testing.T) {
	url := os.Getenv("DUCTER_SHELL_URL")
	if url == "" {
		t.Skip("DUCTER_SHELL_URL not set")
	}
	lang := i18n.ZH
	if os.Getenv("DUCTER_SHELL_LANG") == "en" {
		lang = i18n.EN
	}
	const id = "calm-otter-lamp"
	dir := shotsDir(t)
	h := dial(t, url, lang)
	h.until("welcome", func() bool { return h.app.S.Welcomed && h.app.S.OnHand != nil })
	h.app.LocaleFixed, h.app.L = true, i18n.New(lang)
	h.tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
	h.tt.SetScale(2)
	h.app.OpenTask(id)
	h.until("history", func() bool { return h.app.S.Task(id).HistoryLoaded })
	settle := func() {
		for i := 0; i < 6; i++ {
			start := time.Now()
			h.until("frames", func() bool { return time.Since(start) > 60*time.Millisecond })
			h.tt.Advance(200 * time.Millisecond)
		}
	}
	opened := false
	for _, dark := range []bool{false, true} {
		h.tt.SetDark(dark)
		for _, w := range []int{1000, 1400} {
			h.tt.SetSize(w, 900)
			settle()
			if !opened {
				h.click(h.app.L.T("relay.yours", h.app.taskName(h.app.S.Task(id))))
				opened = true
				settle()
			}
			f, err := os.Create(filepath.Join(dir, fmt.Sprintf("mac-after-%d-%s-dark%v.png", w, lang, dark)))
			if err != nil {
				t.Fatal(err)
			}
			_ = png.Encode(f, h.tt.Image())
			f.Close()
		}
	}
}

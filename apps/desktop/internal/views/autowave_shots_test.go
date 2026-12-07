package views

import (
	"fmt"
	"image"
	"image/draw"
	"image/png"
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
)

// D892: the receipt card of an Auto with an inbox and its own times (还会定时 / Also on time, 那时做 /
// Then it) under the partner's words, at 1400 and 1000, with a 2x crop of the card. A live run only:
//
//	DUCTER_PORT=7398 DEMO_LANG=zh bun .shots/auto-wave/demo.ts   (the two-wakes demo)
//	DUCTER_SHELL_URL=ws://127.0.0.1:7398/ws DUCTER_SHELL_LANG=zh DUCTER_SHOTS_DIR=<.shots/auto-wave/mac> \
//	  [DUCTER_SHOTS_DARK=1] go test ./internal/views -run AutoWaveShots -count=1
func TestAutoWaveShots(t *testing.T) {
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
	h.until("welcome", func() bool { return h.app.S.Welcomed && h.app.S.OnHand != nil && len(h.app.S.OnHand.Keeps) > 0 })
	h.app.LocaleFixed, h.app.L = true, i18n.New(lang)
	h.tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
	h.tt.SetPreferences(ui.Preferences{ReduceMotion: true})
	paper := "light"
	if os.Getenv("DUCTER_SHOTS_DARK") != "" {
		h.tt.SetDark(true)
		paper = "dark"
	}
	settle := func() {
		for i := 0; i < 10; i++ {
			start := time.Now()
			h.until("frames", func() bool { return time.Since(start) > 60*time.Millisecond })
			h.tt.Advance(200 * time.Millisecond)
		}
	}
	save := func(file string, img image.Image) {
		f, err := os.Create(filepath.Join(dir, file))
		if err != nil {
			t.Fatal(err)
		}
		_ = png.Encode(f, img)
		f.Close()
	}
	label := h.app.L.T("keep.card.also")
	for _, w := range []int{1400, 1000} {
		h.tt.SetSize(w, 1000)
		h.tt.Move(2, 2)
		h.app.Route = RouteConversation
		settle()
		save(fmt.Sprintf("mac-conv-%d-%s-%s.png", w, lang, paper), h.tt.Image())
		r, ok := h.tt.Find(label)
		if !ok {
			t.Errorf("%d: no %q on the receipt card", w, label)
			continue
		}
		src := h.tt.Image()
		box := image.Rect(int(r.X)-40, int(r.Y)-260, int(r.X)+560, int(r.Y)+180).Intersect(src.Bounds())
		out := image.NewRGBA(image.Rect(0, 0, box.Dx()*2, box.Dy()*2))
		for y := 0; y < box.Dy(); y++ {
			for x := 0; x < box.Dx(); x++ {
				draw.Draw(out, image.Rect(x*2, y*2, x*2+2, y*2+2), &image.Uniform{src.At(box.Min.X+x, box.Min.Y+y)}, image.Point{}, draw.Src)
			}
		}
		save(fmt.Sprintf("mac-card-%d-%s-%s@2x.png", w, lang, paper), out)
	}
}

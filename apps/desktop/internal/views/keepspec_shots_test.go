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

// D831 (design/auto-as-code.md §5.5, brief d): a bound Auto's page, its one
// file fact (规则写在 / Rules live in) and the standing line under it, at 1000
// and 1400, in each drift state. A live run only, against
// apps/web/demo-keep-spec.ts:
//
//	DUCTER_PORT=7266 DUCTER_DATA_DIR=<scratch> DEMO_SPEC_STATE=changed bun apps/web/demo-keep-spec.ts
//	DUCTER_SHELL_URL=ws://127.0.0.1:7266/ws DUCTER_SHELL_LANG=zh DEMO_SPEC_STATE=changed \
//	  DUCTER_SHOTS_DIR=<.shots/auto-d/mac> [DUCTER_SHOTS_DARK=1] go test ./internal/views -run KeepSpecShots -count=1
func TestKeepSpecShots(t *testing.T) {
	url := os.Getenv("DUCTER_SHELL_URL")
	if url == "" {
		t.Skip("DUCTER_SHELL_URL not set")
	}
	state := os.Getenv("DEMO_SPEC_STATE")
	if state == "" {
		state = "written"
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
	crop := func(name string, width int, r image.Rectangle) {
		src := h.tt.Image()
		r = r.Intersect(src.Bounds())
		out := image.NewRGBA(image.Rect(0, 0, r.Dx()*2, r.Dy()*2))
		for y := 0; y < r.Dy(); y++ {
			for x := 0; x < r.Dx(); x++ {
				draw.Draw(out, image.Rect(x*2, y*2, x*2+2, y*2+2), &image.Uniform{src.At(r.Min.X+x, r.Min.Y+y)}, image.Point{}, draw.Src)
			}
		}
		save(fmt.Sprintf("mac-%s-%s-2x-%d-%s-%s.png", state, name, width, lang, paper), out)
	}
	var sitter string
	for _, k := range h.app.S.OnHand.Keeps {
		if k.Run == "perItem" {
			sitter = k.ID
		}
	}
	if sitter == "" {
		t.Fatal("no babysitter in the demo")
	}
	h.app.Route = RouteOnHand
	h.app.openKeep(sitter)
	h.until("page", func() bool { return h.app.S.KeepPages[sitter] != nil && h.app.S.KeepPages[sitter].Spec != nil })
	for _, width := range []int{1000, 1400} {
		h.tt.SetSize(width, 1500)
		h.tt.Move(2, 2)
		settle()
		save(fmt.Sprintf("mac-%s-page-%d-%s-%s.png", state, width, lang, paper), h.tt.Image())
		// The file row and its standing line, on the rules card at the right (found by its label,
		// never a guessed y), and the card whole.
		label := h.app.L.T("keep.rule.file")
		if r, ok := h.tt.Find(label); ok {
			y := int(r.Y) - 16
			crop("file", width, image.Rect(width-372, y, width-4, y+180))
			crop("rules", width, image.Rect(width-372, y, width-4, y+640))
		} else {
			t.Errorf("%d: no %q label to crop", width, label)
		}
	}
}

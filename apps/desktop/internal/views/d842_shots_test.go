package views

import (
	"fmt"
	"image"
	"image/png"
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// D842: the Mac's viewer tools, at 1000 and 1400, zh and en, light and dark: the fit, zoomed
// with the navigator, actual size, a quarter turn, and the toolbar faded; 2x crops of the
// toolbar and the navigator.
//
//	DUCTER_VIEWER_SHOTS=../../../../.shots/viewer/mac go test ./internal/views -run Viewer842Shots
func TestViewer842Shots(t *testing.T) {
	dir := os.Getenv("DUCTER_VIEWER_SHOTS")
	if dir == "" {
		t.Skip("DUCTER_VIEWER_SHOTS not set")
	}
	os.MkdirAll(filepath.Join(dir, "crops"), 0o755)
	fixtures := filepath.Join("..", "..", "..", "..", ".shots", "viewer", "fixtures")
	wideZh, err := os.ReadFile(filepath.Join(fixtures, "wide-app.png"))
	if err != nil {
		t.Skip("no wide app screenshot fixture")
	}
	wideEn, err := os.ReadFile(filepath.Join(fixtures, "wide-app-en.png"))
	if err != nil {
		t.Skip("no wide app screenshot fixture (en)")
	}
	tall, err := os.ReadFile(filepath.Join(fixtures, "sunrise-tall.jpg"))
	if err != nil {
		t.Skip("no tall picture fixture")
	}
	saveIn := func(sub, name string, img image.Image) {
		f, err := os.Create(filepath.Join(dir, sub, name+".png"))
		if err != nil {
			t.Fatal(err)
		}
		defer f.Close()
		png.Encode(f, img)
	}
	save := func(img image.Image, name string) { saveIn("", name, img) }
	saveCrop := func(img image.Image, name string) { saveIn("crops", name, img) }
	cropAt := func(tt *ui.Tester, r ui.Rect, pad float32, width int) image.Image {
		img := tt.Image()
		s := float32(img.Bounds().Dx()) / float32(width)
		x0, y0 := int((r.X-pad)*s), int((r.Y-pad)*s)
		x1, y1 := int((r.X+r.W+pad)*s), int((r.Y+r.H+pad)*s)
		return img.SubImage(image.Rect(max(0, x0), max(0, y0), min(img.Bounds().Dx(), x1), min(img.Bounds().Dy(), y1)))
	}
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		for _, dark := range []bool{false, true} {
			for _, w := range []int{1000, 1400} {
				app, _, h := mediaApp(t, lang)
				wide := wideZh
				if lang == i18n.EN {
					wide = wideEn
				}
				ref := h.put(wide, "", "wide-app.png")
				tallRef := h.put(tall, "", "sunrise-tall.jpg")
				_ = tallRef
				app.Receive(protocol.ServerFrame{T: "events", Events: []protocol.LogEvent{
					mev(1, time.Minute, "channel", protocol.OriginPartner, protocol.KindAIMsg, protocol.AIMsg{Text: "两张图", Media: []protocol.MediaRef{ref}}),
				}})
				app.OpenViewer("conv", ref.ID)
				tt := mediaTester(app, w, 900)
				tt.SetScale(2)
				tt.SetDark(dark)
				app.Now = tt.Now
				settle := func() {
					for i := 0; i < 6; i++ {
						tt.Frame()
						tt.Advance(200 * time.Millisecond)
					}
				}
				settle()
				l := string(lang)
				if dark {
					l += "-dark"
				}
				tag := func(s string) string { return fmt.Sprintf("mac-%d-%s-%s", w, l, s) }
				v := app.med().viewer
				save(tt.Image(), tag("fit"))
				tools := func() (ui.Rect, bool) {
					a, okA := tt.Find(app.L.T("media.zoomOut"))
					b, okB := tt.Find(app.L.T("media.rotate"))
					if !okA || !okB {
						return ui.Rect{}, false
					}
					return ui.Rect{X: a.X - 6, Y: a.Y - 6, W: b.X + b.W - a.X + 12, H: a.H + 12}, true
				}
				if r, ok := tools(); ok {
					saveCrop(cropAt(tt, r, 12, w), tag("toolbar")+"@2x")
				}
				// Zoomed, with the navigator in the corner.
				for i := 0; i < 3; i++ {
					click(t, tt, app.L.T("media.zoomIn"))
				}
				settle()
				save(tt.Image(), tag("zoomed"))
				if r, ok := tt.Find(app.L.T("media.navigator")); ok {
					saveCrop(cropAt(tt, r, 10, w), tag("navigator")+"@2x")
				}
				if r, ok := tools(); ok {
					saveCrop(cropAt(tt, r, 12, w), tag("toolbar-zoomed")+"@2x")
				}
				// Actual size, from the fit.
				click(t, tt, app.L.T("media.zoomOut"))
				click(t, tt, app.L.T("media.zoomOut"))
				click(t, tt, app.L.T("media.zoomOut"))
				settle()
				click(t, tt, app.L.T("media.fit"))
				settle()
				save(tt.Image(), tag("actual"))
				// A quarter turn fits again.
				click(t, tt, app.L.T("media.fit"))
				settle()
				if v.scale > 1.001 {
					// it went to actual from the fit; one more tap returns to the fit.
					click(t, tt, fmt.Sprintf("%d%%", 100))
					settle()
				}
				click(t, tt, app.L.T("media.rotate"))
				settle()
				save(tt.Image(), tag("rotated"))
				// Back to 0°, the fit, then idle: the toolbar fades.
				for i := 0; i < 3; i++ {
					click(t, tt, app.L.T("media.rotate"))
				}
				if v.scale > 1.001 {
					click(t, tt, fmt.Sprintf("%d%%", int(v.scale/max(0.0001, v.actualScale)*100)))
				}
				tt.Move(float32(w)/2, 450)
				tt.Frame()
				tt.Advance(2500 * time.Millisecond)
				for i := 0; i < 4; i++ {
					tt.Frame()
					tt.Advance(250 * time.Millisecond)
				}
				save(tt.Image(), tag("toolbar-faded"))
			}
		}
	}
}

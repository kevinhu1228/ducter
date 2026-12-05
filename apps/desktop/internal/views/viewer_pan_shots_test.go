package views

import (
	"fmt"
	"image/png"
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// The hand on the Mac, as frames: a real app screenshot zoomed past the fit, then a drag on the
// picture itself, mid-drag and after, light and dark, at 1000 and 1400.
//
//	DUCTER_PAN_SHOTS=../../../../.shots/viewer-pan/mac-after go test ./internal/views -run ViewerPanShots
func TestViewerPanShots(t *testing.T) {
	dir := os.Getenv("DUCTER_PAN_SHOTS")
	if dir == "" {
		t.Skip("DUCTER_PAN_SHOTS not set")
	}
	os.MkdirAll(dir, 0o755)
	fixtures := os.Getenv("VIEWER_FIXTURES")
	if fixtures == "" {
		fixtures = filepath.Join("..", "..", "..", "..", ".shots", "viewer", "fixtures")
	}
	wide, err := os.ReadFile(filepath.Join(fixtures, "wide-app-en.png"))
	if err != nil {
		t.Skip("no wide app screenshot fixture")
	}
	t.Setenv("TMPDIR", t.TempDir())
	for _, dark := range []bool{false, true} {
		for _, w := range []int{1000, 1400} {
			app, _, h := mediaApp(t, i18n.EN)
			ref := h.put(wide, "", "wide-app.png")
			app.Receive(protocol.ServerFrame{T: "events", Events: []protocol.LogEvent{
				mev(1, time.Minute, "channel", protocol.OriginPartner, protocol.KindAIMsg, protocol.AIMsg{Text: "the screen", Media: []protocol.MediaRef{ref}}),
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
			mode := "light"
			if dark {
				mode = "dark"
			}
			save := func(name string) {
				f, err := os.Create(filepath.Join(dir, fmt.Sprintf("mac-%d-%s-%s.png", w, mode, name)))
				if err != nil {
					t.Fatal(err)
				}
				defer f.Close()
				png.Encode(f, tt.Image())
			}
			for i := 0; i < 3; i++ {
				click(t, tt, app.L.T("media.zoomIn"))
			}
			cx, cy := float32(w)/2, float32(420)
			tt.Move(cx, cy)
			settle()
			v := app.med().viewer
			x0, y0 := v.panX, v.panY
			save("1-zoomed")
			tt.Press(cx, cy)
			for i := 1; i <= 8; i++ {
				tt.Move(cx-float32(i)*25, cy-float32(i)*12)
				tt.Frame()
			}
			save("2-mid-drag")
			tt.Release(cx-200, cy-96)
			settle()
			save("3-after-drag")
			t.Logf("%d %s: pan (%.1f, %.1f) -> (%.1f, %.1f), cursor %v", w, mode, x0, y0, v.panX, v.panY, tt.Cursor())
		}
	}
}

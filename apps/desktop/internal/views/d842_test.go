package views

// D842: the picture viewer's tools. The level says Fit or the share of actual pixels; a tap
// toggles Fit and Actual size; + / =, -, 0, 1 and R work; arrows step at fit and pan while
// zoomed; the cursor is a hand when the picture is larger than the view; the navigator is there
// only while zoomed; a quarter turn fits again.
import (
	"fmt"
	"math"
	"strings"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

func viewer842(t *testing.T, lang i18n.Lang) (*App, *ui.Tester, protocol.MediaRef, protocol.MediaRef) {
	t.Helper()
	app, _, h := mediaApp(t, lang)
	shot := h.ref(t, phoneShot(), "")
	wide := h.ref(t, generated(), "")
	app.Receive(protocol.ServerFrame{T: "events", Events: []protocol.LogEvent{
		mev(1, time.Minute, "channel", protocol.OriginPartner, protocol.KindAIMsg, protocol.AIMsg{Text: "两张图", Media: []protocol.MediaRef{shot, wide}}),
	}})
	app.OpenViewer("conv", shot.ID)
	tt := mediaTester(app, 1000, 900)
	app.Now = tt.Now
	return app, tt, shot, wide
}

func viewerLevelText(app *App, v *viewerState) string {
	if math.Abs(float64(v.scale)-1) < 0.001 {
		return app.L.T("media.fit")
	}
	return fmt.Sprintf("%d%%", int(math.Round(float64(v.scale/max(0.0001, v.actualScale))*100)))
}

func TestViewer842Tools(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		app, tt, shot, _ := viewer842(t, lang)
		v := app.med().viewer
		if v == nil {
			t.Fatalf("%s: no viewer", lang)
		}
		if !strings.Contains(texts(tt), app.L.T("media.fit")) {
			t.Fatalf("%s: the level does not say Fit: %q", lang, texts(tt))
		}
		if !strings.Contains(texts(tt), app.L.T("media.image")) {
			t.Fatalf("%s: the picture is not shown", lang)
		}
		// A tap on the level goes to actual size, and back to fit.
		click(t, tt, app.L.T("media.fit"))
		if math.Abs(float64(v.scale-v.actualScale)) > 0.01 {
			t.Fatalf("%s: actual size: scale %v, actual %v", lang, v.scale, v.actualScale)
		}
		if !strings.Contains(texts(tt), "100%") {
			t.Fatalf("%s: actual size does not read 100%%: %q", lang, texts(tt))
		}
		click(t, tt, "100%")
		if math.Abs(float64(v.scale)-1) > 0.001 {
			t.Fatalf("%s: back to fit: %v", lang, v.scale)
		}
		// The buttons zoom around the centre, and the level follows.
		click(t, tt, app.L.T("media.zoomIn"))
		if v.scale <= 1.001 {
			t.Fatalf("%s: zoom in did nothing", lang)
		}
		if got := viewerLevelText(app, v); !strings.Contains(texts(tt), got) {
			t.Fatalf("%s: level %q is not shown: %q", lang, got, texts(tt))
		}
		click(t, tt, app.L.T("media.zoomOut"))
		if math.Abs(float64(v.scale)-1) > 0.001 {
			t.Fatalf("%s: zoom out did not come back to fit: %v", lang, v.scale)
		}
		// Keys: + / =, -, 0, 1, R.
		tt.Key(0, ui.KeyEqual)
		tt.Frame()
		if v.scale <= 1.001 {
			t.Fatalf("%s: = does not zoom in", lang)
		}
		tt.Key(ui.Shift, ui.KeyEqual)
		tt.Frame()
		if v.scale <= 1.5 {
			t.Fatalf("%s: + does not zoom in further: %v", lang, v.scale)
		}
		tt.Key(0, ui.KeyMinus)
		tt.Frame()
		if v.scale >= 2 {
			t.Fatalf("%s: - does not zoom out: %v", lang, v.scale)
		}
		tt.Key(0, ui.Key0)
		tt.Frame()
		if math.Abs(float64(v.scale)-1) > 0.001 {
			t.Fatalf("%s: 0 does not fit: %v", lang, v.scale)
		}
		tt.Key(0, ui.Key1)
		tt.Frame()
		if math.Abs(float64(v.scale-v.actualScale)) > 0.01 {
			t.Fatalf("%s: 1 does not show actual size: %v vs %v", lang, v.scale, v.actualScale)
		}
		// A quarter turn fits again, and 0 leaves it at 0°.
		tt.Key(0, ui.KeyR)
		tt.Frame()
		if v.rot != 90 || math.Abs(float64(v.scale)-1) > 0.001 {
			t.Fatalf("%s: R: rot %v, scale %v", lang, v.rot, v.scale)
		}
		if math.Abs(float64(v.actualScale)) < 0.01 {
			t.Fatalf("%s: actual size lost after the turn", lang)
		}
		// The navigator: not at fit, there zoomed, gone again after a turn.
		if _, ok := tt.Find(app.L.T("media.navigator")); ok {
			t.Fatalf("%s: the navigator shows at fit", lang)
		}
		click(t, tt, app.L.T("media.zoomIn"))
		tt.Frame()
		if _, ok := tt.Find(app.L.T("media.navigator")); !ok {
			t.Fatalf("%s: no navigator while zoomed", lang)
		}
		tt.Key(0, ui.KeyR)
		tt.Frame()
		if _, ok := tt.Find(app.L.T("media.navigator")); ok {
			t.Fatalf("%s: the navigator survives a turn back to fit", lang)
		}
		_ = shot
	}
}

func TestViewer842HandAndKeys(t *testing.T) {
	app, tt, _, _ := viewer842(t, i18n.ZH)
	v := app.med().viewer
	// At fit: the zoom-in hint. A pointer over the picture sees it.
	tt.Move(500, 450)
	tt.Frame()
	if tt.Cursor() != ui.CursorZoomIn {
		t.Fatalf("at fit the cursor is %v, not zoom-in", tt.Cursor())
	}
	// Larger than the view: the hand; while dragging, the closed hand.
	click(t, tt, app.L.T("media.zoomIn"))
	tt.Move(500, 450)
	tt.Frame()
	if tt.Cursor() != ui.CursorGrab {
		t.Fatalf("zoomed the cursor is %v, not grab", tt.Cursor())
	}
	tt.Press(500, 450)
	tt.Move(520, 470)
	tt.Frame()
	if tt.Cursor() != ui.CursorGrabbing {
		t.Fatalf("dragging the cursor is %v, not grabbing", tt.Cursor())
	}
	tt.Release(520, 470)
	// Arrows pan while zoomed, and step at fit.
	before := v.panY
	tt.Key(0, ui.KeyUp)
	tt.Frame()
	if v.panY == before {
		t.Fatalf("an arrow did not pan a zoomed picture")
	}
	tt.Key(0, ui.Key0)
	tt.Frame()
	if v.i != 0 {
		t.Fatalf("the viewer did not start on the first picture")
	}
	tt.Key(0, ui.KeyRight)
	tt.Frame()
	if v.i != 1 {
		t.Fatalf("an arrow at fit did not step: index %d", v.i)
	}
	// Esc closes as today.
	tt.Key(0, ui.KeyEscape)
	tt.Frame()
	tt.Advance(400 * time.Millisecond)
	tt.Frame()
	if app.med().viewer != nil {
		t.Fatalf("Esc did not close the viewer")
	}
}

func TestViewer842ToolsFade(t *testing.T) {
	app, tt, _, _ := viewer842(t, i18n.ZH)
	tt.SetPreferences(ui.Preferences{})
	v := app.med().viewer
	if !v.tools {
		t.Fatalf("the tools are not there when the viewer opens")
	}
	tt.Move(500, 450)
	tt.Frame()
	tt.Advance(2500 * time.Millisecond)
	tt.Frame()
	if v.tools {
		t.Fatalf("the tools did not fade after two seconds idle")
	}
	// A pointer move brings them back.
	tt.Move(510, 450)
	tt.Frame()
	if !v.tools {
		t.Fatalf("a pointer move did not show the tools")
	}
}

// D842's geometry: at 1000 and 1400 the tools sit inside the window and never over the middle
// of the picture (they are the viewer's own row, above the foot bar, not an overlay).
func TestViewer842Geometry(t *testing.T) {
	for _, w := range []int{1000, 1400} {
		app, tt, _, _ := viewer842(t, i18n.ZH)
		tt.SetSize(w, 900)
		tt.Frame()
		a, okA := tt.Find(app.L.T("media.zoomOut"))
		b, okB := tt.Find(app.L.T("media.rotate"))
		if !okA || !okB {
			t.Fatalf("%d: no tools; texts: %q", w, tt.Texts())
		}
		r := ui.Rect{X: a.X - 6, Y: a.Y - 6, W: b.X + b.W - a.X + 12, H: a.H + 12}
		if r.X < -0.5 || r.X+r.W > float32(w)+0.5 {
			t.Fatalf("%d: tools %v outside the window", w, r)
		}
		cx, cy := float32(w)/2, float32(450)
		if cx > r.X && cx < r.X+r.W && cy > r.Y && cy < r.Y+r.H {
			t.Fatalf("%d: tools %v cover the picture's centre", w, r)
		}
	}
}

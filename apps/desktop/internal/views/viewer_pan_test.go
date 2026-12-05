package views

// The picture viewer's hand: with the picture larger than the view, a drag on the picture itself
// pans it, one point of the pointer to one point of the picture, and never starts a drag out to
// Finder; at the fit the same drag still carries the file out. The navigator keeps its own drags,
// the frame follows a pan, two fingers pan and a pinch zooms.
import (
	"math"
	"os"
	"path/filepath"
	"testing"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
)

// draggedOut reports whether a drag out to Finder wrote the picture's file (the drag's data
// is made as it starts).
func draggedOut(t *testing.T, tmp string) bool {
	t.Helper()
	es, _ := os.ReadDir(filepath.Join(tmp, "ducter-media"))
	return len(es) > 0
}

func settleViewer(tt *ui.Tester) {
	for i := 0; i < 8; i++ {
		tt.Frame()
	}
}

func TestViewerHandPansThePicture(t *testing.T) {
	tmp := t.TempDir()
	t.Setenv("TMPDIR", tmp)
	app, tt, _, _ := viewer842(t, i18n.EN)
	tt.SetPreferences(ui.Preferences{ReduceMotion: true})
	v := app.med().viewer
	settleViewer(tt)
	if app.picture(v.items[v.i].Path()).data == nil {
		t.Fatalf("the full picture is not loaded, so the drag-out source is not there")
	}
	// Zoom well past the fit, so the picture is larger than the view both ways.
	for i := 0; i < 3; i++ {
		click(t, tt, app.L.T("media.zoomIn"))
	}
	settleViewer(tt)
	if v.scale < 3 {
		t.Fatalf("zoom: %v", v.scale)
	}
	x0, y0 := v.panX, v.panY
	// A drag in steps over the picture, as a hand moves it.
	tt.Move(500, 450)
	tt.Press(500, 450)
	for i := 1; i <= 10; i++ {
		tt.Move(500-float32(i)*6, 450-float32(i)*4)
		tt.Frame()
	}
	if tt.Cursor() != ui.CursorGrabbing {
		t.Fatalf("dragging the cursor is %v, not grabbing", tt.Cursor())
	}
	tt.Release(440, 410)
	settleViewer(tt)
	if draggedOut(t, tmp) {
		t.Fatalf("a drag on the zoomed picture started a drag out to Finder instead of panning")
	}
	dx, dy := v.panX-x0, v.panY-y0
	if math.Abs(float64(dx+60)) > 1 || math.Abs(float64(dy+40)) > 1 {
		t.Fatalf("the picture did not follow the pointer one to one: moved (%v, %v), want (-60, -40)", dx, dy)
	}
	// A long drag stops at the picture's edge (the navigator's frame is drawn from the same pan).
	tt.Move(850, 450)
	tt.Press(850, 450)
	for i := 1; i <= 10; i++ {
		tt.Move(850-float32(i)*70, 450)
		tt.Frame()
	}
	tt.Release(150, 450)
	settleViewer(tt)
	bx := (v.bboxW*v.scale - v.box.W) / 2
	if math.Abs(float64(v.panX+bx)) > 0.5 {
		t.Fatalf("a long drag did not stop at the picture's edge: pan %v, edge %v", v.panX, -bx)
	}
	// A drag that starts on the stage beside the picture's own box pans too (the hand is anywhere
	// on the picture's stage).
	before := v.panY
	tt.Move(500, 200)
	tt.Press(500, 200)
	for i := 1; i <= 5; i++ {
		tt.Move(500, 200+float32(i)*8)
		tt.Frame()
	}
	tt.Release(500, 240)
	if math.Abs(float64(v.panY-before-40)) > 1 && v.panY != (v.bboxH*v.scale-v.box.H)/2 {
		t.Fatalf("a drag near the top did not pan down: %v → %v", before, v.panY)
	}
	// Two fingers pan; a pinch zooms where the pointer is.
	before = v.panY
	tt.Scroll(500, 450, 0, 30)
	tt.Frame()
	if v.panY == before {
		t.Fatalf("a two-finger scroll did not pan a zoomed picture")
	}
	s := v.scale
	tt.Pinch(500, 450, 0.8)
	tt.Frame()
	if v.scale >= s {
		t.Fatalf("a pinch did not zoom out: %v → %v", s, v.scale)
	}
}

func TestViewerAtFitDragStillCarriesTheFileOut(t *testing.T) {
	tmp := t.TempDir()
	t.Setenv("TMPDIR", tmp)
	app, tt, _, _ := viewer842(t, i18n.ZH)
	v := app.med().viewer
	settleViewer(tt)
	tt.Move(500, 450)
	tt.Press(500, 450)
	for i := 1; i <= 6; i++ {
		tt.Move(500+float32(i)*10, 450)
		tt.Frame()
	}
	tt.Release(560, 450)
	settleViewer(tt)
	if v.panX != 0 || v.panY != 0 || math.Abs(float64(v.scale)-1) > 0.001 {
		t.Fatalf("a drag at the fit moved the picture: scale %v pan (%v, %v)", v.scale, v.panX, v.panY)
	}
	if !draggedOut(t, tmp) {
		t.Fatalf("a drag at the fit no longer carries the picture out to Finder")
	}
}

func TestViewerNavigatorKeepsItsDrag(t *testing.T) {
	tmp := t.TempDir()
	t.Setenv("TMPDIR", tmp)
	app, tt, _, _ := viewer842(t, i18n.EN)
	tt.SetPreferences(ui.Preferences{ReduceMotion: true})
	v := app.med().viewer
	settleViewer(tt)
	click(t, tt, app.L.T("media.zoomIn"))
	click(t, tt, app.L.T("media.zoomIn"))
	settleViewer(tt)
	nav, ok := tt.Find(app.L.T("media.navigator"))
	if !ok {
		t.Fatalf("no navigator while zoomed")
	}
	r := nav
	// A press at the overview's top edge moves the view to the picture's top edge.
	tt.Move(r.X+r.W/2, r.Y+1)
	tt.Press(r.X+r.W/2, r.Y+1)
	tt.Frame()
	tt.Release(r.X+r.W/2, r.Y+1)
	settleViewer(tt)
	by := (v.bboxH*v.scale - v.box.H) / 2
	if by <= 0 || math.Abs(float64(v.panY-by)) > 0.5 {
		t.Fatalf("the navigator did not move to the top edge: pan %v, edge %v", v.panY, by)
	}
	if draggedOut(t, tmp) {
		t.Fatalf("the navigator started a drag out")
	}
}

// The pan's arithmetic: one point to one point, held inside the picture's edges.
func TestViewerPanMath(t *testing.T) {
	v := &viewerState{box: ui.Rect{W: 800, H: 600}, bboxW: 800, bboxH: 450, scale: 2, minZoom: 1, maxZoom: 5}
	v.panBy(30, -20)
	if v.panX != 30 || v.panY != -20 {
		t.Fatalf("pan by (30, -20): (%v, %v)", v.panX, v.panY)
	}
	v.panBy(1e4, 1e4)
	if v.panX != 400 || v.panY != 150 {
		t.Fatalf("held inside the edges: (%v, %v), want (400, 150)", v.panX, v.panY)
	}
	// At the fit nothing pans.
	f := &viewerState{box: ui.Rect{W: 800, H: 600}, bboxW: 800, bboxH: 450, scale: 1, minZoom: 1, maxZoom: 5}
	f.panBy(50, 50)
	if f.panX != 0 || f.panY != 0 {
		t.Fatalf("a picture at the fit panned: (%v, %v)", f.panX, f.panY)
	}
	if f.pans() || !v.pans() {
		t.Fatalf("pans: fit %v zoomed %v", f.pans(), v.pans())
	}
}

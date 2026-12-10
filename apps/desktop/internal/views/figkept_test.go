package views

import (
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"sync/atomic"
	"testing"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
	"github.com/wey-gu/ducter/apps/desktop/internal/theme"
)

// TestCustomFigureKept (#374): a partner's own figure fetched once is kept
// in the app's folder; the next launch draws it from there at once, even
// with the home's frames slow or away, and a figure the home stops listing
// is let go. A changed listing is never drawn from frames kept for another.
func TestCustomFigureKept(t *testing.T) {
	t.Cleanup(func() { theme.DropCustomFigures(nil) })
	dir := t.TempDir()
	frames := map[string][]byte{
		"idle":    pngBytes(blobFrame(256, 160, 120, owlIdle)),
		"working": pngBytes(blobFrame(256, 160, 120, owlWorking)),
	}
	var away atomic.Bool
	var hits atomic.Int32
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		hits.Add(1)
		pose := strings.TrimSuffix(r.URL.Path[strings.LastIndexByte(r.URL.Path, '/')+1:], ".png")
		if away.Load() || frames[pose] == nil {
			http.NotFound(w, r)
			return
		}
		w.Write(frames[pose])
	}))
	t.Cleanup(srv.Close)
	owl := protocol.CustomFigureInfo{Slug: "owl", Name: "Owl", Tint: "none", Poses: []string{"idle", "working"}, Format: "png"}
	ps := []protocol.PartnerInfo{{ID: "default", Name: "Ducter", Look: "sand"}, {ID: "p2", Name: "Hoot", Look: "sky", Figure: "owl"}}
	frame := protocol.ServerFrame{T: "partners", Shown: "default", Partners: ps, Figures: []protocol.CustomFigureInfo{owl}}

	first, _ := iaApp(t, i18n.EN)
	first.FiguresDir = dir
	first.URL = "ws" + strings.TrimPrefix(srv.URL, "http") + "/ws"
	first.Receive(frame)
	if !theme.IsCustomFigure("owl") || hits.Load() != 2 {
		t.Fatalf("first launch: drawn %v, fetched %d", theme.IsCustomFigure("owl"), hits.Load())
	}
	kept, _ := filepath.Glob(filepath.Join(dir, "*", "owl", "*"))
	if len(kept) != 3 {
		t.Fatalf("kept %v, want idle, working and the listing", kept)
	}

	// The next launch, the home's frames away: the kept ones are drawn.
	theme.DropCustomFigures(nil)
	away.Store(true)
	next, _ := iaApp(t, i18n.EN)
	next.FiguresDir = dir
	next.URL = first.URL
	next.Receive(frame)
	if !theme.IsCustomFigure("owl") || next.wearOf(&ps[1]) != "owl/sky" {
		t.Fatalf("next launch with the home's frames away: the pebble (%q)", next.wearOf(&ps[1]))
	}
	if got := middle(t, theme.FaceAs(next.wearOf(&ps[1]), theme.Working, 96)); !near(got, owlWorking) {
		t.Errorf("kept working frame: %v", got)
	}

	// Another listing for the same folder: nothing kept is drawn for it.
	theme.DropCustomFigures(nil)
	moved := owl
	moved.Poses = []string{"idle"}
	other, _ := iaApp(t, i18n.EN)
	other.FiguresDir = dir
	other.URL = first.URL
	other.Receive(protocol.ServerFrame{T: "partners", Shown: "default", Partners: ps, Figures: []protocol.CustomFigureInfo{moved}})
	if theme.IsCustomFigure("owl") {
		t.Errorf("frames kept for another listing were drawn")
	}

	// The home lists another figure only: the owl is let go.
	lark := owl
	lark.Slug = "lark"
	other.Receive(protocol.ServerFrame{T: "partners", Shown: "default", Partners: ps, Figures: []protocol.CustomFigureInfo{lark}})
	if left, _ := filepath.Glob(filepath.Join(dir, "*", "owl")); len(left) != 0 {
		t.Errorf("a figure the home no longer lists is still kept: %v", left)
	}
	if _, err := os.Stat(dir); err != nil {
		t.Errorf("the kept folder itself: %v", err)
	}
}

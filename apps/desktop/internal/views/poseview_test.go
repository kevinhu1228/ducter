package views

import (
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
	"github.com/wey-gu/ducter/apps/desktop/internal/theme"
)

// D-PENDING-POSE (#374): a pose of the figure card opens large, on a light
// and a dark ground, in the picture viewer's layer; ←/→ step, Esc closes,
// and the card's Go is never touched.

func poseOpenLabel(app *App, p theme.Presence, name string) string {
	return spoken(app.L, app.L.T("pdraft.pose.open"), app.L.T(faceLabelKey(p), name))
}

func TestPoseViewer(t *testing.T) {
	app, sent := pdraftApp(t, i18n.ZH, 2)
	tt := pdraftTester(app, 1150, 900, false)
	name := pdraftName(i18n.ZH)
	*sent = nil
	if err := tt.Click(poseOpenLabel(app, theme.NeedsYou, name)); err != nil {
		t.Fatalf("the needs-you pose: %v", err)
	}
	for i := 0; i < 3; i++ {
		tt.Frame()
		tt.Advance(100 * time.Millisecond)
	}
	v := app.med().viewer
	if v == nil || v.poses == nil {
		t.Fatalf("no pose viewer opened")
	}
	if v.poses.card != "d_draft" || v.i != 2 || len(v.poses.list) != 6 || len(v.items) != 0 {
		t.Fatalf("the viewer holds %+v at %d", v.poses, v.i)
	}
	face := app.L.T(faceLabelKey(theme.NeedsYou), name)
	for _, want := range []string{app.L.T("pdraft.pose.light", face), app.L.T("pdraft.pose.dark", face), app.L.T("pdraft.poses", name, 3, 6)} {
		if _, ok := tt.Access(want); !ok {
			t.Errorf("no %q", want)
		}
	}
	if !hasText(tt, app.L.T("media.count", 3, 6)) || !hasText(tt, autospace(face)) {
		t.Errorf("no count or state under it: %q", tt.Texts())
	}
	// → steps to the next pose, → at the end stops.
	tt.Key(0, ui.KeyRight)
	tt.Frame()
	if v.i != 3 {
		t.Errorf("→ didn't step: %d", v.i)
	}
	for i := 0; i < 5; i++ {
		tt.Key(0, ui.KeyRight)
		tt.Frame()
	}
	if v.i != 5 {
		t.Errorf("→ went past the end: %d", v.i)
	}
	tt.Key(0, ui.KeyLeft)
	tt.Frame()
	if v.i != 4 {
		t.Errorf("← didn't step back: %d", v.i)
	}
	// Esc closes it, and the card is as it was: nothing sent, Add it still there.
	tt.Key(0, ui.KeyEscape)
	for i := 0; i < 3; i++ {
		tt.Frame()
		tt.Advance(200 * time.Millisecond)
	}
	if app.med().viewer != nil {
		t.Fatalf("Esc didn't close the pose viewer")
	}
	for _, f := range *sent {
		if _, ok := f.(protocol.Decide); ok {
			t.Fatalf("the pose viewer answered the card: %+v", f)
		}
	}
	if _, ok := tt.Access(spoken(app.L, app.L.T("pdraft.go"), name)); !ok {
		t.Errorf("Add it is gone after the viewer")
	}
}

// A redraw's card (D860) opens the same way, and Space closes.
func TestPoseViewerRedraw(t *testing.T) {
	app, sent := pdraftApp(t, i18n.EN, 2)
	app.Receive(protocol.ServerFrame{T: "events", Events: []protocol.LogEvent{mev(6, time.Minute, "channel", protocol.OriginSystem, protocol.KindDecision, protocol.Decision{
		DecisionID: "d_redraw", Question: "x", GoLabel: app.L.T("pdraft.redraw.go"), HoldLabel: app.L.T("pdraft.hold"), DefaultOption: "hold",
		PartnerDraft: &protocol.PartnerDraftAsk{TaskID: "t_draw", Name: "Home", Look: "sky", Figure: pdraftFig, Target: &protocol.PartnerDraftTarget{ID: "p2", Name: "Home"}},
	})}})
	tt := pdraftTester(app, 1150, 1400, false)
	*sent = nil
	if err := tt.Click(poseOpenLabel(app, theme.Done, "Home")); err != nil {
		t.Fatalf("the redraw's done pose: %v (%q)", err, tt.Texts())
	}
	tt.Frame()
	v := app.med().viewer
	if v == nil || v.poses == nil || v.poses.card != "d_redraw" || v.poses.list[v.i] != theme.Done {
		t.Fatalf("no pose viewer on the redraw's card: %+v", v)
	}
	tt.Key(0, ui.KeySpace)
	tt.Frame()
	tt.Frame()
	if app.med().viewer != nil {
		t.Errorf("Space didn't close it")
	}
	if len(*sent) != 0 {
		t.Errorf("the viewer sent %+v", *sent)
	}
}

// poseFixtureHome serves a figure folder's frames (the web's shots' fixture,
// a floor shadow left under done and specks by working) as the draft's.
func poseFixtureHome(t *testing.T, dir string) *httptest.Server {
	t.Helper()
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		pose := strings.TrimSuffix(r.URL.Path[strings.LastIndexByte(r.URL.Path, '/')+1:], ".png")
		b, err := os.ReadFile(filepath.Join(dir, pose+".png"))
		if !strings.HasPrefix(r.URL.Path, "/app/art/custom-fig/"+pdraftSlug+"/") || err != nil {
			http.NotFound(w, r)
			return
		}
		w.Header().Set("content-type", "image/png")
		w.Write(b)
	}))
	t.Cleanup(srv.Close)
	t.Cleanup(func() { theme.DropCustomFigures(nil) })
	return srv
}

// TestPoseViewerShots writes the card and the viewer at 1000 and 1400, zh
// and en, light and dark, three poses, 2x crops of the cutout edges, and the
// open and close as frames.
//
//	DUCTER_SHOTS=1 DUCTER_SHOTS_DIR=<repo>/.shots/pose-viewer/after [DUCTER_POSE_FIXTURE=<a figure folder>] go test ./internal/views -run PoseViewerShots
func TestPoseViewerShots(t *testing.T) {
	if os.Getenv("DUCTER_SHOTS") == "" {
		t.Skip("DUCTER_SHOTS=1 to write the shots")
	}
	open := func(lang i18n.Lang, width int, dark, motion bool) (*App, *ui.Tester) {
		var app *App
		if dir := os.Getenv("DUCTER_POSE_FIXTURE"); dir != "" {
			srv := poseFixtureHome(t, dir)
			app, _ = iaApp(t, lang)
			app.LocaleFixed = true
			app.URL = "ws" + strings.TrimPrefix(srv.URL, "http") + "/ws"
			app.Receive(protocol.ServerFrame{T: "partners", Shown: "default", Partners: pdraftPartners(2)})
			app.Receive(protocol.ServerFrame{T: "events", Events: pdraftEvents(lang)})
		} else {
			app, _ = pdraftApp(t, lang, 2)
		}
		tt := ui.NewTesterWith(app.View, width, 900, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: !motion}})
		tt.SetScale(2)
		tt.SetDark(dark)
		tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
		for i := 0; i < 8; i++ {
			tt.Frame()
			tt.Advance(400 * time.Millisecond)
			time.Sleep(30 * time.Millisecond)
		}
		return app, tt
	}
	settle := func(tt *ui.Tester) {
		for i := 0; i < 4; i++ {
			tt.Frame()
			tt.Advance(300 * time.Millisecond)
			time.Sleep(20 * time.Millisecond)
		}
	}
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		for _, dark := range []bool{false, true} {
			mode := map[bool]string{false: "light", true: "dark"}[dark]
			for _, width := range []int{1000, 1400} {
				app, tt := open(lang, width, dark, false)
				name := pdraftName(lang)
				tag := fmt.Sprintf("%d-%s-%s", width, lang, mode)
				shotTester(t, tt, "mac-card-"+tag)
				if r, ok := tt.Find(app.L.T("pdraft.stage", name)); ok {
					kit2Crop(t, tt, width, int(r.X)-24, int(r.Y)-80, int(r.W)+48, int(r.H)+200, "mac-card-"+tag+"-card@2x")
				}
				for _, p := range []theme.Presence{theme.Working, theme.NeedsYou, theme.Done} {
					if err := tt.Click(poseOpenLabel(app, p, name)); err != nil {
						t.Fatalf("%s: %v", p, err)
					}
					settle(tt)
					shotTester(t, tt, fmt.Sprintf("mac-open-%s-%s", p, tag))
					face := app.L.T(faceLabelKey(p), name)
					l, okL := tt.Find(app.L.T("pdraft.pose.light", face))
					d, okD := tt.Find(app.L.T("pdraft.pose.dark", face))
					if okL && okD && !dark {
						switch p {
						case theme.Done:
							kit2Crop(t, tt, width, int(l.X), int(l.Y+l.H*0.6), int(l.W), int(l.H*0.4), "mac-crop-floor-"+tag+"-light@2x")
							kit2Crop(t, tt, width, int(d.X), int(d.Y+d.H*0.6), int(d.W), int(d.H*0.4), "mac-crop-floor-"+tag+"-dark@2x")
						case theme.Working:
							kit2Crop(t, tt, width, int(l.X+l.W*0.55), int(l.Y), int(l.W*0.45), int(l.H*0.35), "mac-crop-specks-"+tag+"-light@2x")
							kit2Crop(t, tt, width, int(d.X+d.W*0.55), int(d.Y), int(d.W*0.45), int(d.H*0.35), "mac-crop-specks-"+tag+"-dark@2x")
						}
					}
					tt.Key(0, ui.KeyEscape)
					settle(tt)
				}
				shotTester(t, tt, "mac-closed-"+tag)
			}
		}
	}
	// The open and the close as frames (zh, light, 1400; motion on).
	for _, width := range []int{1000, 1400} {
		app, tt := open(i18n.ZH, width, false, true)
		app.Now = tt.Now // the close runs on the app's clock: the tester's, so a frame is where it says
		if err := tt.Click(poseOpenLabel(app, theme.Done, pdraftName(i18n.ZH))); err != nil {
			t.Fatal(err)
		}
		for i, ms := range []int{0, 60, 60, 80, 120} {
			tt.Frame()
			tt.Advance(time.Duration(ms) * time.Millisecond)
			tt.Frame()
			shotTester(t, tt, fmt.Sprintf("mac-frame-open-%d-%d", width, i))
		}
		settle(tt)
		tt.Key(0, ui.KeyEscape)
		for i, ms := range []int{0, 60, 60, 70, 80} {
			tt.Frame()
			tt.Advance(time.Duration(ms) * time.Millisecond)
			tt.Frame()
			shotTester(t, tt, fmt.Sprintf("mac-frame-close-%d-%d", width, i))
		}
	}
}

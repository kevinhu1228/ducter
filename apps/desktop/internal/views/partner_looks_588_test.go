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
	"github.com/wey-gu/ducter/apps/desktop/internal/theme"
)

// D-PENDING-588 (#588): Settings › 伙伴, a partner's open row (the web's
// partner-looks-588.test.tsx). Its figure is D867's pose cell: a click
// opens the viewer on its six states and sends nothing; its figures and
// colours rest behind 换个样子 / Change look; with a figure of the person's
// own the picker is two groups, theirs first, then the six.

func looks588App(t *testing.T, lang i18n.Lang) (*App, *[]any) {
	t.Helper()
	app, sent := iaApp(t, lang)
	app.LocaleFixed = true
	owl := protocol.CustomFigureInfo{Slug: "owl", Name: appWords(lang, "咕咕鸟最早那一版", "Hoot, the very first try"), Tint: "none", Poses: []string{"idle"}, Format: "png"}
	app.Receive(protocol.ServerFrame{T: "partners", Shown: "default", Figures: []protocol.CustomFigureInfo{owl},
		Partners: []protocol.PartnerInfo{{ID: "default", Name: "Ducter", Look: "sand"}, {ID: "p2", Name: appWords(lang, "咕咕", "Hoot"), Look: "sky", Figure: "owl"}}})
	owlPack(t, "none")
	app.Receive(settingsFrame())
	app.openTab(TabPartner)
	return app, sent
}

func TestPartnerLooks588(t *testing.T) {
	app, sent := looks588App(t, i18n.ZH)
	tt := ui.NewTesterWith(app.View, 1150, 2400, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
	tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
	d513Frames(tt)
	if err := tt.Click(spoken(app.L, app.L.T("partners.change"), "咕咕")); err != nil {
		t.Fatal(err)
	}
	d513Frames(tt)
	// Open, the row says its look in words; the figures and colours wait.
	if n := countAccess(tt, ui.RoleRadioGroup, app.L.T("partners.figure")); n != 0 {
		t.Fatalf("the figures show before 换个样子 (%d)", n)
	}
	if !hasText(tt, "咕咕鸟最早那一版") {
		t.Errorf("the open row doesn't name the figure it wears: %q", tt.Texts())
	}
	// The figure opens large on its six states, and nothing is sent.
	*sent = nil
	if err := tt.Click(spoken(app.L, app.L.T("pdraft.pose.open"), "咕咕")); err != nil {
		t.Fatalf("no 放大看 on the row's figure: %v", err)
	}
	for i := 0; i < 3; i++ {
		tt.Frame()
		tt.Advance(100 * time.Millisecond)
	}
	v := app.med().viewer
	if v == nil || v.poses == nil || v.poses.card != "partner:p2" || v.poses.name != "咕咕" || len(v.poses.list) != 6 || v.i != 0 || v.poses.wear != theme.Wear("sky", "owl") {
		t.Fatalf("no pose viewer for the partner: %+v", v)
	}
	if _, ok := tt.Access(app.L.T("pdraft.poses", "咕咕", 1, 6)); !ok {
		t.Errorf("the viewer isn't named for the partner")
	}
	tt.Key(0, ui.KeyRight)
	tt.Frame()
	if v.i != 1 {
		t.Errorf("→ didn't step: %d", v.i)
	}
	tt.Key(0, ui.KeyEscape)
	for i := 0; i < 3; i++ {
		tt.Frame()
		tt.Advance(200 * time.Millisecond)
	}
	if app.med().viewer != nil {
		t.Fatalf("Esc didn't close it")
	}
	if len(*sent) != 0 {
		t.Errorf("opening the figure sent %+v", *sent)
	}
	if app.partners.editing != "p2" {
		t.Errorf("the viewer closed the row")
	}
	// 换个样子: two groups, the person's own first, the six under it.
	openLooks(t, tt, app, "咕咕")
	if n := countAccess(tt, ui.RoleRadioGroup, app.L.T("partners.figure")); n != 1 {
		t.Fatalf("want one figure picker, found %d", n)
	}
	yours, okY := tt.Find(app.L.T("partners.figs.yours"))
	six, okS := tt.Find(app.L.T("partners.figs.builtin"))
	own, okO := tt.Find(app.L.T("partners.figure.label", "咕咕鸟最早那一版", app.L.T("partners.figure.yours")))
	bun, okB := tt.Find(app.L.T("partners.figure.label", app.L.T("partners.figure.bun"), app.L.T("partners.figure.air.bun")))
	if !okY || !okS || !okO || !okB {
		t.Fatalf("groups or chips missing: %q", tt.Texts())
	}
	if !(yours.Y < own.Y && own.Y < six.Y && six.Y < bun.Y) {
		t.Errorf("the order is not Your figures, its chips, Built-in figures, the six: %v %v %v %v", yours, own, six, bun)
	}
	if own.W <= bun.W {
		t.Errorf("the person's own chip is no wider than the six's (%v ≤ %v)", own.W, bun.W)
	}
	for _, b := range paneGeometry(tt, 1150) {
		t.Errorf("1150: %s", b)
	}
	// A pick still takes at once.
	*sent = nil
	if err := tt.Click(app.L.T("partners.figure.label", app.L.T("partners.figure.bun"), app.L.T("partners.figure.air.bun"))); err != nil {
		t.Fatal(err)
	}
	d513Frames(tt)
	ok := false
	for _, f := range *sent {
		if s, is := f.(protocol.PartnerSet); is && s.ID == "p2" && s.Figure == "bun" {
			ok = true
		}
	}
	if !ok {
		t.Errorf("no partner_set to bun: %+v", *sent)
	}
}

// TestPartnerLooks588Shots writes the open row, 换个样子 open and the
// figure opened large from the row at 1000, 1150 and 1400, zh and en,
// light and dark (2x).
//
//	DUCTER_SHOTS=1 DUCTER_SHOTS_DIR=<repo>/.shots/issue-588/after [DUCTER_POSE_FIXTURE=<a figure folder>] go test ./internal/views -run PartnerLooks588Shots
func TestPartnerLooks588Shots(t *testing.T) {
	if os.Getenv("DUCTER_SHOTS") == "" {
		t.Skip("DUCTER_SHOTS=1 to write the shots")
	}
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		for _, dark := range []bool{false, true} {
			for _, width := range []int{1000, 1150, 1400} {
				app, _ := looks588App(t, lang)
				if dir := os.Getenv("DUCTER_POSE_FIXTURE"); dir != "" {
					// The real frames of a figure of the person's own, in place of the test's drawn blob.
					frames := map[string]image.Image{}
					for _, pose := range []string{"idle", "working", "done"} {
						f, err := os.Open(filepath.Join(dir, pose+".png"))
						if err != nil {
							t.Fatal(err)
						}
						im, err := png.Decode(f)
						f.Close()
						if err != nil {
							t.Fatal(err)
						}
						frames[pose] = im
					}
					if err := theme.SetCustomFigure(theme.CustomFigure{Slug: "owl", Tint: "none", Measured: true}, frames); err != nil {
						t.Fatal(err)
					}
				}
				tt := ui.NewTesterWith(app.View, width, 900, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
				tt.SetScale(2)
				tt.SetDark(dark)
				tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
				d513Frames(tt)
				name := appWords(lang, "咕咕", "Hoot")
				tag := fmt.Sprintf("%d-%s-%s", width, lang, map[bool]string{false: "light", true: "dark"}[dark])
				if err := tt.Click(spoken(app.L, app.L.T("partners.change"), name)); err != nil {
					t.Fatal(err)
				}
				d513Frames(tt)
				shotTester(t, tt, "mac-open-"+tag)
				openLooks(t, tt, app, name)
				shotTester(t, tt, "mac-looks-"+tag)
				if r, ok := tt.Find(app.L.T("partners.figs.yours")); ok {
					kit2Crop(t, tt, width, int(r.X)-80, int(r.Y)-140, 520, 420, "mac-looks-"+tag+"-row@2x")
				}
				if err := tt.Click(spoken(app.L, app.L.T("pdraft.pose.open"), name)); err != nil {
					t.Fatal(err)
				}
				for i := 0; i < 4; i++ {
					tt.Frame()
					tt.Advance(300 * time.Millisecond)
				}
				shotTester(t, tt, "mac-viewer-"+tag)
				tt.Key(0, ui.KeyEscape)
				for i := 0; i < 4; i++ {
					tt.Frame()
					tt.Advance(300 * time.Millisecond)
				}
			}
		}
	}
}

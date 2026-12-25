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
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

func goingShotDir(t *testing.T) string {
	t.Helper()
	dir := os.Getenv("DUCTER_GOING_SHOTS")
	if dir == "" {
		t.Skip("DUCTER_GOING_SHOTS=<dir> to write the shots")
	}
	_ = os.MkdirAll(dir, 0o755)
	return dir
}

// goingShot writes the window, or the part of it in r (points; the shot is 2x).
func goingShot(t *testing.T, tt *ui.Tester, path string, r *ui.Rect) {
	t.Helper()
	img := tt.Image()
	var out image.Image = img
	if r != nil {
		to := image.Rect(0, 0, int(r.W*2), int(r.H*2))
		cut := image.NewRGBA(to)
		draw.Draw(cut, to, img, image.Pt(int(r.X*2), int(r.Y*2)), draw.Src)
		out = cut
	}
	f, err := os.Create(path)
	if err != nil {
		t.Fatal(err)
	}
	defer f.Close()
	if err := png.Encode(f, out); err != nil {
		t.Fatal(err)
	}
}

// The keys' outline on a row of the list: the only one, and the first, a middle one and the last of
// many. DUCTER_GOING_SHOTS=<dir> DUCTER_GOING_TAG=before go test ./internal/views -run GoingOutlineShots
func TestGoingOutlineShots(t *testing.T) {
	dir := goingShotDir(t)
	tag := os.Getenv("DUCTER_GOING_TAG")
	if tag == "" {
		tag = "after"
	}
	for _, dark := range []bool{false, true} {
		app, tt, _ := listApp(t, i18n.ZH, false)
		app.Local.SetBoardCompact(true)
		tt.SetSize(1400, 1500)
		tt.SetScale(2)
		tt.SetDark(dark)
		look := map[bool]string{false: "light", true: "dark"}[dark]
		goingSettle(tt)
		tt.Advance(time.Second)
		goingSettle(tt)
		shoot := func(name, id string) {
			app.oh.focus = id
			tt.Frame()
			tt.Frame()
			n, ok := tt.AccessByRole(ui.RoleButton, app.tableLabel(app.S.Task(id)))
			if !ok {
				t.Fatalf("no row %s", id)
			}
			b := n.Bounds
			goingShot(t, tt, filepath.Join(dir, fmt.Sprintf("outline-%s-%s-%s.png", tag, name, look)), &ui.Rect{X: b.X - 12, Y: b.Y - 12, W: b.W + 24, H: b.H + 24})
		}
		o := append([]string(nil), app.oh.order...)
		shoot("first", o[0])
		shoot("middle", o[len(o)/2])
		shoot("last", o[len(o)-1])
		app.oh.find = app.S.Task(o[0]).Title()
		tt.Frame()
		shoot("one", o[0])
	}
}

// The sidebar and the overview, the list, 专注 with nothing pinned, and Find.
// DUCTER_GOING_SHOTS=<dir> go test ./internal/views -run GoingScreensShots
func TestGoingScreensShots(t *testing.T) {
	dir := goingShotDir(t)
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		for _, w := range []int{1000, 1400} {
			for _, dark := range []bool{false, true} {
				for _, screen := range []string{"overview", "list", "byproject", "find", "findlist", "menu"} {
					app, tt, sent := goingApp(t, lang)
					tt.SetSize(w, 1000)
					app.winW = float32(w)
					tt.SetScale(2)
					tt.SetDark(dark)
					switch screen {
					case "list", "findlist":
						app.Local.SetBoardCompact(true)
					case "byproject":
						app.Local.SetBoardByProject(true)
					case "menu":
						app.OpenTask("g1")
					case "overview":
						tt.SetSize(w, 2000)
					}
					if screen == "find" || screen == "findlist" {
						app.Local.SetLens("hawdb")
						app.oh.find = "wrapped"
						goingSettle(tt)
						tt.Advance(2 * pastDebounce)
						goingSettle(tt)
						q, _ := lastPast[protocol.PastReq](*sent)
						ago := func(d int) string { return app.Now().AddDate(0, 0, -d).UTC().Format(time.RFC3339) }
						app.Receive(protocol.ServerFrame{T: "past_result", Past: &protocol.PastFrame{ID: q.ID, Items: []protocol.PastItem{
							{TaskID: "p1", Title: "Mem Wrapped 2025", Project: "mem", Attention: protocol.Done, UpdatedAt: ago(340), Outcome: map[bool]string{true: "十二张卡片都上线了，分享图能存到相册。", false: "All twelve cards are live, and the share picture saves to Photos."}[lang == i18n.ZH]},
							{TaskID: "p2", Title: map[bool]string{true: "给 Wrapped 找一段配乐", false: "Find music for Wrapped"}[lang == i18n.ZH], Project: "mem", Attention: protocol.Failed, UpdatedAt: ago(12), Outcome: map[bool]string{true: "三段都没有商用授权。", false: "None of the three allows commercial use."}[lang == i18n.ZH]},
							{TaskID: "p3", Title: map[bool]string{true: "发布页的文案", false: "Words for the launch page"}[lang == i18n.ZH], Project: "nowledge-site", Attention: protocol.Done, UpdatedAt: ago(21), Hit: &protocol.PastHit{Field: "said", Text: map[bool]string{true: "把 wrapped 那一屏放到最前面", false: "put the wrapped screen first"}[lang == i18n.ZH]}}}}})
					}
					goingSettle(tt)
					tt.Advance(time.Second) // the ground's change of appearance and the page have landed
					goingSettle(tt)
					if screen == "menu" {
						if err := tt.Click(app.L.T("task.more")); err != nil {
							t.Fatal(err)
						}
						goingSettle(tt)
						tt.Advance(time.Second)
					}
					goingSettle(tt)
					goingShot(t, tt, filepath.Join(dir, fmt.Sprintf("%s-%d-%s-%s.png", screen, w, lang, map[bool]string{false: "light", true: "dark"}[dark])), nil)
				}
			}
		}
	}
}

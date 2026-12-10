package views

// D984 (#669): a task's card whose Go pushes its branch and opens a PR. Before, the home gave it a
// ten-minute Go default even with another AI's finding still open on it, and the card counted
// down to opening the PR. Now the home sends it with no default (Hold, no time), and a card an
// older home wrote with a Go default is held at the door: either way the card says it waits for
// the person, with no countdown ring.
import (
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// ogApp: the #669 card. old: as an older home wrote it (a Go default in ten minutes); else as the
// home writes it now (Hold, no time). left: another AI's finding still open on it; else no look
// read it.
func ogApp(t *testing.T, lang i18n.Lang, old, left bool) (*App, string, string) {
	t.Helper()
	app, _ := iaApp(t, lang)
	app.LocaleFixed = true
	zh := lang == i18n.ZH
	say := func(z, e string) string {
		if zh {
			return z
		}
		return e
	}
	now := time.Now().UTC()
	at := func(min int) string { return now.Add(time.Duration(min-1) * time.Minute).Format(time.RFC3339) }
	title := say("修 Windows 下跑不起来的问题", "Fix Ducter not starting on Windows")
	msg := say("Windows 那边改好了，测试都过了。要把分支推上去并开 PR 吗？", "The Windows fix is in and the tests pass. Shall I push the branch and open the PR?")
	d := protocol.Decision{DecisionID: "d1", TaskID: "t1", Question: say("现在把分支推上去并开 PR 吗？", "Push the branch and open the PR now?"), GoLabel: say("推上去并开 PR", "Push and open PR"), DefaultOption: "hold", Reversible: true}
	if old {
		d.DefaultOption = "go"
		d.DefaultAt = now.Add(9 * time.Minute).Format(time.RFC3339)
	}
	if left {
		d.Look = &protocol.DecisionLook{By: "claude-code", Left: []string{say("packages/core：Windows 下起不来的根因还没修，只绕过了一处路径拼接", "packages/core: the root cause on Windows isn't fixed; one path join is only worked around")}}
	}
	evs := []protocol.LogEvent{
		protocol.NewEvent(1, at(0), "default", "channel", protocol.OriginUser, protocol.KindUserMsg, protocol.UserMsg{Text: say("看看 Windows 上为什么起不来，修好开个 PR", "Find out why it won't start on Windows, fix it and open a PR")}),
		protocol.NewEvent(2, at(0), "default", "channel", protocol.OriginSystem, protocol.KindTaskOpen, protocol.TaskOpen{TaskID: "t1", Title: title, Brief: title, Place: protocol.Place{Kind: "none"}}),
		protocol.NewEvent(3, at(1), "default", "channel", protocol.OriginSystem, protocol.KindDecision, d),
		protocol.NewEvent(4, at(1), "default", "channel", protocol.OriginPartner, protocol.KindAIMsg, protocol.AIMsg{Text: msg, ReplyTo: 1, DecisionID: "d1"}),
	}
	app.Receive(protocol.ServerFrame{T: "events", Events: evs})
	needs := protocol.TaskTruth{State: protocol.TruthNeedsYou, Needs: "question", WaitsFor: d.Question}
	tasks := []protocol.TaskCard{{TaskID: "t1", Title: title, Attention: protocol.NeedsYou, Residency: protocol.Parked, PendingDecisionID: "d1", Truth: &needs}}
	truth := protocol.OnHandTruth{NeedsYou: []protocol.TruthItem{{TaskTruth: needs, TaskID: "t1"}}, AsOf: 4}
	app.Receive(protocol.ServerFrame{T: "on_hand", OnHand: &protocol.OnHand{Tasks: tasks, Truth: &truth, OpenAsks: &protocol.OpenAsks{IDs: []string{"d1"}, AsOf: 4}, Waiters: []protocol.Waiter{}}})
	return app, msg, d.GoLabel
}

// ogFind: the box of the first drawn text containing s.
func ogFind(tt *ui.Tester, s string) (ui.Rect, bool) {
	for _, x := range tt.Texts() {
		if strings.Contains(x, s) {
			return tt.Find(x)
		}
	}
	return ui.Rect{}, false
}

func TestOutwardGoCardWaits(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		for _, old := range []bool{false, true} {
			for _, left := range []bool{false, true} {
				app, _, _ := ogApp(t, lang, old, left)
				tt := ui.NewTesterWith(app.View, 1400, 900, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
				tt.Frame()
				tt.Frame()
				if !hasText(tt, app.L.T("decision.default.hold")) {
					t.Errorf("%s old=%v left=%v: the card does not say it waits for the person: %q", lang, old, left, tt.Texts())
				}
				// No countdown: no "in N min" sentence (decision.default.go* is the only one that names minutes).
				for _, x := range tt.Texts() {
					if strings.Contains(x, "分钟后") || strings.Contains(x, " min ") || strings.Contains(x, " in 9 min") {
						t.Errorf("%s old=%v left=%v: a countdown on a held outward card: %q", lang, old, left, x)
					}
				}
			}
		}
	}
}

// The shots, before and after: run this file in a checkout of main for "before" (the old card, as
// that home wrote it and that Mac drew it) and here for "after". Run:
//
//	OG_TAG=after DUCTER_SHOTS_DIR=$PWD/../../.shots/outward-go go test ./internal/views -run TestOutwardGoShots
func TestOutwardGoShots(t *testing.T) {
	dir := os.Getenv("DUCTER_SHOTS_DIR")
	if dir == "" {
		t.Skip("DUCTER_SHOTS_DIR not set")
	}
	tag := os.Getenv("OG_TAG")
	if tag == "" {
		tag = "after"
	}
	if err := os.MkdirAll(dir, 0o755); err != nil {
		t.Fatal(err)
	}
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		for _, left := range []bool{true, false} {
			kase := "unread"
			if left {
				kase = "left"
			}
			for _, w := range []int{1000, 1400} {
				for _, dark := range []bool{false, true} {
					paper := "light"
					if dark {
						paper = "dark"
					}
					// Before: what the old home sent (a Go default). After: what the home sends now.
					app, _, goLabel := ogApp(t, lang, tag == "before", left)
					tt := ui.NewTesterWith(app.View, w, 900, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
					tt.SetScale(2)
					tt.SetDark(dark)
					tt.Frame()
					tt.Frame()
					base := fmt.Sprintf("mac-%s-%s-%d-%s-%s", tag, kase, w, paper, langName(lang))
					writeSubjectShot(t, filepath.Join(dir, base+".png"), tt.Image())
					mark := "改好了"
					if lang == i18n.EN {
						mark = "fix is in"
					}
					m, ok1 := ogFind(tt, mark)
					g, ok2 := ogFind(tt, goLabel)
					if ok1 && ok2 {
						x0, y0 := min(m.X, g.X), min(m.Y, g.Y)
						x1, y1 := max(m.X+m.W, g.X+g.W, min(m.X, g.X)+540), max(m.Y+m.H, g.Y+g.H)+56
						cropSubjectCard(t, filepath.Join(dir, base+"-crop.png"), tt.Image(), ui.Rect{X: x0, Y: y0, W: x1 - x0, H: y1 - y0}, 2)
					} else {
						t.Logf("%s: no crop (%v %v): %q", base, ok1, ok2, tt.Texts())
					}
				}
			}
		}
	}
}

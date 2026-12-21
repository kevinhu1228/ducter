package views

import (
	"fmt"
	"os"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"
	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// #819 review shots: the task page with a tall question docked above its composer.
func TestAskDockShots(t *testing.T) {
	if os.Getenv("DUCTER_SHOTS") == "" {
		t.Skip("DUCTER_SHOTS not set")
	}
	long := map[i18n.Lang]string{
		i18n.ZH: "这周的积压 issue 有 37 个，我先按仓库和类型分好了。动手前想跟你定几件事：查哪些仓库、哪几类要处理、处理完要不要顺手关掉、还有没有要我特别留意的。下面每一项都可以改，不选的我就按最保守的来。",
		i18n.EN: "There are 37 issues in this week's backlog, already sorted by repository and kind. Before I start, a few things to settle: which repositories, which kinds to handle, whether to close them once handled, and anything I should watch for. Each one can change; what you leave I'll take the most careful way.",
	}
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		for _, sz := range [][2]int{{1150, 760}, {1000, 560}} {
			app, _ := formApp(t, lang)
			w := formWordsOf(lang)
			now := time.Now().UTC().Format(time.RFC3339)
			form := &protocol.TaskForm{Submit: w.send, Fields: []protocol.FormField{
				{ID: "scope", Kind: "one", Label: w.scope, Options: []string{"mem", "ducter", "flow", "neo-corp"}},
				{ID: "kinds", Kind: "many", Label: w.kinds, Options: []string{"bug", "feature", "question", "docs", "ci", "infra"}},
				{ID: "close", Kind: "switch", Label: w.close, Value: false},
				{ID: "close2", Kind: "switch", Label: w.close + " (2)", Value: true},
				{ID: "note", Kind: "text", Label: w.note},
			}}
			app.Receive(protocol.ServerFrame{T: "events", Events: []protocol.LogEvent{
				protocol.NewEvent(6, now, "default", "channel", protocol.OriginSystem, protocol.KindDecision, protocol.Decision{DecisionID: "d2", TaskID: "t1", Question: long[lang], GoLabel: w.send, DefaultOption: "hold", Form: form}),
			}})
			app.Route, app.TaskID = RouteTask, "t1"
			tt := ui.NewTesterWith(app.View, sz[0], sz[1], ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
			tt.SetScale(2)
			for _, mode := range []string{"light", "dark"} {
				app.Local.SetAppearance(mode)
				for i := 0; i < 4; i++ {
					tt.Frame()
					tt.Advance(400 * time.Millisecond)
				}
				shotTester(t, tt, fmt.Sprintf("askdock-%dx%d-%s-%s-top", sz[0], sz[1], lang, mode))
				tt.Scroll(float32(sz[0])/2, float32(sz[1])-220, 0, 900)
				for i := 0; i < 4; i++ {
					tt.Frame()
					tt.Advance(400 * time.Millisecond)
				}
				shotTester(t, tt, fmt.Sprintf("askdock-%dx%d-%s-%s-bottom", sz[0], sz[1], lang, mode))
				tt.Scroll(float32(sz[0])/2, float32(sz[1])-220, 0, -900)
			}
		}
	}
}

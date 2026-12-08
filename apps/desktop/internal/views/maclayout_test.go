package views

import (
	"encoding/json"
	"fmt"
	"image/png"
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/client"
	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
	"github.com/wey-gu/ducter/apps/desktop/internal/store"
)

// maclayoutApp is the author's 2026-12-08 screens as a fixture: a working task on
// Antigravity (Gemini 3.1 Pro, high, its context at a quarter) with a long run of
// steps and one under way, a task quiet for three days, and a PR-minding Auto whose
// end was given as its whole rules paragraph.
func maclayoutApp(t *testing.T, lang i18n.Lang) *App {
	t.Helper()
	app, _ := iaApp(t, lang)
	app.Status = client.Connected
	app.LocaleFixed = true
	app.Media = newFakeHome(t)
	ctxUI.askedU, ctxUI.memo = map[string]time.Time{}, map[*store.Task]meterMemo{}
	zh := lang == i18n.ZH
	w := func(z, e string) string {
		if zh {
			return z
		}
		return e
	}
	now := time.Now()
	ago := func(d time.Duration) string { return now.Add(-d).UTC().Format(time.RFC3339) }
	place := protocol.Place{Kind: "repo", Device: "local", RepoPath: "/Users/someone/dev/mem", Branch: "ducter/wrapped-2026", BaseBranch: "main"}
	title := w("用真实 Vault 做完整 Wrapped 2026：年度统计、故事与稀疏记录版", "Build the full Wrapped 2026 from the real Vault: the year's stats, the stories and a sparse-records version")
	redo := w("重做 Wrapped 年度洞察与桌面设计，核算落地成本", "Redo the Wrapped year insights and the desktop design, and cost the build")
	cards := []protocol.TaskCard{
		{TaskID: "t_wrap", Title: title, Project: "mem", Place: place, Harness: "antigravity", Model: "gemini-3.1-pro", Effort: "high",
			Attention: protocol.Working, OpenedAt: ago(29 * time.Minute), UpdatedAt: ago(time.Minute)},
		{TaskID: "t_redo", Title: redo, Project: "mem", Place: place, Harness: "claude-code", Attention: protocol.Blocked,
			OpenedAt: ago(80 * time.Hour), UpdatedAt: ago(74 * time.Hour), Truth: &protocol.TaskTruth{State: protocol.TruthWaiting, Since: ago(74 * time.Hour)},
			LastReport: &protocol.Report{State: "blocked", Summary: w("2026 Wrapped v17 已以 v15.1 摄影与棉纸质感为基线重做，等你看过再定落地成本。", "Wrapped v17 is redone on v15.1's photography and cotton-paper look; the build cost waits for your look.")}},
	}
	rules := w("对接手的 Mem PR 主动维护到可合并：逐条读取 change request、行内和普通评论，对照最新代码，缺的修改自己修、测试并推送；CI 失败主动排查。所有要求落实并经独立复核后，在最新版本尚未发过时自行评论 /lgtm 一次。不以此替代原评审者批准，不自行合并；达到可合并后回信。",
		"Keep each Mem PR handed over mergeable: read every change request, inline and plain comment against the newest code, make the missing changes yourself, test and push; look into failing CI. Once every ask is met and independently checked, comment /lgtm once on the newest version. Never in place of the original reviewer's approval, never merge; write back when it is mergeable.")
	keep := protocol.KeepSheet{ID: "kp_babysit", Title: "Nowledge Mem PR Babysitter", Life: "on", Run: "perItem",
		Wakes: []protocol.KeepWake{{Kind: "arrives"}}, End: &protocol.KeepEnd{Sentence: rules}, RoundsRun: 14, Since: ago(5 * 24 * time.Hour),
		Items: []protocol.KeepItem{
			{TaskID: "t_pr1", Title: w("记忆搜索的分页修复", "Fix paging in memory search"), At: "work", PR: "nowledge-co/mem#12399"},
			{TaskID: "t_pr2", Title: w("Bridge 本地与云端一致", "Bridge Local and Cloud parity"), At: "rest", PR: "nowledge-co/mem#12411"},
		}}
	app.Receive(protocol.ServerFrame{T: "on_hand", OnHand: &protocol.OnHand{Tasks: cards, Keeps: []protocol.KeepSheet{keep}}})

	n := int64(100)
	ts := protocol.TaskStream("t_wrap")
	at := func(d time.Duration, body protocol.TaskEvent) protocol.LogEvent {
		n++
		body.TaskID = "t_wrap"
		return protocol.NewEvent(n, now.Add(-d).UTC().Format(time.RFC3339Nano), "default", ts, protocol.OriginTask, protocol.KindTaskEvent, body)
	}
	ok := true
	raw := func(v any) json.RawMessage { b, _ := json.Marshal(v); return b }
	tool := func(d time.Duration, name string, in any, done bool) protocol.LogEvent {
		var good *bool
		if done {
			good = &ok
		}
		return at(d, protocol.TaskEvent{Role: "tool", Tool: &protocol.ToolCall{Name: name, Input: raw(in), OK: good}})
	}
	m := time.Minute
	evs := []protocol.LogEvent{
		protocol.NewEvent(n, now.Add(-29*m).UTC().Format(time.RFC3339Nano), "default", ts, protocol.OriginPartner, protocol.KindTaskOpen,
			protocol.TaskOpen{TaskID: "t_wrap", Title: title, Harness: "antigravity", Model: "gemini-3.1-pro", Place: place, Brief: title}),
		tool(9*m, "Bash", map[string]string{"command": "mkdir -p v4/cmp"}, true),
		tool(8*m, "Edit", map[string]string{"file_path": "/Users/someone/dev/mem/annual-2026-slides.html"}, true),
		tool(8*m, "Read", map[string]string{"file_path": "/Users/someone/dev/mem/annual-2026-slides.html"}, true),
		tool(7*m, "Bash", map[string]string{"command": "python3 scripts/bundle_html.py annual-2026-slides.html out/slides/nowledge-wrapped-2026.html --inline-fonts"}, true),
		tool(6*m, "Bash", map[string]string{"command": `H="$PWD/out/slides/nowledge-wrapped-2026.html"; open -g "$H"`}, true),
		at(5*m, protocol.TaskEvent{Role: "assistant", Text: w("正在离线渲染全部桌面端、手机端、少量版页面截图及导出卡片 PNG，完成后逐张审阅并做精细打磨。", "Rendering every desktop, phone and sparse-version page and the exported card PNGs offline; then I review each one and polish.")}),
		tool(4*m, "Edit", map[string]string{"file_path": "/Users/someone/dev/mem/annual-2026-slides.html"}, true),
		tool(3*m, "Bash", map[string]string{"command": "python3 - <<'EOF'\nprint(1)\nEOF"}, true),
		tool(2*time.Second, "Bash", map[string]string{"command": "# 1. Check private view fit metrics (numbers only, no text/screenshots) across every page\npython3 scripts/fit.py"}, false),
		at(time.Second, protocol.TaskEvent{Role: "system", Raw: []byte(`{"kind":"context","contextTokens":250000,"contextWindow":1000000,"compactAt":900000}`)}),
	}
	app.Receive(protocol.ServerFrame{T: "events", Events: evs})
	app.Receive(protocol.ServerFrame{T: "task_new_options", Models: []protocol.AgentModels{{Harness: "antigravity", From: "live", Models: []protocol.ModelChoice{
		{ID: "gemini-3.1-pro", Label: "Gemini 3.1 Pro", Default: true, Efforts: []string{"low", "medium", "high"}, DefaultEffort: "high"},
		{ID: "gemini-3.1-flash", Label: "Gemini 3.1 Flash", Efforts: []string{"low", "medium", "high"}, DefaultEffort: "medium"},
	}}}})
	return app
}

// D-PENDING-MACLAYOUT: the opened task's composer row stands on one centre line with the
// model's name whole, the hints giving way first; the step under way keeps its verb whole;
// a quiet wait with nothing to look at keeps its time at the sheet's right edge; an Auto's
// card leaves a rule given as its end to its page and still says a short testable end.
func TestMacLayout(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		for _, width := range []int{1000, 1400} {
			app := maclayoutApp(t, lang)
			app.OpenTask("t_wrap")
			tt := ui.NewTesterWith(app.View, width, 900, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
			tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
			tt.Frame()
			tt.Frame()
			centre := func(s string) float32 {
				r, ok := tt.Find(s)
				if !ok {
					t.Fatalf("%s %d: no %q in the row: %q", lang, width, s, tt.Texts())
				}
				return r.Y + r.H/2
			}
			model := centre("Gemini 3.1 Pro")
			for _, s := range []string{"25%", app.L.T("task.action.pause"), app.L.T("composer.send"), app.L.T("media.add")} {
				if d := centre(s) - model; d < -1 || d > 1 {
					t.Fatalf("%s %d: %q stands %.1f off the row's centre line", lang, width, s, d)
				}
			}
			if hasText(tt, app.L.T("composer.hint.slash")) {
				t.Fatalf("%s %d: the hints stayed while the row had no room for them", lang, width)
			}
			// The running step's verb whole beside its long command.
			if !hasText(tt, map[i18n.Lang]string{i18n.ZH: "在跑", i18n.EN: "Running"}[lang]) {
				t.Fatalf("%s %d: the running step's verb is cut: %q", lang, width, tt.Texts())
			}

			app.Route = RouteOnHand
			tt.Frame()
			tt.Frame()
			if app.oh.actsCol {
				t.Fatalf("%s %d: an action column stands with no action in it", lang, width)
			}
			ago, ok1 := tt.Find(map[i18n.Lang]string{i18n.ZH: "3 天前", i18n.EN: "3 d ago"}[lang])
			title, ok2 := tt.Find(app.S.Task("t_redo").Title())
			if !ok1 || !ok2 || ago.X+ago.W < title.X+title.W-24 { // the row: its time within its right padding
				t.Fatalf("%s %d: the quiet row's time is not at its right edge: %v %v %q", lang, width, ago, title, tt.Texts())
			}
			k := &app.S.OnHand.Keeps[0]
			if hasText(tt, k.End.Sentence) {
				t.Fatalf("%s %d: the Auto's rule stands on its card as its end", lang, width)
			}
			short := map[i18n.Lang]string{i18n.ZH: "#12399 合并时结束", i18n.EN: "Ends when #12399 merges"}[lang]
			k.End.Sentence = short
			tt.Frame()
			if !hasText(tt, short) {
				t.Fatalf("%s %d: a short testable end is not on the card: %q", lang, width, tt.Texts())
			}
		}
	}
}

// TestMacLayoutShots writes the composer row, the Tasks overview and the step list at 800,
// 1000 and 1400, zh and en, light and dark: DUCTER_MACLAYOUT_SHOTS=<dir>.
func TestMacLayoutShots(t *testing.T) {
	dir := os.Getenv("DUCTER_MACLAYOUT_SHOTS")
	if dir == "" {
		t.Skip("DUCTER_MACLAYOUT_SHOTS=<dir> to write the shots")
	}
	if err := os.MkdirAll(dir, 0o755); err != nil {
		t.Fatal(err)
	}
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		for _, width := range []int{800, 1000, 1400} {
			for _, view := range []string{"task", "tasks"} {
				app := maclayoutApp(t, lang)
				if view == "task" {
					app.OpenTask("t_wrap")
				} else {
					app.Route = RouteOnHand
				}
				tt := ui.NewTesterWith(app.View, width, 900, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
				tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
				tt.SetScale(2) // read at 2x, as the author reads them
				for _, dark := range []bool{false, true} {
					tt.SetDark(dark)
					tt.Frame()
					tt.Advance(time.Second)
					tt.Frame()
					tt.Frame()
					paper := map[bool]string{false: "light", true: "dark"}[dark]
					f, err := os.Create(filepath.Join(dir, fmt.Sprintf("%s-%s-%d-%s.png", view, lang, width, paper)))
					if err != nil {
						t.Fatal(err)
					}
					if err := png.Encode(f, tt.Image()); err != nil {
						t.Fatal(err)
					}
					f.Close()
				}
			}
		}
	}
}

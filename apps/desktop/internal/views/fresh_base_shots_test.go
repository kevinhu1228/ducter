package views

import (
	"encoding/json"
	"fmt"
	"image/png"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// D-PENDING-MERGEDBASE: the opened task after "also add X" days after its PR
// merged: before (nothing said, the old branch), after (one line: carrying on
// from the latest main), and kept (uncommitted changes, nothing reset). zh and
// en, light and dark, at 1150 and 1400.
//
//	DUCTER_FRESHBASE_SHOTS=1 go test ./internal/views -run FreshBaseShots
func TestFreshBaseShots(t *testing.T) {
	if os.Getenv("DUCTER_FRESHBASE_SHOTS") == "" {
		t.Skip("DUCTER_FRESHBASE_SHOTS not set")
	}
	root := os.Getenv("DUCTER_SHOTS_DIR")
	if root == "" {
		root = filepath.Join("..", "..", "..", "..", ".shots")
	}
	dir := filepath.Join(root, "merged-base", "mac")
	if err := os.MkdirAll(dir, 0o755); err != nil {
		t.Fatal(err)
	}
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		for _, stage := range []string{"before", "after", "kept"} {
			for _, dark := range []bool{false, true} {
				for _, w := range []int{1150, 1400} {
					app, _ := iaApp(t, lang)
					app.LocaleFixed = true
					evs := freshBaseEvents(lang, stage)
					app.Receive(protocol.ServerFrame{T: "events", Events: evs})
					app.OpenTask("t-login")
					app.Receive(protocol.ServerFrame{T: "task_history", TaskID: "t-login", Events: evs})
					tt := ui.NewTesterWith(app.View, w, 900, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
					tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
					tt.SetDark(dark)
					tt.Frame()
					tt.Advance(time.Second)
					tt.Frame()
					paper := "light"
					if dark {
						paper = "dark"
					}
					if stage != "before" {
						want := app.noteLine(&Block{Say: map[string]string{"after": "fresh_base", "kept": "fresh_base_kept"}[stage], Name: "main"})
						if !strings.Contains(texts(tt), want) {
							t.Errorf("%s %s: the line %q isn't on the task: %q", lang, stage, want, texts(tt))
						}
					}
					f, err := os.Create(filepath.Join(dir, fmt.Sprintf("%s-%s-%s-%d.png", stage, lang, paper, w)))
					if err != nil {
						t.Fatal(err)
					}
					_ = png.Encode(f, tt.Image())
					f.Close()
				}
			}
		}
	}
}

func freshBaseEvents(lang i18n.Lang, stage string) []protocol.LogEvent {
	l := func(zh, en string) string {
		if lang == i18n.ZH {
			return zh
		}
		return en
	}
	day := func(d, m int) string {
		return time.Now().Add(time.Duration(d)*24*time.Hour + time.Duration(m)*time.Minute).UTC().Format(time.RFC3339)
	}
	stream := protocol.TaskStream("t-login")
	branch := "ducter/login-redirect"
	if stage == "after" {
		branch = "ducter/login-redirect-2"
	}
	open := func(b string) protocol.TaskOpen {
		return protocol.TaskOpen{TaskID: "t-login", Title: l("登录后跳回原来的页面", "Return to the page you were on after sign-in"), Project: "mem", Harness: "claude-code", Model: "opus",
			Brief: l("登录以后跳回登录前所在的页面，别总回首页", "After sign-in, go back to the page you were on, not the home page"),
			Place: protocol.Place{Kind: "repo", Device: "MacBook", RepoPath: "~/code/mem", Branch: b, BaseBranch: "main"}}
	}
	evs := []protocol.LogEvent{
		protocol.NewEvent(201, day(-3, 0), "default", stream, protocol.OriginSystem, protocol.KindTaskOpen, open("ducter/login-redirect")),
		protocol.NewEvent(202, day(-3, 2), "default", stream, protocol.OriginTask, protocol.KindTaskEvent, protocol.TaskEvent{TaskID: "t-login", Role: "assistant",
			Text: l("登录前记下当前地址，登录成功后跳回去；加了两个测试。", "Sign-in now keeps the page you were on and returns there; two tests added.")}),
		protocol.NewEvent(203, day(-3, 9), "default", stream, protocol.OriginTask, protocol.KindReport, protocol.Report{TaskID: "t-login", State: "done",
			Summary:  l("改好了，开了 PR #412。", "Done, and opened PR #412."),
			Evidence: []protocol.EvidenceRef{{Kind: "test", Label: l("测试都过了", "Tests pass"), Ref: "bun test: 214 pass"}}}),
		protocol.NewEvent(204, day(-3, 9), "default", stream, protocol.OriginSystem, protocol.KindTaskState, protocol.TaskState{TaskID: "t-login", Attention: protocol.Done, Residency: protocol.Parked}),
		protocol.NewEvent(205, day(0, -2), "default", stream, protocol.OriginUser, protocol.KindTaskEvent, protocol.TaskEvent{TaskID: "t-login", Role: "user", From: "user",
			Text: l("再加一个：退出登录也回到原来的页面。", "Also: signing out should go back to the page you were on too.")}),
	}
	seq := int64(206)
	if stage == "after" {
		evs = append(evs, protocol.NewEvent(seq, day(0, -2), "default", stream, protocol.OriginSystem, protocol.KindTaskOpen, open(branch)))
		seq++
		evs = append(evs, protocol.NewEvent(seq, day(0, -2), "default", stream, protocol.OriginSystem, protocol.KindTaskEvent, protocol.TaskEvent{TaskID: "t-login", Role: "system", From: "runner",
			Text: "its earlier work was merged; carrying on from origin/main as it is now (8c1f2e0) on a new branch ducter/login-redirect-2",
			Raw:  json.RawMessage(`{"freshBase":{"branch":"ducter/login-redirect-2","was":"ducter/login-redirect","base":"main","at":"8c1f2e0","merged":true}}`)}))
		seq++
	}
	if stage == "kept" {
		evs = append(evs, protocol.NewEvent(seq, day(0, -2), "default", stream, protocol.OriginSystem, protocol.KindTaskEvent, protocol.TaskEvent{TaskID: "t-login", Role: "system", From: "runner",
			Text: "its earlier work is already in origin/main, but its working copy was kept as it is (uncommitted); nothing was reset",
			Raw:  json.RawMessage(`{"freshBase":{"kept":"uncommitted","branch":"ducter/login-redirect","base":"main","merged":true}}`)}))
		seq++
	}
	evs = append(evs,
		protocol.NewEvent(seq, day(0, -1), "default", stream, protocol.OriginTask, protocol.KindTaskEvent, protocol.TaskEvent{TaskID: "t-login", Role: "assistant",
			Text: l("好，退出登录也记下当前页面，回来时跳回去。", "Right: signing out keeps the page too, and returns there.")}),
		protocol.NewEvent(seq+1, day(0, -1), "default", stream, protocol.OriginSystem, protocol.KindTaskState, protocol.TaskState{TaskID: "t-login", Attention: protocol.Working, Residency: protocol.Hot}),
	)
	return evs
}

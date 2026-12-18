package views

import (
	"fmt"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"
	"github.com/wey-gu/ducter/apps/desktop/internal/client"
	"github.com/wey-gu/ducter/apps/desktop/internal/hints"
	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// D1077 (#675): a task asks a few settings at once, as a form on its question
// card (the web's demo-task-form.ts, the same words): Send waits for the
// pick-one fields, carries the values once, and the sent card shows them.
//
//	DUCTER_SHOTS=1 DUCTER_SHOTS_DIR=<repo>/.shots/task-form/mac go test ./internal/views -run TaskForm

type formWords struct{ q, scope, one, kinds, k1, k2, close, note, send, typed string }

func formWordsOf(lang i18n.Lang) formWords {
	if lang == i18n.ZH {
		return formWords{"这次 issue 清理开始前，有几件事要你定。", "查哪些仓库", "mem 和 ducter", "要哪些", "bug", "使用问题", "重复的直接关掉，留一句指向原 issue", "还有什么要注意", "开始清理", "带 P0 标签的先别动"}
	}
	return formWords{"Before this issue sweep starts, a few things are yours to set.", "Which repositories", "mem and ducter", "Which kinds", "Bugs", "Questions", "Close duplicates, with a line pointing to the original", "Anything to watch for", "Start the sweep", "Leave anything labelled P0 alone"}
}

func formApp(t *testing.T, lang i18n.Lang) (*App, *[]any) {
	t.Helper()
	w := formWordsOf(lang)
	opts := map[i18n.Lang][2][]string{
		i18n.ZH: {{"只查 mem", "mem 和 ducter", "全部 4 个"}, {"bug", "功能请求", "使用问题", "文档"}},
		i18n.EN: {{"Only mem", "mem and ducter", "All 4"}, {"Bugs", "Feature requests", "Questions", "Docs"}},
	}[lang]
	form := &protocol.TaskForm{Submit: w.send, Fields: []protocol.FormField{
		{ID: "scope", Kind: "one", Label: w.scope, Options: opts[0]},
		{ID: "kinds", Kind: "many", Label: w.kinds, Options: opts[1]},
		{ID: "close", Kind: "switch", Label: w.close, Value: false},
		{ID: "note", Kind: "text", Label: w.note},
	}}
	app, sent := iaApp(t, lang)
	app.LocaleFixed = true
	app.Status = client.Connected
	app.Local = hints.Open(t.TempDir())
	now := time.Now().UTC().Format(time.RFC3339)
	title := map[i18n.Lang]string{i18n.ZH: "清理本周积压的 issue", i18n.EN: "Sweep this week's issue backlog"}[lang]
	evs := []protocol.LogEvent{
		protocol.NewEvent(2, now, "default", "channel", protocol.OriginSystem, protocol.KindTaskOpen, protocol.TaskOpen{TaskID: "t1", Title: title, Brief: "x", Place: protocol.Place{Kind: "none"}}),
		protocol.NewEvent(3, now, "default", "channel", protocol.OriginSystem, protocol.KindDecision, protocol.Decision{DecisionID: "d1", TaskID: "t1", Question: w.q, GoLabel: w.send, DefaultOption: "hold", Form: form}),
		protocol.NewEvent(4, now, "default", "channel", protocol.OriginPartner, protocol.KindAIMsg, protocol.AIMsg{Text: w.q, DecisionID: "d1"}),
	}
	app.Receive(protocol.ServerFrame{T: "events", Events: evs})
	app.Receive(protocol.ServerFrame{T: "on_hand", OnHand: &protocol.OnHand{Tasks: []protocol.TaskCard{{TaskID: "t1", Title: title, Attention: protocol.NeedsYou, Residency: protocol.Parked}}}})
	return app, sent
}

func formSendState(tt *ui.Tester, label string) (found, disabled bool) {
	for _, a := range tt.AccessAll() {
		if a.Role == ui.RoleButton && strings.HasPrefix(a.Name, label) {
			return true, a.Disabled
		}
	}
	return false, false
}

func TestTaskFormSendsOnce(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		w := formWordsOf(lang)
		app, sent := formApp(t, lang)
		tt := ui.NewTesterWith(app.View, 1000, 1400, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
		tt.Frame()
		tt.Frame()
		all := strings.Join(tt.Texts(), "\n")
		for _, s := range []string{w.scope, w.kinds, w.close, w.note} {
			if !strings.Contains(all, s) && !strings.Contains(all, autospace(s)) {
				t.Errorf("%s: the card lacks the field %q", lang, s)
			}
		}
		if found, off := formSendState(tt, w.send); !found || !off {
			t.Errorf("%s: Send %q before a pick: found %v, disabled %v (want disabled)", lang, w.send, found, off)
		}
		if err := tt.Click(w.one); err != nil {
			t.Fatalf("%s: %v", lang, err)
		}
		tt.Frame()
		if found, off := formSendState(tt, w.send); !found || off {
			t.Errorf("%s: Send after the pick: found %v, disabled %v (want enabled)", lang, found, off)
		}
		n := len(*sent)
		if err := tt.Click(w.send); err != nil {
			t.Fatalf("%s: %v", lang, err)
		}
		tt.Frame()
		var got *protocol.Decide
		for _, f := range (*sent)[n:] {
			if d, ok := f.(protocol.Decide); ok {
				got = &d
			}
		}
		if got == nil || got.Option != "reply" || got.Form == nil || (*got.Form)["scope"] != w.one {
			t.Fatalf("%s: Send sent %#v", lang, got)
		}
		// The home's answer: the values, and the card says them.
		vals := map[string]any{"scope": w.one, "kinds": []any{w.k1, w.k2}, "close": true, "note": w.typed}
		app.Receive(protocol.ServerFrame{T: "events", Events: []protocol.LogEvent{protocol.NewEvent(5, time.Now().UTC().Format(time.RFC3339), "default", "channel", protocol.OriginUser, protocol.KindDecisionResolved, protocol.DecisionResolved{DecisionID: "d1", Option: "reply", Text: "x", By: "user", Form: vals})}})
		tt.Frame()
		tt.Frame()
		all = strings.Join(tt.Texts(), "\n")
		for _, s := range []string{w.one, w.typed, app.L.T("form.sent")} {
			if !strings.Contains(all, s) && !strings.Contains(all, autospace(s)) {
				t.Errorf("%s: sent, the card lacks %q", lang, s)
			}
		}
		if found, _ := formSendState(tt, w.send); found {
			t.Errorf("%s: sent, Send is still there", lang)
		}
	}
}

func TestTaskFormShots(t *testing.T) {
	if os.Getenv("DUCTER_SHOTS") == "" {
		t.Skip("DUCTER_SHOTS not set")
	}
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		w := formWordsOf(lang)
		for _, width := range []int{1000, 1400} {
			for _, stage := range []string{"open", "filled", "sent"} {
				app, _ := formApp(t, lang)
				tt := ui.NewTesterWith(app.View, width, 900, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
				tt.SetScale(2)
				tt.Frame()
				if stage != "open" {
					_ = tt.Click(w.one)
					tt.Frame()
					_ = tt.Click(w.k1)
					tt.Frame()
					_ = tt.Click(w.k2)
					tt.Frame()
				}
				if stage == "sent" {
					app.Receive(protocol.ServerFrame{T: "events", Events: []protocol.LogEvent{protocol.NewEvent(5, time.Now().UTC().Format(time.RFC3339), "default", "channel", protocol.OriginUser, protocol.KindDecisionResolved, protocol.DecisionResolved{DecisionID: "d1", Option: "reply", Text: "x", By: "user", Form: map[string]any{"scope": w.one, "kinds": []any{w.k1, w.k2}, "close": true, "note": w.typed}})}})
				}
				for _, mode := range []string{"light", "dark"} {
					app.Local.SetAppearance(mode)
					for i := 0; i < 4; i++ {
						tt.Frame()
						tt.Advance(400 * time.Millisecond)
					}
					shotTester(t, tt, fmt.Sprintf("mac-form-%s-%d-%s-%s", stage, width, lang, mode))
				}
			}
		}
	}
}

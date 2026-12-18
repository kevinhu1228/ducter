package views

import (
	"encoding/json"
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

// D1010 (#675): a task's result as a verdict over folds, under the partner's
// words about the report (fixtures/rich.json's task-* cases, the same the web
// draws): read closed, opened in place by a press, nothing sent.
//
//	DUCTER_SHOTS=1 DUCTER_SHOTS_DIR=<repo>/.shots/sections/mac go test ./internal/views -run Sections

func sectionsApp(t *testing.T, lang i18n.Lang) (*App, *[]any) {
	t.Helper()
	data, err := os.ReadFile("../../../../packages/protocol/fixtures/rich.json")
	if err != nil {
		t.Fatal(err)
	}
	var f struct {
		Split []struct {
			Name string            `json:"name"`
			Text string            `json:"text"`
			UI   []protocol.RichUI `json:"ui"`
		} `json:"split"`
	}
	if err := json.Unmarshal(data, &f); err != nil {
		t.Fatal(err)
	}
	name := map[i18n.Lang]string{i18n.ZH: "task-home-zh", i18n.EN: "task-plan-en"}[lang]
	app, sent := iaApp(t, lang)
	app.Status = client.Connected
	app.Local = hints.Open(t.TempDir())
	ts := time.Now().UTC().Format(time.RFC3339Nano)
	var evs []protocol.LogEvent
	for _, c := range f.Split {
		if c.Name == name {
			evs = append(evs, protocol.NewEvent(1, ts, "default", "channel", protocol.OriginPartner, protocol.KindAIMsg, protocol.AIMsg{Text: c.Text, UI: c.UI}))
		}
	}
	if len(evs) != 1 {
		t.Fatalf("%s: no %s in the fixture", lang, name)
	}
	app.Receive(protocol.ServerFrame{T: "welcome", Persona: "default", PersonaName: "Ducter", HeadSeq: 1})
	app.Receive(protocol.ServerFrame{T: "events", Events: evs})
	return app, sent
}

func TestSectionsReadClosedOpenInPlace(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		app, sent := sectionsApp(t, lang)
		tt := ui.NewTesterWith(app.View, 1280, 1600, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
		tt.Frame()
		tt.Frame()
		all := strings.Join(tt.Texts(), "\n")
		w := map[i18n.Lang]struct{ verdict, label, tag, line, body, plain string }{
			i18n.ZH: {"放家里选 Mac mini：便宜，插着电一直开，不用管电池。", "Mac mini M4", "推荐", "¥4,499，插着电一直开", "16 GB 内存够跑 Ducter 和两个任务。", "- Mac mini M4（推荐）"},
			i18n.EN: {"Roll it out in stages: the safest, and only a day slower.", "Staged rollout", "Recommended", "10%, then 50%, then everyone over 3 days", "Each step waits for a clean day of errors.", "- Staged rollout (Recommended)"},
		}[lang]
		for _, s := range []string{w.verdict, w.label, w.tag, w.line} {
			if !strings.Contains(all, autospace(s)) && !strings.Contains(all, s) {
				t.Errorf("%s: closed, lacks %q", lang, s)
			}
		}
		if strings.Contains(all, w.plain) {
			t.Errorf("%s: the plain form shows beside its block", lang)
		}
		if strings.Contains(all, autospace(w.body)) || strings.Contains(all, w.body) {
			t.Errorf("%s: a fold's body shows before it is opened", lang)
		}
		n := len(*sent)
		if err := tt.Click(spoken(app.L, w.label, w.tag, w.line)); err != nil {
			if err2 := tt.Click(w.label); err2 != nil {
				t.Fatalf("%s: %v / %v", lang, err, err2)
			}
		}
		tt.Frame()
		all = strings.Join(tt.Texts(), "\n")
		if !strings.Contains(all, autospace(w.body)) && !strings.Contains(all, w.body) {
			t.Errorf("%s: opened, lacks its body %q", lang, w.body)
		}
		for _, f := range (*sent)[n:] {
			t.Errorf("%s: opening a fold sent %#v", lang, f)
		}
	}
}

func TestSectionsShots(t *testing.T) {
	if os.Getenv("DUCTER_SHOTS") == "" {
		t.Skip("DUCTER_SHOTS not set")
	}
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		label := map[i18n.Lang]string{i18n.ZH: "Mac mini M4", i18n.EN: "Staged rollout"}[lang]
		for _, width := range []int{1000, 1400} {
			app, _ := sectionsApp(t, lang)
			tt := ui.NewTesterWith(app.View, width, 900, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
			tt.SetScale(2)
			for _, open := range []bool{false, true} {
				if open {
					tt.Frame()
					_ = tt.Click(label)
				}
				for _, mode := range []string{"light", "dark"} {
					app.Local.SetAppearance(mode)
					for i := 0; i < 4; i++ {
						tt.Frame()
						tt.Advance(400 * time.Millisecond)
					}
					state := "closed"
					if open {
						state = "open"
					}
					shotTester(t, tt, fmt.Sprintf("mac-sections-%s-%d-%s-%s", state, width, lang, mode))
				}
				app.Local.SetAppearance("system")
			}
		}
	}
}

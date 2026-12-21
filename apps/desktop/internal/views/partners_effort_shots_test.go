package views

import (
	"os"
	"strings"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"
	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// D1085 (#771): 任务思考深度 / Tasks' effort. Settings › 伙伴 with 小玛's 改一下 open:
// 任务交给 then 任务思考深度 under it, at 1000 and 1400, light and dark, zh and en.
//
//	DUCTER_SHOTS=1 DUCTER_SHOTS_DIR=<repo>/.shots/effort-partner go test ./internal/views -run PartnerEffortShots
func TestPartnerEffortShots(t *testing.T) {
	if os.Getenv("DUCTER_SHOTS") == "" {
		t.Skip("DUCTER_SHOTS not set")
	}
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		app, _ := formApp(t, lang)
		app.S.Partners = []protocol.PartnerInfo{
			{ID: protocol.DefaultPartner, Name: "Ducter", Look: "sage"},
			{ID: "p_xm", Name: "小玛", Look: "apricot", About: map[i18n.Lang]string{i18n.ZH: "GTM 增长，写推文和落地页", i18n.EN: "GTM growth: posts and landing pages"}[lang], TaskAgent: "codex", TaskEffort: "high"},
		}
		app.S.Settings = &protocol.Settings{}
		app.openTab(TabPartner)
		p := app.S.Partners[1]
		tt := ui.NewTesterWith(app.View, 1000, 1600, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
		tt.SetScale(2)
		tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
		settle := func() {
			for i := 0; i < 6; i++ {
				tt.Frame()
				tt.Advance(300 * time.Millisecond)
			}
		}
		for _, w := range []int{1000, 1400} {
			tt.SetSize(w, 1600)
			app.partners.editing, app.partners.editName, app.partners.editAbout = p.ID, p.Name, p.About
			d302Both(t, app, tt, settle, "effort-partner-"+itoa(int64(w)), lang)
		}
	}
}

// The picker sits under 任务交给 for another partner only, sends a level or null, and says it back.
func TestPartnerEffortSource(t *testing.T) {
	src, err := os.ReadFile("partners_thinks.go")
	if err != nil {
		t.Fatal(err)
	}
	s := string(src)
	tasks := s[strings.Index(s, "func (a *App) tasksPick"):]
	if !strings.Contains(tasks[:strings.Index(tasks, "\n}\n")], "defer a.effortPick(c, p)") {
		t.Error("任务思考深度 sits right under 任务交给, with or without an agent to choose")
	}
	body := s[strings.Index(s, "func (a *App) effortPick"):]
	body = body[:strings.Index(body, "\n}\n")]
	for _, want := range []string{"TaskEffort: protocol.SameBrain{}", "TaskEffort: newTaskEfforts[i-1]", "said.partner.effort.same", "said.partner.effort\""} {
		if !strings.Contains(body, want) {
			t.Errorf("effortPick lacks %q", want)
		}
	}
}

package views

import (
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

// TestOneCardShots draws D1144's card at the composer in each state and
// D1145's GitHub row on a computer's card; 1000, 1150 and 1400, zh light and
// en dark, 2x. Evidence, not source (D75):
//
//	DUCTER_ONECARD_SHOTS=<dir> go test ./internal/views -run TestOneCardShots
func TestOneCardShots(t *testing.T) {
	dir := os.Getenv("DUCTER_ONECARD_SHOTS")
	if dir == "" {
		t.Skip("DUCTER_ONECARD_SHOTS not set")
	}
	if err := os.MkdirAll(dir, 0o755); err != nil {
		t.Fatal(err)
	}
	fit := protocol.CandidateReason{Kind: "fit"}
	left := func(f float64) *float64 { return &f }
	list := func(macWaits string) []protocol.Candidate {
		return []protocol.Candidate{
			{Harness: "codex", Current: true, Device: "local", DeviceName: "hel", Reason: protocol.CandidateReason{Kind: "current"}},
			{Harness: "claude-code", Model: "opus", Device: "local", DeviceName: "hel", Left: left(0.62), Reason: fit},
			{Harness: "pi", Device: "local", DeviceName: "hel", Blocked: "not_installed", Reason: fit},
			{Harness: "codex", Device: "dev_mac", DeviceName: "MacBook", Uses: "chrome", Widens: true, Waits: macWaits, Reason: fit},
			{Harness: "claude-code", Model: "opus", Device: "dev_mac", DeviceName: "MacBook", Uses: "chrome", Widens: true, Waits: macWaits, Reason: fit},
		}
	}
	for _, look := range []struct {
		lang i18n.Lang
		dark bool
	}{{i18n.ZH, false}, {i18n.EN, true}} {
		paper := map[bool]string{false: "light", true: "dark"}[look.dark]
		for _, w := range []int{1000, 1150, 1400} {
			shot := func(name string, set func(app *App)) {
				h := 860
				if strings.HasPrefix(name, "gh-") {
					h = 1900 // the whole card
				}
				app, _, _ := newTaskApp(t, look.lang)
				app.Local.SetAppearance(paper)
				tt := ui.NewTesterWith(app.View, w, h, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
				tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
				tt.SetDark(look.dark)
				tt.SetScale(2)
				app.Now = tt.Now
				tt.Frame()
				set(app)
				for i := 0; i < 6; i++ {
					tt.Frame()
					tt.Advance(200 * time.Millisecond)
				}
				f, err := os.Create(filepath.Join(dir, fmt.Sprintf("mac-%s-%d-%s-%s.png", name, w, look.lang, paper)))
				if err != nil {
					t.Fatal(err)
				}
				defer f.Close()
				if err := png.Encode(f, tt.Image()); err != nil {
					t.Fatal(err)
				}
			}
			card := func(devices, page string, then func(app *App)) func(app *App) {
				return func(app *App) {
					waits := ""
					if devices != "" {
						app.Receive(whereDevices(devices))
						if devices != "awake" {
							waits = devices
						}
					}
					app.OpenTask("t_asc")
					app.Receive(protocol.ServerFrame{T: "task_new_options", Models: append(codex062(), tuneModels()...)})
					app.openSwitch("t_asc")
					cs := list(waits)
					if devices == "" {
						cs = cs[:3]
						for i := range cs {
							cs[i].Device, cs[i].DeviceName = "", ""
						}
					}
					app.Receive(protocol.ServerFrame{T: "candidates", TaskID: "t_asc", Candidates: cs})
					app.ctune.page = page
					if then != nil {
						then(app)
					}
				}
			}
			draft := func(i int, m string) func(app *App) {
				return func(app *App) {
					cs := app.S.Candidates["t_asc"]
					app.ctune.draft = steerDraftOf(steerCurrent(cs), cs[i], m)
				}
			}
			shot("1-single", card("", "", nil))
			shot("2-many", card("awake", "", nil))
			shot("3-agents", card("awake", "agents", nil))
			shot("4-models", card("awake", "models", nil))
			shot("5-computers-asleep", card("asleep", "computers", nil))
			shot("6-draft-agent", card("awake", "", draft(1, "opus")))
			shot("7-draft-computer", card("awake", "", draft(3, "")))
			shot("8-switching", card("awake", "", func(app *App) {
				draft(3, "")(app)
				app.lo.switching, app.lo.switchingFor = "MacBook", "t_asc"
			}))
			shot("9-refused", card("awake", "", func(app *App) {
				draft(3, "")(app)
				app.Receive(protocol.ServerFrame{T: "action_result", TaskID: "t_asc", Action: "switch", Message: "x",
					MoveRefused: &protocol.MoveRefused{Why: "no_origin", To: "MacBook", From: "hel"}})
			}))
			shot("10-done", card("awake", "", func(app *App) {
				app.lo.switching, app.lo.switchingFor = "MacBook", "t_asc"
				app.Receive(protocol.ServerFrame{T: "action_result", TaskID: "t_asc", Action: "switch", OK: true})
			}))
			for _, s := range []struct {
				name string
				f    protocol.ServerFrame
			}{
				{"in", protocol.ServerFrame{State: "signed_in", Account: "octo-demo"}},
				{"out", protocol.ServerFrame{State: "signed_out"}},
				{"nogh", protocol.ServerFrame{State: "no_gh"}},
				{"old", protocol.ServerFrame{State: "old"}},
				{"code", protocol.ServerFrame{State: "code", Code: "AB12-CD34", URL: "https://github.com/login/device"}},
			} {
				s := s
				shot("gh-"+s.name, func(app *App) {
					app.Receive(whereDevices("awake"))
					app.OpenDevices()
					app.devState().sel = "local"
					f := s.f
					f.T = "git_login_state"
					if s.name == "code" {
						app.Receive(protocol.ServerFrame{T: "git_login_state", State: "signed_out"})
						app.startDevLogin("local")
						f.ClientID = app.ghr.login.cid
					}
					app.Receive(f)
				})
			}
		}
	}
}

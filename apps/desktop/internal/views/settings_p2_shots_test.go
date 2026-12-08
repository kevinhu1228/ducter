package views

// Settings P2 on the Mac: Partner's chevrons on one trailing edge and its partners' lines, Agent
// messaging's one count with pipx named, Memory held off with the shared switch's disabled form,
// Import's note under its heading, Chat apps' 连上, and Where it runs' never-connected phone and
// its devices line. Mac at 1000, zh and en, light and dark.
//
//	DUCTER_SETTINGS_P2_SHOTS=<.shots/settings-p2/{before,after}/mac> go test ./internal/views -run SettingsP2Shots -count=1
import (
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

func TestSettingsP2Shots(t *testing.T) {
	dir := os.Getenv("DUCTER_SETTINGS_P2_SHOTS")
	if dir == "" {
		t.Skip("DUCTER_SETTINGS_P2_SHOTS not set")
	}
	if err := os.MkdirAll(dir, 0o755); err != nil {
		t.Fatal(err)
	}
	panes := []struct {
		name, tab string
		seed      func(app *App, lg i18n.Lang)
	}{
		{"partner", TabPartner, func(app *App, lg i18n.Lang) {
			app.Receive(protocol.ServerFrame{T: "devices", Devices: []protocol.DeviceView{{ID: "local", Name: "Hetzner Server", Kind: "server", Home: true, State: protocol.DeviceAwake, AlwaysOn: true,
				Harnesses: []protocol.DeviceHarness{{Harness: "codex", Installed: true, LoggedIn: true, CanBePartner: true}, {Harness: "claude-code", Installed: true, LoggedIn: true, CanBePartner: true}}}}})
			app.Receive(protocol.ServerFrame{T: "partners", Shown: "default", Partners: d513Partners(lg)})
		}},
		{"peers", TabPeers, func(app *App, _ i18n.Lang) {
			f := settingsFrame()
			f.Mem = &protocol.MemView{State: "missing"}
			f.Settings.Peers = &protocol.Peers{Reach: "own", Trusted: []string{}, Muted: []string{}}
			f.OwnAgents = []string{"claude-code", "codex"}
			f.Bridge = &protocol.BridgeView{State: "install_mem", Home: "Hetzner Server", Need: "pipx", Cmd: "brew install pipx"}
			app.Receive(f)
		}},
		{"memory", TabMemory, func(app *App, _ i18n.Lang) {
			f := settingsFrame()
			f.Settings.Memory, f.Settings.MemoryPinned = false, true
			app.Receive(f)
		}},
		{"import", TabImport, func(app *App, _ i18n.Lang) {
			app.Receive(protocol.ServerFrame{T: "imports", Imports: &protocol.ImportsFrame{}})
		}},
		{"chats", TabChats, func(app *App, _ i18n.Lang) {
			app.Receive(protocol.ServerFrame{T: "channels", Channels: []protocol.ChannelView{{Kind: "telegram", State: "off"}, {Kind: "slack", State: "off"}}})
		}},
		{"run", TabRun, func(app *App, _ i18n.Lang) {
			app.Receive(protocol.ServerFrame{T: "devices", Reach: &protocol.Reach{Clients: []protocol.ReachClient{{ID: "c1", Name: "iPhone", Form: "ios", Platform: "ios"}}},
				Devices: []protocol.DeviceView{{ID: "local", Name: "Hetzner Server", Kind: "server", Home: true, State: protocol.DeviceAwake, AlwaysOn: true}}})
		}},
	}
	for _, lg := range []i18n.Lang{i18n.ZH, i18n.EN} {
		for _, dark := range []bool{false, true} {
			for _, p := range panes {
				p := p
				paper := map[bool]string{false: "light", true: "dark"}[dark]
				name := "mac-" + p.name + "-1000-" + map[i18n.Lang]string{i18n.ZH: "zh", i18n.EN: "en"}[lg] + "-" + paper
				t.Run(name, func(t *testing.T) {
					app, _ := iaApp(t, lg)
					app.Status = 2 // client.Connected
					app.Receive(settingsFrame())
					p.seed(app, lg)
					app.openTab(p.tab)
					tt := ui.NewTesterWith(app.View, 1000, 1400, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
					tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
					tt.SetDark(dark)
					for i := 0; i < 6; i++ {
						tt.Frame()
						tt.Advance(200 * time.Millisecond)
					}
					writePNG(t, filepath.Join(dir, name+".png"), tt.Image())
				})
			}
		}
	}
}

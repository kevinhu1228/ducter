package views

// Settings P1 on the Mac: the About pane's updates card, where the auto-update switch's line
// says only what it does while off, and a line to copy keeps its $ on the command's first line,
// the two centred together against Copy. Mac at 1000 and 1180, zh and en, light and dark.
//
//	DUCTER_SETTINGS_P1_SHOTS=<.shots/settings-p1/{before,after}/mac> go test ./internal/views -run SettingsP1Shots -count=1
import (
	"os"
	"path/filepath"
	"strconv"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

func TestSettingsP1Shots(t *testing.T) {
	dir := os.Getenv("DUCTER_SETTINGS_P1_SHOTS")
	if dir == "" {
		t.Skip("DUCTER_SETTINGS_P1_SHOTS not set")
	}
	if err := os.MkdirAll(dir, 0o755); err != nil {
		t.Fatal(err)
	}
	for _, lg := range []i18n.Lang{i18n.ZH, i18n.EN} {
		for _, dark := range []bool{false, true} {
			for _, w := range []int{1000, 1180} {
				paper := map[bool]string{false: "light", true: "dark"}[dark]
				lang := map[i18n.Lang]string{i18n.ZH: "zh", i18n.EN: "en"}[lg]
				name := "mac-about-" + strconv.Itoa(w) + "-" + lang + "-" + paper
				t.Run(name, func(t *testing.T) {
					app, _ := iaApp(t, lg)
					f := settingsFrame()
					f.Settings.AutoUpdate = false
					app.Receive(f)
					app.Receive(protocol.ServerFrame{T: "devices", Devices: []protocol.DeviceView{
						{ID: "local", Name: "Hetzner Server", Kind: "server", Home: true, State: protocol.DeviceAwake, Version: "0.1.195", Platform: "linux-x64",
							Update: &protocol.DeviceUpdate{Current: "0.1.195", Latest: "0.1.195", How: "self", CheckedAt: "2026-12-08T03:00:00Z"}},
						{ID: "w1", Name: "Source box", Kind: "server", State: protocol.DeviceAwake, Version: "0.1.194", Platform: "linux-x64",
							Update: &protocol.DeviceUpdate{Current: "0.1.194", Latest: "0.1.195", Available: true, How: "manual"}},
					}})
					app.openTab(TabAbout)
					tt := ui.NewTesterWith(app.View, w, 1400, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
					tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
					tt.SetDark(dark)
					for i := 0; i < 6; i++ {
						tt.Frame()
						tt.Advance(200 * time.Millisecond)
					}
					img := tt.Image()
					writePNG(t, filepath.Join(dir, name+".png"), img)
					if r, ok := findText(tt, "$"); ok {
						cropAround(t, img, w, 1400, r.X-120, r.Y-140, 760, 340, filepath.Join(dir, name+"-crop.png"))
					} else {
						t.Logf("no $ to crop (%s)", name)
					}
				})
			}
		}
	}
}

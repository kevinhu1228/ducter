package views

import (
	"os"
	"strings"
	"testing"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/theme"
)

// D-PENDING-SET8: the settings pass of 2026-12-07 on the Mac. The pose viewer stands on the theme's
// paper (ViewerScrim) with the theme's ink, as the web's; Contacts wears the clay set_contacts as its
// neighbours do; the waiting sign-in step's 去注册 ends its line; an edit says it changed.
func TestSettingsPass1207(t *testing.T) {
	read := func(f string) string {
		b, err := os.ReadFile(f)
		if err != nil {
			t.Fatal(err)
		}
		return string(b)
	}
	pv := read("poseview.go")
	if !strings.Contains(pv, "back.Background(t.ViewerScrim)") || strings.Contains(pv, "t.Lightbox") {
		t.Error("the pose viewer keeps the dark Lightbox instead of the theme's paper")
	}
	light, dark := theme.Pebble(), theme.PebbleDark()
	rgb := func(c ui.Color) [3]uint8 { return [3]uint8{c.R, c.G, c.B} }
	if rgb(light.ViewerScrim) != rgb(light.Bg) {
		t.Errorf("light ViewerScrim %v is not the paper %v", light.ViewerScrim, light.Bg)
	}
	if rgb(dark.ViewerScrim) == rgb(light.ViewerScrim) {
		t.Error("dark ViewerScrim is the light paper")
	}
	app := &App{T: light}
	if app.viewerInk(&viewerState{poses: &poseSet{}}) != light.Ink || app.viewerInk(&viewerState{}) != light.LightboxInk {
		t.Error("the viewer's marks: the theme's ink on a pose, cream on a picture")
	}
	if !strings.Contains(read("library.go"), `a.headRow(c, "lib-contacts", a.libTile(c, "contacts"),`) {
		t.Error("Contacts' head is not the clay set_contacts")
	}
	if !strings.Contains(read("memsetup.go"), "tail = func() {") {
		t.Error("去注册 does not end the waiting sign-in step's line")
	}
	af := read("autofill.go")
	if strings.Count(af, `a.L.T("said.af.changed"`) != 2 {
		t.Error("an edit of a sign-in and a card should each say said.af.changed")
	}
	for _, l := range []i18n.Lang{i18n.ZH, i18n.EN} {
		if !strings.Contains(i18n.New(l).T("said.af.changed", "X"), "X") {
			t.Errorf("%s said.af.changed lacks its name", l)
		}
	}
}

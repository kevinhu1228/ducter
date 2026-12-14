package views

import (
	"image"
	"image/png"
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"
)

// sbGrip finds the sidebar's resizable edge.
func sbGrip(t *testing.T, tt *ui.Tester) ui.Rect {
	t.Helper()
	for _, a := range tt.AccessAll() {
		if a.Role == ui.RoleSeparator && a.Name == "拖动改变任务栏宽度，双击恢复" {
			return a.Bounds
		}
	}
	t.Fatal("no grip on the sidebar's edge")
	return ui.Rect{}
}

// D1026: the sidebar's right edge drags its width, kept on this Mac within its room; a double
// click puts the window's own width back.
func TestSidebarResize(t *testing.T) {
	app, tt := authorSidebar(t, 1400, false)
	app.OpenTask("m1")
	sbSettle(tt)
	before := app.sideW(1400)
	g := sbGrip(t, tt)
	x, y := g.X+g.W/2, g.Y+g.H/2
	tt.Press(x, y)
	tt.Frame()
	for i := 1; i <= 6; i++ {
		tt.Move(x+float32(i*10), y)
		tt.Frame()
	}
	tt.Release(x+60, y)
	sbSettle(tt)
	if got := app.sideW(1400); got < before+50 || got > before+70 {
		t.Fatalf("dragged 60 right: %v, was %v", got, before)
	}
	if app.Local.SidebarWidth() == 0 {
		t.Fatal("the width isn't kept on this Mac")
	}
	// Never past its room, and never squeezing the task under sbTaskMin.
	app.Local.SetSidebarWidth(900)
	if got := app.sideW(1400); got != sbMaxW {
		t.Errorf("wide: %v, want %v", got, sbMaxW)
	}
	if got := app.sideW(900); got > 900-sbTaskMin {
		t.Errorf("at 900 it leaves the task %v", 900-got)
	}
	app.Local.SetSidebarWidth(40)
	if got := app.sideW(1400); got != sbMinW {
		t.Errorf("narrow: %v, want %v", got, sbMinW)
	}
	sbSettle(tt)
	g = sbGrip(t, tt)
	tt.ClickAt(g.X+g.W/2, g.Y+g.H/2)
	tt.ClickAt(g.X+g.W/2, g.Y+g.H/2)
	sbSettle(tt)
	if app.Local.SidebarWidth() != 0 || app.sideW(1400) != sidebarWidth(1400) {
		t.Errorf("a double click didn't put it back: %v", app.Local.SidebarWidth())
	}
}

// D1026: a window too narrow for the sidebar beside the board still has it: ⌃⌘S brings it as a
// sheet from the left; Escape puts it away, and ⌃⌘S again does too.
func TestSidebarNarrowSheet(t *testing.T) {
	app, tt := authorSidebar(t, 820, false)
	app.OpenTask("m1")
	sbSettle(tt)
	sheet := func() bool {
		for _, a := range tt.AccessAll() {
			if a.Name == "任务栏" && a.Bounds.X <= 1 && a.Bounds.W > 200 {
				return true
			}
		}
		return false
	}
	if sheet() {
		t.Fatal("the sheet is up before it was asked for")
	}
	app.ToggleSidebar()
	sbSettle(tt)
	if !sheet() {
		t.Fatal("⌃⌘S at 820 brought no sidebar")
	}
	tt.Key(0, ui.KeyEscape)
	sbSettle(tt)
	if sheet() || app.oh.sb.shown {
		t.Fatal("Escape left the sheet up")
	}
	app.ToggleSidebar()
	sbSettle(tt)
	app.ToggleSidebar()
	sbSettle(tt)
	if sheet() {
		t.Fatal("⌃⌘S a second time left the sheet up")
	}
}

// DUCTER_SIDEBAR_SHOTS=<dir> go test ./internal/views -run SidebarD1026Shots
func TestSidebarD1026Shots(t *testing.T) {
	dir := os.Getenv("DUCTER_SIDEBAR_SHOTS")
	if dir == "" {
		t.Skip("DUCTER_SIDEBAR_SHOTS=<dir> to write the shots")
	}
	_ = os.MkdirAll(dir, 0o755)
	write := func(tt *ui.Tester, name string) {
		f, err := os.Create(filepath.Join(dir, name+".png"))
		if err != nil {
			t.Fatal(err)
		}
		defer f.Close()
		_ = png.Encode(f, tt.Image())
	}
	for _, dark := range []bool{false, true} {
		sfx := map[bool]string{false: "light", true: "dark"}[dark]
		app, tt := authorSidebar(t, 1400, dark)
		app.OpenTask("m1")
		sbSettle(tt)
		g := sbGrip(t, tt)
		tt.Move(g.X+g.W/2, g.Y+g.H/2)
		sbSettle(tt)
		write(tt, "1400-grip-hover-"+sfx)
		app.Local.SetSidebarWidth(400)
		tt.Move(900, 500)
		sbSettle(tt)
		write(tt, "1400-wide-"+sfx)
		app2, tt2 := authorSidebar(t, 820, dark)
		app2.OpenTask("m1")
		sbSettle(tt2)
		write(tt2, "820-before-"+sfx)
		app2.ToggleSidebar()
		for i := 0; i < 3; i++ {
			tt2.Frame()
			tt2.Advance(60 * time.Millisecond)
		}
		write(tt2, "820-sheet-mid-"+sfx)
		sbSettle(tt2)
		write(tt2, "820-sheet-"+sfx)
		_ = image.Rectangle{}
	}
}

package main

import (
	"log"
	"os"
	"path/filepath"
	"runtime"

	"github.com/egoist/mygo"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/local"
	"github.com/wey-gu/ducter/apps/desktop/internal/remote"
)

// D1162: the Windows app (#270), an experimental preview: this same app as a
// window onto a Ducter that runs elsewhere. It is one file with no installer:
// what it keeps is in %APPDATA%\Ducter (the connection, its settings, unsent
// words) and %LOCALAPPDATA%\Ducter (its log and pictures it has shown).

// onPC reports the Windows app.
const onPC = runtime.GOOS == "windows"

// redoKey is Redo's key where MyGo's own (Ctrl+Y on Windows) is Past tasks
// here, as on the web; "" is MyGo's.
var redoKey = func() string {
	if onPC {
		return "Ctrl+Shift+Z"
	}
	return ""
}()

// pcStart is the Windows app's first step: one app at a time, and a log,
// since a window program there has no stderr. False: another is open and has
// been asked to come forward.
func pcStart() bool {
	mygo.App.SetName("Ducter")
	if !mygo.App.RequestSingleInstanceLock() {
		return false
	}
	if dir, err := os.UserCacheDir(); err == nil {
		logTo(filepath.Join(dir, "Ducter"), nil)
	}
	v, c := buildVersion()
	log.Printf("ducter: Windows app %s (%s) starting", v, c)
	return true
}

// paired reports whether this app has a Ducter to talk to: one it was pointed
// at, or one it paired with before.
func paired() bool {
	if os.Getenv("DUCTER_URL") != "" {
		return true
	}
	p, err := remote.Path()
	if err != nil {
		return false
	}
	s, _ := remote.Load(p)
	return s != nil && s.URL != ""
}

// openURL opens a link in the person's browser.
func openURL(u string) error {
	if onPC {
		return mygo.Shell.OpenExternal(u)
	}
	return local.OpenURL(u)
}

// appMenuItem is the first menu: the app's own, which off a Mac is a menu
// like any other (MyGo leaves the role out there).
func appMenuItem(items []*mygo.MenuItem) *mygo.MenuItem {
	if onPC {
		return &mygo.MenuItem{ID: "app", Label: "Ducter", Submenu: items}
	}
	return &mygo.MenuItem{Role: mygo.RoleAppMenu, Submenu: items}
}

// appMenuEnd is how the app's menu ends: Quit, after what only macOS has.
func appMenuEnd(l *i18n.Strings) []*mygo.MenuItem {
	// Ours, not MyGo's: its zh 隐藏{app} / 退出{app} run Han into the name (D78).
	quit := &mygo.MenuItem{Role: mygo.RoleQuit, Label: l.T("menu.quit")}
	if onPC {
		return []*mygo.MenuItem{quit}
	}
	return []*mygo.MenuItem{
		{Role: mygo.RoleServices},
		mygo.Separator(),
		{Role: mygo.RoleHide, Label: l.T("menu.hide")},
		{Role: mygo.RoleHideOthers},
		{Role: mygo.RoleUnhide},
		mygo.Separator(),
		quit,
	}
}

// fitScreen keeps the first window inside the screen: at 150% a 1920x1200
// laptop has 1280x750 to give, and a window larger than that opened with its
// title bar, and the way to close it, above the top.
func fitScreen(width, height int) (int, int) {
	if !onPC {
		return width, height
	}
	area := mygo.Screen.PrimaryDisplay().WorkArea
	return fitIn(width, height, area.Width, area.Height)
}

// fitIn is width x height, or as much of it as fits with a margin.
func fitIn(width, height, areaW, areaH int) (int, int) {
	const margin = 8
	if areaW > 0 {
		width = min(width, areaW-2*margin)
	}
	if areaH > 0 {
		height = min(height, areaH-2*margin)
	}
	return width, height
}

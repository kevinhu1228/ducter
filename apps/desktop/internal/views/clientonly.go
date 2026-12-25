package views

// D1162: the Windows app, an experimental preview (#270). It is a window onto
// a Ducter that runs elsewhere, never a Ducter itself: the first launch asks
// for the address and the code, nothing here says "ducter up", and what only
// a Mac has is left out rather than shown broken. The keys follow the web
// client off a Mac (internal/keys says them; these bind them).

import (
	"github.com/egoist/mygo/ui"

	keycaps "github.com/wey-gu/ducter/apps/desktop/internal/keys"
)

// FirstConnect opens the connect card as the first screen of an app that has
// no Ducter to show yet: there is nothing behind it to go Back to.
func (a *App) FirstConnect() {
	a.openConnect()
	a.conn.first = true
}

// hears reports whether this build can listen at all; where it can't (off a
// Mac, for now) the microphone and its settings aren't drawn.
func (a *App) hears() bool {
	return !a.ClientOnly || a.Voice != nil
}

// previewSection is Updates and about's word on an app that doesn't update
// itself: that it is experimental, and where a newer one is.
func (a *App) previewSection(c *ui.Context) {
	if !a.ClientOnly {
		return
	}
	a.group(c, "preview", "", "", func() {
		a.row(c, "preview", a.L.T("pc.app.title"), a.L.T("pc.app.help"), func() {
			if a.button(c, a.L.T("pc.app.get"), btnSecondary, a.T.ControlSM, a.T.Surface) {
				a.openLink(ReleasesURL)
			}
		})
	})
}

// CloseNote is said once, the first time the window closes to the notification
// area: that Ducter is still open there, and how to quit ("" after).
func (a *App) CloseNote() (title, body string) {
	if a.Local == nil || a.Local.Asked("tray-note").Answer != "" {
		return "", ""
	}
	a.Local.Answer("tray-note", "said", a.Now())
	return a.L.T("pc.close.title"), a.L.T("pc.close.body")
}

// nthMods holds with 1–9 for the nth thing pinned: ⌃ on a Mac, Alt on a PC,
// whose Ctrl+1–5 are the places.
func nthMods() ui.Modifiers {
	if keycaps.Apple {
		return ui.Ctrl
	}
	return ui.Alt
}

// partnerMods holds with 1–8 for the partners: ⌥⌘ on a Mac, Ctrl+Shift on a
// PC (Ctrl+Alt with a digit is AltGr, which types).
func partnerMods() ui.Modifiers {
	if keycaps.Apple {
		return ui.Cmd | ui.Alt
	}
	return ui.Ctrl | ui.Shift
}

// rowMods holds with N and P to walk a list's rows: ⌃ on a Mac, Alt on a PC,
// whose Ctrl+N is a new task.
func rowMods() ui.Modifiers {
	if keycaps.Apple {
		return ui.Ctrl
	}
	return ui.Alt
}

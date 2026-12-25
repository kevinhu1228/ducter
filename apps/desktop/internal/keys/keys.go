// Package keys says the app's shortcuts in the computer's own words. The
// sources write a shortcut the way a Mac draws it ("⌘⇧D"); on a Mac that is
// what shows, and on Windows (or Linux) it is said as "Ctrl+Shift+D". The Go
// twin of apps/web/src/keys-label.ts: one split for both, the handlers too
// (internal/views binds Nth, Partner and Row).
//
// Three sets collide off a Mac, where ⌘ and ⌃ are both Ctrl, so they are
// bound to other keys there and not just said differently:
//   - ⌃1–⌃9 (the nth thing pinned) is Alt+1–9: Ctrl+1–5 are the places;
//   - ⌥⌘1–8 (the partners) is Ctrl+Shift+1–8: Ctrl+Alt with a digit is AltGr
//     on many European keyboards, and types a character;
//   - ⌃N ⌃P (a list's rows) is Alt+N Alt+P: Ctrl+N is a new task.
package keys

import (
	"regexp"
	"runtime"
	"strings"
)

// Apple reports whether shortcuts are a Mac's here (⌘, drawn). Tests set it.
var Apple = runtime.GOOS == "darwin" || runtime.GOOS == "ios"

var special = map[string]string{
	"⌃1–⌃9":    "Alt+1–9",
	"⌥⌘1–⌥⌘8":  "Ctrl+Shift+1–8",
	"⌃N ⌃P":    "Alt+N Alt+P",
	"⌃N":       "Alt+N",
	"⌃P":       "Alt+P",
	"⌘delete":  "Ctrl+Backspace",
	"⌘ 退格":     "Ctrl+Backspace",
	"⌘ Delete": "Ctrl+Backspace",
	"⌃⌥⌘空格":    "Ctrl+Alt+空格",
}

// row is a digit of the special sets, one at a time ("⌃3", "⌥⌘2").
var row = regexp.MustCompile(`^(⌃|⌥⌘)([1-9])$`)

// Hint is one shortcut, or several with spaces between, as this computer
// says it. The drawn keys' stand-ins (\r Return, \x1e up, \x1f down) are kept
// for the cap that draws them.
func Hint(s string) string {
	if Apple || s == "" {
		return s
	}
	if v := special[s]; v != "" {
		return v
	}
	parts := strings.Split(s, " ")
	for i, p := range parts {
		parts[i] = token(p)
	}
	return strings.Join(parts, " ")
}

func token(s string) string {
	if v := special[s]; v != "" {
		return v
	}
	if m := row.FindStringSubmatch(s); m != nil {
		if m[1] == "⌃" {
			return "Alt+" + m[2]
		}
		return "Ctrl+Shift+" + m[2]
	}
	var ctrl, alt, shift bool
	var base strings.Builder
	for _, r := range s {
		switch r {
		case '⌘', '⌃':
			ctrl = true
		case '⌥':
			alt = true
		case '⇧':
			shift = true
		default:
			base.WriteRune(r)
		}
	}
	if !ctrl && !alt && !shift {
		if s == "esc" {
			return "Esc"
		}
		return s
	}
	b := base.String()
	switch b {
	case "⏎", "Return", "enter":
		b = "Enter"
	case "esc":
		b = "Esc"
	}
	var out []string
	if ctrl {
		out = append(out, "Ctrl")
	}
	if alt {
		out = append(out, "Alt")
	}
	if shift {
		out = append(out, "Shift")
	}
	if b != "" {
		out = append(out, b)
	}
	return strings.Join(out, "+")
}

var inText = regexp.MustCompile(`⌃⌥⌘空格|⌘ 退格|⌘ Delete|[⌘⌥⌃⇧]+(?:⏎|Return|Space|enter|Tab|[A-Za-z0-9,./\\\[\]])`)

// Words is a sentence with shortcuts in it ("新任务 (⌘N)"), each said as this
// computer says it, and the rest of the sentence untouched.
func Words(s string) string {
	if Apple || !strings.ContainsAny(s, "⌘⌥⌃⇧") {
		return s
	}
	return inText.ReplaceAllStringFunc(s, Hint)
}

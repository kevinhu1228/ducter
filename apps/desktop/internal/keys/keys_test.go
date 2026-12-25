package keys

import "testing"

func off(t *testing.T) {
	was := Apple
	Apple = false
	t.Cleanup(func() { Apple = was })
}

func TestHintOffAMac(t *testing.T) {
	off(t)
	for in, want := range map[string]string{
		"⌘K": "Ctrl+K", "⌘,": "Ctrl+,", "⌘⇧D": "Ctrl+Shift+D", "⌘⇧[ ⌘⇧]": "Ctrl+Shift+[ Ctrl+Shift+]",
		"⌃Tab": "Ctrl+Tab", "⌘\\": "Ctrl+\\", "⌥⌘B": "Ctrl+Alt+B", "⌃⌘S": "Ctrl+S", "esc": "Esc", "⇧P": "Shift+P",
		"⌃1–⌃9": "Alt+1–9", "⌥⌘1–⌥⌘8": "Ctrl+Shift+1–8", "⌃3": "Alt+3", "⌥⌘2": "Ctrl+Shift+2", "⌃N ⌃P": "Alt+N Alt+P", "⌃N": "Alt+N",
		"⌘delete": "Ctrl+Backspace", "j k \x1e \x1f": "j k \x1e \x1f", "⌥\x1e": "Alt+\x1e", "⌘\r": "Ctrl+\r", "/": "/", "g p": "g p", "": "",
	} {
		if got := Hint(in); got != want {
			t.Errorf("Hint(%q) = %q, want %q", in, got, want)
		}
	}
}

func TestWordsOffAMac(t *testing.T) {
	off(t)
	for in, want := range map[string]string{
		"新任务 (⌘N)": "新任务 (Ctrl+N)", "⌘⇧D 随时切换。": "Ctrl+Shift+D 随时切换。", "⌘⏎ %s": "Ctrl+Enter %s",
		"⇧⌘⏎ and start another": "Ctrl+Shift+Enter and start another", "⌃⌥⌘Space": "Ctrl+Alt+Space", "⌃⌥⌘空格": "Ctrl+Alt+空格",
		"⌘ 退格": "Ctrl+Backspace", "⌘ Delete": "Ctrl+Backspace", "Find (⌘F)": "Find (Ctrl+F)", "Fill (⌘Return)": "Fill (Ctrl+Enter)",
		"Next (⌘⇧])": "Next (Ctrl+Shift+])", "no keys": "no keys",
	} {
		if got := Words(in); got != want {
			t.Errorf("Words(%q) = %q, want %q", in, got, want)
		}
	}
}

func TestAMacKeepsItsKeys(t *testing.T) {
	was := Apple
	Apple = true
	t.Cleanup(func() { Apple = was })
	if Hint("⌘⇧D") != "⌘⇧D" || Words("新任务 (⌘N)") != "新任务 (⌘N)" {
		t.Fatal("a Mac's keys changed")
	}
}

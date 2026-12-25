package i18n

import (
	"regexp"
	"strings"
	"testing"

	"github.com/wey-gu/ducter/apps/desktop/internal/keys"
)

// D1162: every string the Windows app can say, said as a PC says it: no Mac
// key, no "this Mac" where this computer is meant, no Finder. Same verbs, so
// every call still fits.
func TestWindowsWords(t *testing.T) {
	was, apple := OnPC, keys.Apple
	OnPC, keys.Apple = true, false
	clear(pcTables)
	t.Cleanup(func() { OnPC, keys.Apple = was, apple; clear(pcTables) })
	macKey := regexp.MustCompile(`[⌘⌥⌃⇧]`)
	mac := regexp.MustCompile(`这台 Mac|[Tt]his Mac\b|\bFinder\b|访达|菜单栏|menu bar`)
	// Never drawn there, each for a reason in the code: a Ducter running on
	// this Mac, its background item, its Terminal, its own update, a Mac's
	// microphone.
	never := regexp.MustCompile(`^(setup|bg|voice|talk|update|updcard|cli|macworker|settings\.(run|home|where)|firstrun|hero)\.`)
	for _, l := range []Lang{ZH, EN} {
		p := tableFor(l)
		for k, v := range p {
			if a, b := verbCount(tables[string(l)][k]), verbCount(v); a != b {
				t.Errorf("%s %s: %d verbs on a Mac, %d on a PC", l, k, a, b)
			}
			if macKey.MatchString(v) {
				t.Errorf("%s %s says a Mac's key: %s", l, k, v)
			}
			if never.MatchString(k) || aboutAMac(k) {
				continue
			}
			if mac.MatchString(v) {
				t.Errorf("%s %s: %s", l, k, v)
			}
		}
		for k := range pcWords[l] {
			if tables[string(l)][k] == "" {
				t.Errorf("%s: %s is said anew and does not exist", l, k)
			}
		}
	}
	if got := New(EN).T("connect.safe"); !strings.Contains(got, "this PC remembers") {
		t.Errorf("connect.safe: %s", got)
	}
}

// Off Windows the tables are the ones written, untouched.
func TestWindowsWordsOnlyThere(t *testing.T) {
	was := OnPC
	OnPC = false
	t.Cleanup(func() { OnPC = was })
	if got := New(EN).T("settings.folder.show"); got != "Show in Finder" {
		t.Errorf("on a Mac: %s", got)
	}
}

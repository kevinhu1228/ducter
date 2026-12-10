package views

import (
	"strings"
	"testing"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// Settings pass 10 (D858's leftovers): a Save names every empty field, not only the first; a
// sign-in's or card's own name is in its form (optional, sent on an edit, empty clears it); the
// partner's word after the home shows the save.
func TestSettingsPass10Forms(t *testing.T) {
	app, sent, tt := autofillApp(t, i18n.EN, 1600)
	click(t, tt, "Add a sign-in")
	tt.Frame()
	click(t, tt, "Save")
	tt.Frame()
	tt.Frame()
	for _, want := range []string{app.L.T("af.err.site_missing"), app.L.T("af.err.user_missing"), app.L.T("af.err.password_missing")} {
		if !hasText(tt, want) {
			t.Errorf("an empty field isn't named: %q in %q", want, tt.Texts())
		}
	}
	if !hasText(tt, app.L.T("af.label")) {
		t.Fatalf("no name field: %q", tt.Texts())
	}
	// A new sign-in sends no name when none is typed; then the home's answer brings the word.
	s := &app.af
	s.site, s.user, s.password = "https://www.GitHub.com/login", "wey-gu", "pw"
	tt.Frame()
	click(t, tt, "Save")
	tt.Frame()
	put, ok := lastSent[protocol.SavedPut](*sent)
	if !ok || put.Item.Label != nil {
		t.Fatalf("a new sign-in with no name sent %#v", put.Item)
	}
	app.Receive(savedFrameFor(i18n.EN))
	f := savedFrameFor(i18n.EN)
	f.OK = true
	app.Receive(f)
	tt.Frame()
	tt.Frame()
	if want := app.L.T("said.af.signin", "github.com"); !hasText(tt, want) {
		t.Errorf("no word after the save: %q in %q", want, tt.Texts())
	}
	// An edit of a card with no name of its own: the field is empty, its placeholder the card's
	// label; Save sends an empty name (it clears, which is what it goes by anyway).
	for _, x := range app.S.Saved.SavedItems {
		if x.Kind == "card" {
			app.afEdit("card", &x)
		}
	}
	if s.label != "" {
		t.Fatalf("a card with no name of its own was prefilled %q", s.label)
	}
	s.label = "  Chase Sapphire  "
	tt.Frame()
	click(t, tt, "Save")
	tt.Frame()
	put, _ = lastSent[protocol.SavedPut](*sent)
	if put.Item.Label == nil || *put.Item.Label != "Chase Sapphire" || put.Item.ID != "c1" {
		t.Fatalf("an edit's name went as %#v", put.Item)
	}
}

func TestMissingFieldsNamesEach(t *testing.T) {
	if got := missingFields(true, "a", false, "b", true, "c"); got != "a c" {
		t.Fatalf("missingFields = %q", got)
	}
	if protocol.CardLabel(protocol.CardBrand("5555 5555 5555 4444"), "4444") != "Mastercard ••4444" || protocol.CardBrand("6212") != "unionpay" {
		t.Fatal("a card's label doesn't match saved.ts")
	}
	if siteShown("https://www.GitHub.com/login") != "github.com" {
		t.Fatal(siteShown("https://www.GitHub.com/login"))
	}
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		L := i18n.New(lang)
		if strings.Contains(L.T("af.proxy.note"), "example.com") || strings.Contains(L.T("af.err.site_missing"), "github.com") {
			t.Fatalf("%s: an example said twice", lang)
		}
	}
}

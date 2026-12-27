package views

import (
	"fmt"
	"image/png"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/client"
	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
	"github.com/wey-gu/ducter/apps/desktop/internal/store"
)

// D191: 设置 › 密码和银行卡 on the Mac: what is saved without a secret, add a
// card (it goes once in saved_put), the 付款 / Pay card whose Go carries
// the security code, and Where it was used.

func savedFrameFor(lang i18n.Lang) protocol.ServerFrame {
	ago := func(d time.Duration) string { return time.Now().Add(-d).UTC().Format(time.RFC3339) }
	task := "Book the Kurashiki ryokan for Nov 20"
	if lang == i18n.ZH {
		task = "订仓敷的旅馆，11 月 20 号一晚"
	}
	return protocol.ServerFrame{T: "saved", KeptIn: "keychain",
		SavedItems: []protocol.SavedView{
			{ID: "s1", Handle: "signin:booking.com", Kind: "signin", Label: "booking.com", Site: "booking.com", Username: "wey@example.com", AddedAt: ago(48 * time.Hour), UsedAt: ago(20 * time.Minute)},
			{ID: "s2", Handle: "signin:github.com", Kind: "signin", Label: "github.com", Site: "github.com", Username: "wey-gu", AddedAt: ago(72 * time.Hour)},
			{ID: "c1", Handle: "card:visa-4242", Kind: "card", Label: "Visa ••4242", Brand: "visa", Last4: "4242", Exp: "08/29", Name: "Wey Gu", AddedAt: ago(48 * time.Hour), UsedAt: ago(18 * time.Minute)},
		},
		SavedDetails: []protocol.DetailView{
			{Key: "name", Handle: "me.name", Kept: true, Value: "Wey Gu"},
			{Key: "seat", Handle: "me.seat", Kept: true, Value: "Window"},
			{Key: "passport_number", Handle: "me.passport_number", Kept: true, Hint: "•••678"},
			{Key: "loyalty", Handle: "me.loyalty", Kept: true},
		},
		Uses: []protocol.SavedUse{
			{At: ago(18 * time.Minute), Handle: "card:visa-4242", Label: "Visa ••4242", Site: "ryokan-kurashiki.jp", What: "filled", TaskID: "t1", Task: task},
			{At: ago(19 * time.Minute), Handle: "card:visa-4242", Label: "Visa ••4242", Site: "ryokan-kurashiki.jp", What: "approved", TaskID: "t1", Task: task, Amount: "JPY 38,400"},
			{At: ago(20 * time.Minute), Handle: "signin:booking.com", Label: "booking.com (wey@example.com)", Site: "booking.com", What: "ok", TaskID: "t2", Task: task},
		},
	}
}

func autofillApp(t *testing.T, lang i18n.Lang, h int) (*App, *[]any, *ui.Tester) {
	app, sent := iaApp(t, lang)
	app.Status = client.Connected
	app.Receive(savedFrameFor(lang))
	app.openTab(TabAutofill)
	tt := ui.NewTesterWith(app.View, 1280, h, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
	tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
	tt.Frame()
	tt.Frame()
	return app, sent, tt
}

func TestAutofillPanel(t *testing.T) {
	_, sent, tt := autofillApp(t, i18n.EN, 1500)
	for _, want := range []string{"Passwords & cards", "Sign-ins", "booking.com", "Visa ••4242", "Your details", "Where it was used", "You said Go to JPY 38,400, on Visa ••4242", "ryokan-kurashiki.jp"} {
		if !hasText(tt, want) {
			t.Errorf("missing %q in %q", want, tt.Texts())
		}
	}
	if _, ok := lastSent[protocol.SavedReq](*sent); !ok {
		t.Errorf("the panel didn't ask for the list: %#v", *sent)
	}
	// Add a card: the form, then one saved_put with the number.
	if err := tt.Click("Add a card"); err != nil {
		t.Fatal(err)
	}
	tt.Frame()
	if !hasText(tt, "The security code isn't kept. You type it on the card that asks for each payment.") {
		t.Errorf("no CVC note: %q", tt.Texts())
	}
}

func TestPayCardSendsTheCodeWithGo(t *testing.T) {
	app, sent := iaApp(t, i18n.EN)
	app.Status = client.Connected
	d := protocol.Decision{DecisionID: "d1", TaskID: "t1", Question: "Pay JPY 38,400 at ryokan-kurashiki.jp with Visa ••4242?", GoLabel: "Pay", DefaultOption: "hold",
		Pay: &protocol.PayAsk{Site: "ryokan-kurashiki.jp", Amount: "38,400", Currency: "JPY", What: "1 night, Nov 20", Handle: "card:visa-4242", Card: "Visa ••4242", Last4: "4242", NeedsCvc: true, FirstHere: true, Frame: "forms.payco.example"}}
	app.Receive(protocol.ServerFrame{T: "events", Events: []protocol.LogEvent{
		ev(protocol.TaskStream("t1"), protocol.KindTaskOpen, protocol.TaskOpen{TaskID: "t1", Title: "Book the ryokan", Harness: "codex", Place: protocol.Place{Kind: "browser", Device: "local", Profile: "default"}}),
		chEv(2, protocol.OriginSystem, protocol.KindDecision, d),
	}})
	sd := app.S.Decisions["d1"]
	if sd == nil || sd.Pay == nil {
		t.Fatalf("no pay decision in the store: %#v", sd)
	}
	tt := ui.NewTesterWith(func(c *ui.Context) {
		ui.Column(c).Padding(24).Gap(12).Children(func() { a := app; a.payButtons(c, sd, decisionStyle{height: a.T.ControlMD, quietBg: a.T.Surface}) })
	}, 520, 520, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
	tt.Frame()
	for _, want := range []string{"JPY 38,400", "ryokan-kurashiki.jp", "First payment here", "Visa ••4242", "Entered on", "forms.payco.example", "Security code of the card ending 4242"} {
		if !hasText(tt, want) {
			t.Errorf("missing %q in %q", want, tt.Texts())
		}
	}
	// Go without the code does nothing.
	if err := tt.Click("Pay JPY 38,400"); err != nil {
		t.Fatal(err)
	}
	if _, ok := lastSent[protocol.DecidePay](*sent); ok {
		t.Fatal("paid without a code")
	}
	app.af.cvc["d1"] = "737"
	tt.Frame()
	if err := tt.Click("Pay JPY 38,400"); err != nil {
		t.Fatal(err)
	}
	p, ok := lastSent[protocol.DecidePay](*sent)
	if !ok || p.Cvc != "737" || p.Option != "go" || p.DecisionID != "d1" {
		t.Fatalf("Go sent %#v", *sent)
	}
	if _, kept := app.af.cvc["d1"]; kept {
		t.Error("the code stayed in the app after Go")
	}
	if strings.Contains(fmt.Sprint(tt.Texts()), "737") {
		t.Error("the code is drawn")
	}
}

// D1186: a detail for another site's form names the page it is on too.
func TestFillCardNamesThePageAroundTheForm(t *testing.T) {
	for page, want := range map[string]bool{"shop.example": true, "": false} {
		app, _ := iaApp(t, i18n.EN)
		d := &store.DecisionState{Decision: protocol.Decision{DecisionID: "d1", Fill: &protocol.FillAsk{Site: "forms.payco.example", Page: page, Handle: "me.passport_number", Label: "Passport number", Kind: "detail"}}}
		tt := ui.NewTesterWith(func(c *ui.Context) {
			ui.Column(c).Padding(24).Gap(12).Children(func() { app.fillButtons(c, d, decisionStyle{height: app.T.ControlMD, quietBg: app.T.Surface}) })
		}, 520, 520, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
		tt.Frame()
		if hasText(tt, "Page") != want || hasText(tt, "Entered on") != want || (want && !hasText(tt, page)) {
			t.Errorf("page %q: %q", page, tt.Texts())
		}
	}
}

// DUCTER_AUTOFILL_SHOTS=<dir> go test ./internal/views -run AutofillShots
func TestAutofillShots(t *testing.T) {
	dir := os.Getenv("DUCTER_AUTOFILL_SHOTS")
	if dir == "" {
		t.Skip("DUCTER_AUTOFILL_SHOTS not set")
	}
	_ = os.MkdirAll(dir, 0o755)
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		_, _, tt := autofillApp(t, lang, 1500)
		tt.Advance(time.Second)
		tt.Frame()
		f, err := os.Create(filepath.Join(dir, fmt.Sprintf("desktop-autofill-%s.png", lang)))
		if err != nil {
			t.Fatal(err)
		}
		_ = png.Encode(f, tt.Image())
		f.Close()
	}
}

// D1191: an app on a phone is named with its id, and the card says what the OK covers.
func TestCardsNameTheAppOnAPhone(t *testing.T) {
	no := false
	app := &protocol.SavedApp{ID: "com.trattoria.booking", Name: "Trattoria", Phone: "Pixel Fold", Of: "trattoria.example", Known: &no}
	web := &protocol.SavedApp{ID: "com.trattoria.booking", Name: "Trattoria", Phone: "Pixel Fold", Web: true}
	for _, lang := range []i18n.Lang{i18n.EN, i18n.ZH} {
		a, _ := iaApp(t, lang)
		style := decisionStyle{height: a.T.ControlMD, quietBg: a.T.Surface}
		ds := []*store.DecisionState{
			{Decision: protocol.Decision{DecisionID: "d1", Fill: &protocol.FillAsk{Site: "Trattoria", Handle: "signin:trattoria.example", Label: "Trattoria", Kind: "signin", App: app}}},
			{Decision: protocol.Decision{DecisionID: "d2", Fill: &protocol.FillAsk{Site: "Trattoria", Handle: "me.address", Label: "Address", Kind: "detail", App: web}}},
			{Decision: protocol.Decision{DecisionID: "d3", Pay: &protocol.PayAsk{Site: "Trattoria", Amount: "40.00", Currency: "USD", What: "Deposit", Handle: "card:visa-4242", Card: "Visa ••4242", Last4: "4242", NeedsCvc: true, FirstHere: true, App: app}}},
		}
		tt := ui.NewTesterWith(func(c *ui.Context) {
			ui.Column(c).Width(440).Padding(20).Gap(28).Background(a.T.Surface).Children(func() {
				ui.Column(c).Children(func() { a.fillButtons(c, ds[0], style) })
				ui.Column(c).Children(func() { a.fillButtons(c, ds[1], style) })
				ui.Column(c).Children(func() { a.payButtons(c, ds[2], style) })
			})
		}, 700, 1300, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
		tt.Frame()
		tt.Advance(time.Second)
		tt.Frame()
		for _, w := range []string{"com.trattoria.booking", "Pixel Fold", "trattoria.example", a.L.T("pay.app.web"), a.L.T("fill.why.app.web")} {
			if !hasText(tt, w) {
				t.Errorf("%s: %q isn't on the cards", lang, w)
			}
		}
		if n := strings.Count(strings.Join(tt.Texts(), "\n"), "Pixel Fold"); n != 3 {
			t.Errorf("%s: the phone is named %d times on three cards", lang, n)
		}
		if dir := os.Getenv("DUCTER_AUTOFILL_SHOTS"); dir != "" {
			f, _ := os.Create(filepath.Join(dir, fmt.Sprintf("mac-app-%s.png", lang)))
			_ = png.Encode(f, tt.Image())
			f.Close()
		}
	}
}

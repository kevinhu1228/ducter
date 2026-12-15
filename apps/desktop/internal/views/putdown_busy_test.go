package views

import (
	"strings"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/client"
	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// D1038: a stopped task's 放下 / Put down and 接着做 / Continue answer in the frame they are
// tapped: the shared busy control with its words until the home answers. Before, the buttons
// stood still while the home took its time, and a second tap went out 14 s after the first.
func TestPutDownShowsAtOnce(t *testing.T) {
	app, _ := d467Board(t, i18n.ZH)
	app.Status, app.S.Welcomed = client.Connected, true
	var sent []any
	app.Send = func(f any) error { sent = append(sent, f); return nil }
	app.Route = RouteOnHand
	tt := ui.NewTesterWith(app.View, 1400, 1000, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
	app.Now = tt.Now
	tt.Frame()
	tt.Frame()
	if err := tt.Click("放下"); err != nil {
		t.Fatal(err)
	}
	tt.Frame()
	all := strings.Join(tt.Texts(), " | ")
	if !strings.Contains(all, "正在放下…") {
		t.Fatalf("放下 stood still after the tap: %s", all)
	}
	var drop *protocol.TaskAction
	for _, f := range sent {
		if x, ok := f.(protocol.TaskAction); ok && x.Action == "drop" {
			drop = &x
		}
	}
	if drop == nil || drop.ClientID == "" {
		t.Fatalf("no drop with its id went out: %#v", sent)
	}
	// A second tap while it waits sends no second drop.
	_ = tt.Click("正在放下…")
	tt.Frame()
	drops := 0
	for _, f := range sent {
		if x, ok := f.(protocol.TaskAction); ok && x.Action == "drop" {
			drops++
		}
	}
	if drops != 1 {
		t.Fatalf("%d drops went out", drops)
	}
	app.Route = RouteOnHand
	tt.Frame()
	// The home answers: the control is a control again (the card leaves with the next On hand).
	app.Receive(protocol.ServerFrame{T: "action_result", OK: true, ClientID: drop.ClientID, TaskID: drop.TaskID})
	tt.Frame()
	if strings.Contains(strings.Join(tt.Texts(), " | "), "正在放下…") {
		t.Fatal("still busy after the home's yes")
	}
	// 接着做 is busy too, until the task is at work again.
	if err := tt.Click("接着做"); err != nil {
		t.Fatal(err)
	}
	tt.Frame()
	tt.Frame()
	if !strings.Contains(strings.Join(tt.Texts(), " | "), "正在接着做…") {
		t.Fatalf("接着做 stood still: %s", strings.Join(tt.Texts(), " | "))
	}
	var cont *protocol.PastContinue
	for _, f := range sent {
		if x, ok := f.(protocol.PastContinue); ok {
			cont = &x
		}
	}
	if cont == nil {
		t.Fatal("no past_continue went out")
	}
	if cont.ClientID == "" {
		t.Fatal("past_continue went out without its id")
	}
	app.Receive(protocol.ServerFrame{T: "action_result", OK: true, ClientID: cont.ClientID, TaskID: cont.TaskID})
	tt.Advance(100 * time.Millisecond)
	tt.Frame()
	if strings.Contains(strings.Join(tt.Texts(), " | "), "正在接着做…") {
		t.Fatal("still busy after the home's yes")
	}
}

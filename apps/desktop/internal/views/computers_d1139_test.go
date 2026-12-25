package views

import (
	"testing"

	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// D1139: a Mac's command line says its Computer Name, its worker the host
// name, and the person renamed the worker: still one card.
func TestCommandLineFoldsByAnyOfTheMacsNames(t *testing.T) {
	a := sheetApp(t, "en", "awake")
	a.S.Devices = []protocol.DeviceView{{ID: "w1", Name: "Studio", Computer: "Anas-MacBook-Pro"}}
	a.S.Reach = &protocol.Reach{Clients: []protocol.ReachClient{
		{ID: "c1", Name: "CLI on Ana’s MacBook Pro", Form: "cli", Computer: "Ana’s MacBook Pro"},
		{ID: "c2", Name: "CLI on Ben’s MacBook Pro", Form: "cli", Computer: "Ben’s MacBook Pro"},
	}}
	f := a.fold()
	if !f.hidden["c1"] || len(f.members["dev:w1"]) != 1 || f.hidden["c2"] {
		t.Fatalf("fold = %+v", f)
	}
	// Removing the computer takes its connections along, but never the window in use.
	a.S.Reach.Clients = append(a.S.Reach.Clients, protocol.ReachClient{ID: "c3", Name: "Ana’s MacBook Pro", Form: "app", Platform: "darwin", Computer: "Ana’s MacBook Pro"})
	a.ThisComputer = "Ben’s MacBook Pro"
	if ids, here := a.goesWith("dev:w1", "Anas-MacBook-Pro"); len(ids) != 2 || here {
		t.Fatalf("from another Mac: %v %v", ids, here)
	}
	a.ThisComputer = "Ana’s MacBook Pro"
	if ids, here := a.goesWith("dev:w1", "Anas-MacBook-Pro"); len(ids) != 1 || ids[0] != "c1" || !here {
		t.Fatalf("on that Mac: %v %v", ids, here)
	}
}

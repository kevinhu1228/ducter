package client

import (
	"context"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"golang.org/x/net/websocket"

	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// D1095: the app says it reads changes, and every one arrives as the whole
// On hand, the unchanged cards in it.
func TestOnHandChangesArriveWhole(t *testing.T) {
	said := make(chan map[string]any, 4)
	srv := httptest.NewServer(websocket.Handler(func(ws *websocket.Conn) {
		var hello map[string]any
		_ = websocket.JSON.Receive(ws, &hello)
		said <- hello
		for _, f := range []string{
			`{"t":"welcome","persona":"p","personaName":"Ducter","headSeq":0}`,
			`{"t":"on_hand","onHand":{"tasks":[{"taskId":"a","title":"A"},{"taskId":"b","title":"B"}],"counts":{"working":2}}}`,
			`{"t":"on_hand_change","cards":[{"taskId":"b","title":"B2"}],"set":{"counts":{"working":1}}}`,
		} {
			_ = websocket.Message.Send(ws, f)
		}
		var m string
		_ = websocket.Message.Receive(ws, &m) // until it closes
	}))
	defer srv.Close()
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	got := make(chan protocol.ServerFrame, 8)
	c := New(Options{URL: "ws" + strings.TrimPrefix(srv.URL, "http") + "/ws", OnFrame: func(f protocol.ServerFrame) { got <- f }})
	go c.Run(ctx)
	var last *protocol.OnHand
	for n := 0; n < 2; {
		select {
		case f := <-got:
			if f.T == "on_hand" {
				last = f.OnHand
				n++
			}
		case <-time.After(3 * time.Second):
			t.Fatal("no On hand")
		}
	}
	if h := <-said; h["changes"] != true {
		t.Errorf("hello: %v", h)
	}
	if len(last.Tasks) != 2 || last.Tasks[0].Title != "A" || last.Tasks[1].Title != "B2" || last.Counts.Working != 1 {
		t.Errorf("made whole: %+v", last)
	}
}

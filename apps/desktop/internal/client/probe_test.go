package client

import (
	"context"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
	"time"

	"golang.org/x/net/websocket"

	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// probeHome welcomes with ping; it answers pings until silent() says the link died
// (a proxy that dropped it without a word); welcome false: it never welcomes.
func probeHome(t *testing.T, welcome bool, silent func(dial int, m string) bool) (url string, dials func() int) {
	var mu sync.Mutex
	n := 0
	srv := httptest.NewServer(websocket.Handler(func(ws *websocket.Conn) {
		mu.Lock()
		n++
		dial := n
		mu.Unlock()
		var hello map[string]any
		_ = websocket.JSON.Receive(ws, &hello)
		if welcome {
			_ = websocket.JSON.Send(ws, map[string]any{"t": "welcome", "persona": "p", "personaName": "Ducter", "headSeq": 0, "ping": true})
		}
		dead := false
		for {
			var m string
			if err := websocket.Message.Receive(ws, &m); err != nil {
				return
			}
			dead = dead || silent(dial, m)
			if !dead && strings.Contains(m, `"ping"`) {
				_ = websocket.JSON.Send(ws, map[string]any{"t": "pong"})
			}
		}
	}))
	t.Cleanup(srv.Close)
	return "ws" + strings.TrimPrefix(srv.URL, "http") + "/ws", func() int { mu.Lock(); defer mu.Unlock(); return n }
}

func waitFor(t *testing.T, within time.Duration, ok func() bool) bool {
	t.Helper()
	for end := time.Now().Add(within); time.Now().Before(end); time.Sleep(10 * time.Millisecond) {
		if ok() {
			return true
		}
	}
	return false
}

func slowSteady(t *testing.T) {
	PingEvery, DeadAfter, ProbeWait, WelcomeWait = 10*time.Second, 20*time.Second, 150*time.Millisecond, 200*time.Millisecond
	t.Cleanup(func() {
		PingEvery, DeadAfter, ProbeWait, WelcomeWait = 15*time.Second, 45*time.Second, 4*time.Second, 8*time.Second
	})
}

// run runs c until the test ends, and waits for it to stop before the waits are put back.
func run(t *testing.T, c *Client) {
	ctx, cancel := context.WithCancel(context.Background())
	done := make(chan struct{})
	go func() { c.Run(ctx); close(done) }()
	t.Cleanup(func() { cancel(); <-done; time.Sleep(20 * time.Millisecond) })
}

// D1068: opening a task on a socket a proxy silently dropped is not waited on for the
// steady 45 s: the ask makes the socket prove itself, and silent, it is dialled again.
func TestAskOnADeadSocketDialsAgainAtOnce(t *testing.T) {
	slowSteady(t)
	url, dials := probeHome(t, true, func(dial int, m string) bool { return dial == 1 && strings.Contains(m, "task_history") })
	welcomed := make(chan struct{}, 4)
	c := New(Options{URL: url, OnFrame: func(f protocol.ServerFrame) {
		if f.T == "welcome" {
			welcomed <- struct{}{}
		}
	}})
	run(t, c)
	<-welcomed
	if err := c.Send(map[string]any{"t": "task_history", "taskId": "x"}); err != nil {
		t.Fatal(err)
	}
	start := time.Now()
	if !waitFor(t, 3*time.Second, func() bool { return dials() >= 2 }) {
		t.Fatalf("a silent socket after an ask was not dialled again (dials %d)", dials())
	}
	if d := time.Since(start); d > 2*time.Second {
		t.Fatalf("redial took %v: the steady limit, not the probe", d)
	}
}

// A live socket answers the probe: nothing is dialled again.
func TestAskOnALiveSocketKeepsIt(t *testing.T) {
	slowSteady(t)
	url, dials := probeHome(t, true, func(int, string) bool { return false })
	welcomed := make(chan struct{}, 4)
	c := New(Options{URL: url, OnFrame: func(f protocol.ServerFrame) {
		if f.T == "welcome" {
			welcomed <- struct{}{}
		}
	}})
	run(t, c)
	<-welcomed
	for i := 0; i < 3; i++ {
		_ = c.Send(map[string]any{"t": "task_history", "taskId": "x"})
		time.Sleep(250 * time.Millisecond)
	}
	if dials() != 1 {
		t.Fatalf("a live socket was dropped (dials %d)", dials())
	}
}

// A dial whose welcome never comes is let go within WelcomeWait and dialled again.
func TestNoWelcomeIsDialledAgain(t *testing.T) {
	slowSteady(t)
	url, dials := probeHome(t, false, func(int, string) bool { return false })
	c := New(Options{URL: url})
	run(t, c)
	if !waitFor(t, 3*time.Second, func() bool { return dials() >= 2 }) {
		t.Fatalf("a dial with no welcome was waited on (dials %d)", dials())
	}
}

// D1068: a probe ends once anything is heard. An ask answered at once on a live socket must not
// swallow the probe of the next ask, made just after while the link died: that one redials too.
func TestAskJustAfterAnAnsweredOneStillProbes(t *testing.T) {
	slowSteady(t)
	ProbeWait = 400 * time.Millisecond
	url, dials := probeHome(t, true, func(dial int, m string) bool { return dial == 1 && strings.Contains(m, "task_index") })
	welcomed := make(chan struct{}, 4)
	c := New(Options{URL: url, OnFrame: func(f protocol.ServerFrame) {
		if f.T == "welcome" {
			welcomed <- struct{}{}
		}
	}})
	run(t, c)
	<-welcomed
	_ = c.Send(map[string]any{"t": "task_history", "taskId": "x"})
	time.Sleep(60 * time.Millisecond) // its pong is in; its probe's timer is still out
	_ = c.Send(map[string]any{"t": "task_index", "taskId": "x"})
	if !waitFor(t, 3*time.Second, func() bool { return dials() >= 2 }) {
		t.Fatalf("the second ask's probe was swallowed by the first (dials %d)", dials())
	}
}

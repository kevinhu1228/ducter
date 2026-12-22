package media

import (
	"context"
	"io"
	"net"
	"net/http"
	"sync"
	"time"
)

// D1093: one connection pool for every file and picture from the home, kept
// open long. A fresh HTTPS connection to a far home through a proxy costs a
// second or more (measured 2026-12-22 to hel: TLS 0.7–1.2 s, a request on an
// open connection 0.3 s); Go's default pool lets an idle one go after 90 s,
// so an open after a pause paid for the handshake every time.
var shared = &http.Client{
	// A 50 MB file over a slow link takes its time (D259).
	Timeout: 10 * time.Minute,
	Transport: &http.Transport{
		Proxy:                 http.ProxyFromEnvironment,
		DialContext:           (&net.Dialer{Timeout: 30 * time.Second, KeepAlive: 30 * time.Second}).DialContext,
		ForceAttemptHTTP2:     true,
		MaxIdleConns:          16,
		MaxIdleConnsPerHost:   8,
		IdleConnTimeout:       15 * time.Minute,
		TLSHandshakeTimeout:   10 * time.Second,
		ExpectContinueTimeout: time.Second,
	},
}

// warmEvery is the least time between two warm-ups of one home.
const warmEvery = 45 * time.Second

var (
	warmMu sync.Mutex
	warmAt = map[string]time.Time{}
)

// Warm makes sure a connection to the home is open before the person opens a
// file: a small ask in the background, at most once per warmEvery. Its answer
// (any status) is thrown away; only the open connection is kept.
func (h Home) Warm() {
	if h.Base == "" || h.HTTP != nil {
		return
	}
	now := time.Now()
	warmMu.Lock()
	if now.Sub(warmAt[h.Base]) < warmEvery {
		warmMu.Unlock()
		return
	}
	warmAt[h.Base] = now
	warmMu.Unlock()
	go func() {
		ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
		defer cancel()
		req, err := http.NewRequestWithContext(ctx, http.MethodGet, h.URL("healthz"), nil)
		if err != nil {
			return
		}
		res, err := shared.Do(req)
		if err != nil {
			return
		}
		_, _ = io.Copy(io.Discard, io.LimitReader(res.Body, 4096))
		res.Body.Close()
	}()
}

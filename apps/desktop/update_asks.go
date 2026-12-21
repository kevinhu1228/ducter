package main

import (
	"context"
	"fmt"
	"log"
	"os"
	"path/filepath"
	"sync/atomic"
	"time"

	"github.com/wey-gu/ducter/apps/desktop/internal/hints"
	"github.com/wey-gu/ducter/apps/desktop/internal/local"
	"github.com/wey-gu/ducter/apps/desktop/internal/update"
)

// D1080: an update asked from elsewhere (the phone's 更新 on this Mac's
// card) while Ducter.app's window is closed. The Ducter on this Mac (a
// worker or home LaunchAgent running the bundled helper) starts the app's
// own binary with updateAsksArg: no window, no Dock icon, nothing on
// screen. It answers <dataDir>/updates/app-ask.json with the same updater
// and the same asks the open app uses (D187), and goes once the swap has
// started or nothing is asked any more. One updater for the bundle: the
// download, the checksum, the Developer ID team and the swap are the app's.
const updateAsksArg = "--update-asks"

const (
	// updateAsksIdle: nothing asked and nothing under way for this long, it goes.
	updateAsksIdle = 3 * time.Minute
	// updateAsksMax: never longer than a download may take (GET_WAIT_MS) and a margin.
	updateAsksMax = 30 * time.Minute
)

// updateAsksDone is the windowless app's rule for going.
func updateAsksDone(begun, asked, busy bool, start, last, now time.Time) bool {
	switch {
	case begun:
		return true // the swap waits for this process to exit
	case asked || busy:
		return now.Sub(start) > updateAsksMax
	}
	return now.Sub(last) > updateAsksIdle || now.Sub(start) > updateAsksMax
}

func runUpdateAsks() int {
	exe, _ := os.Executable()
	bundle, inApp := local.FindBundle(exe)
	if !inApp || !local.Settled(bundle.CLI) {
		fmt.Fprintln(os.Stderr, "ducter: "+updateAsksArg+" runs only from the installed Ducter.app")
		return 2
	}
	bid := local.BundleID(bundle.App)
	if bid == "" {
		bid = local.DefaultBundleID
	}
	openAppLog(bid)
	data := hints.DataDir()
	dir := filepath.Join(data, "updates")
	if update.AppOpen(dir, os.Getpid(), time.Now()) {
		log.Printf("ducter: update asks: the app is open, it answers them")
		return 0
	}
	var host *local.Host
	if home := (&local.Agent{Label: local.AgentLabel(bid), BundleID: bid, CLI: bundle.CLI, DataDir: data, Dir: local.LaunchAgentsDir()}); home.Installed() {
		host = &local.Host{Supervisor: &local.Supervisor{Agent: home}}
	}
	worker := local.NewMacWorker(bid, bundle.CLI, data, "").Agent
	var asks *update.Asks
	u := newUpdater(bundle, bid, host, "", func(update.Status) {
		if a := asks; a != nil {
			a.Beat()
		}
	})
	if u == nil || u.Where() != update.Installed {
		log.Printf("ducter: update asks: this isn't the installed Ducter.app")
		return 2
	}
	var begun atomic.Bool
	asks = &update.Asks{
		Dir: dir, U: u, Logf: log.Printf,
		// Nobody is at the Mac: an app installed by an administrator says so
		// (app.json canRestart false) and is never asked for a password here.
		Restart: func() {
			if !u.Unattended() {
				log.Printf("ducter: update asks: the app isn't this user's to replace; the update stays ready")
				return
			}
			if ok, err := u.BeginUnattended(); ok {
				begun.Store(true)
			} else if err != nil {
				log.Printf("ducter: update asks: %v", err)
			}
		},
		RestartHelper: func() error {
			if worker.Installed() {
				return worker.Restart()
			}
			if host != nil {
				return host.Agent.Restart()
			}
			return fmt.Errorf("no Ducter of this app's runs on this Mac")
		},
	}
	log.Printf("ducter: update asks: answering without a window")
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	go asks.Run(ctx)
	start, last := time.Now(), time.Now()
	for {
		time.Sleep(2 * time.Second)
		now := time.Now()
		// The window opened meanwhile: it answers (and keeps its app.json).
		if update.AppOpen(dir, os.Getpid(), now) {
			log.Printf("ducter: update asks: the app opened, it answers them")
			return 0
		}
		_, err := os.Stat(filepath.Join(dir, "app-ask.json"))
		asked := err == nil
		st := u.Status().State
		busy := st == update.Checking || st == update.Downloading
		if asked || busy {
			last = now
		}
		if updateAsksDone(begun.Load(), asked, busy, start, last, now) {
			asks.Beat()
			log.Printf("ducter: update asks: done (swap started: %v)", begun.Load())
			return 0
		}
	}
}

//go:build e2e

package main

// A test build (go build -tags e2e) can be driven from another process over
// $MYGO_AUTOMATION: elements read, pressed and typed into, its own window
// captured, without the person's mouse, keyboard or screen. How the Windows app
// was checked on a lent PC (D1162). Never in a release: the tag is off, and
// nothing listens unless the variable is set.
import (
	"os"

	_ "github.com/egoist/mygo/plugins/automation"
)

func init() {
	// On a lent computer a test never reads what its owner copied.
	if os.Getenv("DUCTER_E2E_NO_CLIPBOARD") != "" {
		readClipboard = func() string { return "" }
	}
}

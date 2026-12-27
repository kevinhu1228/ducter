package views

import (
	"os"
	"runtime"
	"testing"
	"unsafe"

	"github.com/ebitengine/purego"
)

func init() { runtime.LockOSThread() }

// runTests runs the tests; for TestPlayShots with the main thread's run loop going, which macOS's player needs.
func runTests(m *testing.M) int {
	if os.Getenv("DUCTER_PLAY_VIDEO") == "" {
		return m.Run()
	}
	cf, err := purego.Dlopen("/System/Library/Frameworks/CoreFoundation.framework/CoreFoundation", purego.RTLD_GLOBAL|purego.RTLD_NOW)
	if err != nil {
		panic(err)
	}
	var pump func(mode uintptr, seconds float64, once bool) int32
	purego.RegisterLibFunc(&pump, cf, "CFRunLoopRunInMode")
	mode, err := purego.Dlsym(cf, "kCFRunLoopDefaultMode")
	if err != nil {
		panic(err)
	}
	done := make(chan int, 1)
	go func() { done <- m.Run() }()
	for {
		select {
		case code := <-done:
			return code
		default:
			pump(**(**uintptr)(unsafe.Pointer(&mode)), 0.02, false)
		}
	}
}

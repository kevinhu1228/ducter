package views

import (
	"errors"
	"fmt"
	"image/png"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// fakePlay is a file that plays as long as the test says.
type fakePlay struct {
	on, off, closed, bad bool
	at, long             time.Duration
	rate                 float64
}

func (f *fakePlay) Play()                   { f.on = true }
func (f *fakePlay) Pause()                  { f.on = false }
func (f *fakePlay) Playing() bool           { return f.on }
func (f *fakePlay) Position() time.Duration { return f.at }
func (f *fakePlay) Duration() time.Duration { return f.long }
func (f *fakePlay) Seek(d time.Duration)    { f.at = d }
func (f *fakePlay) speed(r float64)         { f.rate = r }
func (f *fakePlay) mute(on bool)            { f.off = on }
func (f *fakePlay) muted() bool             { return f.off }
func (f *fakePlay) ready() bool             { return true }
func (f *fakePlay) failed() bool            { return f.bad }
func (f *fakePlay) Close()                  { f.closed = true }

func playApp(t *testing.T, lang i18n.Lang, name, mime string, open func([]byte, bool) (filePlay, error)) (*App, *ui.Tester, protocol.MediaRef) {
	t.Helper()
	old := openPlay
	openPlay = open
	t.Cleanup(func() { openPlay = old })
	app, _, h := mediaApp(t, lang)
	ref := h.fileRef([]byte("the whole file"), mime, name)
	app.Receive(protocol.ServerFrame{T: "events", Events: []protocol.LogEvent{
		mev(1, time.Minute, "channel", protocol.OriginPartner, protocol.KindAIMsg, protocol.AIMsg{Text: "Here it is.", Media: []protocol.MediaRef{ref}}),
	}})
	tt := mediaTester(app, 1100, 800)
	app.OpenFile(ref, ui.Rect{})
	for range 3 {
		tt.Frame()
	}
	return app, tt, ref
}

func TestAVideoPlaysInTheViewer(t *testing.T) {
	f := &fakePlay{long: 95 * time.Second}
	var sound []bool
	app, tt, _ := playApp(t, i18n.EN, "flow.mp4", "video/mp4", func(b []byte, s bool) (filePlay, error) {
		sound = append(sound, s)
		if string(b) != "the whole file" {
			t.Errorf("the bytes: %q", b)
		}
		return f, nil
	})
	if !f.on || len(sound) != 1 || sound[0] {
		t.Fatalf("the click that opens it plays it: %+v %v", f, sound)
	}
	f.at = 12 * time.Second
	tt.Frame()
	if got := texts(tt); !strings.Contains(got, "0:12") || !strings.Contains(got, "1:35") {
		t.Errorf("its time: %s", got)
	}
	tt.Key(0, ui.KeySpace)
	tt.Frame()
	if f.on {
		t.Error("Space didn't pause it")
	}
	click(t, tt, "Play")
	if !f.on {
		t.Error("Play")
	}
	click(t, tt, "1×")
	click(t, tt, "Mute")
	if f.rate != 1.5 || !f.off {
		t.Errorf("speed %v, off %v", f.rate, f.off)
	}
	r, ok := tt.Find("Position")
	if !ok {
		t.Fatal("no place to drag")
	}
	tt.Press(r.X+r.W/2, r.Y+r.H/2)
	tt.Frame()
	if f.on {
		t.Error("it plays on under the finger")
	}
	tt.Release(r.X+r.W/2, r.Y+r.H/2)
	tt.Frame()
	if !f.on || f.at < 40*time.Second || f.at > 55*time.Second {
		t.Errorf("halfway: %v, playing %v", f.at, f.on)
	}
	app.PausePlaying()
	if f.on {
		t.Error("a window put away plays on")
	}
	tt.Key(0, ui.KeyEscape)
	tt.Frame()
	if !f.closed {
		t.Error("closing the viewer left it open")
	}
}

func TestAVideoThatCantPlaySaysSo(t *testing.T) {
	app, tt, _ := playApp(t, i18n.EN, "odd.mkv", "video/x-matroska", func([]byte, bool) (filePlay, error) { return nil, errors.New("codec") })
	if got := texts(tt); !strings.Contains(got, "Couldn't play this here.") || app.fileView.play != nil || count(tt, "Save a copy") > 2 {
		t.Errorf("said: %s", got)
	}
	f := &fakePlay{bad: true} // it opens, then its picture can't be read
	_, tt, _ = playApp(t, i18n.EN, "odd.mp4", "video/mp4", func([]byte, bool) (filePlay, error) { return f, nil })
	if got := texts(tt); !strings.Contains(got, "Couldn't play this here.") || !f.closed {
		t.Errorf("said: %s", got)
	}
}

// DUCTER_MEDIA_SHOTS=dir DUCTER_PLAY_VIDEO=file DUCTER_PLAY_SOUND=file: real files, played by this Mac.
func TestPlayShots(t *testing.T) {
	dir, clip, song := os.Getenv("DUCTER_MEDIA_SHOTS"), os.Getenv("DUCTER_PLAY_VIDEO"), os.Getenv("DUCTER_PLAY_SOUND")
	if dir == "" || clip == "" || song == "" {
		t.Skip("asks for real files")
	}
	real := openPlay
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		for _, kind := range []string{"video", "sound"} {
			path := map[string]string{"video": clip, "sound": song}[kind]
			mime := map[string]string{"video": "video/mp4", "sound": "audio/mpeg"}[kind]
			b, err := os.ReadFile(path)
			if err != nil {
				t.Fatal(err)
			}
			app, _, _ := playApp(t, lang, filepath.Base(path), mime, func(_ []byte, s bool) (filePlay, error) { return real(b, s) })
			for _, w := range []int{1000, 1400} {
				for _, dark := range []bool{false, true} {
					for _, held := range []bool{false, true} {
						tt := mediaTester(app, w, 800)
						tt.SetDark(dark)
						fv := app.fileView
						if fv.play == nil {
							t.Fatalf("%s didn't open", kind)
						}
						fv.play.mute(true)
						if held {
							fv.play.Pause()
						} else {
							fv.play.Play()
						}
						for range 15 {
							tt.Frame()
							time.Sleep(90 * time.Millisecond)
						}
						if at := fv.play.Position(); held && at < time.Second { // it played, muted, for a person who asks for less motion
							t.Errorf("%s: at %v", kind, at)
						}
						out, err := os.Create(filepath.Join(dir, fmt.Sprintf("%s-%s-%d-dark_%v-held_%v.png", kind, lang, w, dark, held)))
						if err != nil {
							t.Fatal(err)
						}
						_ = png.Encode(out, tt.Image())
						out.Close()
					}
				}
			}
			app.fileView.closeFile()
		}
	}
}

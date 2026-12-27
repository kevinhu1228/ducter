package views

// D1195: a video or a sound plays in the file viewer on the Mac, as on the
// web and the phone (D1179, apps/web/src/player.tsx): the click that opens
// it plays it, the whole picture on the sunken ground, its controls under it
// and never over it. macOS decodes the video (AVFoundation, through MyGo's
// ui/video); a sound is decoded here. One that can't play says so, with
// Open on this Mac and Save a copy.

import (
	"bytes"
	"context"
	"math"
	"time"

	"github.com/egoist/mygo/audio"
	_ "github.com/egoist/mygo/audio/aac"  // m4a, aac
	_ "github.com/egoist/mygo/audio/flac" // flac
	_ "github.com/egoist/mygo/audio/mp3"  // mp3
	"github.com/egoist/mygo/ui"
	"github.com/egoist/mygo/ui/video"

	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
	"github.com/wey-gu/ducter/apps/desktop/internal/theme"
)

// filePlay is what the viewer needs of a playing file, video or sound.
type filePlay interface {
	Play()
	Pause()
	Playing() bool
	Position() time.Duration
	Duration() time.Duration
	Seek(time.Duration)
	speed(float64)
	mute(bool)
	muted() bool
	ready() bool
	failed() bool
	Close()
}

type videoPlay struct{ *ui.VideoPlayer }

func (v videoPlay) speed(r float64) { v.SetRate(r) }
func (v videoPlay) muted() bool     { return v.Volume() == 0 }

// mute turns its sound to nothing. Never the player's own SetMuted: MyGo holds a muted
// video still, as a background picture, for a person who asks for less motion.
func (v videoPlay) mute(on bool) {
	vol := 1.0
	if on {
		vol = 0
	}
	v.SetVolume(vol)
}
func (v videoPlay) ready() bool  { return v.Ready() }
func (v videoPlay) failed() bool { return v.Err() != nil }

type soundPlay struct{ *audio.Player }

func (s soundPlay) speed(r float64) { s.SetSpeed(r) }
func (s soundPlay) mute(on bool) {
	v := 1.0
	if on {
		v = 0
	}
	s.SetVolume(v)
}
func (s soundPlay) muted() bool  { return s.Volume() == 0 }
func (s soundPlay) ready() bool  { return true }
func (s soundPlay) failed() bool { return false }

// openPlay opens a file's bytes (stood in for in tests).
var openPlay = func(b []byte, sound bool) (filePlay, error) {
	if sound {
		p, err := audio.OpenStream(bytes.NewReader(b))
		if err != nil {
			return nil, err
		}
		return soundPlay{p}, nil
	}
	p, err := video.OpenData(b)
	if err != nil {
		return nil, err
	}
	return videoPlay{p}, nil
}

func playKind(kind string) bool { return kind == protocol.FileVideo || kind == protocol.FileAudio }

// loadPlay fetches the whole file and plays it.
func (a *App) loadPlay(fv *fileViewState) {
	if a.Media == nil {
		fv.failed = true
		return
	}
	fv.n++
	n := fv.n
	fv.loading, fv.failed, fv.playFailed = true, false, false
	fv.fetchAt = time.Now()
	read := a.fetchRef(fv.ref, a.sayGot(fv, n))
	var data []byte
	var err error
	a.later(func() { data, err = read(context.Background()) }, func() {
		if n != fv.n || !fv.open {
			return
		}
		fv.loading = false
		if err != nil {
			fv.failed = true
			a.keyMaybeOld(err, fv.ref.ID)
			return
		}
		a.rememberPage(fv.ref.ID, data)
		p, err := openPlay(data, fileKind(fv.ref) == protocol.FileAudio)
		if err != nil {
			fv.playFailed = true
			return
		}
		fv.play, fv.rate, fv.playSeen = p, 1, false
		p.Play()
	})
}

// PausePlaying holds what plays in the viewer: its window went away.
func (a *App) PausePlaying() {
	if fv := a.fileView; fv != nil && fv.play != nil {
		fv.play.Pause()
	}
}

func (fv *fileViewState) togglePlay() {
	if fv.play == nil {
		return
	}
	if fv.play.Playing() {
		fv.play.Pause()
	} else {
		fv.play.Play()
	}
}

var playSpeeds = []float64{1, 1.5, 2}

func nextSpeed(s float64) float64 {
	for i, v := range playSpeeds {
		if v == s {
			return playSpeeds[(i+1)%len(playSpeeds)]
		}
	}
	return 1
}

// playBody is the picture (or the sound's badge) and the controls under it.
func (a *App) playBody(c *ui.Context, fv *fileViewState, kind string) {
	t, p := a.T, fv.play
	if p.failed() {
		p.Close()
		fv.play, fv.playFailed = nil, true
		c.Invalidate()
		return
	}
	if p.Playing() || !p.ready() {
		c.After(100 * time.Millisecond) // its place in the bar moves between the picture's own frames
	}
	ui.Column(c.Key("fv-play")).Fill().Background(t.Sunken).Children(func() {
		stage := ui.Box(c.Key("stage")).Grow(1).MinHeight(0).Padding(t.S4).Center().Cursor(ui.CursorPointer).Clip().
			Label(fileSaveName(fv.ref)).Focusable()
		if !fv.playSeen { // Space is the picture's from the start, not the window button's the sheet opened on
			fv.playSeen = true
			stage.Focus()
		}
		stage.Children(func() {
			v, isVideo := p.(videoPlay)
			switch {
			case !isVideo:
				a.fileBadge(c, fv.ref, 72)
			case !p.ready():
				uiText(c, a.L.T("file.loading")).FontSize(t.SM).TextColor(t.InkMuted)
				ui.Video(c, v.VideoPlayer).Absolute().Size(1, 1)
			default:
				b := stage.Bounds()
				vw, vh := v.Size()
				w, h := fitPlay(float32(vw), float32(vh), b.W-2*t.S4, b.H-2*t.S4, fv.fill)
				ui.Video(c, v.VideoPlayer).Size(w, h).Radius(t.RadiusSM).Label(fileSaveName(fv.ref))
			}
			if p.ready() && !p.Playing() && isVideo {
				ui.Box(c.Key("big")).Absolute().Left((stage.Bounds().W-64)/2).Top((stage.Bounds().H-64)/2).Size(64, 64).Radius(32).
					Background(t.Surface).Shadow(0, 4, 0, 0, t.Line2).IgnoreInput(true).AccessHidden(true).Draw(drawPlay(false, 26)(t.Ink))
			}
		})
		if stage.Clicked() {
			fv.togglePlay()
		}
		a.playBar(c, fv)
	})
}

// fitPlay is the picture whole in its room, and never blown up past its own
// size unless the person fills the window.
func fitPlay(vw, vh, w, h float32, fill bool) (float32, float32) {
	if vw <= 0 || vh <= 0 || w <= 0 || h <= 0 {
		return 1, 1
	}
	s := min(w/vw, h/vh)
	if !fill {
		s = min(s, 1)
	}
	return vw * s, vh * s
}

func (a *App) playBar(c *ui.Context, fv *fileViewState) {
	t, p := a.T, fv.play
	at, long := p.Position().Seconds(), p.Duration().Seconds()
	ui.Row(c.Key("fv-playbar")).Gap(t.S2).AlignItems(ui.Center).Padding(t.S1, t.S4, t.S1, t.S3).Background(t.Surface).
		BorderWidth(1, 0, 0, 0).BorderColor(t.Line).Children(func() {
		label := a.L.T("media.play")
		if p.Playing() {
			label = a.L.T("media.pause")
		}
		if a.iconButtonTip(c, "fv-toggle", label, label, t.ControlMD, btnText, drawPlay(p.Playing(), 22)) {
			fv.togglePlay()
		}
		uiText(c.Key("at"), protocol.DurationWords(math.Floor(at))).FontSize(t.SM).FontFeatures("tnum").FontWeight(700).TextColor(t.Ink).Shrink(0)
		a.scrubber(c, fv, at, long)
		if long > 0 {
			uiText(c.Key("long"), protocol.DurationWords(math.Floor(long))).FontSize(t.SM).FontFeatures("tnum").TextColor(t.InkMuted).Shrink(0)
		}
		if a.buttonFor(c, a.L.T("media.times", fv.rate), a.L.T("media.speed"), btnText, t.ControlSM, t.Surface) {
			fv.rate = nextSpeed(fv.rate)
			p.speed(fv.rate)
		}
		label = a.L.T("media.mute")
		if p.muted() {
			label = a.L.T("media.unmute")
		}
		if a.iconButtonTip(c, "fv-mute", label, label, t.ControlMD, btnText, drawSound(p.muted())) {
			p.mute(!p.muted())
		}
	})
}

// scrubber is the place in the file: a clay groove filled to a raised thumb.
// It holds the file while it is dragged and goes on after.
func (a *App) scrubber(c *ui.Context, fv *fileViewState, at, long float64) {
	t, p := a.T, fv.play
	val := min(at, max(long, 0))
	s := ui.SliderBase(c.Key("fv-scrub"), &val, 0, max(long, 0.001)).Grow(1).MinWidth(80).Height(t.ControlMD).Padding(0, 10).
		Cursor(ui.CursorPointer).Label(a.L.T("media.scrub")).Value(protocol.DurationWords(at))
	if s.Pressed() && !fv.scrubbing {
		fv.scrubbing, fv.scrubWas = true, p.Playing()
		p.Pause()
	}
	if s.Changed() && long > 0 {
		p.Seek(time.Duration(val * float64(time.Second)))
	}
	if fv.scrubbing && !s.Pressed() {
		fv.scrubbing = false
		if fv.scrubWas {
			p.Play()
		}
	}
	f := float32(0)
	if long > 0 {
		f = float32(min(max(val/long, 0), 1))
	}
	s.Draw(drawScrub(t, f, s.Focused(), s.Pressed()))
}

func drawScrub(t *theme.Tokens, f float32, focused, pressed bool) func(p *ui.Painter, r ui.Rect) {
	return func(p *ui.Painter, r ui.Rect) {
		x0, w, cy := r.X+10, r.W-20, r.Y+r.H/2
		p.Fill(ui.Rect{X: x0, Y: cy - 4, W: w, H: 8}, t.SurfaceSunken, 4)
		p.Stroke(ui.Rect{X: x0, Y: cy - 4, W: w, H: 8}, t.Line, 4, 1)
		x := x0 + w*f
		if f > 0 {
			p.Fill(ui.Rect{X: x0, Y: cy - 4, W: w * f, H: 8}, t.Accent, 4)
		}
		k := float32(10)
		if pressed {
			k = 12
		}
		if focused {
			p.Fill(ui.Rect{X: x - k - 3, Y: cy - k - 3, W: 2*k + 6, H: 2*k + 6}, t.Accent, k+3)
		}
		p.Fill(ui.Rect{X: x - k, Y: cy - k + 2, W: 2 * k, H: 2 * k}, t.Line, k)
		p.Fill(ui.Rect{X: x - k, Y: cy - k, W: 2 * k, H: 2 * k}, t.SurfaceRaised, k)
		p.Stroke(ui.Rect{X: x - k, Y: cy - k, W: 2 * k, H: 2 * k}, t.InkSoft, k, 1.5)
	}
}

// drawPlay is the web's play and pause mark, size points across.
func drawPlay(playing bool, size float32) func(fg ui.Color) func(p *ui.Painter, r ui.Rect) {
	return func(fg ui.Color) func(p *ui.Painter, r ui.Rect) {
		return func(p *ui.Painter, r ui.Rect) {
			s := size / 24
			ox, oy := r.X+(r.W-size)/2, r.Y+(r.H-size)/2
			pt := func(x, y float32) (float32, float32) { return ox + x*s, oy + y*s }
			if playing {
				for _, x := range []float32{7.4, 13} {
					px, py := pt(x, 5.8)
					p.Fill(ui.Rect{X: px, Y: py, W: 3.8 * s, H: 12.4 * s}, fg, 1.2*s)
				}
				return
			}
			var tri ui.Path
			tri.MoveTo(pt(8.8, 6.4)).LineTo(pt(8.8, 17.6)).LineTo(pt(17.8, 12)).Close()
			p.FillPath(&tri, fg)
			p.StrokePath(&tri, 1.6*s, fg)
		}
	}
}

// drawSound is a speaker, with its waves or crossed out.
func drawSound(off bool) func(fg ui.Color) func(p *ui.Painter, r ui.Rect) {
	return func(fg ui.Color) func(p *ui.Painter, r ui.Rect) {
		return func(p *ui.Painter, r ui.Rect) {
			const size = 22
			s := float32(size) / 24
			ox, oy := r.X+(r.W-size)/2, r.Y+(r.H-size)/2
			pt := func(x, y float32) (float32, float32) { return ox + x*s, oy + y*s }
			var box, rest ui.Path
			box.MoveTo(pt(4.5, 9.8)).LineTo(pt(4.5, 14.2)).LineTo(pt(7.5, 14.2)).LineTo(pt(11.5, 17.5)).LineTo(pt(11.5, 6.5)).LineTo(pt(7.5, 9.8)).Close()
			p.FillPath(&box, fg)
			p.StrokePath(&box, 1.8*s, fg)
			if off {
				rest.MoveTo(pt(15.5, 9.7)).LineTo(pt(20.1, 14.3)).MoveTo(pt(20.1, 9.7)).LineTo(pt(15.5, 14.3))
			} else {
				arc := func(x, r float64, half float64) {
					for i := range 9 {
						th := -half + 2*half*float64(i)/8
						px, py := pt(float32(x+r*math.Cos(th)), float32(12+r*math.Sin(th)))
						if i == 0 {
							rest.MoveTo(px, py)
						} else {
							rest.LineTo(px, py)
						}
					}
				}
				arc(12.2, 4, 0.75)
				arc(12.2, 7.6, 0.75)
			}
			p.StrokePath(&rest, 1.9*s, fg)
		}
	}
}

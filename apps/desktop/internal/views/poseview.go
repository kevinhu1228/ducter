package views

// D867 (#374): a pose seen large (the web's pose-viewer.tsx). A
// click on a pose of a figure card (a new partner's, or a redraw's six
// states, D860) opens the picture viewer holding that pose instead of
// pictures: the figure twice, side by side, on a light and on a dark ground
// (Pebble's two papers in every theme, PoseLight and PoseDark; one above the
// other where that makes each larger), so a cutout's stray pixels, floor
// shadow or holes show before the person answers. The viewer's own layer
// (the theme's paper, ViewerScrim, as the web's; D-PENDING-SET8),
// bar, side arrows and keys: ←/→ step, Esc, Space, ⌘W and a click beside
// the grounds close; a sideways two-finger swipe steps. No zoom tools and
// no Copy or Save (a draft's frames are not pictures of the conversation).
// Both figures grow out of the face clicked and shrink back into the face
// shown; under Reduce Motion it only shows and goes. It never answers the
// card: the card's Go stays the person's own click on the card.

import (
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/theme"
)

// poseSet is a figure card's poses as the viewer holds them.
type poseSet struct {
	card string // the card they stand on (its decision)
	name string // whose they are
	wear string // the figure and its clay (theme.Wear)
	list []theme.Presence
	// The motion's timeline, on the app's clock: when it opened and from
	// which face, and when the pose shown last changed (and which it is).
	from      ui.Rect
	openedAt  time.Time
	steppedAt time.Time
	shown     int
}

// poseGap is the space between the two grounds (the web's POSE_GAP).
const poseGap = 16

// poseLayout is the two grounds in a stage of w × h (the web's poseLayout):
// side by side, or one above the other where that makes each larger; each a
// square as large as fits (at most 600), the figure 84% of its side.
func poseLayout(w, h float32) (row bool, ground, figure float32) {
	r := min((w-poseGap)/2, h)
	col := min(w, (h-poseGap)/2)
	row = col <= r
	g := col
	if row {
		g = r
	}
	ground = float32(int(max(72, min(g, 600))))
	return row, ground, float32(int(ground*0.84 + 0.5))
}

// poseTileKey is where a pose's face on its card sat (med().tileAt).
func poseTileKey(card string, p theme.Presence) string { return "pose:" + card + ":" + string(p) }

// openPoses opens the viewer on one pose of a card, growing out of its face.
func (a *App) openPoses(set *poseSet, p theme.Presence) {
	i := 0
	for k, q := range set.list {
		if q == p {
			i = k
		}
	}
	s := *set
	s.openedAt, s.shown = a.Now(), i
	if r, ok := a.med().tileAt[poseTileKey(set.card, p)]; ok {
		s.from = r
	}
	a.med().viewer = &viewerState{open: true, poses: &s, i: i, minZoom: 1, maxZoom: 1, scale: 1}
}

// poseOpenDur is how long the figures take to grow out of the face (t-med).
const poseOpenDur = 320 * time.Millisecond

// easeOut is the viewer's curve (cubic-bezier(0.2, 0.8, 0.2, 1), near
// enough): quick out of the start, settling softly.
func easeOut(k float32) float32 {
	k = max(0, min(1, k))
	r := 1 - k
	return 1 - r*r*r
}

// poseWordsKey is how a pose is said (the face's own words, the card's too).
func (a *App) poseWords(p theme.Presence, name string) string {
	return a.L.T(faceLabelKey(p), name)
}

// poseViewer is the viewer holding a card's poses.
func (a *App) poseViewer(c *ui.Context, v *viewerState) {
	m := a.med()
	t := a.T
	w, h := c.Size()
	if w <= 0 {
		w, h = 1100, 800
	}
	ps := v.poses
	v.i = max(0, min(len(ps.list)-1, v.i))
	pose := ps.list[v.i]
	still := c.Preferences().ReduceMotion
	closing := !v.closing.IsZero()
	if closing && (still || a.Now().Sub(v.closing) >= closeDur) {
		m.viewer = nil
		return
	}
	a.dialogBase(c, &v.open, func(back, panel ui.Element) {
		back.Background(t.ViewerScrim)
		panel.Width(w).Height(h).Label(a.L.T("pdraft.poses", ps.name, v.i+1, len(ps.list)))
		bp := ui.Pose{}
		if closing {
			bp = ui.Pose{Fade: 1}
		}
		back.AnimatePose(bp, t.Snappy)
		switch {
		case c.Shortcut(0, ui.KeyLeft):
			v.step(-1)
		case c.Shortcut(0, ui.KeyRight):
			v.step(1)
		case c.Shortcut(0, ui.KeySpace):
			a.closeViewer(c, v)
		}
		ui.Column(c.Key("poses")).Fill().Children(func() {
			a.viewerTop(c, v)
			ui.Row(c.Key("v-stage")).Grow(1).MinHeight(0).Padding(t.S2, t.S5).AlignItems(ui.Center).Gap(t.S3).Children(func() {
				a.viewerArrow(c, v, -1)
				a.poseStage(c, v, pose)
				a.viewerArrow(c, v, 1)
			})
			// The state said under it, where the picture viewer's foot bar is.
			foot := ui.Row(c.Key("pv-says")).Padding(t.S3, t.S5, t.S5, t.S5).Justify(ui.Center).AlignItems(ui.Center).Height(t.ControlMD + t.S3 + t.S5)
			if closing {
				foot.AnimatePose(ui.Pose{Fade: 1}, t.Snappy)
			}
			foot.Children(func() {
				uiText(c.Key("w"), autospace(a.poseWords(pose, ps.name))).FontSize(t.SM).FontWeight(700).TextColor(t.InkSoft).Role(ui.RoleStatus)
			})
		})
	})
	if !v.open {
		// Esc, ⌘W or Back: shrink back into the face first.
		v.open = true
		a.closeViewer(c, v)
	}
	if !v.closing.IsZero() && a.Win != nil {
		c.After(closeDur)
	}
}

// poseStage is the stage the two grounds stand on.
func (a *App) poseStage(c *ui.Context, v *viewerState, pose theme.Presence) {
	t := a.T
	ps := v.poses
	box := ui.Box(c.Key("pv-stage")).Grow(1).MinWidth(0).Fill()
	b := box.Bounds()
	if b.W <= 1 || b.H <= 1 {
		w, h := c.Size()
		if w <= 0 {
			w, h = 1100, 800
		}
		b = a.stageGuess(w, h)
	}
	row, g, f := poseLayout(b.W, b.H-8)
	x0, y0 := (b.W-(2*g+poseGap))/2, (b.H-g)/2
	if !row {
		x0, y0 = (b.W-g)/2, (b.H-(2*g+poseGap))/2
	}
	grounds := [2]ui.Rect{{X: x0, Y: y0, W: g, H: g}, {X: x0 + g + poseGap, Y: y0, W: g, H: g}}
	if !row {
		grounds[1] = ui.Rect{X: x0, Y: y0 + g + poseGap, W: g, H: g}
	}
	still := c.Preferences().ReduceMotion
	if v.i != ps.shown {
		ps.shown, ps.steppedAt = v.i, a.Now()
	}
	box.Children(func() {
		for i, gr := range grounds {
			light := i == 0
			col, key, lkey := t.PoseLight, "light", "pdraft.pose.light"
			if !light {
				col, key, lkey = t.PoseDark, "dark", "pdraft.pose.dark"
			}
			// Keyed by the pose, so a step brings a fresh pair in from its side.
			ground := ui.Box(c.Key("pv-g:"+string(pose)+":"+key)).Absolute().Left(gr.X).Top(gr.Y).Size(g, g).
				Role(ui.RoleImage).Label(a.L.T(lkey, a.poseWords(pose, ps.name)))
			fr := ui.Rect{X: (g - f) / 2, Y: g - f - g*0.06, W: f, H: f}
			ground.Children(func() {
				// The paper is its own layer, so it rises in and fades while the figure flies whole.
				paper := ui.Box(c.Key("paper")).Absolute().Left(0).Top(0).Size(g, g).AccessHidden(true).
					Radius(t.RadiusLG).Background(col).Border(1, t.Line).Shadow(0, t.Raised.Y, 0, 0, t.Raised.Color)
				// The figure is drawn on the whole ground, never clipped to its own square: a
				// frame's floor shadow or specks past its feet are what this is for.
				fig := ui.Box(c.Key("f")).Absolute().Left(0).Top(0).Size(g, g).AccessHidden(true).Draw(func(pt *ui.Painter, r ui.Rect) {
					bmp := theme.FaceAs(ps.wear, pose, f*2)
					if bmp == nil {
						return
					}
					sq := ui.Rect{X: r.X + fr.X, Y: r.Y + fr.Y, W: f, H: f}
					pt.Image(bmp, figureIn(bmp, sq, ps.wear, fitIn(bmp, sq)), ui.Contain)
					// The state's mark at the size it has on a figure everywhere (14% of it, at least 28).
					mw := max(28, f*0.14) / 0.32
					drawStandMark(pt, t, ui.Rect{X: sq.X + f - mw, Y: sq.Y, W: mw, H: mw}, ps.wear, pose, col)
				})
				// Where the figure and its box are in the window: the stage's place, the ground's, its own.
				box := ui.Rect{X: b.X + gr.X, Y: b.Y + gr.Y, W: g, H: g}
				figAt := ui.Rect{X: box.X + fr.X, Y: box.Y + fr.Y, W: f, H: f}
				a.posePose(c, v, fig, paper, box, figAt, pose, still)
			})
		}
	})
	a.poseHand(c, v, box, grounds)
}

// posePose moves a figure and its paper on the viewer's own timeline (the
// app's clock, so it is the same in every frame however the frames come):
// out of the face it was opened from over t-med, the paper rising 6 and
// fading in; in from the side it was stepped to; back into the face shown
// on closing, the paper fading. Reduce Motion: it is simply there, and
// goes (the dim still fades).
func (a *App) posePose(c *ui.Context, v *viewerState, fig, paper ui.Element, box, figAt ui.Rect, pose theme.Presence, still bool) {
	ps := v.poses
	// The pose that lays the figure (at figAt inside its box, scaled about the box's centre) over a face.
	onto := func(tile ui.Rect) ui.Pose {
		s := max(0.05, tile.W/max(1, figAt.W))
		cx, cy := box.X+box.W/2, box.Y+box.H/2
		fx, fy := figAt.X+figAt.W/2, figAt.Y+figAt.H/2
		return ui.Pose{X: tile.X + tile.W/2 - cx - s*(fx-cx), Y: tile.Y + tile.H/2 - cy - s*(fy-cy), Scale: s}
	}
	// k of the way from p to where it rests.
	home := func(p ui.Pose, k float32) ui.Pose {
		s := p.Scale
		if s == 0 {
			s = 1
		}
		return ui.Pose{X: p.X * (1 - k), Y: p.Y * (1 - k), Scale: s + (1-s)*k, Fade: p.Fade * (1 - k)}
	}
	set := func(f, p ui.Pose) {
		fig.AnimatePose(f, ui.Animation{})
		paper.AnimatePose(p, ui.Animation{})
	}
	if still {
		set(ui.Pose{}, ui.Pose{})
		return
	}
	now := a.Now()
	if !v.closing.IsZero() {
		k := easeOut(float32(now.Sub(v.closing)) / float32(closeDur))
		to := ui.Pose{Scale: 0.94, Fade: 1}
		if r, ok := a.med().tileAt[poseTileKey(ps.card, pose)]; ok && r.W > 0 {
			to = onto(r)
		}
		set(home(to, 1-k), ui.Pose{Fade: k})
		c.Invalidate()
		return
	}
	if d := now.Sub(ps.openedAt); ps.from.W > 0 && d < poseOpenDur {
		k := easeOut(float32(d) / float32(poseOpenDur))
		set(home(onto(ps.from), k), home(ui.Pose{Y: 6, Fade: 1}, easeOut(float32(d)/float32(220*time.Millisecond))))
		c.Invalidate()
		return
	}
	if d := now.Sub(ps.steppedAt); !ps.steppedAt.IsZero() && v.dir != 0 && d < poseOpenDur {
		k := easeOut(float32(d) / float32(poseOpenDur))
		in := ui.Pose{X: float32(v.dir) * 72, Fade: 1}
		set(home(in, k), home(in, k))
		c.Invalidate()
		return
	}
	set(ui.Pose{}, ui.Pose{})
}

// poseHand takes the stage's clicks and swipes: a click beside the grounds
// closes (a click on a ground stays), a sideways two-finger swipe steps once.
func (a *App) poseHand(c *ui.Context, v *viewerState, box ui.Element, grounds [2]ui.Rect) {
	swipe := ui.Local(box, "swipe", func() float32 { return 0 })
	down := ui.Local(box, "down", func() [3]float32 { return [3]float32{} })
	in := func(x, y float32) bool {
		for _, g := range grounds {
			if x >= g.X && x <= g.X+g.W && y >= g.Y && y <= g.Y+g.H {
				return true
			}
		}
		return false
	}
	box.HandleInput(func(ev ui.InputEvent) bool {
		switch ev.Kind {
		case ui.InputScroll:
			if ev.Momentum || !ev.Precise {
				return true
			}
			*swipe += ev.DX
			if *swipe > 80 {
				*swipe = -1e6
				v.step(1)
			} else if *swipe < -80 && *swipe > -1e5 {
				*swipe = 1e6
				v.step(-1)
			}
			return true
		case ui.InputPointerDown:
			if ev.Button != 0 {
				return false
			}
			bare := float32(0)
			if !in(ev.X, ev.Y) {
				bare = 1
			}
			*down = [3]float32{bare, ev.X, ev.Y}
			return bare == 1
		case ui.InputPointerUp:
			d := *down
			*down = [3]float32{}
			if d[0] == 1 && !ev.Canceled && abs32(ev.X-d[1]) < 4 && abs32(ev.Y-d[2]) < 4 {
				a.closeViewer(c, v)
				return true
			}
		}
		return false
	})
}

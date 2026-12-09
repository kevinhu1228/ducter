package views

// D565: a partner's figure, its shape beside its clay (design/personas.md
// "Figures"), the same as the web's (apps/web/src/partners.tsx): the six
// on the paper when a partner is made (meetStage), a 3 × 2 picker in
// Settings › 伙伴 above the colours (figurePick; D-PENDING-588: behind
// 换个样子, with the person's own figures as a group of their own), its
// figure opening large from its open row (rowFace), and the one just made
// walking into its own conversation (walkIn, welcome.go's helloAvatar).

import (
	"math"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
	"github.com/wey-gu/ducter/apps/desktop/internal/theme"
)

// lookForFigure is the clay a figure arrives in: its own suggested clay,
// unless another partner has it, then the first nobody has (lookForFigure
// on the web).
func (a *App) lookForFigure(figure string) string {
	taken := map[string]bool{}
	for _, p := range a.S.Partners {
		taken[p.Look] = true
	}
	if own := protocol.FigureLook[figure]; own != "" && !taken[own] {
		return own
	}
	for _, l := range protocol.PartnerLooks[1:] {
		if !taken[l] {
			return l
		}
	}
	return "sage"
}

// figurePick is the six figures as a 3 × 2 grid, each standing in the
// given clay (the partner's own, so the person sees what they'd get) or,
// with own, in its suggested clay, at one optical size; the chosen one as
// the shared choices show theirs. In a partner's row (not own) the figure
// folders the person added come too, each a chip named by its folder and
// drawn from its idle frame (#374, D800): the one the partner wears is the
// chosen one, and every usable folder stays there while it is installed,
// so a figure picked away can be picked back. D-PENDING-588 (#588): with
// folders the picker is two groups, 你加的样子 / Your figures first (up to
// four a row, each chip wider so its folder's name takes two lines before
// it is cut) and 自带的样子 / Built-in figures under it, never one wall of
// every figure. It returns the figure clicked, or "".
func (a *App) figurePick(c *ui.Context, key, value, look string, own bool) string {
	t := a.T
	hit := ""
	type figChip struct{ id, name, air string }
	var yours, six []figChip
	if !own {
		for _, f := range a.yourFigures() {
			yours = append(yours, figChip{f.Slug, f.Name, firstNonEmpty(f.Air, a.L.T("partners.figure.yours"))})
		}
	}
	for _, f := range protocol.PartnerFigures {
		six = append(six, figChip{f, a.L.T("partners.figure." + f), a.L.T("partners.figure.air." + f)})
	}
	// The shared choices' clay (D76, D161): a sunken track, the chosen one a
	// white surface standing on its 2-point base in ink 700, the others muted.
	track := func(tk string, chips []figChip, cols int, w, h float32, wide bool) ui.Element {
		return ui.Column(c.Key("figs:" + key + ":" + tk)).Width(float32(cols)*w + float32(cols+1)*t.S1).Gap(t.S1).Padding(t.S1).Radius(t.RadiusMD).Background(t.SurfaceSunken).Children(func() {
			for row := 0; row*cols < len(chips); row++ {
				ui.Row(c.Key("figs-row:" + key + tk + string(rune('0'+row)))).Gap(t.S1).Children(func() {
					for _, fc := range chips[row*cols : min(len(chips), row*cols+cols)] {
						f := fc.id
						on := f == value
						name := fc.name
						clay := look
						if own || clay == "" {
							clay = firstNonEmpty(protocol.FigureLook[f], "sand")
						}
						wear := theme.Wear(clay, f)
						chip := ui.Column(c.Key("fig:"+key+":"+f)).Size(w, h).Radius(t.RadiusSM).Padding(6, 0, 6, 0).Gap(2).AlignItems(ui.Center).Justify(ui.End).
							Cursor(ui.CursorPointer).Role(ui.RoleRadio).Label(a.L.T("partners.figure.label", name, fc.air)).AccessSelected(on).Focusable()
						fg, weight := t.InkMuted, 500
						switch {
						case on:
							chip.Background(t.Surface).Shadow(0, 2, 0, 0, t.Line2)
							fg, weight = t.Ink, 700
						case chip.Pressed():
							chip.Background(t.Ink.Alpha(0.08))
						case chip.Hovered():
							chip.Background(t.Ink.Alpha(0.04))
							fg = t.InkSoft
						}
						chip.Children(func() {
							ui.Box(c.Key("fs")).Size(40, 40).Shrink(0).AccessHidden(true).Draw(func(pt *ui.Painter, r ui.Rect) {
								bmp := theme.FaceAs(wear, theme.Idle, 80)
								if bmp == nil {
									return
								}
								box := ui.Rect{X: r.X + 2, Y: r.Y + 4, W: r.W - 4, H: r.H - 4}
								at := fitIn(bmp, box)
								at.Y = box.Y + box.H - at.H
								pt.Image(bmp, figureIn(bmp, box, wear, at), ui.Contain)
							})
							words := uiText(c, name).FontSize(t.XS).FontWeight(weight).TextColor(fg).AccessHidden(true)
							if wide {
								// Two lines centred under the figure before an end is cut.
								words.MaxWidth(w - 8).MaxLines(2).TextAlign(ui.Center)
							} else {
								words.SingleLine().MaxWidth(w - 6)
							}
						})
						if chip.Clicked() && !on {
							hit = f
						}
					}
				})
			}
		})
	}
	if len(yours) == 0 {
		track("six", six, 3, 64, 72, false).Role(ui.RoleRadioGroup).Label(a.L.T("partners.figure"))
		return hit
	}
	ui.Column(c.Key("figs-groups:" + key)).Gap(t.S1).Role(ui.RoleRadioGroup).Label(a.L.T("partners.figure")).Children(func() {
		uiText(c, a.L.T("partners.figs.yours")).FontSize(t.SM).TextColor(t.InkMuted)
		track("yours", yours, min(4, len(yours)), 80, 88, true)
		ui.Box(c).Height(t.S1)
		uiText(c, a.L.T("partners.figs.builtin")).FontSize(t.SM).TextColor(t.InkMuted)
		track("six", six, 3, 64, 72, false)
	})
	return hit
}

// yourFigures are the figure folders the home lists whose frames the Mac
// has (an unusable folder never shows: the pebble stands in for it).
func (a *App) yourFigures() []protocol.CustomFigureInfo {
	var out []protocol.CustomFigureInfo
	for _, f := range a.S.Figures {
		if theme.IsCustomFigure(f.Slug) {
			out = append(out, f)
		}
	}
	return out
}

// figureName is what a figure is called in words: a built-in's own name,
// a folder's name (#374).
func (a *App) figureName(f string) string {
	for _, x := range a.S.Figures {
		if x.Slug == f && x.Name != "" {
			return x.Name
		}
	}
	return a.L.T("partners.figure." + f)
}

// figureIn is where a partner's figure in wear stands in its box r (D565):
// the pebble where its caller put it (pebble); another figure fitted into a
// square as wide as r on r's bottom edge, centred, then scaled by its
// optical size about its feet, so every figure reads as the same size.
func figureIn(bmp *ui.Bitmap, r ui.Rect, wear string, pebble ui.Rect) ui.Rect {
	if bmp == nil || theme.FigureOf(wear) == "pebble" {
		return pebble
	}
	at := fitIn(bmp, ui.Rect{X: r.X, Y: r.Y + r.H - r.W, W: r.W, H: r.W})
	o := theme.OpticalOf(wear)
	w, h := at.W*o, at.H*o
	return ui.Rect{X: at.X + at.W/2 - w/2, Y: pebble.Y + pebble.H - h, W: w, H: h}
}

// meetHop is how long the chosen figure's hop forward takes.
const meetHop = 620 * time.Millisecond

// meetStage is the moment a partner is made (D565): the six stand on the
// paper, breathing and blinking out of step, the chosen one raised; a
// click hops it forward, its name and its air beneath. Reduce Motion
// stills it all (the chosen one still stands raised).
func (a *App) meetStage(c *ui.Context) {
	t := a.T
	ps := &a.partners
	uiText(c, a.L.T("partners.meet")).FontSize(t.SM).TextColor(t.InkMuted)
	ui.Row(c.Key("meet")).Gap(t.S1).Padding(t.S4, t.S2, t.S2, t.S2).Radius(t.RadiusMD).Background(t.SurfaceSunken).AlignItems(ui.End).
		Role(ui.RoleRadioGroup).Label(a.L.T("partners.figure")).Children(func() {
		for i, f := range protocol.PartnerFigures {
			on := f == ps.figure
			clay := protocol.FigureLook[f]
			if on {
				clay = ps.look
			}
			wear := theme.Wear(clay, f)
			name := a.L.T("partners.figure." + f)
			cell := ui.Box(c.Key("meet:" + f)).Grow(1).Height(76).AlignItems(ui.Center).Justify(ui.End).Radius(t.RadiusSM).
				Cursor(ui.CursorPointer).Role(ui.RoleRadio).Label(a.L.T("partners.figure.label", name, a.L.T("partners.figure.air."+f))).AccessSelected(on).Focusable()
			lift := float32(0)
			if on {
				lift = 1
			}
			if !c.Preferences().ReduceMotion {
				lift = cell.Spring("lift", lift, ui.SpringOptions{Duration: 360 * time.Millisecond, Bounce: 0.3})
			}
			phase := phaseOf("meet:" + f + string(rune('a'+i)))
			hop := time.Time{}
			if on {
				hop = ps.hopAt
			}
			cell.Children(func() {
				ui.Box(c.Key("mf")).Size(56, 56).Shrink(0).AccessHidden(true).Draw(func(pt *ui.Painter, r ui.Rect) {
					bmp := theme.FaceAs(wear, theme.Idle, 112)
					if bmp == nil {
						return
					}
					s := 1 + 0.12*lift
					dy := -6 * lift
					if !pt.Preferences().ReduceMotion && !hop.IsZero() {
						if el := pt.Now().Sub(hop); el < meetHop {
							x := float64(el) / float64(meetHop)
							dy -= float32(9 * math.Abs(math.Sin(x*math.Pi*1.5)) * math.Exp(-2.4*x))
							pt.AnimationFrame()
						}
					}
					box := ui.Rect{X: r.X + r.W*(1-s)/2, Y: r.Y + r.H*(1-s), W: r.W * s, H: r.H * s}
					at := fitIn(bmp, box)
					at.Y = r.Y + r.H - at.H
					at = figureIn(bmp, box, wear, at) // D565: one optical size
					at.Y += dy
					var lids *blinkArt
					if b := theme.FaceClosedAs(wear, 112); b != nil {
						lids = &blinkArt{closed: b, lids: theme.LidsOf(wear)}
					}
					clayArt(pt, at, bmp, idleBreathe, phase, lids)
				})
			})
			if cell.Clicked() && !on {
				ps.figure, ps.hopAt = f, a.Now()
				if !ps.ownLook {
					ps.look = a.lookForFigure(f)
				}
			}
		}
	})
	ui.Row(c.Key("meet-who")).Gap(t.S2).Justify(ui.Center).AlignItems(ui.Baseline).Role(ui.RoleStatus).Children(func() {
		uiText(c, a.L.T("partners.figure."+ps.figure)).FontSize(t.MD).FontWeight(700).TextColor(t.Ink)
		uiText(c, a.L.T("partners.figure.air."+ps.figure)).FontSize(t.SM).TextColor(t.InkSoft)
	})
}

// walkInFor is how long a partner just made takes to walk into its
// conversation.
const walkInFor = 900 * time.Millisecond

// walkIn is where the one just made stands el into its walk: in from the
// side with two small steps (web app.css .walk-in).
func walkIn(el time.Duration) (dx, dy float32) {
	x := float64(el) / float64(walkInFor)
	e := 1 - math.Pow(1-x, 3)
	dx = float32(-56 * (1 - e))
	dy = float32(-4 * math.Abs(math.Sin(x*2*math.Pi)) * (1 - x))
	return dx, dy
}

// rowFace is a partner's figure in its open row in Settings › 伙伴
// (D-PENDING-588, #588): D867's pose cell, heard as 放大看 / See it large
// and whose it is; a click opens the viewer on its six states, growing out
// of the figure and going back into it from whichever pose it shows. It
// changes nothing.
func (a *App) rowFace(c *ui.Context, id string) {
	sp := a.speakerFor(id)
	card := "partner:" + id
	m := a.med()
	if m.tileAt == nil {
		m.tileAt = map[string]ui.Rect{}
	}
	a.noteFig("stone:row-"+id, sp.Wear, sp.Name, sp.Brand)
	open, at := a.poseTile(c, "face:"+id, spoken(a.L, a.L.T("pdraft.pose.open"), sp.Name), a.L.T("pdraft.pose.open"), 52, 40, func(pt *ui.Painter, r ui.Rect) {
		bmp := theme.FaceAs(sp.Wear, theme.Idle, 80)
		if bmp == nil {
			return
		}
		at := fitIn(bmp, r)
		at.Y = r.Y + r.H - at.H
		pt.Image(bmp, figureIn(bmp, r, sp.Wear, at), ui.Contain)
	})
	if at.W > 0 {
		for _, p := range draftStage {
			m.tileAt[poseTileKey(card, p)] = at
		}
	}
	if open {
		a.openPoses(&poseSet{card: card, name: sp.Name, wear: sp.Wear, list: draftStage}, theme.Idle)
	}
}

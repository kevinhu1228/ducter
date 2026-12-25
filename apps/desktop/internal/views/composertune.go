package views

import (
	"fmt"
	"math"
	"slices"
	"strings"
	"time"

	"github.com/egoist/mygo/ui"
	"github.com/wey-gu/ducter/apps/desktop/internal/client"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
	"github.com/wey-gu/ducter/apps/desktop/internal/store"
	"github.com/wey-gu/ducter/apps/desktop/internal/theme"
)

// composerTuneState is the one chip under an opened task's composer and
// its card (D387, was D354's two chips): whether the card is open and on
// which page (D1144: "" the first, "agents", "models", "computers"), another
// agent or computer set there and not yet moved to, the level moved to and
// not yet switched, the level last switched to from it, the task whose model
// list was last asked for, and the one quiet line said after a choice.
type composerTuneState struct {
	open    bool
	openFor string
	page    string
	draft   *steerDraft
	// drawn is the page last drawn, just this frame the first of a page:
	// its chosen row comes into sight.
	drawn     string
	just      bool
	pend      float64
	pendSet   bool
	pendAt    time.Time
	sent      string
	cardFor   string
	askedFor  string
	said      string
	saidFor   string
	saidAt    time.Time
	shownWith string
	// fit (D929) is what the composer being drawn gives up in its row (cmpFit).
	fit int
	// focused is the task whose composer had the keyboard last frame: its
	// hint shows only then (calm at rest).
	focused string
}

// tuneSaidFor is how long 下一轮起用 {model} / From its next turn… stays.
const tuneSaidFor = 8 * time.Second

// tuneSettle is how long the stepped control rests before it switches
// (the web's SETTLE_MS): a run of arrow keys switches once.
const tuneSettle = 700 * time.Millisecond

// tuneResetTo is 回到默认 / Back to default: the model's own default level,
// when the agent names one and the task is off it (the web's resetTo).
func tuneResetTo(m *protocol.ModelChoice, effort string) string {
	if m.DefaultEffort == "" || !slices.Contains(m.Efforts, m.DefaultEffort) || effort == m.DefaultEffort {
		return ""
	}
	return m.DefaultEffort
}

// tuneMarkBars is how full the chip's level mark is: one to three bars for
// the level's place among the model's (the web's markBars).
func tuneMarkBars(i, n int) int {
	if i < 0 || n <= 0 {
		return 0
	}
	return max(1, int(math.Round(float64(i+1)/float64(n)*3)))
}

// composerTune is the task's model and effort, always in sight under its
// composer while it can still be switched: one chip that reads as a
// phrase (the model in ink, the effort muted with a small level mark),
// opening one card (D1144): the effort big, a stepped control over the levels
// the model takes (its live list, D352: a level it doesn't take isn't there),
// 回到默认 / Back to default, then a line each for the model, who does it and
// the computer, each turning the card to its list. A model or an effort is
// D282's in-place switch: the running turn finishes as it was, the next one
// uses the new setting, said once in a quiet line. Another agent or computer
// is set there first and moves on its one Go. Before the agent's live list
// (or where it lists none) the chip still says who is steered (D677) and the
// card has its lines.
func (a *App) composerTune(c *ui.Context, task *store.Task) {
	a.drainSwitch()
	if !canSwitch(task) {
		return
	}
	ct := &a.ctune
	if !a.S.Welcomed || a.Status != client.Connected {
		ct.askedFor = ""
	} else {
		askKey := task.ID
		if a.columnsOn {
			askKey = "cols:" + strings.Join(a.beside, ",")
			if d := a.deskNow(); d != nil {
				askKey = "desk:" + d.key
			}
		}
		if ct.askedFor != askKey {
			// The agent's own list, read again for each task (or column set) opened
			// and on reconnect (D352: the home keeps it per agent version, so asking
			// is cheap).
			ct.askedFor = askKey
			if !a.columnsOn && ct.openFor != task.ID {
				a.closeSwitch() // another task's card; one a door opened for this task stays
			}
			a.send(protocol.TaskNewOptions{T: "task_new_options"})
		}
	}
	h := task.Harness()
	models, model, effort, _ := a.liveTune(task, task.Place().Device)
	pick := func(m, e, said string) {
		a.send(protocol.TaskSwitch{T: "task_switch", TaskID: task.ID, Harness: h, Model: m, Effort: e})
		ct.said, ct.saidFor, ct.saidAt = said, task.ID, a.Now()
	}
	var levels []string
	modelID := ""
	if model != nil {
		levels, modelID = model.Efforts, model.ID
	}
	at := slices.Index(levels, effort)
	open := ct.open && ct.openFor == task.ID
	if ct.cardFor == task.ID && ct.shownWith != modelID {
		// The task's model changed elsewhere (web, partner, another agent):
		// clear any pending effort from the old model before commit() can run.
		ct.shownWith, ct.pendSet, ct.sent = modelID, false, ""
	}
	if open && ct.cardFor != task.ID {
		// Another task's card opened: start again from it.
		ct.cardFor, ct.shownWith, ct.pendSet, ct.sent = task.ID, modelID, false, ""
	}
	ownsCard := open || (!a.columnsOn && ct.cardFor == task.ID) || (ct.cardFor == task.ID && ct.pendSet)
	// The level moved to and resting long enough switches; it stays shown
	// as picked until the task's own effort says so.
	commit := func() {
		if !ct.pendSet || ct.cardFor != task.ID {
			return
		}
		k := int(ct.pend)
		if k < 0 || k >= len(levels) {
			return
		}
		lv := levels[k]
		was := ct.sent
		if was == "" {
			was = effort
		}
		if lv != was {
			ct.sent = lv
			pick(modelID, lv, a.L.T("tune.next.effort", a.effortWord(lv)))
		}
	}
	if ownsCard && ct.pendSet {
		if ct.pendAt.Add(tuneSettle).After(a.Now()) {
			c.After(ct.pendAt.Add(tuneSettle).Sub(a.Now()))
		} else {
			commit()
		}
	}
	shown := at
	if ownsCard && ct.pendSet && ct.cardFor == task.ID {
		shown = int(ct.pend)
	}
	eWord := a.L.T("newtask.effort.default") // the agent's own, unnamed
	if shown >= 0 && shown < len(levels) {
		eWord = a.effortWord(levels[shown])
	}
	wasOpen := open
	var chip ui.Element
	if model != nil {
		chip = a.tuneChip(c, task, model, levels, shown, eWord, open)
	} else {
		chip = a.tuneStillChip(c, task, open)
	}
	if chip.Clicked() {
		if open {
			a.closeSwitch()
			open = false
		} else {
			a.openSwitch(task.ID)
			ct.page = ""
			if ct.cardFor != task.ID || ct.shownWith != modelID {
				ct.cardFor, ct.shownWith, ct.pendSet, ct.sent = task.ID, modelID, false, ""
			}
			open = true
		}
	}
	if open {
		ui.PopoverBase(c, chip, &ct.open, func(panel ui.Element) {
			panel.Margin(a.T.S2, 0, 0, 0).Width(tuneCardW).Padding(a.T.S4, a.T.S4, a.T.S3, a.T.S4).Radius(a.T.RadiusMD).Background(a.T.Surface).AttachEdgeMargin(12).
				Shadow(0, a.T.Floating.Y, a.T.Floating.Blur, 0, a.T.Floating.Color).Border(1, a.T.LineSoft)
			if ct.page != "" && panel.OverlayShortcut(0, ui.KeyEscape) {
				ct.page = "" // Escape takes one step (D573): a list back to the card, then the card away
			}
			a.tuneCard(c, panel, task, tuneView{models: models, model: model, levels: levels, shown: shown, eWord: eWord, pick: pick})
		})
		if !ct.open {
			a.closeSwitch()
			open = false
		}
	}
	if wasOpen && !open {
		commit()
	}
	t := a.T
	if !open && ct.saidFor == task.ID && ct.said != "" {
		if left := tuneSaidFor - a.Now().Sub(ct.saidAt); left > 0 {
			c.After(left)
			uiText(c.Key("ct-said"), ct.said).FontSize(t.XS).TextColor(t.InkMuted).SingleLine().MinWidth(0).Shrink(1).Role(ui.RoleAlert)
		} else {
			ct.said = ""
		}
	}
}

// tuneCardW is the one card's width (the web's 320).
const tuneCardW = 320

// tuneView is what the chip has worked out for its card.
type tuneView struct {
	models []protocol.ModelChoice
	model  *protocol.ModelChoice
	levels []string
	shown  int
	eWord  string
	pick   func(m, e, said string)
}

// tuneCard is the one card's page (D1144).
func (a *App) tuneCard(c *ui.Context, panel ui.Element, task *store.Task, v tuneView) {
	t := a.T
	ct := &a.ctune
	ct.just, ct.drawn = ct.drawn != ct.page, ct.page
	list, asked := a.S.Candidates[task.ID]
	cur := steerCurrent(list)
	h := task.Harness()
	device := ""
	if cur != nil {
		device = cur.Device
	}
	harness, modelID, models := h, "", v.models
	agent := a.agentName(task)
	model := a.L.T("newtask.effort.default")
	switch {
	case v.model != nil:
		modelID, model = v.model.ID, v.model.Label
	case task.Model() != "":
		model = a.modelWord(h, task.Place().Device, task.Model())
	}
	if d := ct.draft; d != nil {
		harness, device, modelID = d.harness, d.device, d.model
		agent, model, models = harnessName(harness), a.L.T("newtask.effort.default"), nil
		if o := a.S.NewTaskOptions; o != nil {
			models = steerModels(o.Models, harness, device)
		}
		if d.model != "" {
			model = a.modelWord(harness, device, d.model)
		}
		for _, m := range models {
			if m.ID == d.model || d.model == "" && m.Default {
				modelID, model = m.ID, m.Label // on its own default, the default by name
			}
		}
	}
	devName := a.computerName(firstNonEmpty(device, task.Place().Device, "local"))
	take := func(cd protocol.Candidate, m string) {
		ct.draft, ct.page = steerDraftOf(cur, cd, m), ""
		a.lo.switchErr = ""
	}
	switch ct.page {
	case "models":
		panel.Label(a.L.T("newtask.model"))
		a.tuneListHead(c, a.L.T("newtask.model"))
		a.tuneList(c, a.L.T("newtask.model"), func() {
			for _, m := range models {
				if !a.tuneRow(c, "ct-model:"+m.ID, m.Label, "", m.ID == modelID, false, nil) {
					continue
				}
				switch {
				case ct.draft != nil:
					ct.draft.model, ct.page = m.ID, ""
				case m.ID == modelID:
					ct.open = false
				default:
					ct.open = false
					v.pick(m.ID, "", a.L.T("tune.next.model", m.Label))
				}
			}
		})
		if ct.draft == nil && slices.ContainsFunc(steerAgents(list, device), func(x protocol.Candidate) bool { return !x.Current && steerNow(x) }) {
			ui.Box(c).Height(1).Background(t.LineSoft).Margin(t.S1+2, 0, 0, 0)
			if a.tuneLine(c, "ct-others", a.L.T("tune.others"), "", true) {
				ct.page = "agents"
			}
		}
	case "agents":
		panel.Label(a.L.T("newtask.who"))
		a.tuneListHead(c, a.L.T("newtask.who"))
		if !asked {
			a.note(c, a.L.T("who.loading"))
			break
		}
		a.tuneList(c, a.L.T("newtask.who"), func() {
			for _, cd := range steerAgents(list, device) {
				off := !steerNow(cd) && !cd.Current
				why := firstNonEmpty(a.whereCandReason(cd), a.candReason(cd))
				if cd.Current {
					why = a.L.T("who.now")
				}
				if a.tuneRow(c, "ct-agent:"+cd.Harness, harnessName(cd.Harness), why, cd.Harness == harness, off, func() {
					if bmp := theme.Clay(coinArt(cd.Harness, off)); bmp != nil {
						img := ui.Image(c, bmp).Size(28, 28).Shrink(0)
						if off && !coinKnown(cd.Harness) {
							img.Grayscale()
						}
					}
				}) {
					take(cd, map[bool]string{false: cd.Model}[cd.Current])
				}
			}
		})
	case "computers":
		panel.Label(a.L.T("tune.computer"))
		a.tuneListHead(c, a.L.T("tune.computer"))
		if !asked {
			a.note(c, a.L.T("who.loading"))
			break
		}
		now := task.Model()
		if ct.draft != nil {
			now = ct.draft.model
		}
		devs := a.computers()
		a.tuneList(c, a.L.T("tune.computer"), func() {
			for _, r := range steerComputers(devs, list, harness, now) {
				if a.tuneRow(c, "ct-dev:"+r.dev.ID, r.dev.Name, a.steerWhy(r, cur, harness), r.dev.ID == device, r.doer == nil, func() {
					a.deviceClay(c, "ct:"+r.dev.ID, r.dev).Size(36, 28).Shrink(0)
				}) {
					m := r.doer.Model
					if r.doer.Harness == harness {
						m = now
					}
					take(*r.doer, m)
				}
			}
		})
	default:
		panel.Label(a.L.T("who.switch"))
		if ct.draft == nil && v.model != nil && len(v.levels) > 0 {
			a.tuneEffort(c, v.model, v.levels, v.shown, v.eWord, v.pick)
			ui.Box(c).Height(1).Background(t.LineSoft).Margin(t.S2+2, 0, t.S1, 0)
		}
		if a.tuneLine(c, "tp-model", a.L.T("newtask.model"), model, len(models) > 0) {
			ct.page = "models"
		}
		if a.tuneLine(c, "tp-agent", a.L.T("newtask.who"), agent, true) {
			ct.page = "agents"
		}
		if a.manyComputers() && a.tuneLine(c, "tp-computer", a.L.T("tune.computer"), devName, true) {
			ct.page = "computers"
		}
		if ct.draft != nil {
			a.tuneGo(c, task, cur, *ct.draft, devName)
		}
	}
	if a.lo.switchErr != "" && a.lo.errFor == task.ID {
		uiText(c.Key("ct-err"), keepClauses(a.lo.switchErr)).FontSize(t.SM).TextColor(t.Failed.Ink).LineHeight(1.45).Margin(t.S2, 0, t.S1, 0).Role(ui.RoleAlert)
	}
	if ct.saidFor == task.ID && ct.said != "" && a.Now().Sub(ct.saidAt) < tuneSaidFor {
		uiText(c.Key("ct-said-in"), ct.said).FontSize(t.XS).TextColor(t.InkMuted).Margin(t.S2, 0, 0, 0).Role(ui.RoleAlert)
	}
}

// steerWhy is a computer row's one quiet line: 现在 where it runs, who would
// do it there when it isn't the same agent, else what sets it apart; for one
// that can't take it, why.
func (a *App) steerWhy(r steerRow, cur *protocol.Candidate, harness string) string {
	switch {
	case r.doer != nil && cur != nil && r.dev.ID == cur.Device:
		return a.L.T("who.now")
	case r.doer != nil && r.doer.Harness != harness:
		return a.L.T("tune.there", harnessName(r.doer.Harness))
	case r.doer != nil:
		return a.computerSetsApart(r.dev)
	case r.dev.State == protocol.DeviceAsleep || r.dev.State == protocol.DeviceUnreachable:
		return a.computerState(r.dev)
	case r.no != nil:
		return firstNonEmpty(a.whereCandReason(*r.no), a.candReason(*r.no), a.L.T("tune.nobody"))
	}
	return a.L.T("tune.nobody")
}

// tuneGo is what the draft does and its one Go: another agent, or another
// computer (from its saved progress, the branch pushed first; a sign-in
// there, and the user's Chrome said plainly when it widens access).
func (a *App) tuneGo(c *ui.Context, task *store.Task, cur *protocol.Candidate, d steerDraft, devName string) {
	t := a.T
	moving := d.device != "" && (cur == nil || d.device != cur.Device)
	to := d.cand
	to.Model = d.model
	// The lines above say the model: the button names the agent alone.
	name, label := a.candName(to), a.L.T("who.go", harnessName(to.Harness))
	if moving {
		name, label = devName, a.L.T("switch.move.go", devName)
	}
	ui.Column(c.Key("tp-go")).Gap(t.S2).Padding(t.S2, 0, t.S1, 0).Children(func() {
		if moving {
			a.moveLines(c, task, d.cand)
		} else {
			key := "who.switch.note.idle"
			if at := task.Attention(); at == protocol.Working || at == protocol.Queued {
				key = "who.switch.note"
			}
			uiText(c, a.L.T(key)).FontSize(t.SM).TextColor(t.InkSoft).LineHeight(1.45)
		}
		ui.Column(c).Children(func() { // the card's width, as the web's
			if a.lo.switching != "" && a.lo.switchingFor == task.ID {
				a.busyButton(c, label, task.Title(), t.ControlMD, t.Surface)
				return
			}
			if a.buttonFor(c, label, task.Title(), btnPrimary, t.ControlMD, t.Surface) {
				a.lo.switching, a.lo.switchingFor, a.lo.switchErr = name, task.ID, ""
				sw := protocol.TaskSwitch{T: "task_switch", TaskID: task.ID, Harness: d.harness, Model: d.model}
				if moving {
					sw.Device = d.device
				}
				a.send(sw)
			}
		})
	})
}

// tuneListHead is a list page's head: back to the card, and the list's name.
func (a *App) tuneListHead(c *ui.Context, name string) {
	t := a.T
	ui.Row(c.Key("tp-list-head")).Gap(t.S2).AlignItems(ui.Center).Margin(0, 0, t.S1+2, 0).Children(func() {
		b := ui.Box(c.Key("tp-back")).Size(32, 32).Radius(16).Shrink(0).Background(t.SurfaceSunken).Center().
			Cursor(ui.CursorPointer).Role(ui.RoleButton).Label(a.L.T("tune.back")).Tooltip(a.L.T("tune.back")).Focusable()
		if b.Hovered() {
			b.Background(t.LineSoft)
		}
		b.Children(func() { a.glyph(c, 12, drawBack(t.InkSoft)) })
		if b.Clicked() {
			a.ctune.page = ""
		}
		uiText(c, name).FontSize(t.XS).FontWeight(700).TextColor(t.InkMuted)
	})
}

// tuneList is a list page's rows, scrolling past 320.
func (a *App) tuneList(c *ui.Context, name string, rows func()) {
	ui.Scroll(c.Key("tp-list:" + a.ctune.page)).MaxHeight(320).Children(func() {
		ui.Column(c).Gap(2).Role(ui.RoleRadioGroup).Label(name).Children(rows)
	})
}

// tuneRow is one choice in the card's lists: its picture, its name, one
// quiet line, a check when it is on.
func (a *App) tuneRow(c *ui.Context, key, name, why string, on, off bool, art func()) bool {
	t := a.T
	row, hit := a.menuRowEl(c, key, spoken(a.L, name, why), on, off, func() {
		if art != nil {
			ui.Box(c).Width(36).Shrink(0).Center().Children(art)
		}
		ui.Column(c).Grow(1).MinWidth(0).Gap(1).Children(func() {
			uiText(c, name).FontSize(t.SM).TextColor(t.Ink).SingleLine()
			if why != "" {
				uiText(c, why).FontSize(t.XS).TextColor(t.InkMuted).MaxLines(2)
			}
		})
	})
	if on && a.ctune.just {
		row.ScrollIntoView(ui.ScrollIntoViewOptions{Block: ui.ScrollCenter})
	}
	return hit
}

// tuneLine is one fact of the card and what it is now; a press turns the
// card to its list (turns false: said, nothing to press).
func (a *App) tuneLine(c *ui.Context, key, name, value string, turns bool) bool {
	t := a.T
	m := ui.Row(c.Key(key)).MinHeight(40).Gap(t.S2).AlignItems(ui.Center).Padding(0, t.S2).Margin(0, -t.S2).Radius(t.RadiusSM).Label(spoken(a.L, name, value))
	if turns {
		m.Cursor(ui.CursorPointer).Role(ui.RoleButton).Focusable()
		if m.Hovered() {
			m.Background(t.SurfaceSunken)
		}
	}
	m.Children(func() {
		if value == "" {
			uiText(c, name).FontSize(t.SM).FontWeight(600).TextColor(t.InkSoft).SingleLine().Shrink(1).MinWidth(0).AccessHidden(true)
			ui.Spacer(c)
		} else {
			uiText(c, name).FontSize(t.XS).FontWeight(700).TextColor(t.InkMuted).Shrink(0).AccessHidden(true)
			ui.Spacer(c)
			uiText(c, value).FontSize(t.SM).FontWeight(650).TextColor(t.Ink).SingleLine().Shrink(1).MinWidth(0).AccessHidden(true)
		}
		if turns {
			a.glyph(c, 10, drawChevron(t.InkMuted, false))
		}
	})
	return turns && m.Clicked()
}

// tuneChip is the one quiet chip: the agent muted (D677), the model in
// ink, then the effort muted with its level mark, a caret; no fill until
// hovered; open, it stands on the surface on its clay ledge.
func (a *App) tuneChip(c *ui.Context, task *store.Task, model *protocol.ModelChoice, levels []string, shown int, eWord string, open bool) ui.Element {
	t := a.T
	agent := a.agentName(task)
	about := spoken(a.L, agent, a.L.T("newtask.model"), model.Label)
	if len(levels) > 0 {
		about = spoken(a.L, agent, a.L.T("newtask.model"), model.Label, a.L.T("newtask.effort"), eWord)
	}
	narrow := a.cmpDrops(cmpDropEffort)
	return a.tuneChipLook(c, "ct-chip", about, open, func(ink, muted ui.Color) {
		a.tuneChipAgent(c, agent, muted)
		uiText(c, model.Label).FontSize(t.XS).FontWeight(650).TextColor(ink).SingleLine().Shrink(1).MinWidth(0).AccessHidden(true)
		if len(levels) > 0 {
			if bars := tuneMarkBars(shown, len(levels)); bars > 0 {
				ui.Box(c).Size(12, 10).Shrink(0).Draw(drawLevelMark(bars, muted, t.Faint)).AccessHidden(true)
			}
			if !narrow {
				uiText(c, eWord).FontSize(t.XS).FontWeight(500).TextColor(muted).SingleLine().Shrink(0).AccessHidden(true)
			}
		}
	})
}

// tuneStillChip (D677) is the chip before the agent's live list: the agent,
// the model the task runs on (else 默认 / Default) and its effort word, in
// the same look; a press opens the same card.
func (a *App) tuneStillChip(c *ui.Context, task *store.Task, open bool) ui.Element {
	t := a.T
	agent := a.agentName(task)
	model := a.L.T("newtask.effort.default")
	if m := task.Model(); m != "" {
		model = a.modelWord(task.Harness(), task.Place().Device, m)
	}
	effort := ""
	if e := task.Effort(); e != "" {
		effort = a.effortWord(e)
	}
	narrow := a.cmpDrops(cmpDropEffort)
	return a.tuneChipLook(c, "ct-still", spoken(a.L, agent, model, effort), open, func(ink, muted ui.Color) {
		a.tuneChipAgent(c, agent, muted)
		uiText(c, model).FontSize(t.XS).FontWeight(650).TextColor(ink).SingleLine().Shrink(1).MinWidth(0).AccessHidden(true)
		if effort != "" && !narrow {
			uiText(c, effort).FontSize(t.XS).FontWeight(500).TextColor(muted).SingleLine().Shrink(0).AccessHidden(true)
		}
	})
}

// tuneChipAgent is the chip's agent, muted; it steps out in a narrow column.
func (a *App) tuneChipAgent(c *ui.Context, agent string, muted ui.Color) {
	if agent == "" || a.cmpDrops(cmpDropAgent) {
		return
	}
	uiText(c.Key("ct-agent"), agent).FontSize(a.T.XS).FontWeight(500).TextColor(muted).SingleLine().Shrink(0).AccessHidden(true)
}

// tuneChipLook is the chip's one look and behaviour (both chips): a pill
// with its words and a caret; open, on the surface on its ledge.
func (a *App) tuneChipLook(c *ui.Context, key, about string, open bool, body func(ink, muted ui.Color)) ui.Element {
	t := a.T
	e := ui.Row(c.Key(key)).Height(t.ControlSM).Padding(0, t.S2+2).Gap(t.S1 + 3).Radius(t.ControlSM / 2).AlignItems(ui.Center).Shrink(1).MinWidth(0).Clip().
		Cursor(ui.CursorPointer).Role(ui.RoleButton).Label(about).Tooltip(about).Expanded(open).Focusable()
	ink, muted := t.InkSoft, t.InkMuted
	switch {
	case open:
		e.Background(t.Surface).Shadow(0, 2, 0, 0, t.Line)
		ink = t.Ink
	case e.Pressed():
		e.Background(t.Line)
	case e.Hovered():
		e.Background(t.SurfaceSunken)
	}
	e.Children(func() {
		body(ink, muted)
		ui.Box(c).Size(8, 8).Shrink(0).Draw(drawCaret(muted)).AccessHidden(true)
	})
	return e
}

// tuneEffort is the card's effort side: the level big, Back to default, the
// stepped control and its two ends.
func (a *App) tuneEffort(c *ui.Context, model *protocol.ModelChoice, levels []string, shown int, eWord string, pick func(m, e, said string)) {
	t := a.T
	ct := &a.ctune
	isDefault := shown >= 0 && shown < len(levels) && levels[shown] == model.DefaultEffort
	cur := ""
	if shown >= 0 && shown < len(levels) {
		cur = levels[shown]
	}
	back := tuneResetTo(model, cur)
	ui.Row(c.Key("tp-head")).AlignItems(ui.Start).Gap(t.S2).Children(func() {
		ui.Column(c).Grow(1).MinWidth(0).Gap(2).Children(func() {
			uiText(c, a.L.T("newtask.effort")).FontSize(t.XS).FontWeight(700).TextColor(t.InkMuted)
			ui.Row(c).Gap(t.S2).AlignItems(ui.Center).Children(func() {
				a.heading(c, eWord, 20).TextColor(t.Ink)
				if isDefault {
					uiText(c, a.L.T("newtask.effort.default")).FontSize(t.XS).FontWeight(600).TextColor(t.InkMuted).
						Padding(1, 7).Radius(9).Background(t.SurfaceSunken)
				}
			})
		})
		if back != "" {
			r := ui.Box(c.Key("tp-reset")).Size(32, 32).Radius(16).Shrink(0).Background(t.SurfaceSunken).Center().
				Cursor(ui.CursorPointer).Role(ui.RoleButton).Label(a.L.T("tune.reset")).Tooltip(a.L.T("tune.reset")).Focusable()
			if r.Hovered() {
				r.Background(t.LineSoft)
			}
			r.Children(func() { a.glyph(c, 16, drawReset(t.InkSoft)) })
			if r.Clicked() {
				ct.pend, ct.pendSet, ct.pendAt, ct.sent = float64(slices.Index(levels, back)), true, time.Time{}, back
				pick(model.ID, back, a.L.T("tune.next.effort", a.effortWord(back)))
			}
		}
	})
	n := len(levels)
	val := float64(max(shown, 0))
	s := ui.SliderBase(c.Key("tp-steps"), &val, 0, float64(n-1)).Step(1).Height(36).Padding(0, 12).Margin(t.S3, 0, 0, 0).
		Cursor(ui.CursorPointer).Label(a.L.T("newtask.effort"))
	vt := eWord
	if isDefault {
		vt = spoken(a.L, eWord, a.L.T("newtask.effort.default"))
	}
	s.Value(vt)
	if s.Changed() {
		ct.pend, ct.pendSet, ct.pendAt = math.Round(val), true, a.Now()
		c.After(tuneSettle)
	}
	f := float32(0)
	if n > 1 && shown >= 0 {
		f = float32(shown) / float32(n-1)
	}
	def := slices.Index(levels, model.DefaultEffort)
	s.Draw(drawSteps(t, n, shown, def, f, s.Focused()))
	ui.Row(c.Key("tp-ends")).Padding(t.S1+2, 2, 0, 2).AccessHidden(true).Children(func() {
		uiText(c, a.effortWord(levels[0])).FontSize(t.XS).TextColor(t.InkMuted)
		ui.Spacer(c)
		uiText(c, a.effortWord(levels[n-1])).FontSize(t.XS).TextColor(t.InkMuted)
	})
}

// drawLevelMark is three small ascending bars, bars of them filled.
func drawLevelMark(bars int, on, off ui.Color) func(p *ui.Painter, r ui.Rect) {
	return func(p *ui.Painter, r ui.Rect) {
		for k := range 3 {
			col := off
			if k < bars {
				col = on
			}
			h := 4 + float32(k)*3
			p.Fill(ui.Rect{X: r.X + float32(k)*4.5, Y: r.Y + r.H - h, W: 3, H: h}, col, 1.2)
		}
	}
}

// drawSteps is the stepped control: a sunk clay groove with a dot per
// level, filled to the thumb, the model's default level ticked under its
// dot, and a raised clay thumb (none for the agent's own unnamed level).
func drawSteps(t *theme.Tokens, n, at, def int, f float32, focused bool) func(p *ui.Painter, r ui.Rect) {
	return func(p *ui.Painter, r ui.Rect) {
		x0, x1 := r.X+12, r.X+r.W-12
		cy := r.Y + r.H/2
		p.Fill(ui.Rect{X: x0, Y: cy - 4, W: x1 - x0, H: 8}, t.SurfaceSunken, 4)
		p.Stroke(ui.Rect{X: x0, Y: cy - 4, W: x1 - x0, H: 8}, t.Line, 4, 1)
		if at >= 0 && f > 0 {
			p.Fill(ui.Rect{X: x0, Y: cy - 4, W: (x1 - x0) * f, H: 8}, t.InkSoft, 4)
		}
		for k := range n {
			x := x0
			if n > 1 {
				x = x0 + (x1-x0)*float32(k)/float32(n-1)
			}
			col := t.InkMuted.Alpha(0.5)
			if at >= 0 && k <= at {
				col = t.Surface.Alpha(0.85)
			}
			p.Fill(ui.Rect{X: x - 3, Y: cy - 3, W: 6, H: 6}, col, 3)
			if k == def {
				p.Fill(ui.Rect{X: x - 1, Y: cy + 9, W: 2, H: 5}, t.Faint, 1)
			}
		}
		if at < 0 {
			return
		}
		tx := x0 + (x1-x0)*f
		if focused {
			p.Fill(ui.Rect{X: tx - 15, Y: cy - 15, W: 30, H: 30}, t.Accent, 15)
		}
		p.Fill(ui.Rect{X: tx - 12, Y: cy - 10, W: 24, H: 24}, t.Line, 12)
		p.Fill(ui.Rect{X: tx - 12, Y: cy - 12, W: 24, H: 24}, t.SurfaceRaised, 12)
		p.Stroke(ui.Rect{X: tx - 12, Y: cy - 12, W: 24, H: 24}, t.InkSoft, 12, 1.5)
	}
}

// drawReset is a round arrow: back to the default.
func drawReset(col ui.Color) func(p *ui.Painter, r ui.Rect) {
	return func(p *ui.Painter, r ui.Rect) {
		s := r.W / 16
		cx, cy := r.X+8*s, r.Y+8*s
		var arc ui.Path
		arc.Circle(cx, cy, 4.8*s).Trim(0.12, 0.9)
		p.StrokePath(&arc, 1.7, col)
		var head ui.Path
		head.MoveTo(r.X+4.4*s, r.Y+1.9*s)
		head.LineTo(r.X+4.4*s, r.Y+4.8*s)
		head.LineTo(r.X+7.3*s, r.Y+4.8*s)
		p.StrokePath(&head, 1.7, col)
	}
}

// composerNarrow (D677): the task's column is too narrow for the chip's
// agent and the composer's caps (the web's 560 / 520 container widths).
func (a *App) composerNarrow() bool { w := a.tpage.colW; return w > 0 && w < 640 }

// composerHints (D677) say quietly, at the row's right, how the box is
// steered: 「/ 能做的」 (typing / opens its list, D534). Progressive: only
// while the box has the keyboard and is empty, where the key is the next
// thing to press; at rest the row is the agent, its model and the controls,
// no legend (⌘L, the key that brings the keyboard here, is on its menu item).
func (a *App) composerHints(c *ui.Context) {
	t := a.T
	ui.Row(c.Key("cmp-hints")).Height(composerButton(t)).Gap(t.S4).AlignItems(ui.Center).Shrink(0).Children(func() {
		a.keyHint(c, "slash", "/", a.L.T("composer.hint.slash"))
	})
}

// The opened task's composer row (D929) is measured before it is drawn, so
// nothing in it wraps or cuts while there is room, and what gives way goes in one order:
// the hints first (they only teach), then the ring's word (the ring and its figure stay),
// then the agent's name, then the effort's word (its level mark stays); only then does
// the model's name cut. A narrow column (composerNarrow) has given up all four already.
const (
	cmpDropHints = iota + 1
	cmpDropRingWord
	cmpDropAgent
	cmpDropEffort
)

// cmpDrops: the composer being drawn has given up what level names.
func (a *App) cmpDrops(level int) bool { return a.composerNarrow() || a.ctune.fit >= level }

// cmpFit is how much the task's composer row gives up to stand on one line inside
// rowW, its row's inner width: 0 keeps everything, cmpDropEffort gives up all it can.
func (a *App) cmpFit(c *ui.Context, task *store.Task, rowW float32, hints, stop bool) int {
	t := a.T
	tw := func(s string, weight int) float32 {
		if s == "" {
			return 0
		}
		w, _ := c.MeasureText(0, ui.Span{Text: s, Size: t.XS, Weight: weight})
		return w
	}
	gap := t.S2
	btn := composerButton(t)
	// What never gives way: the leading button, Stop and Send with the room that keeps
	// them apart.
	fixed := btn // send
	if a.Media != nil {
		fixed += btn + gap
	}
	if stop {
		fixed += btn + gap + t.S1
	}
	agent, model, effort, mark := a.tuneChipWords(task)
	chipGap := t.S1 + 3
	chip := func(level int) float32 {
		if !canSwitch(task) {
			return 0
		}
		w := 2*(t.S2+2) + tw(model, 650) + chipGap + 8 // its padding, the model, the caret
		if agent != "" && level < cmpDropAgent {
			w += tw(agent, 500) + chipGap
		}
		if mark {
			w += 12 + chipGap
		}
		if effort != "" && level < cmpDropEffort {
			w += tw(effort, 500) + chipGap
		}
		return w + gap
	}
	ring := func(level int) float32 {
		m := meterOfTask(task)
		if !hasMeter(m) {
			return 0
		}
		w := 2*t.S2 + 14 + gap
		if m.Percent != nil {
			w += t.S1 + tw(fmt.Sprintf("%d%%", *m.Percent), 400)
		}
		if level < cmpDropRingWord {
			w += t.S1 + tw(a.L.T("ctx.title"), 400)
		}
		return w
	}
	hint := func(keys, words string) float32 {
		return 2*(t.S1+2) + tw(keys, 600) + t.S1 + 2 + tw(words, 400)
	}
	hintsW := float32(0)
	if hints {
		hintsW = hint("/", a.L.T("composer.hint.slash")) + gap
	}
	for level := 0; level < cmpDropEffort; level++ {
		w := fixed + chip(level) + ring(level)
		if level < cmpDropHints {
			w += hintsW
		}
		if w+t.S4 <= rowW { // a margin, so nothing touches its neighbour
			return level
		}
	}
	return cmpDropEffort
}

// tuneChipWords are the chip's words as it would show them: the agent, the model, the
// effort and whether its level mark stands.
func (a *App) tuneChipWords(task *store.Task) (agent, model, effort string, mark bool) {
	agent = a.agentName(task)
	if _, m, e, ok := a.liveTune(task, task.Place().Device); ok && m != nil {
		model = m.Label
		if len(m.Efforts) > 0 {
			effort = a.L.T("newtask.effort.default")
			if slices.Contains(m.Efforts, e) {
				effort, mark = a.effortWord(e), true
			}
		}
		return
	}
	model = a.L.T("newtask.effort.default")
	if m := task.Model(); m != "" {
		model = a.modelWord(task.Harness(), task.Place().Device, m)
	}
	if e := task.Effort(); e != "" {
		effort = a.effortWord(e)
	}
	return
}

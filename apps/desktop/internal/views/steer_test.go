package views

import (
	"testing"

	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

// steerCands: hel runs it on Codex; Claude Code there twice (opus out, sonnet
// can); the MacBook's Claude Code can, its Codex isn't installed; the NUC sleeps.
func steerCands() []protocol.Candidate {
	fit := protocol.CandidateReason{Kind: "fit"}
	return []protocol.Candidate{
		{Harness: "claude-code", Model: "opus", Device: "local", DeviceName: "hel", Blocked: "reserve", Reason: fit},
		{Harness: "codex", Current: true, Device: "local", DeviceName: "hel", Reason: protocol.CandidateReason{Kind: "current"}},
		{Harness: "claude-code", Model: "sonnet", Device: "local", DeviceName: "hel", Reason: fit},
		{Harness: "claude-code", Model: "opus", Device: "dev_mac", DeviceName: "MacBook", Reason: fit},
		{Harness: "codex", Device: "dev_mac", DeviceName: "MacBook", Blocked: "not_installed", Reason: fit},
		{Harness: "codex", Device: "dev_nuc", DeviceName: "NUC", Waits: "asleep", Reason: fit},
	}
}

// D1144: what the card may offer, as the web's steer.test.ts.
func TestSteerOffers(t *testing.T) {
	list := steerCands()
	on := steerAgents(list, "local")
	if len(on) != 2 || !on[0].Current || on[1].Model != "sonnet" {
		t.Fatalf("one row an agent, the one doing it first, by its row that can: %+v", on)
	}
	devs := []protocol.DeviceView{{ID: "local", State: protocol.DeviceAwake}, {ID: "dev_mac", State: protocol.DeviceAwake}, {ID: "dev_nuc", State: protocol.DeviceAsleep}, {ID: "dev_pi", State: protocol.DeviceUnreachable}}
	rows := steerComputers(devs, list, "codex", "")
	if rows[0].doer == nil || !rows[0].doer.Current {
		t.Fatalf("its own computer is the one doing it: %+v", rows[0])
	}
	if rows[1].doer == nil || rows[1].doer.Harness != "claude-code" {
		t.Fatalf("another agent takes it where the same one can't: %+v", rows[1])
	}
	if rows[2].doer != nil || rows[2].no == nil || rows[3].doer != nil {
		t.Fatalf("a computer asleep or away can't be moved to now: %+v %+v", rows[2], rows[3])
	}
	cur := steerCurrent(list)
	if steerDraftOf(cur, list[1], "") != nil {
		t.Fatal("back to who and where it is now is no draft")
	}
	if d := steerDraftOf(cur, list[3], "opus"); d == nil || d.device != "dev_mac" || d.model != "opus" {
		t.Fatalf("draft %+v", d)
	}
	ms := []protocol.AgentModels{{Harness: "codex", Models: []protocol.ModelChoice{{ID: "a"}}}, {Harness: "codex", Device: "dev_mac", Models: []protocol.ModelChoice{{ID: "b"}}}}
	if got := steerModels(ms, "codex", "dev_mac"); len(got) != 1 || got[0].ID != "b" {
		t.Fatalf("that computer's own list: %+v", got)
	}
	if got := steerModels(ms, "codex", "dev_nuc"); len(got) != 1 || got[0].ID != "a" {
		t.Fatalf("else the one for any computer: %+v", got)
	}
	if got := steerModels(ms, "pi", "dev_mac"); got != nil {
		t.Fatalf("an agent that lists none: %+v", got)
	}
}

// D1144: 换谁来做 opens the card at the composer on who; another agent is set
// first and moves on its one Go; done, the card goes and the quiet line says
// it; refused, the card stays with why. Nothing of it stands at the page's top.
func TestCardMovesTheTask(t *testing.T) {
	for _, lang := range []i18n.Lang{i18n.ZH, i18n.EN} {
		app, sent, tt := newTaskApp(t, lang)
		L := app.L
		app.Now = tt.Now
		app.OpenTask("t_asc")
		app.Receive(protocol.ServerFrame{T: "task_new_options", Models: append(codex062(), tuneModels()...)})
		tt.Frame()
		if hasText(tt, L.T("who.switch")) {
			t.Fatalf("%s: the head still has the link: %q", lang, tt.Texts())
		}
		app.openSwitch("t_asc")
		tt.Frame()
		if !hasText(tt, L.T("who.loading")) {
			t.Fatalf("%s: nothing said while the home looks: %q", lang, tt.Texts())
		}
		app.Receive(protocol.ServerFrame{T: "candidates", TaskID: "t_asc", Candidates: []protocol.Candidate{
			{Harness: "codex", Current: true, Reason: protocol.CandidateReason{Kind: "current"}},
			{Harness: "claude-code", Model: "opus", Reason: protocol.CandidateReason{Kind: "fit"}},
			{Harness: "pi", Blocked: "not_installed", Reason: protocol.CandidateReason{Kind: "fit"}},
		}})
		tt.Frame()
		*sent = nil
		click(t, tt, spoken(L, "pi", L.T("cand.not_installed")))
		if app.ctune.draft != nil {
			t.Fatalf("%s: one that can't was taken", lang)
		}
		click(t, tt, spoken(L, "Claude Code", app.candReason(protocol.Candidate{Reason: protocol.CandidateReason{Kind: "fit"}})))
		if _, ok := lastFrame[protocol.TaskSwitch](sent); ok {
			t.Fatalf("%s: a choice moved it before its Go", lang)
		}
		goes := L.T("who.go", app.candName(protocol.Candidate{Harness: "claude-code", Model: "opus"}))
		title := app.S.Tasks["t_asc"].Title()
		click(t, tt, spoken(L, goes, title))
		sw, ok := lastFrame[protocol.TaskSwitch](sent)
		if !ok || sw.TaskID != "t_asc" || sw.Harness != "claude-code" || sw.Model != "opus" || sw.Device != "" {
			t.Fatalf("%s: moved: %+v", lang, sw)
		}
		*sent = nil
		click(t, tt, spoken(L, goes, title)) // at work: a second tap does nothing
		if _, ok := lastFrame[protocol.TaskSwitch](sent); ok {
			t.Fatalf("%s: sent twice", lang)
		}
		app.Receive(protocol.ServerFrame{T: "action_result", TaskID: "t_asc", Action: "switch", Message: "Claude Code isn't signed in here."})
		tt.Frame()
		if !app.ctune.open || app.ctune.draft == nil || !hasText(tt, "Claude Code isn't signed in here.") {
			t.Fatalf("%s: refused: the card stays with why and what was set: %q", lang, tt.Texts())
		}
		click(t, tt, spoken(L, goes, title))
		app.Receive(protocol.ServerFrame{T: "action_result", TaskID: "t_asc", Action: "switch", OK: true})
		tt.Frame()
		tt.Frame()
		if app.ctune.open || app.lo.switchFor != "" {
			t.Fatalf("%s: done, the card goes", lang)
		}
		if said := L.T("who.done", app.candName(protocol.Candidate{Harness: "claude-code", Model: "opus"})); !hasText(tt, said) {
			t.Fatalf("%s: no %q by the chip: %q", lang, said, tt.Texts())
		}
	}
}

// A door elsewhere (a stuck task's fix) opens the card, then the task: it stays
// open there; another task opened after puts it away.
func TestCardOpenedByADoor(t *testing.T) {
	app, _, tt := newTaskApp(t, i18n.ZH)
	app.OpenTask("t_newtask")
	tt.Frame()
	app.openSwitch("t_asc")
	app.OpenTask("t_asc")
	tt.Frame()
	tt.Frame()
	if !app.ctune.open || app.ctune.openFor != "t_asc" || app.ctune.page != "agents" {
		t.Fatalf("the card a door opened is gone: %+v", app.ctune)
	}
	app.OpenTask("t_newtask")
	tt.Frame()
	if app.ctune.open || app.lo.switchFor != "" {
		t.Fatal("another task's card is still open")
	}
}

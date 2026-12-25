package views

// D1152: one row, one budget. A made-up home at real counts (a developer's day: ten in progress in
// two groups, three pinned, seventeen Autos, long zh and en titles), for the row's tests and shots.

import (
	"fmt"
	"testing"
	"time"

	"github.com/egoist/mygo/ui"

	"github.com/wey-gu/ducter/apps/desktop/internal/client"
	"github.com/wey-gu/ducter/apps/desktop/internal/hints"
	"github.com/wey-gu/ducter/apps/desktop/internal/i18n"
	"github.com/wey-gu/ducter/apps/desktop/internal/protocol"
)

const (
	oneRowCalm = iota // one at work, the rest waiting, nothing needs the person
	oneRowAsks        // and a question, a stop, a failure, a PR to merge, another partner's
)

func oneRowApp(t *testing.T, lang i18n.Lang, scene int) *App {
	t.Helper()
	app, _ := iaApp(t, lang)
	app.Local = hints.Open(t.TempDir())
	app.Status, app.LocaleFixed, app.S.Welcomed = client.Connected, true, true
	w := func(zh, en string) string {
		if lang == i18n.ZH {
			return zh
		}
		return en
	}
	now := time.Now()
	ago := func(m int) string { return now.Add(-time.Duration(m) * time.Minute).UTC().Format(time.RFC3339) }
	in := func(m int) string { return ago(-m) }
	app.Receive(protocol.ServerFrame{T: "devices", Devices: []protocol.DeviceView{
		{ID: "local", Name: "studio", Kind: "server", Home: true, State: "awake", AlwaysOn: true, Platform: "linux-x64"},
		{ID: "dev_mac", Name: "MacBook", Kind: "laptop", State: "awake", Platform: "darwin-arm64"},
	}, Reach: &protocol.Reach{}, UpdateAll: &protocol.UpdateAllView{Plan: &protocol.UpdateAllPlan{ID: "u1", By: "user", StartedAt: ago(1), Items: []protocol.UpdateAllItem{
		{Key: "ducter:local", Kind: "ducter", Device: "local", DeviceName: "studio", From: "0.1.300", To: "0.1.301", State: "running", Progress: 0.4}}}}})
	app.Receive(protocol.ServerFrame{T: "partners", Shown: "default", Partners: []protocol.PartnerInfo{{ID: "default", Name: "Ducter"}, {ID: "ops", Name: "Harbor"}}})

	card := func(id, zh, en, proj string, att protocol.Attention, opened, updated int) protocol.TaskCard {
		return protocol.TaskCard{TaskID: id, Title: w(zh, en), Persona: "default", Project: proj, ProjectKey: "github.com/acme/" + proj, ProjectName: proj,
			Place:   protocol.Place{Kind: "repo", Device: "local", RepoPath: "/r/" + proj, Branch: "ducter/" + id, BaseBranch: "main"},
			Harness: "claude-code", Attention: att, OpenedAt: ago(opened), UpdatedAt: ago(updated)}
	}
	loose := func(c protocol.TaskCard) protocol.TaskCard {
		c.Project, c.ProjectKey, c.ProjectName, c.Place = "", "", "", protocol.Place{Kind: "none", Device: "local"}
		return c
	}
	pr := func(c protocol.TaskCard, n int, state string, st protocol.OwnedStanding) protocol.TaskCard {
		st.At = ago(2)
		c.PRs = []protocol.TaskPR{{PR: fmt.Sprintf("acme/%s#%d", c.Project, n), URL: fmt.Sprintf("https://github.com/acme/%s/pull/%d", c.Project, n), State: state, At: ago(30), Standing: &st}}
		return c
	}
	gist := func(c protocol.TaskCard, zh, en string) protocol.TaskCard {
		c.LastReport = &protocol.Report{TaskID: c.TaskID, State: "done", Summary: w(zh, en)}
		c.Gist = &protocol.TaskGist{Text: w(zh, en), At: c.UpdatedAt}
		return c
	}
	diff := func(c protocol.TaskCard, a, d int) protocol.TaskCard {
		c.Changes = &protocol.DiffStat{Files: 6, Adds: a, Dels: d, At: c.UpdatedAt}
		return c
	}
	done, blocked := protocol.Done, protocol.Blocked

	goal := diff(card("goal", "把搜索结果页迁到新的列表组件，十二个入口逐个对过视觉和键盘操作", "Move the search results to the new list component, all twelve entry points checked for looks and keys", "webshop", protocol.Working, 190, 1), 1284, 410)
	goal.TurnAt = ago(6)
	goal.Until = &protocol.Until{Condition: "all twelve", MaxTries: 8, State: "on", Tries: []protocol.UntilTry{
		{N: 1, Verdict: "same", Summary: "none", Progress: &protocol.Progress{Done: 0, Total: 12, Unit: "items"}},
		{N: 2, Verdict: "better", Summary: w("两个入口改好了，在对第三个的键盘顺序", "Two entry points are done; checking the third one's key order"), Progress: &protocol.Progress{Done: 2, Total: 12, Unit: "items"}}}}
	goal.Background = &protocol.TaskBackground{Jobs: []protocol.BgJob{{ID: "b1", Kind: "shell", Title: "bun test --watch", At: ago(9), State: "running"}, {ID: "b2", Kind: "watch", Title: "storybook", At: ago(9), State: "running"}}}

	release := card("release", "发 2.14：最后四个 PR 合进去再打标签", "Release 2.14: merge the last four and cut the tag", "webshop", blocked, 300, 25)
	release.Holders = []protocol.TruthAttr{{Role: "handoff", To: "release-desk"}, {Role: "author", Harness: "codex", Device: "dev_mac"}}
	backup := loose(card("backup", "确认昨晚的数据库备份能恢复", "Check last night's database backup restores", "", blocked, 420, 40))
	backup.Place.Device = "dev_mac"
	pricing := diff(pr(gist(card("pricing", "定价页的税率说明改成按地区显示，欧盟和英国分开写", "Show the tax note on the pricing page by region, with the EU and the UK apart", "webshop", done, 510, 50),
		"按地区显示的说明写好了，等 lin 看", "The note by region is written; lin is reading it"), 1573, "open", protocol.OwnedStanding{Awaiting: []string{"lin"}, Checks: &protocol.OwnedChecks{Total: 9, Passed: 9}}), 212, 38)
	pricing.Holders = []protocol.TruthAttr{{Role: "review", Harness: "codex", Device: "dev_mac"}}
	talk := loose(gist(card("talk", "12 月分享的讲稿", "The December talk", "", done, 900, 55), "第三段重写了，全文念下来 20 分钟", "The third part is rewritten; a full read is 20 minutes"))
	talk.Going = true
	index := diff(pr(gist(card("index", "给订单表加索引，慢查询从 2.1 秒降到 0.3 秒以内", "Index the orders table so the slow query drops from 2.1 s to under 0.3 s", "api", done, 600, 70),
		"索引上线了，慢查询 0.18 秒", "The index is live; the slow query takes 0.18 s"), 15773, "merged", protocol.OwnedStanding{}), 64, 12)
	index.Going = true

	carry := func(id, zh, en, proj string, att protocol.Attention, opened, updated int) protocol.TaskCard {
		c := card(id, zh, en, proj, att, opened, updated)
		c.Keep = &protocol.TaskKeep{ID: "k_dep", Name: w("依赖升级", "Dependency updates")}
		return c
	}
	ssl := diff(pr(gist(carry("ssl", "把 openssl 升到 3.5.2", "Update openssl to 3.5.2", "api", done, 200, 12), "升好了，在跑 CI", "Updated; CI is running"), 921, "open", protocol.OwnedStanding{Checks: &protocol.OwnedChecks{Total: 12, Passed: 7, Pending: []string{"e2e", "build"}}}), 18, 18)
	ssl.Holders = []protocol.TruthAttr{{Role: "handoff", To: "release-desk"}}
	node := diff(pr(gist(carry("node", "Node 升到 24，顺手去掉 polyfill", "Update Node to 24 and drop the polyfills", "infra", done, 260, 18), "升好了", "Updated"), 340, "open", protocol.OwnedStanding{Checks: &protocol.OwnedChecks{Total: 8, Passed: 7, Failed: []string{"lint"}}}), 302, 1190)
	pg := carry("pg", "Postgres 驱动 8.x 的破坏性改动逐条核对，再升级三个服务", "Go through the Postgres driver 8.x breaking changes one by one, then update three services", "api", blocked, 320, 33)
	react := pr(gist(carry("react", "React 20 的 PR 等 CI", "React 20: waiting on CI", "webshop", done, 380, 44), "PR 开好了", "The PR is open"), 1566, "open", protocol.OwnedStanding{Checks: &protocol.OwnedChecks{Total: 9, Passed: 9}, Awaiting: []string{"mei", "lin"}})

	d1 := diff(pr(gist(card("d1", "购物车为空时不显示结算按钮", "Hide checkout while the cart is empty", "webshop", done, 700, 95), "空购物车不再显示结算，配了测试", "An empty cart no longer offers checkout, with a test"), 1569, "merged", protocol.OwnedStanding{}), 31, 9)
	d2 := loose(gist(card("d2", "对比三家短信服务商的到达率和价格", "Compare three SMS providers on delivery and price", "", done, 720, 130), "整理成一页，推荐第二家", "One page; it recommends the second"))
	d2.Harness = "codex"
	d3 := gist(card("d3", "移动端弱网时图片一直转圈", "Images spin forever on a weak phone connection", "webshop", done, 800, 160), "超时后显示占位图，可以点一下重试", "After a timeout it shows a placeholder to press and retry")

	tasks := []protocol.TaskCard{goal, release, backup, pricing, talk, index, ssl, node, pg, react, d1, d2, d3}
	var rounds []string
	for i := range 9 {
		id := fmt.Sprintf("round%d", i)
		at := now.Add(-time.Duration(20+45*i) * time.Minute)
		c := gist(loose(card(id, "", "", "", done, 24+45*i, 20+45*i)), "看了 6 个 PR，合了 1 个，其余在等人", "Read 6 PRs, merged 1, the rest wait on people")
		c.Title = at.Format("2006-01-02 15:04") + " " + w("PR 巡检", "PR watch")
		c.Keep = &protocol.TaskKeep{ID: "k_pr", Name: w("PR 巡检", "PR watch")}
		rounds = append(rounds, id)
		tasks = append(tasks, c)
	}
	waiters := []protocol.Waiter{
		{WaiterID: "w1", Persona: "default", TaskID: "release", Reason: w("PR #1573 合并", "PR #1573 is merged"), State: "armed", Check: &protocol.CheckSpec{Argv: []string{"gh"}}, EveryMs: 900000, ArmedAt: ago(60), LastLookAt: ago(5), NextLookAt: in(10)},
		{WaiterID: "w2", Persona: "default", TaskID: "backup", Reason: w("恢复演练跑完", "the restore drill finishes"), State: "armed", At: in(50), ArmedAt: ago(40)},
		{WaiterID: "w3", Persona: "default", TaskID: "pg", Reason: w("staging 上的迁移跑完", "the migration on staging finishes"), State: "armed", Check: &protocol.CheckSpec{Argv: []string{"true"}}, EveryMs: 600000, ArmedAt: ago(30), LastLookAt: ago(8), NextLookAt: in(2)},
	}
	if scene == oneRowAsks {
		ask := card("ask", "退款规则改成 30 天，老订单怎么算", "Refunds within 30 days: what about older orders", "webshop", protocol.NeedsYou, 90, 4)
		ask.LastReport = &protocol.Report{TaskID: "ask", State: "needs_input", Summary: "", Questions: []protocol.Question{{Text: w("已经下单的按旧规则的 14 天算，还是也给 30 天？", "Do orders already placed keep the old 14 days, or get 30 as well?")}}}
		stop := loose(card("stop", "整理第四季度的发票，按项目分好类", "Sort the fourth quarter's invoices by project", "", blocked, 400, 95))
		stop.LastReport = &protocol.Report{TaskID: "stop", State: "blocked", Summary: w("有三张发票的抬头对不上，停在这里等你确认。", "Three invoices name another company, so I stopped here.")}
		fail := diff(card("fail", "把每晚的性能测试搬到新机器上", "Move the nightly performance run to the new machine", "infra", protocol.Failed, 500, 66), 44, 3)
		fail.LastReport = &protocol.Report{TaskID: "fail", State: "failed", Summary: w("新机器上没有装 docker，跑不起来。", "The new machine has no docker, so nothing runs.")}
		merge := diff(pr(gist(card("merge", "登录失败时说清楚是哪一步", "Say which step a failed sign-in stopped at", "api", done, 610, 81), "改好了", "Done"), 919, "open", protocol.OwnedStanding{ApprovedBy: []string{"mei"}, Merge: "clean", Checks: &protocol.OwnedChecks{Total: 12, Passed: 12}}), 77, 20)
		other := card("other", "每天早上的账单对账", "Reconcile the bills each morning", "ledger", protocol.Working, 45, 2)
		other.Persona, other.TurnAt = "ops", ago(12)
		tasks = append(tasks, ask, stop, fail, merge, other)
	}
	hour := int64(3600000)
	keeps := []protocol.KeepSheet{
		{ID: "k_dep", Title: w("依赖升级", "Dependency updates"), Run: "perItem", Life: "on", TaskIDs: []string{"ssl", "node", "pg", "react"}, Wakes: []protocol.KeepWake{{Kind: "arrives"}}, Week: 4, RoundsRun: 12, Since: ago(60000), Items: []protocol.KeepItem{
			{TaskID: "ssl", Title: ssl.Title, At: "rest"}, {TaskID: "node", Title: node.Title, At: "rest"}, {TaskID: "pg", Title: pg.Title, At: "rest"}, {TaskID: "react", Title: react.Title, At: "rest"}}},
		{ID: "k_pr", Title: w("PR 巡检", "PR watch"), Run: "fresh", Life: "on", TaskIDs: rounds, Wakes: []protocol.KeepWake{{Kind: "every", EveryMs: 45 * 60000}}, EveryMs: 45 * 60000, NextAt: in(25), Week: 168, RoundsRun: 212, Since: ago(90000), Items: []protocol.KeepItem{},
			Line: &protocol.KeepLine{At: ago(20), Text: w("看了 6 个 PR，合了 1 个", "Read 6 PRs, merged 1")}},
	}
	for i, n := range [][2]string{{"每日站会纪要", "Standup notes"}, {"竞品发布速览", "Release digest"}, {"夜间性能对比", "Nightly benchmarks"}, {"客服邮件分拣", "Support inbox triage"}, {"证书到期提醒", "Certificate expiry"}, {"文档死链检查", "Broken links in the docs"}, {"周报草稿", "Weekly report draft"}, {"账单核对", "Bill check"}, {"新 issue 初筛", "New issue triage"}, {"翻译补全", "Missing translations"}, {"监控误报归类", "Sort false alarms"}, {"社区问答汇总", "Community questions"}, {"磁盘空间巡检", "Disk space"}, {"分支清理", "Old branches"}, {"发布说明", "Release notes"}} {
		k := protocol.KeepSheet{ID: fmt.Sprintf("k%02d", i), Title: w(n[0], n[1]), Run: "fresh", Life: "on", TaskIDs: []string{}, Items: []protocol.KeepItem{}, EveryMs: 24 * hour, NextAt: in(130 + 60*i), Wakes: []protocol.KeepWake{{Kind: "every", EveryMs: 24 * hour}}, Week: 7, RoundsRun: 30 + i, Since: ago(80000),
			Line: &protocol.KeepLine{At: ago(300 + i*20), Text: w("没有新的变化", "Nothing new")}}
		keeps = append(keeps, k)
	}
	app.Receive(protocol.ServerFrame{T: "on_hand", OnHand: &protocol.OnHand{Tasks: tasks, Waiters: waiters, Keeps: keeps, Sidebar: &protocol.SidebarView{
		Pins: []protocol.SidebarRef{{Kind: "task", ID: "goal"}, {Kind: "task", ID: "talk"}, {Kind: "task", ID: "d3"}}, Order: map[string][]string{}, Layouts: map[string][][]string{}}}})
	say := func(id string, words ...string) {
		c := app.S.Task(id)
		evs := []protocol.LogEvent{protocol.NewEvent(1, ago(180), "default", "task:"+id, protocol.OriginPartner, protocol.KindTaskOpen, protocol.TaskOpen{TaskID: id, Title: c.Title(), Harness: "claude-code", Brief: c.Title()})}
		for i, s := range words {
			evs = append(evs, protocol.NewEvent(int64(i+2), ago(3-min(i, 2)), "default", "task:"+id, protocol.OriginTask, protocol.KindTaskEvent, protocol.TaskEvent{TaskID: id, Role: "assistant", Text: s}))
		}
		app.Receive(protocol.ServerFrame{T: "task_history", TaskID: id, Events: evs})
	}
	say("goal", w("先列出十二个入口，再一个一个换。", "First the twelve entry points, then one at a time."), w("第三个入口的键盘顺序对好了，接着看筛选栏。", "The third entry point's key order is right; the filter bar is next."))
	app.Route = RouteOnHand
	return app
}

func oneRowTester(app *App, w, h int) *ui.Tester {
	tt := ui.NewTesterWith(app.View, w, h, ui.TesterOptions{Preferences: ui.Preferences{ReduceMotion: true}})
	tt.SetTitleBar(ui.TitleBar{Height: ChromeH, Left: 78})
	app.winW = float32(w)
	sbSettle(tt)
	return tt
}

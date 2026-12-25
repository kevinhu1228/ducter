package i18n

// D1092, D1154: tasks side by side in a group's layout, and All tasks' two arrangements. Where the
// web has the same key it has the same words (apps/web/src/i18n-focus.ts).

var zhDesk = Table{
	"desk.beside":          "并排打开",
	"desk.pick":            "放在旁边",
	"desk.pick.tab":        "放进这一栏",
	"desk.pick.find":       "找一个任务",
	"desk.right":           "放在右边",
	"desk.together":        "和它放在一起",
	"desk.pair":            "%s和%s",
	"desk.made":            "成了一个分组「%s」，已置顶，下次还是这样摆。",
	"desk.joined":          "「%s」放进了「%s」。",
	"desk.inall":           "在全部任务里看",
	"onhand.all":           "全部任务",
	"onhand.by":            "怎么排",
	"onhand.by.state":      "按状态",
	"onhand.by.project":    "按项目",
	"onhand.compact":       "紧凑",
	"onhand.compact.about": "每个任务一行",
	"onhand.say.going":     "%d 个还在进行",
	"menu.beside":          "并排打开…",
	"keys.cols":            "在并排的任务间切换",
	"keys.beside":          "在旁边放一个任务",
	// D1099: the same keys as the web.
	"going.section":    "还没完的",
	"going.on":         "还没完，留在前面",
	"going.off":        "这个任务做完了",
	"going.state":      "这轮做完了",
	"onhand.find.past": "以前的任务",
	"focus.out":        "移出分组",
	"focus.out.done":   "「%s」移出了分组",
	"focus.tabs":       "这一栏的任务",
	"composer.dropped": "这个任务已取消",
	"composer.undrop":  "撤销取消",
}

var enDesk = Table{
	"desk.beside":          "Open side by side",
	"desk.pick":            "Put beside this",
	"desk.pick.tab":        "Add to this column",
	"desk.pick.find":       "Find a task",
	"desk.right":           "On the right",
	"desk.together":        "Together with this",
	"desk.pair":            "%s and %s",
	"desk.made":            "Made a group, “%s”, pinned and laid out this way.",
	"desk.joined":          "“%s” is now in “%s”.",
	"desk.inall":           "Show in All tasks",
	"onhand.all":           "All tasks",
	"onhand.by":            "Arrange",
	"onhand.by.state":      "By state",
	"onhand.by.project":    "By project",
	"onhand.compact":       "Compact",
	"onhand.compact.about": "One line a task",
	"onhand.say.going":     "%d still going",
	"menu.beside":          "Open Side by Side…",
	"keys.cols":            "Move between side-by-side tasks",
	"keys.beside":          "Put a task beside this one",
	"going.section":        "Still going",
	"going.on":             "Keep it going",
	"going.off":            "Mark as finished",
	"going.state":          "Round done",
	"onhand.find.past":     "Past tasks",
	"focus.out":            "Remove from group",
	"focus.out.done":       "Removed “%s” from the group",
	"focus.tabs":           "Tasks in this column",
	"composer.dropped":     "This task was cancelled",
	"composer.undrop":      "Undo cancel",
}

func init() {
	for k, v := range zhDesk {
		zh[k] = v
	}
	for k, v := range enDesk {
		en[k] = v
	}
}

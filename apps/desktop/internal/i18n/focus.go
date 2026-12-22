package i18n

// D1092: 专注 / Focus, the person's pinned work laid out as they left it. The same keys and words
// as the web (apps/web/src/i18n-focus.ts); the glossary's row is in design/product-model.md.

var zhFocus = Table{
	"onhand.focus":    "专注",
	"focus.empty":     "把常用的任务放在这里",
	"focus.empty.how": "置顶一个，它就一直在，按你摆的样子留着。",
	// D1099: the same keys as the web.
	"going.section":    "还没完的",
	"going.on":         "还没完，留在前面",
	"going.off":        "这个任务做完了",
	"going.state":      "这轮做完了",
	"onhand.find.past": "以前的任务",
	"focus.first":      "你置顶的都在这里，按你摆的样子留着。",
	"focus.new":        "在这组里开一个新任务",
	"focus.new.beside": "在旁边开一个新任务",
	"focus.out":        "移出分组",
	"focus.out.done":   "「%s」移出了分组",
	"focus.tabs":       "这一栏的任务",
	"focus.column":     "放到新的一栏",
	"focus.grouped":    "新建了分组「%s」，两个任务都在里面",
	"composer.dropped": "这个任务已取消",
	"composer.undrop":  "撤销取消",
}

var enFocus = Table{
	"onhand.focus":     "Focus",
	"focus.empty":      "Keep the tasks you return to here",
	"focus.empty.how":  "Pin one and it stays, laid out the way you leave it.",
	"going.section":    "Still going",
	"going.on":         "Keep it going",
	"going.off":        "Mark as finished",
	"going.state":      "Round done",
	"onhand.find.past": "Past tasks",
	"focus.first":      "What you pin stays here, laid out the way you leave it.",
	"focus.new":        "New task in this group",
	"focus.new.beside": "New task beside this one",
	"focus.out":        "Remove from group",
	"focus.out.done":   "Removed “%s” from the group",
	"focus.tabs":       "Tasks in this column",
	"focus.column":     "Put in a new column",
	"focus.grouped":    "Made the group “%s” with both tasks in it",
	"composer.dropped": "This task was cancelled",
	"composer.undrop":  "Undo cancel",
}

func init() {
	for k, v := range zhFocus {
		zh[k] = v
	}
	for k, v := range enFocus {
		en[k] = v
	}
}

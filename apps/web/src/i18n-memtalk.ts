// D822: the conversation's summaries in the person's Nowledge Mem, opt-in (glossary:
// design/product-model.md). The same keys and words as the Mac (apps/desktop/internal/i18n/memtalk.go).
export const memTalkWords: { zh: Record<string, string>; en: Record<string, string> } = {
  zh: {
    // Settings › 记忆 › Nowledge Mem
    "memtalk.row": "让你别的 AI 也能找到我们聊过的",
    "memtalk.row.line": "每聊完一段，就把摘要存进你的 Nowledge Mem，聊天记录本身不存。有别人说的话、像有密钥的那段，整段留在这儿。",
    "said.memtalk.on": "好，从现在起每聊完一段，我把摘要存进你的 Nowledge Mem，你别的 AI 搜得到。之前聊的不放进去。",
    "said.memtalk.off": "好，不再存了。已经存进去的还在 Nowledge Mem 里；要删，就在 Nowledge Mem 里删掉来自 Ducter 的那些对话。",
    // The one offer, under the first 想起了 line from another AI tool.
    "memtalk.offer": "反过来也行：让你别的 AI 也能找到我们聊过的。只存摘要，不存聊天记录。",
    "memtalk.offer.go": "打开",
    "memtalk.offer.no": "不用了",
    "memtalk.offer.done": "打开了。在 设置 › 记忆 里随时能关。",
    // D-PENDING-WMSECTION: Ducter's few lines in the person's Working Memory.
    "memtoday.row": "让你别的 AI 知道我手上在忙什么",
    "memtoday.row.line": "每天早上、有事等你时，在你的 Nowledge Mem 里写几行：在做的、等你的、刚做完的，只写任务名。你别的 AI 一开始干活就读得到。",
    "memtoday.cant": "你装的 Nowledge Mem 还写不了这几行。更新 Nowledge Mem 以后就能打开。",
    "said.memtoday.on": "好，从现在起每天早上、有事等你时，我把手上的任务名写进你的 Nowledge Mem，你别的 AI 一开始干活就知道。",
    "said.memtoday.off": "好，不再写了。那几行我改成了一句“已停止更新”，你别的 AI 不会再当真。",
  },
  en: {
    "memtalk.row": "Let your other AI tools find what we talk about",
    "memtalk.row.line": "After each part of our conversation, its summary goes to your Nowledge Mem; the chat itself never does. Parts with someone else's words, or anything like a key, stay here.",
    "said.memtalk.on": "Got it: from now on, after each part of our talk I'll put its summary in your Nowledge Mem, where your other AI tools can find it. What we said before stays here.",
    "said.memtalk.off": "Got it: nothing more goes. What's already there stays in Nowledge Mem; to remove it, delete the conversations from Ducter there.",
    "memtalk.offer": "It works the other way too: let your other AI tools find what we talk about. Only summaries go, never the chat itself.",
    "memtalk.offer.go": "Turn on",
    "memtalk.offer.no": "No thanks",
    "memtalk.offer.done": "Turned on. Turn it off any time in Settings › Memory.",
    "memtoday.row": "Let your other AI tools know what I'm working on",
    "memtoday.row.line": "Each morning, and when something starts waiting for you, a few lines in your Nowledge Mem: what I'm doing, what waits for you, what just finished, by task name only. Your other AI tools read them when they start.",
    "memtoday.cant": "Your Nowledge Mem can't keep these lines yet. Update Nowledge Mem to turn this on.",
    "said.memtoday.on": "Got it: each morning, and when something starts waiting for you, I'll put my tasks' names in your Nowledge Mem, so your other AI tools know when they start.",
    "said.memtoday.off": "Got it: I've stopped. Those lines now say they're out of date, so your other AI tools won't take them as current.",
  },
};

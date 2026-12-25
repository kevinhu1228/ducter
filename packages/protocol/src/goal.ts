// D1135 (design/goal-go.md): a goal is one record of what the person handed over: a pointer to their
// own words, the repositories those words name and the items they cover. Code makes it when work starts;
// its id rides on task_open, a hand-off and the partner's own question. Nobody else's words make one.

/** Whose words, by pointer, never a copy: their messages (Log seqs), a task they opened themselves,
 *  an Auto of theirs, or a card that named the work and that they said Go to. */
export type GoalRoot = { said: number[] } | { opened: string } | { auto: string } | { go: string };

/** The `goal` event, on the "goals" stream, written once per root. */
export interface GoalBody {
  goalId: string;
  root: GoalRoot;
  /** `owner/repo`, lower case, as the words name them. Empty: the one the task was opened in. */
  repos: string[];
  /** `owner/repo#n`, as the words name them. Empty: whatever the words are about. */
  items: string[];
}

/** What a door that opens a task knows about where the work came from: facts, which core reads into a goal or none. */
export interface GoalFrom {
  /** The events that woke the partner's turn. */
  turn?: number[];
  /** The message a door took the work from. */
  message?: string;
  /** The routine this is a round of. */
  routine?: string;
}

/** Why the check would leave a question with the person. Before any model, code's: the kind of card, something
 *  another AI still flagged in what it sends (D437), no goal, another repository, another item. */
export type GoalAsk = "shape" | "look" | "no_goal" | "repo" | "item" | "no_answer" | "more_acts" | "no_words" | "held";

/** `goal_shadow`: what the check would have done beside a real card. No words, only pointers and kinds. */
export interface GoalShadowBody {
  decisionId: string;
  taskId?: string;
  goalId?: string;
  would: "go" | "ask";
  why?: GoalAsk;
  acts?: string[];
  /** The words it found that handed this over, and those that hold it: `log:<seq>`, `auto:<id>`, `task:<id>`. */
  words?: string;
  held?: string;
  /** Where outside words in the task came from (D780), when it carries the mark. */
  marked?: import("./untrusted.ts").UntrustedFrom[];
}

/** `goal_scored`: the person's own answer to a card the check would have spared. `unread`: a reply no model could read. */
export interface GoalScoredBody {
  decisionId: string;
  goalId: string;
  option: "go" | "hold" | "reply";
  result: "agreed" | "against" | "unread";
}

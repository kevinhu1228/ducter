// What an arm is. The third one of design/one-work.md §9, the grown task, is another of these.
import type { Trace } from "./trace.ts";

export interface World {
  /** The run's own folder; the repository is `repo` inside it. */
  dir: string;
  repo: string;
  model: string;
  /** The job stops and goes on: transcripts and state are kept, and an arm started again takes up where it was. */
  sittings: boolean;
  /** What an arm keeps from one sitting to the next. */
  kept: { session?: string };
  trace: Trace;
  now: () => number;
}
export interface Arm {
  say(text: string): void | Promise<void>;
  /** Every maker at rest compacts now, as if the work had been long. */
  compact(): Promise<void>;
  /** Its maker has read all it was sent and used a tool since. */
  atWork(): boolean;
  /** Nobody is at work and nothing said is still on its way. */
  resting(): boolean;
  /** Answers what is asked on cards as someone with no view would. */
  answer(): void;
  /** Every folder the work may be in: the person's own first, then each task's copy. */
  places(): string[];
  stop(): Promise<void>;
}
export type Start = (w: World) => Promise<Arm>;

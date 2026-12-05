// D-PENDING-G4 (D835, research/271 §4.4, slices 3–4): Settings › 账号 / Accounts' three source tiles.
// A tile is one source the person allows, in the same world as their accounts (D43): where it
// lives and what it does. Read-only; writing to any of them is a card.
//
// The frame is a view only: sources, states and counts, never a contact's note, a note's text or
// a file's words. Clients ask with `{t:"library"}`; a refresh or a folder added/removed comes back
// as the same frame.
export interface LibrarySource {
  id: string;
  title: string;
  /** A connection of the person's, the Mac app's feed, or a folder they allowed. */
  kind: "connection" | "mac" | "folder";
  state: "ok" | "missing" | "error";
  /** What is in it, when the store counted it (cards, notes, files). */
  count?: number;
  /** A folder's path, in Settings only. */
  path?: string;
}

export interface LibraryGroup {
  sources: LibrarySource[];
  count: number;
}

export interface LibraryView {
  contacts: LibraryGroup & { /** When the cache was last read (ISO). */ refreshedAt?: string };
  notes: LibraryGroup;
  folders: LibraryGroup;
  /** The home computer's home folder, so a path shows with ~ (display only). */
  home?: string;
}

/** The three tiles, in their order. */
export const LIBRARY_KINDS = ["contacts", "notes", "folders"] as const;
export type LibraryKind = (typeof LIBRARY_KINDS)[number];

/**
 * D-PENDING-G4: the client's frames for the three tiles. `library` asks for the view (and subscribes this
 * socket); `library_refresh` reads a source again; `library_root` adds or removes one allowed
 * folder (a local choice, never a file write). Every one answers with the `library` frame.
 */
export type LibraryClientFrame =
  | { t: "library" }
  | { t: "library_refresh"; what: "contacts" | "notes" }
  | { t: "library_root"; kind: "notes" | "folders"; op: "add" | "remove"; path: string };

export type LibraryServerFrame = { t: "library" } & LibraryView;

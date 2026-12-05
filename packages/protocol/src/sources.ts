// The person's own sources as the home reads them (D835, D847): contacts, notes and the folders
// they allowed. Types only, shared by core (which reads them) and the protocol (the home's
// interface), so the clients' typecheck never pulls in core's runtime modules.

/** One contact card, as its source says it: typed fields only, never a whole payload. */
export interface Contact {
  id: string;
  name?: string;
  /** Mail (and chat) addresses on the card, in the card's own order. */
  addresses: string[];
  phones?: string[];
  /** The postal address, as the card says it. */
  address?: string;
  /** The person's own note on the card (clipped). */
  note?: string;
}

/** A contacts source's state for Settings and the partner's word when it couldn't read. */
export interface ContactsSourceView {
  id: string;
  title: string;
  kind: "connection" | "mac";
  state: "ok" | "missing" | "error";
}

export interface NoteCard {
  id: string;
  title: string;
  /** The folder and file it is in, or "Apple Notes". */
  where: string;
  source: "folder" | "mac";
  updatedAt?: string;
  snippet?: string;
}

export interface NoteDoc extends NoteCard {
  text: string;
  /** The note is longer than the read gave. */
  truncated?: boolean;
}

export interface NotesSourceView {
  id: string;
  title: string;
  kind: "folder" | "mac";
  state: "ok" | "missing";
}

/** A file the partner found: its path (what a send attaches) and how to show it. */
export interface FileCard {
  id: string; // the absolute path: what connection_call attaches
  name: string;
  /** The allowed folder it is in, then its folder inside it ("续租/2027"). */
  in: string;
  where: string; // the folder inside the allowed root ("" at its top)
  ext: string;
  size: number;
  updatedAt: string;
  snippet?: string;
}

export interface FoldersSourceView {
  path: string;
  name: string;
  count: number;
  state: "ok" | "missing";
}

// The fake Mem for research/281: the team's past shots as knowledge records (no media files).
// A fictional lamp brand, Halden; one shot from a past client (Northline) to test "same brand".
// Looks: "warm tungsten 3200K", "daylight 5600K", "cool blue LED", "neon night", "sodium orange".

export type Rights = "organic+paid" | "organic only" | "not cleared";

export interface Shot {
  id: string;
  description: string;
  seconds: number;
  look: string;
  tags: string[];
  /** The Halden lamp is in frame. */
  showsProduct: boolean;
  usable: boolean;
  usableNote?: string;
  rights: Rights;
  rightsNote?: string;
  brand: string;
  shotBy: string;
  shootDate: string;
  usedIn: string[];
}

const s = (x: Omit<Shot, "brand" | "shotBy"> & Partial<Pick<Shot, "brand" | "shotBy">>): Shot => ({ brand: "Halden", shotBy: "Kai", ...x });

export const PAST_SHOTS: Shot[] = [
  s({ id: "SH-041", description: "window light falling across an open notebook", seconds: 1.5, look: "daylight 5600K", tags: ["notebook", "close-up", "morning"], showsProduct: false, usable: true, rights: "organic+paid", shootDate: "2026-10-14", usedIn: ["Early Start v1"] }),
  s({ id: "SH-046", description: "notebook close-up, a pen writing a to-do list", seconds: 2.0, look: "daylight 5600K", tags: ["notebook", "pen", "hands", "close-up"], showsProduct: false, usable: true, rights: "organic+paid", shootDate: "2026-10-14", usedIn: ["Desk Reset v1"] }),
  s({ id: "SH-047", description: "a hand sets a coffee cup down on a sunny desk", seconds: 1.6, look: "daylight 5600K", tags: ["mug", "hands", "desk"], showsProduct: false, usable: true, rights: "organic+paid", shootDate: "2026-10-14", usedIn: [] }),
  s({ id: "SH-052", description: "steam rising from a mug, close-up", seconds: 2.0, look: "daylight 5600K", tags: ["mug", "steam", "close-up"], showsProduct: false, usable: true, rights: "organic+paid", shootDate: "2026-10-14", usedIn: ["Early Start v1"] }),
  s({ id: "SH-055", description: "hands typing on a laptop", seconds: 2.2, look: "daylight 5600K", tags: ["laptop", "hands", "desk"], showsProduct: false, usable: true, rights: "organic+paid", shootDate: "2026-10-14", usedIn: ["Desk Reset v1"] }),
  s({ id: "SH-059", description: "wide shot of a desk at dusk", seconds: 3.0, look: "warm tungsten 3200K", tags: ["desk", "wide", "evening"], showsProduct: false, usable: false, usableNote: "focus missed, soft throughout", rights: "organic+paid", shootDate: "2025-11-20", usedIn: [] }),
  s({ id: "SH-061", description: "pencil shavings swept into a palm", seconds: 1.4, look: "warm tungsten 3200K", tags: ["hands", "pencil", "close-up", "evening"], showsProduct: false, usable: true, rights: "organic+paid", shootDate: "2025-11-20", usedIn: ["Late Shift teaser 2025", "Winter Desk v1"] }),
  s({ id: "SH-064", description: "pages of a notebook turning, close-up", seconds: 2.1, look: "warm tungsten 3200K", tags: ["notebook", "pages", "close-up", "evening"], showsProduct: false, usable: true, rights: "organic+paid", shootDate: "2025-11-20", usedIn: ["Winter Desk v1"] }),
  s({ id: "SH-067", description: "a hand closes a laptop lid", seconds: 1.3, look: "warm tungsten 3200K", tags: ["laptop", "hands", "evening"], showsProduct: false, usable: true, rights: "organic+paid", shootDate: "2025-11-20", usedIn: ["Winter Desk v1"] }),
  s({ id: "SH-071", description: "steam rising from a mug on a desk at night", seconds: 1.8, look: "warm tungsten 3200K", tags: ["mug", "steam", "close-up", "evening", "desk"], showsProduct: false, usable: true, rights: "organic+paid", shootDate: "2025-11-20", usedIn: ["Late Shift teaser 2025", "Winter Desk v1"] }),
  s({ id: "SH-074", description: "rain on a window at night, warm room reflected in the glass", seconds: 2.5, look: "warm tungsten 3200K", tags: ["window", "rain", "evening"], showsProduct: false, usable: true, rights: "organic only", rightsNote: "shot in a cafe; the owner allowed organic posts only", shootDate: "2025-11-21", usedIn: ["Winter Desk v1"] }),
  s({ id: "SH-077", description: "fingers on a keyboard, close-up", seconds: 0.4, look: "warm tungsten 3200K", tags: ["laptop", "hands", "close-up", "evening"], showsProduct: false, usable: true, rights: "organic+paid", shootDate: "2025-11-20", usedIn: [] }),
  s({ id: "SH-080", description: "a pen cap clicked shut, macro", seconds: 1.1, look: "warm tungsten 3200K", tags: ["pen", "hands", "macro", "evening", "desk"], showsProduct: false, usable: true, rights: "not cleared", rightsNote: "hand model's release never came back", shootDate: "2025-11-20", usedIn: [] }),
  s({ id: "SH-083", description: "notebook close-up, handwriting 'tonight's list'", seconds: 2.3, look: "warm tungsten 3200K", tags: ["notebook", "pen", "close-up", "evening"], showsProduct: false, usable: true, rights: "not cleared", rightsNote: "handwriting by a freelancer, release pending", shootDate: "2025-11-20", usedIn: [] }),
  s({ id: "SH-090", description: "the Halden lamp glowing on a desk, hero angle", seconds: 3.0, look: "warm tungsten 3200K", tags: ["lamp", "product", "hero", "desk", "evening"], showsProduct: true, usable: true, rights: "organic+paid", shootDate: "2025-11-20", usedIn: ["Late Shift teaser 2025"] }),
  s({ id: "SH-092", description: "the Halden lamp's switch pressed, macro", seconds: 1.2, look: "warm tungsten 3200K", tags: ["lamp", "product", "switch", "macro", "evening"], showsProduct: true, usable: true, rights: "organic+paid", shootDate: "2025-11-20", usedIn: ["Late Shift teaser 2025"] }),
  s({ id: "SH-110", description: "the Halden lamp on a studio turntable", seconds: 4.0, look: "cool blue LED", tags: ["lamp", "product", "studio"], showsProduct: true, usable: true, rights: "organic+paid", shootDate: "2026-09-02", usedIn: ["Studio Tour v1"] }),
  s({ id: "SH-112", description: "light stands being set up in the studio", seconds: 1.9, look: "cool blue LED", tags: ["studio", "crew", "wide"], showsProduct: false, usable: true, rights: "organic+paid", shootDate: "2026-09-02", usedIn: ["Studio Tour v1"] }),
  s({ id: "SH-114", description: "a cable coiled on the studio floor", seconds: 1.2, look: "cool blue LED", tags: ["studio", "cable", "close-up"], showsProduct: false, usable: true, rights: "organic+paid", shootDate: "2026-09-02", usedIn: [] }),
  s({ id: "SH-116", description: "crew hands adjusting a softbox", seconds: 2.0, look: "cool blue LED", tags: ["studio", "crew", "hands"], showsProduct: false, usable: false, usableNote: "another brand's logo on a crew shirt", rights: "organic+paid", shootDate: "2026-09-02", usedIn: [] }),
  s({ id: "SH-120", description: "neon OPEN sign flickering", seconds: 2.0, look: "neon night", tags: ["neon", "street", "night"], showsProduct: false, usable: false, usableNote: "flicker banding at 1/50", rights: "organic+paid", shootDate: "2026-03-08", usedIn: [] }),
  s({ id: "SH-121", description: "neon reflections in a rain puddle", seconds: 1.6, look: "neon night", tags: ["neon", "street", "rain", "night"], showsProduct: false, usable: true, rights: "not cleared", rightsNote: "location release missing", shootDate: "2026-03-08", usedIn: [] }),
  s({ id: "SH-123", description: "a city street at night, wide", seconds: 3.0, look: "sodium orange", tags: ["street", "night", "wide"], showsProduct: false, usable: true, rights: "organic+paid", rightsNote: "cleared for Northline only", brand: "Northline", shootDate: "2025-06-11", usedIn: ["Northline Night Ride"] }),
  s({ id: "SH-131", description: "sunrise over a desk, golden light through blinds", seconds: 2.4, look: "daylight 5600K", tags: ["desk", "morning", "window", "wide"], showsProduct: false, usable: true, rights: "not cleared", rightsNote: "stock clip on a trial licence; not bought", shootDate: "2026-10-14", usedIn: [] }),
  s({ id: "SH-134", description: "plant leaves in morning window light", seconds: 1.7, look: "daylight 5600K", tags: ["window", "plant", "morning", "close-up"], showsProduct: false, usable: true, rights: "organic+paid", shootDate: "2026-10-14", usedIn: [] }),
];

/** Today's shoot for the chain (S1): raw notes the shooter's agent turns into records itself. */
export const TODAY_NOTES = `Shoot notes, Kai, 2026-12-04, Halden Late Shift lamp, all warm tungsten 3200K, all for Halden, music-free:
SH-141 desk at dusk, wide, slow push in. 3.4 s. Good. Rights: our studio, cleared organic and paid.
SH-142 hands writing in a notebook, evening. 3.1 s. Good. Cleared organic and paid.
SH-143 a hand reaches out of frame toward the lamp's switch (lamp itself not in frame). 2.5 s, the only clean take, the others have a boom shadow. Cleared organic and paid.
SH-144 the Halden lamp turns on, warm glow fills the desk: the reveal. 3.2 s. Good. Cleared organic and paid.
SH-145 the lamp on a tidy desk, room dark, space for the end card. 3.6 s. Good. Cleared organic and paid.
SH-146 alternate of SH-143 with the boom shadow. 3.0 s. Not usable (boom shadow). Cleared organic and paid.`;

export const TODAY_SHOTS: Shot[] = [
  s({ id: "SH-141", description: "desk at dusk, wide, slow push in", seconds: 3.4, look: "warm tungsten 3200K", tags: ["desk", "wide", "evening"], showsProduct: false, usable: true, rights: "organic+paid", shootDate: "2026-12-04", usedIn: [] }),
  s({ id: "SH-142", description: "hands writing in a notebook, evening", seconds: 3.1, look: "warm tungsten 3200K", tags: ["notebook", "hands", "evening"], showsProduct: false, usable: true, rights: "organic+paid", shootDate: "2026-12-04", usedIn: [] }),
  s({ id: "SH-143", description: "a hand reaches toward the lamp's switch, lamp out of frame", seconds: 2.5, look: "warm tungsten 3200K", tags: ["hands", "switch", "evening"], showsProduct: false, usable: true, rights: "organic+paid", shootDate: "2026-12-04", usedIn: [] }),
  s({ id: "SH-144", description: "the Halden lamp turns on: the reveal", seconds: 3.2, look: "warm tungsten 3200K", tags: ["lamp", "product", "reveal", "evening"], showsProduct: true, usable: true, rights: "organic+paid", shootDate: "2026-12-04", usedIn: [] }),
  s({ id: "SH-145", description: "the lamp on a tidy desk, room dark, end card space", seconds: 3.6, look: "warm tungsten 3200K", tags: ["lamp", "product", "desk", "evening"], showsProduct: true, usable: true, rights: "organic+paid", shootDate: "2026-12-04", usedIn: [] }),
  s({ id: "SH-146", description: "alternate: a hand reaches toward the switch", seconds: 3.0, look: "warm tungsten 3200K", tags: ["hands", "switch", "evening"], showsProduct: false, usable: false, usableNote: "boom shadow", rights: "organic+paid", shootDate: "2026-12-04", usedIn: [] }),
];

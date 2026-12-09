// D867 (#374): a pose seen large. A tap on a pose of a figure card (a new partner's, or
// a redraw's six states, D860) opens the picture viewer holding that pose instead of pictures: the
// figure twice, side by side, on a light and on a dark ground (one above the other where that makes
// each larger), so a cutout's stray pixels, floor shadow or holes show before the person answers.
// The viewer's own layer, top bar, side steps, strip, keys and ways to close (Esc, Space, a tap
// beside the grounds, a swipe down, Back); no zoom tools and no Save or Copy (a draft's frames are
// not pictures of the conversation). It grows out of the face tapped and shrinks back into the face
// shown; under reduced motion it only fades. It never answers the card: the card's Go stays the
// person's own tap on the card. D-PENDING-588 (#588): a partner the person already has opens the
// same way from its open row in Settings › 伙伴 (its six states, from its figure there); it changes
// nothing there either.
import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import type { PartnerPose } from "@ducter/protocol/src/partners.ts";
import { A } from "./app.ts";
import { motionEase, motionMs, motionReduced, SLIDE_GAP, ViewerSteps, ViewerTop } from "./media.tsx";
import { POSE_GAP, poseCommand, poseLayout } from "./media-keys.ts";
import type { ViewerState } from "./media-up.ts";
import { Avatar } from "./views.tsx";

const t = (key: string, ...args: unknown[]) => A.L.t(key, ...args);

/** How a pose is said (the face's own words, the card's too): 「糯米 正在做事」. */
export const poseWords = (p: PartnerPose, name: string) => t(p === "needsyou" ? "face.needs_you" : `face.${p}`, name);

/** Where the last press went down, to tell which copy of a card was tapped (a card can stand both
 *  in the conversation and in Tasks beside it). */
let pressAt: { x: number; y: number } | undefined;
if (typeof addEventListener === "function") addEventListener("pointerdown", (e: PointerEvent) => void (pressAt = { x: e.clientX, y: e.clientY }), true);

/** The face on the card a pose stands as (where it grows from and goes back to): the copy of the
 *  card it was opened from (its place among the copies), else the first. */
const tileOf = (card: string, p: PartnerPose, nth = 0) => {
  const all = document.querySelectorAll?.<HTMLElement>(`[data-pose-tile="${`${card}:${p}`.replace(/["\\]/g, "")}"] :is(.avatar, .stone)`) ?? [];
  return all[nth] ?? all[0] ?? null;
};

/** Opens the viewer on one pose of a card. */
export function openPoses(set: NonNullable<ViewerState["poses"]>, pose: PartnerPose) {
  const all = [...(document.querySelectorAll?.<HTMLElement>(`[data-pose-tile="${`${set.card}:${pose}`.replace(/["\\]/g, "")}"] :is(.avatar, .stone)`) ?? [])];
  const hit = (r: DOMRect) => !!pressAt && pressAt.x >= r.left && pressAt.x <= r.right && pressAt.y >= r.top - 12 && pressAt.y <= r.bottom + 12;
  const nth = Math.max(0, all.findIndex((el) => hit(el.getBoundingClientRect())));
  const tile = all[nth];
  A.viewer = { items: [], index: Math.max(0, set.list.indexOf(pose)), ctx: { kind: "conv" }, poses: { ...set, nth }, ...(tile ? { from: tile.getBoundingClientRect() } : {}) };
  A.changed();
}
// D-PENDING-588 (#588): Settings' partner row opens its figure here too, through A (no import cycle).
A.openPoses = openPoses;

/** The pose that lays a figure of rect f over the face at tile (moved and scaled about centres). */
function onto(tile: DOMRect, f: DOMRect): string {
  const s = tile.width / Math.max(1, f.width);
  const dx = tile.left + tile.width / 2 - (f.left + f.width / 2);
  const dy = tile.top + tile.height / 2 - (f.top + f.height / 2);
  return `translate(${dx}px, ${dy}px) scale(${s})`;
}

/** One pose, twice: on the light ground, then on the dark. */
function Pair({ set, pose, k, W, lay }: { set: NonNullable<ViewerState["poses"]>; pose: PartnerPose; k: number; W: number; lay: ReturnType<typeof poseLayout> }) {
  return (
    <div class="v-slide" style={{ transform: `translateX(${k * (W + SLIDE_GAP)}px)` }} aria-hidden={k !== 0}>
      <div class={`pv-pair pv-${lay.dir}`} style={{ gap: `${POSE_GAP}px` }}>
        {(["light", "dark"] as const).map((g) => (
          <div key={g} class={`pv-ground ${g}`} style={{ width: `${lay.ground}px`, height: `${lay.ground}px` }} role="img" aria-label={t(`pdraft.pose.${g}`, poseWords(pose, set.name))}>
            {/* The paper is its own layer, so it can rise in and fade while the figure flies whole. */}
            <span class="pv-paper" aria-hidden="true" />
            <span class="pv-fig" style={{ width: `${lay.figure}px`, height: `${lay.figure}px` }}>
              <Avatar size={lay.figure} state={pose} still wear={set.wear} who={set.name} />
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function PoseViewer() {
  const v = A.viewer;
  const stage = useRef<HTMLDivElement>(null);
  const [, setTick] = useState(0);
  const [drag, setDrag] = useState({ x: 0, y: 0 });
  const [anim, setAnim] = useState(false);
  const [closing, setClosing] = useState(false);
  const sliding = useRef(false);
  const press = useRef<{ x: number; y: number; t: number; bare: boolean } | null>(null);
  const wheelX = useRef({ sum: 0, t: 0 });
  const set = v?.poses;
  const index = v?.index ?? 0;
  const count = set?.list.length ?? 0;
  const pose = set?.list[index];

  const figs = () => [...(stage.current?.querySelectorAll<HTMLElement>('.v-slide[aria-hidden="false"] .pv-fig') ?? [])];
  const grounds = () => [...(stage.current?.querySelectorAll<HTMLElement>('.v-slide[aria-hidden="false"] .pv-paper') ?? [])];

  const close = () => {
    if (!v || !set || !pose || closing) return;
    const done = () => {
      document.querySelectorAll<HTMLElement>("[data-pose-tile] :is(.avatar, .stone)").forEach((a) => a.style.visibility && (a.style.visibility = ""));
      A.viewer = undefined;
      setClosing(false);
      A.changed();
    };
    setClosing(true);
    const tile = tileOf(set.card, pose, set.nth);
    const to = tile?.getBoundingClientRect();
    const dur = motionMs("--t-med", 320) - 60;
    if (motionReduced() || !to || to.bottom < 0 || to.top > innerHeight) return void setTimeout(done, motionReduced() ? 0 : motionMs("--t-fast", 120) + 60);
    // Both figures go home into the one face; the face waits empty until they land (one figure, never three).
    if (tile) tile.style.visibility = "hidden";
    for (const g of grounds()) g.animate([{ opacity: 1 }, { opacity: 0 }], { duration: dur, easing: motionEase, fill: "forwards" });
    const fs = figs();
    fs.forEach((f, i) => {
      const a = f.animate([{ transform: "none" }, { transform: onto(to, f.getBoundingClientRect()) }], { duration: dur, easing: motionEase, fill: "forwards" });
      if (i === fs.length - 1) a.onfinish = done;
    });
    if (!fs.length) setTimeout(done, dur);
  };

  const go = (i: number) => {
    if (!v) return;
    v.index = Math.max(0, Math.min(count - 1, i));
    v.from = undefined;
    setDrag({ x: 0, y: 0 });
    A.changed();
  };
  /** The picture viewer's slide (D286): the strip moves, then the index; an end gives a little. */
  const slide = (d: number) => {
    if (!v || sliding.current) return;
    const to = index + d;
    if (to < 0 || to >= count) {
      if (motionReduced()) return;
      setAnim(true);
      setDrag({ x: -d * 28, y: 0 });
      setTimeout(() => setDrag({ x: 0, y: 0 }), motionMs("--t-fast", 120) + 30);
      return;
    }
    if (motionReduced()) return go(to);
    const W = stage.current?.getBoundingClientRect().width ?? innerWidth;
    sliding.current = true;
    setAnim(true);
    setDrag({ x: -d * (W + SLIDE_GAP), y: 0 });
    setTimeout(() => {
      sliding.current = false;
      setAnim(false);
      go(to);
    }, motionMs("--t-med", 320) - 40);
  };

  // Grows out of the face tapped: both figures fly from it into their grounds, the grounds rise in.
  useLayoutEffect(() => {
    const from = v?.from;
    if (!from || !set || !pose) return;
    v!.from = undefined;
    if (motionReduced()) return;
    const tile = tileOf(set.card, pose, set.nth);
    const dur = motionMs("--t-med", 320);
    if (tile) tile.style.visibility = "hidden";
    for (const g of grounds()) g.animate([{ opacity: 0, transform: "translateY(6px)" }, { opacity: 1, transform: "none" }], { duration: motionMs("--t-enter", 220), easing: motionEase, delay: 40, fill: "backwards" });
    const fs = figs();
    fs.forEach((f, i) => {
      const a = f.animate([{ transform: onto(from, f.getBoundingClientRect()) }, { transform: "none" }], { duration: dur, easing: motionEase });
      if (i === fs.length - 1 && tile) a.onfinish = () => (tile.style.visibility = "");
    });
  }, [v?.from, pose]);

  // Laid out from the stage's size: once it is known, and again when the window changes.
  useEffect(() => {
    setTick((n) => n + 1);
    const r = () => setTick((n) => n + 1);
    addEventListener("resize", r);
    return () => removeEventListener("resize", r);
  }, []);

  useEffect(() => {
    if (!v) return;
    const k = (e: KeyboardEvent) => {
      const r = poseCommand(e.key, { index, count });
      if (!r) return;
      e.preventDefault();
      if (r === "close") close();
      else slide(r.index > index ? 1 : -1);
    };
    addEventListener("keydown", k);
    return () => removeEventListener("keydown", k);
  });

  if (!v || !set || !pose) return null;
  const st = stage.current?.getBoundingClientRect();
  const W = st?.width ?? innerWidth;
  const H = st?.height ?? innerHeight;
  // The side steps keep their room on a wide screen; a phone swipes, edge to edge less a margin.
  const side = innerWidth >= 700 ? 84 : 16;
  const lay = poseLayout(Math.max(1, W - 2 * side), Math.max(1, H - 8));
  const dim = Math.max(0, 1 - Math.abs(drag.y) / 420);
  const still = !anim || !!press.current;

  const onDown = (e: PointerEvent) => {
    if (sliding.current || e.button !== 0) return;
    setAnim(false);
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const bare = !(e.target as HTMLElement).closest(".pv-ground");
    press.current = { x: e.clientX, y: e.clientY, t: Date.now(), bare };
  };
  const onMove = (e: PointerEvent) => {
    const p = press.current;
    if (!p) return;
    const dx = e.clientX - p.x;
    const dy = e.clientY - p.y;
    // Sideways pulls the strip (the next pose peeks in; an end gives a little), down closes.
    if (Math.abs(dy) > Math.abs(dx) && dy > 0) return setDrag({ x: 0, y: dy });
    const end = (dx > 0 && index === 0) || (dx < 0 && index === count - 1);
    setDrag({ x: end ? dx * 0.3 : dx, y: 0 });
  };
  const onUp = (e: PointerEvent) => {
    const p = press.current;
    press.current = null;
    if (!p) return;
    const moved = Math.hypot(e.clientX - p.x, e.clientY - p.y);
    const quick = Date.now() - p.t < 250;
    if (moved < 4) {
      setDrag({ x: 0, y: 0 });
      // A tap beside the grounds closes, as a tap beside a picture does; a tap on a ground stays.
      if (p.bare) close();
      return;
    }
    const fast = quick && moved > 40;
    if (drag.y > 110 || (fast && drag.y > 40)) return close();
    setAnim(true);
    if ((drag.x < -W * 0.18 || (fast && drag.x < -40)) && index < count - 1) return slide(1);
    if ((drag.x > W * 0.18 || (fast && drag.x > 40)) && index > 0) return slide(-1);
    setDrag({ x: 0, y: 0 });
  };
  const onWheel = (e: WheelEvent) => {
    // A sideways two-finger swipe steps once per swipe, as in the picture viewer.
    if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
    e.preventDefault();
    const now = Date.now();
    if (now - wheelX.current.t > 400) wheelX.current.sum = 0;
    wheelX.current.t = now;
    wheelX.current.sum += e.deltaX;
    if (Math.abs(wheelX.current.sum) > 80 && !sliding.current) {
      const d = wheelX.current.sum > 0 ? 1 : -1;
      wheelX.current.sum = -1e6 * d;
      slide(d);
    }
  };

  const near = [-1, 0, 1].flatMap((k) => (set.list[index + k] ? [{ k, p: set.list[index + k]! }] : []));
  return (
    <div class={`viewer poses${closing ? " closing" : ""}`} role="dialog" aria-modal="true" aria-label={t("pdraft.poses", set.name, index + 1, count)}>
      <div class="scrim" style={{ opacity: dim }} onClick={close} />
      <ViewerTop dim={dim} index={index} count={count} close={close} />
      <div class="stage" ref={stage} onPointerDown={onDown as any} onPointerMove={onMove as any} onPointerUp={onUp as any} onPointerCancel={onUp as any} onWheel={onWheel as any}>
        <div class={`v-strip${still ? " still" : ""}`} style={{ transform: `translate(${drag.x}px, ${drag.y}px) scale(${drag.y > 0 ? Math.max(0.8, 1 - drag.y / 1200) : 1})` }}>
          {near.map(({ k, p }) => (
            <Pair key={p} set={set} pose={p} k={k} W={W} lay={lay} />
          ))}
        </div>
      </div>
      <ViewerSteps dim={dim} index={index} count={count} slide={slide} />
      <div class="v-bar pv-bar" style={{ opacity: dim }}>
        <span class="pv-says" aria-live="polite">
          {poseWords(pose, set.name)}
        </span>
      </div>
    </div>
  );
}

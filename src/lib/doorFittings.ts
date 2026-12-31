import { DOOR_PANELS, FLAT_PANELS } from "./joineryChoices";
import { DOOR_GLASS, doorPanes, muntinCm } from "./realisticLight";
import { openingRect, wallLength } from "./geometry/room";
import type { DoorDesign, DoorFeature, DoorFittings, DoorGlazing, DoorHandleKind, FittingFinish, Room, SurfaceFinishId } from "./types";

/**
 * What goes on and beside a front door: letter box, bell, knocker, peephole,
 * lock and number. Where each of them fits is worked out here from the door's
 * panels and glass, for the 3D models, the pictures and the choices alike.
 */

/* ------------------------------ Panels and glass ------------------------------ */

export interface LeafHole {
  y0: number;
  y1: number;
  glass: boolean;
  /** Panels side by side. */
  across?: number;
  /** Plain flat panels, without a moulding or a raised middle. */
  flat?: boolean;
}

/** The panels and panes in a door leaf, from its foot up, all `wide` across together. */
export function leafHoles(design: DoorDesign, glazing: DoorGlazing, width: number, height: number): { wide: number; holes: LeafHole[] } {
  const bands = DOOR_PANELS[design];
  const flat = FLAT_PANELS.has(design);
  if (glazing === "none") return { wide: width * 0.68, holes: bands.map((b) => ({ y0: b.from * height, y1: b.to * height, glass: false, across: b.across, flat })) };
  const { w, across = 1 } = DOOR_GLASS[glazing];
  const holes: LeafHole[] = doorPanes(glazing, width, height).filter((_, i) => i % across === 0).map((r) => ({ y0: r.y0, y1: r.y1, glass: true, across }));
  // panels below the glass when there's room for them
  if (bands.length && w > 0.6 && holes[0].y0 >= 0.45 * height) holes.unshift({ y0: 0.09 * height, y1: holes[0].y0 - height * 0.08, glass: false, across: bands[0].across, flat });
  return { wide: width * w, holes };
}

/* ----------------------------------- On the door ----------------------------------- */

export interface LeafOf {
  design: DoorDesign;
  glazing: DoorGlazing;
  handle: DoorHandleKind;
  width: number;
  height: number;
}

/** How far up a door its handle is. */
export const HANDLE_CM = 99;
export const LETTERS = { long: 26, high: 7 };
export const KEYPAD = { wide: 6.4, high: 15 };
export const KICK_CM = 14;
/** The height of the figures of a number, and how far apart they are. */
export const FIGURE = { high: 8, step: 6.4, wide: 4.6 };
/** The size of a knocker, up and across. */
const KNOCKER = { high: 17, wide: 8 };

/** Where things are on a leaf: heights from its foot, at its middle unless said otherwise. */
export interface OnLeaf {
  post?: { y: number; upright: boolean };
  peephole?: number;
  knocker?: number;
  number?: number;
  lock?: number;
  /** The foot of the kick plate. */
  kickPlate?: number;
  /** The ends of a long bar handle, clear of what else is on that side. */
  bar: [number, number];
}

export type FittingName = "post" | "bell" | "knocker" | "peephole" | "number" | "kickPlate";

/** What is on a door, and what there is no place for among its panels and glass. */
export function onLeaf(o: LeafOf, f: DoorFittings): { at: OnLeaf; misses: FittingName[] } {
  const { width, height } = o;
  const { wide, holes } = leafHoles(o.design, o.glazing, width, height);
  const taken: [number, number][] = [];
  const misses: FittingName[] = [];
  /** Something `high` by `across` fits here. `raised`: only on the face of the door, not in a panel. */
  const fits = (y: number, high: number, across: number, raised: boolean) => {
    const [a, b] = [y - high / 2, y + high / 2];
    if (a < 1 || b > height - 1 || taken.some(([p, q]) => a < q + 0.8 && b > p - 0.8)) return false;
    return holes.every((h) => {
      if (b <= h.y0 - 0.2 || a >= h.y1 + 0.2) return true;
      // on the upright between two of them
      if ((h.across ?? 1) % 2 === 0) return across <= muntinCm(wide);
      return !h.glass && !raised && across < wide - 8;
    });
  };
  /** As near to `want` as it goes, between two heights. */
  const place = (name: FittingName, want: number, [from, to]: [number, number], high: number, across: number, raised = false): number | undefined => {
    for (let d = 0; d <= Math.max(to - want, want - from); d += 0.5)
      for (const y of [want + d, want - d])
        if (y >= from && y <= to && fits(y, high, across, raised)) {
          taken.push([y - high / 2, y + high / 2]);
          return y;
        }
    misses.push(name);
  };
  const at: OnLeaf = { bar: [45, 165] };
  if (f.post === "middle" || f.post === "low") {
    const y = f.post === "low" ? place("post", height * 0.07, [6, height * 0.3], LETTERS.high, LETTERS.long, true) : place("post", height * 0.5, [height * 0.35, height * 0.66], LETTERS.high, LETTERS.long, true);
    if (y !== undefined) at.post = { y, upright: false };
  } else if (f.post === "upright") at.post = { y: 62, upright: true };
  if (f.kickPlate) {
    const y = place("kickPlate", 1.5 + KICK_CM / 2, [1.5 + KICK_CM / 2, 12], KICK_CM, width - 6, true);
    if (y !== undefined) at.kickPlate = y - KICK_CM / 2;
  }
  if (f.peephole) at.peephole = place("peephole", 152, [122, 176], 3, 3);
  if (f.knocker) at.knocker = place("knocker", 137, [100, 178], KNOCKER.high, KNOCKER.wide);
  const figures = f.numberAt && f.numberAt !== "door" ? "" : numberOf(f);
  if (figures) at.number = place("number", 168, [112, height - 6], FIGURE.high + 1.5, figures.length * FIGURE.step);
  if (f.lock) at.lock = f.lock === "latch" ? 132 : o.handle === "pull" ? 126 : 118;
  // a long bar gives way to what else is by the edge
  if (f.post === "upright") at.bar[0] = 80;
  if (f.lock === "keypad") at.bar = [128, 188];
  at.bar[1] = Math.min(at.bar[1], height - 10);
  return { at, misses };
}

/** The number as it is shown: up to four figures, or letters from A to F. */
export const cleanNumber = (s: string) => s.toUpperCase().replace(/[^0-9A-F]/g, "").slice(0, 4);
export const numberOf = (f: DoorFittings) => cleanNumber(f.number ?? "");

/** Figures as strokes: x from 0 to 1 and y from 0 to 1 up, each a curve or, with two points, a straight line. */
export const FIGURES: Record<string, [number, number][][]> = {
  0: [[[0.5, 0], [0.1, 0.2], [0, 0.5], [0.1, 0.8], [0.5, 1], [0.9, 0.8], [1, 0.5], [0.9, 0.2], [0.5, 0]]],
  1: [[[0.2, 0.78], [0.58, 1]], [[0.58, 1], [0.58, 0]]],
  2: [[[0.05, 0.75], [0.2, 0.95], [0.55, 1], [0.9, 0.85], [0.88, 0.6], [0.5, 0.3], [0.02, 0]], [[0.02, 0], [0.98, 0]]],
  3: [[[0.05, 0.85], [0.45, 1], [0.88, 0.88], [0.85, 0.62], [0.42, 0.53]], [[0.42, 0.53], [0.9, 0.42], [0.95, 0.15], [0.5, 0], [0.02, 0.15]]],
  4: [[[0.72, 0], [0.72, 1]], [[0.72, 1], [0, 0.28]], [[0, 0.28], [1, 0.28]]],
  5: [[[0.9, 1], [0.18, 1]], [[0.18, 1], [0.1, 0.55]], [[0.1, 0.55], [0.5, 0.64], [0.92, 0.5], [0.95, 0.18], [0.5, 0], [0.02, 0.12]]],
  6: [[[0.82, 1], [0.35, 0.75], [0.04, 0.35], [0.2, 0.05], [0.55, 0], [0.92, 0.13], [0.94, 0.42], [0.55, 0.57], [0.1, 0.42]]],
  7: [[[0.02, 1], [0.98, 1]], [[0.98, 1], [0.35, 0]]],
  8: [[[0.5, 0.54], [0.12, 0.68], [0.15, 0.92], [0.5, 1], [0.85, 0.92], [0.88, 0.68], [0.5, 0.54], [0.04, 0.38], [0.08, 0.1], [0.5, 0], [0.92, 0.1], [0.96, 0.38], [0.5, 0.54]]],
  9: [[[0.18, 0], [0.65, 0.25], [0.96, 0.65], [0.8, 0.95], [0.45, 1], [0.08, 0.87], [0.06, 0.58], [0.45, 0.43], [0.9, 0.58]]],
  A: [[[0, 0], [0.5, 1]], [[0.5, 1], [1, 0]], [[0.18, 0.36], [0.82, 0.36]]],
  B: [[[0.05, 0], [0.05, 1]], [[0.05, 1], [0.7, 0.98], [0.85, 0.77], [0.7, 0.54], [0.05, 0.53]], [[0.05, 0.53], [0.8, 0.5], [0.96, 0.26], [0.8, 0.02], [0.05, 0]]],
  C: [[[0.97, 0.82], [0.6, 1], [0.15, 0.85], [0, 0.5], [0.15, 0.15], [0.6, 0], [0.97, 0.18]]],
  D: [[[0.05, 0], [0.05, 1]], [[0.05, 1], [0.7, 0.93], [0.98, 0.5], [0.7, 0.07], [0.05, 0]]],
  E: [[[0.08, 0], [0.08, 1]], [[0.08, 1], [0.95, 1]], [[0.08, 0.53], [0.8, 0.53]], [[0.08, 0], [0.95, 0]]],
  F: [[[0.08, 0], [0.08, 1]], [[0.08, 1], [0.95, 1]], [[0.08, 0.53], [0.8, 0.53]]],
};

/* --------------------------------- Beside the door --------------------------------- */

export const BELLS = { video: { wide: 6.2, high: 12.6 }, videoSlim: { wide: 4.4, high: 14.5 }, push: { wide: 6.4, high: 6.4 } };
export const POST_BOX = { wide: 26, high: 33, deep: 10 };
export const PLAQUE_CM = 13;
/** Figures on the wall are this much bigger than on the door, to be read from the road. */
export const WALL_FIGURE = 1.35;
const plaqueWide = (n: string) => n.length * FIGURE.step + 7;

type Spot = { x: number; y: number };
/** Places on the wall outdoors, x along the wall as from indoors and y from the floor. */
export interface OnWall {
  bell?: Spot;
  box?: Spot;
  number?: Spot & { wide: number };
}

type Doorway = Pick<DoorFeature, "offsetCm" | "widthCm" | "elevationCm" | "leaves" | "hinge" | "fittings">;

/** Seen from outdoors, a wall's far end is on the left. */
const bellAtFarEnd = (f: Doorway) => (f.fittings?.bellSide ? f.fittings.bellSide === "left" : f.leaves === 2 || f.hinge === "left");
export const bellSideOf = (f: Doorway): "left" | "right" => (bellAtFarEnd(f) ? "left" : "right");

/** `clear`: how much wall there is before and after the door. `gap`: how far things keep from it. */
export function onWall(f: Doorway, clear: readonly [number, number], gap = 9): { at: OnWall; misses: FittingName[] } {
  const w = f.fittings ?? {};
  const [x0, x1] = [f.offsetCm, f.offsetCm + f.widthCm];
  const far = bellAtFarEnd(f);
  const beside = (wide: number, first: boolean): number | undefined => {
    for (const end of [first, !first]) if (clear[end ? 1 : 0] >= gap + wide + 1) return end ? x1 + gap + wide / 2 : x0 - gap - wide / 2;
  };
  const at: OnWall = {};
  const misses: FittingName[] = [];
  const y = f.elevationCm;
  if (w.bell) {
    const x = beside(BELLS[w.bell].wide, far);
    if (x === undefined) misses.push("bell");
    else at.bell = { x, y: y + 121 };
  }
  if (w.post === "box") {
    const x = beside(POST_BOX.wide, !far);
    if (x === undefined) misses.push("post");
    else at.box = { x, y: y + 94 };
  }
  const n = numberOf(w);
  if (n && (w.numberAt === "wall" || w.numberAt === "plaque")) {
    const wide = w.numberAt === "plaque" ? plaqueWide(n) : n.length * FIGURE.step * WALL_FIGURE;
    const x = beside(wide, far);
    if (x === undefined) misses.push("number");
    else at.number = { x, y: y + 156, wide };
  }
  return { at, misses };
}

/** How much wall there is on each side of a door, up to a corner or whatever else goes through the wall. */
export function clearOf(room: Parameters<typeof wallLength>[0] & Pick<Room, "features">, f: DoorFeature): [number, number] {
  const [x0, x1, y0, y1] = [f.offsetCm, f.offsetCm + f.widthCm, f.elevationCm + 75, f.elevationCm + 165];
  const others = room.features.filter((o) => o.id !== f.id && o.wall === f.wall).flatMap((o) => openingRect(o) ?? []).filter((r) => r.y0 < y1 && r.y1 > y0);
  return [
    Math.max(0, Math.min(x0, ...others.filter((r) => r.x1 <= x0 + 1).map((r) => x0 - r.x1))),
    Math.max(0, Math.min(wallLength(room, f.wall) - x1, ...others.filter((r) => r.x0 >= x1 - 1).map((r) => r.x0 - x1))),
  ];
}

/** Doors with an outdoor side. One between two rooms has none, so what was put on it isn't shown. */
export const facesOutdoors = (f: DoorFeature) => !f.garage && (f.sharedId ? !!f.toGarden : true);

/* ------------------------------------- Choices ------------------------------------- */

export const DOOR_GLAZINGS: Array<{ value: DoorGlazing; label: string }> = [
  { value: "none", label: "None" },
  { value: "top", label: "Top" },
  { value: "half", label: "Half" },
  { value: "full", label: "Full" },
  { value: "strip", label: "Strip" },
  { value: "pairTop", label: "Two small" },
  { value: "pair", label: "Two tall" },
  { value: "pairLong", label: "Two long" },
  { value: "squares", label: "Squares" },
  { value: "slots", label: "Slots" },
];
export const DOOR_HANDLES: Array<{ value: DoorHandleKind; label: string }> = [
  { value: "lever", label: "Lever" },
  { value: "plate", label: "Lever on a plate" },
  { value: "knob", label: "Knob" },
  { value: "pull", label: "Bar" },
  { value: "longBar", label: "Long bar outside" },
];
type Choices<K extends keyof DoorFittings> = Array<{ value: NonNullable<DoorFittings[K]> | "none"; label: string }>;
export const POSTS: Choices<"post"> = [
  { value: "none", label: "None" },
  { value: "middle", label: "Across the middle" },
  { value: "low", label: "Low down" },
  { value: "upright", label: "Upright, by the handle" },
  { value: "box", label: "Box on the wall" },
];
export const DOORBELLS: Choices<"bell"> = [
  { value: "none", label: "None" },
  { value: "video", label: "Smart video doorbell" },
  { value: "videoSlim", label: "Slim video doorbell" },
  { value: "push", label: "Push button" },
];
export const KNOCKERS: Choices<"knocker"> = [
  { value: "none", label: "None" },
  { value: "ring", label: "Ring" },
  { value: "bar", label: "Plain bar" },
  { value: "urn", label: "Georgian urn" },
];
export const DOOR_LOCKS: Choices<"lock"> = [
  { value: "none", label: "Only the handle" },
  { value: "latch", label: "Night latch" },
  { value: "keypad", label: "Smart lock with keypad" },
];

export interface ReadyDoor {
  name: string;
  look: { design: DoorDesign; glazing: DoorGlazing; handle: DoorHandleKind; handleFinish: FittingFinish; color: string; finish?: SurfaceFinishId; fittings: DoorFittings };
}
/** Whole front doors to start from. A number already chosen stays. */
export const READY_DOORS: ReadyDoor[] = [
  { name: "Everyday", look: { design: "four", glazing: "pair", handle: "plate", handleFinish: "chrome", color: "#383e42", fittings: { post: "middle", bell: "video", peephole: true } } },
  { name: "Georgian", look: { design: "six", glazing: "none", handle: "knob", handleFinish: "brass", color: "#232527", fittings: { post: "middle", bell: "push", knocker: "urn", lock: "latch", kickPlate: true } } },
  { name: "Victorian", look: { design: "four", glazing: "pairLong", handle: "knob", handleFinish: "brass", color: "#263248", fittings: { post: "low", bell: "push", lock: "latch" } } },
  { name: "Modern", look: { design: "flush", glazing: "slots", handle: "longBar", handleFinish: "nickel", color: "#4a4f52", fittings: { post: "box", bell: "videoSlim", lock: "latch" } } },
  { name: "Cottage", look: { design: "boarded", glazing: "none", handle: "knob", handleFinish: "blackMetal", color: "#8f9d86", fittings: { post: "middle", bell: "push", knocker: "ring", peephole: true } } },
  { name: "Oak", look: { design: "shaker", glazing: "squares", handle: "plate", handleFinish: "blackMetal", color: "#c19a6b", finish: "oak", fittings: { post: "low", bell: "video", lock: "keypad" } } },
];

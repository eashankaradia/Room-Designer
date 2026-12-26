import type { DoorHandle, DoorStyle, FurniturePlacement, ProceduralParams } from "../types";
import type { LRect } from "./sofa";

/**
 * Wardrobes: straight or corner (L-shaped), with hinged doors, sliding doors
 * or no doors (an open clothes rail). The 3D model, the floor plan symbol and
 * the collision footprint all come from this one layout.
 *
 * Local frame as for every piece (cm): X = width, Z = depth, front facing +Z,
 * origin at the centre of the footprint. Left and right are as you stand
 * facing the wardrobe, so left is the -X end. A corner wardrobe is an L: one
 * run along the back wall the full width, and a return run along the side
 * wall (on the `corner` side) the full depth, its front facing into the L.
 */

export type WardrobeDoors = NonNullable<ProceduralParams["wardrobeDoors"]>;

export interface WardrobeDoor {
  /** Door number across the whole wardrobe, from 0 (left of the back run, then along the return). */
  index: number;
  /** Across the run, in the run's own frame (cm). */
  x0: number;
  x1: number;
  /** Hinged doors: the edge with the hinges. Sliding doors slide. */
  hinge: "left" | "right" | "slide";
  /** Sliding doors: 0 runs on the back track, 1 on the front. */
  track: 0 | 1;
  style: DoorStyle;
  /** How far it slides along when open (sliding doors, cm). */
  slideBy: number;
  /** Whether this door is shown open. */
  open: boolean;
}

/** One straight run of carcass, in its own frame: front +Z, length along X, centred on (cx, cz) of the piece. */
export interface WardrobeRun {
  cx: number;
  cz: number;
  /** Turn from the run's frame into the piece's (radians, as three.js rotation.y). */
  yaw: number;
  length: number;
  depth: number;
  /** Depth of the carcass behind the doors. */
  carcassDepth: number;
  doors: WardrobeDoor[];
  /** The part of the run with doors (the rest is the blind corner behind the return). */
  doorX0: number;
  doorX1: number;
  /** Inside, behind the doors: a hanging rail or shelves, across the run. */
  bays: Array<{ x0: number; x1: number; fill: "hang" | "shelves" }>;
}

export interface WardrobeLayout {
  doors: WardrobeDoors;
  corner: "none" | "left" | "right";
  parts: LRect[];
  runs: WardrobeRun[];
  /** Heights (cm): base (plinth or legs), drawers, doors, cornice. */
  baseH: number;
  drawerCount: number;
  drawerH: number;
  doorY0: number;
  doorY1: number;
  corniceH: number;
  handle: DoorHandle;
  /** Any door is open (or glass), so the inside shows. */
  showInside: boolean;
}

type Input = Pick<FurniturePlacement, "widthCm" | "depthCm" | "heightCm" | "params">;

export const DOOR_T = 1.8;
const SLIDE_OVERLAP = 4;
const TRACK = 2.4;
const DRAWER_H = 22;
const DOOR_TARGET = 50;

/** Doors you can see through: what is behind them shows, and a drawer can't have one. */
export const seesThrough = (style: DoorStyle | undefined): boolean => style === "glass" || style === "barred" || style === "reeded";

export const DOOR_STYLES: Array<{ value: DoorStyle; label: string }> = [
  { value: "flat", label: "Plain" },
  { value: "shaker", label: "Shaker" },
  { value: "slimShaker", label: "Slim shaker" },
  { value: "raised", label: "Raised panel" },
  { value: "beaded", label: "Tongue and groove" },
  { value: "fluted", label: "Fluted" },
  { value: "louvred", label: "Louvred" },
  { value: "glass", label: "Glass" },
  { value: "barred", label: "Glass with bars" },
  { value: "reeded", label: "Reeded glass" },
  { value: "mirror", label: "Mirror" },
  { value: "rattan", label: "Rattan" },
];

export const HANDLES: Array<{ value: DoorHandle; label: string }> = [
  { value: "bar", label: "Bar" },
  { value: "long", label: "Long bar" },
  { value: "knob", label: "Knob" },
  { value: "ring", label: "Ring pull" },
  { value: "cup", label: "Cup pull" },
  { value: "edge", label: "Edge pull" },
  { value: "finger", label: "Cut-out" },
  { value: "leather", label: "Leather loop" },
  { value: "disc", label: "Round plate" },
  { value: "none", label: "None (push to open)" },
];

export function wardrobeDoorsOf(p: Pick<FurniturePlacement, "params">): WardrobeDoors {
  return p.params.wardrobeDoors ?? "hinged";
}

/** Hinges for n doors in a row: in pairs that meet in the middle, a door left over hinges on its right. */
export function pairHinges(n: number): Array<"left" | "right"> {
  return Array.from({ length: n }, (_, i) => (i % 2 === 0 && i === n - 1 ? "right" : i % 2 === 0 ? "left" : "right"));
}

/**
 * Hinges for a run that meets the corner at one end: the door beside the
 * corner hinges on its far side, so it opens without hitting the return run,
 * and the rest pair up from the other end.
 */
function cornerHinges(n: number, cornerAt: "start" | "end"): Array<"left" | "right"> {
  if (n <= 1) return [cornerAt === "end" ? "left" : "right"];
  const rest = pairHinges(n - 1).map((h, i, a) => (a.length % 2 === 1 && i === a.length - 1 ? "left" : h));
  const hinges: Array<"left" | "right"> = [...rest, "left"];
  if (cornerAt === "end") return hinges;
  return hinges.reverse().map((h) => (h === "left" ? "right" : "left"));
}

export function wardrobeLayout(p: Input): WardrobeLayout {
  const q = p.params;
  const w = p.widthCm;
  const d = p.depthCm;
  const h = p.heightCm;
  const doorsKind = wardrobeDoorsOf(p);
  const corner = doorsKind === "open" ? "none" : q.corner === "left" || q.corner === "right" ? q.corner : "none";
  const legs = q.legs ?? "plinth";
  const baseH = doorsKind === "open" ? 0 : legs === "plinth" ? Math.min(8, h * 0.05) : legs === "none" ? 0 : Math.min(15, h * 0.08);
  const corniceH = q.cornice && doorsKind !== "open" ? Math.min(7, h * 0.04) : 0;
  const drawerCount = doorsKind === "hinged" ? Math.max(0, Math.min(3, Math.round(q.drawers ?? 0))) : 0;
  const drawerH = Math.min(DRAWER_H, (h - baseH - corniceH) * 0.15);
  const doorY0 = baseH + drawerCount * drawerH;
  const doorY1 = h - corniceH;
  const style: DoorStyle = q.doorStyle ?? "flat";
  const mirrors = new Set(q.mirrorDoors ?? []);
  const open = !!q.doorsOpen;
  const front = doorsKind === "sliding" ? 2 * TRACK + 0.4 : DOOR_T;

  const runs: WardrobeRun[] = [];
  let next = 0;
  const makeRun = (cx: number, cz: number, yaw: number, length: number, depth: number, doorX0: number, doorX1: number, cornerAt: "start" | "end" | null, fixedCount?: number): WardrobeRun => {
    const span = Math.max(1, doorX1 - doorX0);
    const doors: WardrobeDoor[] = [];
    if (doorsKind === "sliding") {
      const n = Math.max(2, Math.min(4, Math.round(fixedCount ?? q.sections ?? (span > 220 ? 3 : 2))));
      const dw = (span + (n - 1) * SLIDE_OVERLAP) / n;
      for (let i = 0; i < n; i++) {
        const x0 = doorX0 + i * (dw - SLIDE_OVERLAP);
        const track = (i % 2) as 0 | 1;
        // open: the first door slides along behind the second
        const index = next++;
        doors.push({ index, x0, x1: x0 + dw, hinge: "slide", track, style: mirrors.has(index) ? "mirror" : style, slideBy: i === 0 && open ? dw - SLIDE_OVERLAP : 0, open: i === 0 && open });
      }
    } else if (doorsKind === "hinged") {
      const n = Math.max(1, Math.min(8, Math.round(fixedCount ?? q.sections ?? Math.max(1, Math.round(span / DOOR_TARGET)))));
      const dw = span / n;
      const hinges = cornerAt ? cornerHinges(n, cornerAt) : pairHinges(n);
      for (let i = 0; i < n; i++) {
        const index = next++;
        doors.push({ index, x0: doorX0 + i * dw, x1: doorX0 + (i + 1) * dw, hinge: hinges[i], track: 0, style: mirrors.has(index) ? "mirror" : style, slideBy: 0, open });
      }
    }
    // bays inside: one per pair of hinged doors (or per door), else about 90 cm wide
    const bays: WardrobeRun["bays"] = [];
    const edges: number[] = [-length / 2];
    if (doorsKind === "hinged") {
      // a divider between doors, except where a pair meets in the middle
      for (let i = 0; i < doors.length - 1; i++) if (!(doors[i].hinge === "left" && doors[i + 1].hinge === "right")) edges.push(doors[i].x1);
    } else {
      const n = Math.max(1, Math.round(length / 90));
      for (let i = 1; i < n; i++) edges.push(-length / 2 + (i * length) / n);
    }
    edges.push(length / 2);
    for (let i = 0; i < edges.length - 1; i++) bays.push({ x0: edges[i], x1: edges[i + 1], fill: i % 2 === 1 && edges[i + 1] - edges[i] < 110 ? "shelves" : "hang" });
    return { cx, cz, yaw, length, depth, carcassDepth: depth - (doorsKind === "open" ? 0 : front), doors, doorX0, doorX1, bays };
  };

  let parts: LRect[];
  if (corner === "none") {
    parts = [{ x0: -w / 2, x1: w / 2, z0: -d / 2, z1: d / 2 }];
    runs.push(makeRun(0, 0, 0, w, d, -w / 2, w / 2, null));
  } else {
    const a = Math.max(30, Math.min(q.armDepthCm ?? 60, w - 20, d - 20));
    const right = corner === "right";
    // back run, full width; its doors stop where the return starts
    const back = makeRun(0, -d / 2 + a / 2, 0, w, a, right ? -w / 2 : -w / 2 + a, right ? w / 2 - a : w / 2, right ? "end" : "start");
    // the return, along the side wall, facing into the L
    const sideLen = d - a;
    const sideX = right ? w / 2 - a / 2 : -w / 2 + a / 2;
    const side = makeRun(sideX, a / 2, right ? -Math.PI / 2 : Math.PI / 2, sideLen, a, -sideLen / 2, sideLen / 2, right ? "start" : "end");
    runs.push(back, side);
    parts = [
      { x0: -w / 2, x1: w / 2, z0: -d / 2, z1: -d / 2 + a },
      right ? { x0: w / 2 - a, x1: w / 2, z0: -d / 2 + a, z1: d / 2 } : { x0: -w / 2, x1: -w / 2 + a, z0: -d / 2 + a, z1: d / 2 },
    ];
  }
  const doors = runs.flatMap((r) => r.doors);
  return {
    doors: doorsKind,
    corner,
    parts,
    runs,
    baseH,
    drawerCount,
    drawerH,
    doorY0,
    doorY1,
    corniceH,
    handle: q.handle ?? (doorsKind === "sliding" ? "cup" : "bar"),
    showInside: doors.some((dr) => dr.open || seesThrough(dr.style)),
  };
}

/** How many doors the wardrobe has, for the per-door mirror buttons. */
export function wardrobeDoorCount(p: Input) {
  return wardrobeLayout(p).runs.reduce((n, r) => n + r.doors.length, 0);
}

/** Thickness of a wardrobe's boards. */
export const WARDROBE_T = 1.8;

export interface BayInside {
  /** Shelf tops, lowest first, and the room over each. The first is the floor of the bay. */
  shelves: Array<{ y: number; clear: number; name: "floor" | "shelf" | "top" }>;
  /** Height of the clothes rail. */
  rail: number | null;
}

/** What is inside a bay between its floor (y0) and ceiling (y1): shelves, or a rail with a shelf over it. `bare`: neither, to make room for a TV. */
export function bayInside(y0: number, y1: number, fill: "hang" | "shelves", bare = false): BayInside {
  if (bare) return { rail: null, shelves: [{ y: y0, clear: y1 - y0 - WARDROBE_T / 2, name: "shelf" }] };
  if (fill === "shelves") {
    const n = Math.max(2, Math.min(6, Math.floor((y1 - y0) / 38)));
    const gap = (y1 - y0) / n;
    return { rail: null, shelves: Array.from({ length: n }, (_, i) => ({ y: y0 + (i ? i * gap + WARDROBE_T / 2 : 0), clear: gap - (i ? WARDROBE_T : WARDROBE_T / 2), name: "shelf" as const })) };
  }
  // a hat shelf with room for a box or two, where the wardrobe is tall enough to spare it
  const hat = y1 - y0 >= 150 ? 30 : 6;
  const rail = y1 - hat - 6;
  return {
    rail,
    shelves: [
      { y: y0, clear: UNDER_CLOTHES, name: "floor" as const },
      ...(hat > 6 ? [{ y: y1 - hat + WARDROBE_T, clear: hat - WARDROBE_T, name: "top" as const }] : []),
    ],
  };
}
/** Room on the floor of a wardrobe, under what hangs in it. */
const UNDER_CLOTHES = 34;

/** A wardrobe's drawers: how many across a run, and where. */
export function drawerColumns(run: Pick<WardrobeRun, "doorX0" | "doorX1">) {
  const span = run.doorX1 - run.doorX0;
  const n = Math.max(1, Math.round(span / 90));
  return Array.from({ length: n }, (_, c) => ({ x0: run.doorX0 + (c * span) / n, x1: run.doorX0 + ((c + 1) * span) / n }));
}

/** The clothes on an open rail, and the shelf under them, in the piece's frame. */
export const openRail = (p: Pick<FurniturePlacement, "widthCm" | "depthCm" | "heightCm">) => ({ x0: -p.widthCm / 2 + 3.8, x1: p.widthCm / 2 - 3.8, z0: -p.depthCm / 2, z1: p.depthCm / 2, y0: 16, rail: p.heightCm - 5.4 });

/** A point in a run's frame, in the piece's frame. */
export function runToPiece(run: Pick<WardrobeRun, "cx" | "cz" | "yaw">, x: number, z: number) {
  const c = Math.cos(run.yaw);
  const s = Math.sin(run.yaw);
  // three.js rotation.y: (x, z) -> (x cos + z sin, -x sin + z cos)
  return { x: run.cx + x * c + z * s, z: run.cz - x * s + z * c };
}

export interface WardrobeType {
  label: string;
  name: string;
  widthCm: number;
  depthCm: number;
  heightCm: number;
  params: ProceduralParams;
  note: string;
}

const WHITE = "#efece6";
const OAK = "#b58d62";
const WALNUT = "#6b4a33";
const GREY = "#8e938f";
const BLACK = "#2d2a27";
const BRASS = "#b8934f";

/** The kinds offered in the inspector's Type picker; picking one takes its usual size. */
export const WARDROBE_TYPES: Array<[string, WardrobeType]> = [
  ["hinged", { label: "Hinged", name: "Wardrobe", widthCm: 100, depthCm: 60, heightCm: 200, params: { wardrobeDoors: "hinged", corner: "none" }, note: "Doors swing open: leave about a door's width clear in front." }],
  ["sliding", { label: "Sliding", name: "Sliding door wardrobe", widthCm: 180, depthCm: 65, heightCm: 220, params: { wardrobeDoors: "sliding", corner: "none" }, note: "Doors slide past each other, so nothing swings into the room." }],
  ["corner", { label: "Corner", name: "Corner wardrobe", widthCm: 200, depthCm: 180, heightCm: 220, params: { wardrobeDoors: "hinged", corner: "right", armDepthCm: 60 }, note: "An L that fills a corner: width along the back wall, depth along the side wall." }],
  ["open", { label: "Open rail", name: "Clothes rail", widthCm: 120, depthCm: 50, heightCm: 180, params: { wardrobeDoors: "open", corner: "none" }, note: "A freestanding rail with a shelf underneath. Main colour is the clothes' shelf, accent the frame." }],
];

export function wardrobeTypeKey(p: Pick<FurniturePlacement, "params">): string {
  const k = wardrobeDoorsOf(p);
  if (k === "open") return "open";
  if (p.params.corner === "left" || p.params.corner === "right") return "corner";
  return k;
}

/** Ready-made wardrobes for the Add menu. */
export function wardrobePresets() {
  type P = { id: string; name: string; widthCm: number; depthCm: number; heightCm: number; color: string; accentColor: string; params: ProceduralParams };
  const list: P[] = [
    { id: "wardrobe-single", name: "Single wardrobe", widthCm: 50, depthCm: 58, heightCm: 190, color: WHITE, accentColor: BLACK, params: { wardrobeDoors: "hinged", sections: 1, legs: "plinth", handle: "bar" } },
    { id: "wardrobe", name: "Double wardrobe", widthCm: 100, depthCm: 60, heightCm: 200, color: WHITE, accentColor: BLACK, params: { wardrobeDoors: "hinged", sections: 2, legs: "plinth", handle: "bar" } },
    { id: "wardrobe-mirror", name: "Double wardrobe with mirror door", widthCm: 100, depthCm: 60, heightCm: 200, color: OAK, accentColor: BLACK, params: { wardrobeDoors: "hinged", sections: 2, legs: "plinth", handle: "long", mirrorDoors: [1] } },
    { id: "wardrobe-triple", name: "Triple wardrobe with drawers", widthCm: 150, depthCm: 60, heightCm: 200, color: WHITE, accentColor: BRASS, params: { wardrobeDoors: "hinged", sections: 3, drawers: 2, legs: "plinth", doorStyle: "shaker", handle: "knob", mirrorDoors: [1] } },
    { id: "wardrobe-fitted", name: "Fitted wardrobes, floor to ceiling", widthCm: 240, depthCm: 62, heightCm: 240, color: GREY, accentColor: BRASS, params: { wardrobeDoors: "hinged", sections: 4, legs: "plinth", doorStyle: "shaker", handle: "long" } },
    { id: "wardrobe-fluted", name: "Fluted wardrobe", widthCm: 120, depthCm: 60, heightCm: 210, color: "#d8c3a5", accentColor: BRASS, params: { wardrobeDoors: "hinged", sections: 2, legs: "block", doorStyle: "fluted", handle: "ring" } },
    { id: "wardrobe-armoire", name: "Armoire on legs", widthCm: 110, depthCm: 58, heightCm: 195, color: WALNUT, accentColor: BRASS, params: { wardrobeDoors: "hinged", sections: 2, drawers: 1, legs: "tapered", cornice: true, doorStyle: "shaker", handle: "knob" } },
    { id: "wardrobe-louvred", name: "Louvred wardrobe", widthCm: 100, depthCm: 55, heightCm: 190, color: "#f2efe8", accentColor: "#9a9a96", params: { wardrobeDoors: "hinged", sections: 2, legs: "plinth", doorStyle: "louvred", handle: "knob" } },
    { id: "wardrobe-glass", name: "Glass door wardrobe", widthCm: 100, depthCm: 58, heightCm: 200, color: "#3a3835", accentColor: "#3a3835", params: { wardrobeDoors: "hinged", sections: 2, legs: "metal", doorStyle: "glass", handle: "long" } },
    { id: "wardrobe-sliding", name: "Sliding wardrobe", widthCm: 180, depthCm: 65, heightCm: 220, color: WHITE, accentColor: "#a9adb0", params: { wardrobeDoors: "sliding", sections: 2, legs: "plinth", handle: "cup" } },
    { id: "wardrobe-sliding-mirror", name: "Sliding wardrobe, mirror doors", widthCm: 200, depthCm: 65, heightCm: 220, color: "#d9d6d0", accentColor: "#a9adb0", params: { wardrobeDoors: "sliding", sections: 2, legs: "plinth", doorStyle: "mirror", handle: "edge" } },
    { id: "wardrobe-sliding-3", name: "Three-door sliding wardrobe", widthCm: 270, depthCm: 65, heightCm: 230, color: OAK, accentColor: BLACK, params: { wardrobeDoors: "sliding", sections: 3, legs: "plinth", handle: "cup", mirrorDoors: [1] } },
    { id: "wardrobe-corner", name: "Corner wardrobe", widthCm: 200, depthCm: 180, heightCm: 220, color: WHITE, accentColor: BLACK, params: { wardrobeDoors: "hinged", corner: "right", armDepthCm: 60, legs: "plinth", handle: "bar" } },
    { id: "wardrobe-corner-mirror", name: "Corner wardrobe with mirror doors", widthCm: 240, depthCm: 200, heightCm: 230, color: "#e3ddd2", accentColor: BRASS, params: { wardrobeDoors: "hinged", corner: "left", armDepthCm: 60, legs: "plinth", doorStyle: "shaker", handle: "long", mirrorDoors: [1, 3] } },
    { id: "wardrobe-rail", name: "Clothes rail", widthCm: 120, depthCm: 50, heightCm: 180, color: OAK, accentColor: BLACK, params: { wardrobeDoors: "open" } },
  ];
  return list.map((p) => ({ ...p, category: "wardrobe" as const }));
}

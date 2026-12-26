import type { FurniturePlacement, MediaSide } from "@/lib/types";
import type { ShelfSpace, ShelvingLayout } from "./shelving";
import { tvSize } from "./tvSize";
import { pairHinges } from "./wardrobe";

/**
 * Media wall openings in the local frame (cm): X across the wall (centre 0),
 * Y up from the floor. `depth` is how far back from the wall's face the opening
 * goes, measured from the back (the room's wall), so a recess of depth 10 in a
 * 35 cm deep media wall leaves 25 cm of hollow.
 */
export interface Opening {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  depth: number;
}

/** A cupboard door or drawer in the face of the media wall. */
export interface MediaFront {
  key: string;
  kind: "door" | "drawer";
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  hinge: "left" | "right";
}

export interface MediaWallLayout {
  tv: Opening | null;
  fire: Opening | null;
  /** `rise` is the height of an arched top (0 when it is square). */
  shelves: (Opening & { boards: number[]; side: "left" | "right"; rise: number })[];
  /** Cupboards at the sides, and what is along the bottom of the middle. */
  fronts: MediaFront[];
  /** The stretch between the sides, where the TV and fire are. */
  middle: { x0: number; x1: number };
  /** The front of the middle around the openings and cupboards, for what it is faced with. */
  face: { x0: number; x1: number; y0: number; y1: number }[];
}

/** Centre of a TV in the recess, for placing a TV there: height of its bottom edge. */
export const TV_BOTTOM_CM = 105;
/** Bottom of the cupboards: a plinth's height off the floor. */
const FOOT_CM = 8;

/** What is at one side, chosen on its own or for both at once. */
export const mediaSide = (p: Pick<FurniturePlacement, "params">, side: "left" | "right"): MediaSide => (side === "left" ? p.params.mediaLeft : p.params.mediaRight) ?? (p.params.sideShelves ? "shelves" : "plain");

/** Rectangles left of `area` once `holes` are taken out of it. */
export function around(area: { x0: number; x1: number; y0: number; y1: number }, holes: Array<{ x0: number; x1: number; y0: number; y1: number }>) {
  const cuts = holes.filter((h) => h.x1 > area.x0 && h.x0 < area.x1 && h.y1 > area.y0 && h.y0 < area.y1);
  const clampX = (x: number) => Math.min(area.x1, Math.max(area.x0, x));
  const xs = [...new Set([area.x0, area.x1, ...cuts.flatMap((h) => [clampX(h.x0), clampX(h.x1)])])].sort((a, b) => a - b);
  const out: Array<typeof area> = [];
  for (let i = 0; i < xs.length - 1; i++) {
    const [x0, x1] = [xs[i], xs[i + 1]];
    const mid = (x0 + x1) / 2;
    let y = area.y0;
    for (const h of cuts.filter((c) => c.x0 <= mid && c.x1 >= mid).sort((a, b) => a.y0 - b.y0)) {
      if (h.y0 > y) out.push({ x0, x1, y0: y, y1: h.y0 });
      y = Math.max(y, h.y1);
    }
    if (y < area.y1) out.push({ x0, x1, y0: y, y1: area.y1 });
  }
  return out;
}

export function mediaWallLayout(p: Pick<FurniturePlacement, "widthCm" | "depthCm" | "heightCm" | "params">): MediaWallLayout {
  const w = p.widthCm;
  const d = p.depthCm;
  const h = p.heightCm;
  const q = p.params;
  const inches = q.recessInches ?? 65;
  const back = Math.max(4, Math.min(12, d * 0.3)); // plasterboard left behind each recess
  const sides = (["left", "right"] as const).map((side) => ({ side, sign: side === "left" ? -1 : 1, what: mediaSide(p, side) }));
  // side columns take up to a fifth of the width each unless they are given one
  const usual = q.mediaSideCm ? Math.max(25, Math.min((w - 80) / 2, q.mediaSideCm)) : Math.min(70, Math.max(30, w * 0.18));
  const [left, right] = sides.map((s) => (s.what === "plain" ? 0 : usual));
  const middle = { x0: -w / 2 + left, x1: w / 2 - right };
  const cx = (middle.x0 + middle.x1) / 2;
  const centreW = middle.x1 - middle.x0;

  let tv: Opening | null = null;
  if (inches > 0) {
    const s = tvSize(inches, "wall");
    const tw = Math.min(centreW - 20, s.widthCm + 16);
    const th = Math.min(h - 40, s.heightCm + 16);
    const y0 = Math.max(10, Math.min(q.recessBottomCm ?? TV_BOTTOM_CM - 8, h - th - 10));
    tv = { x0: cx - tw / 2, x1: cx + tw / 2, y0, y1: y0 + th, depth: back };
  }

  let fire: Opening | null = null;
  if (q.fire) {
    const fw = q.fireWide ? centreW - 30 : Math.min(centreW - 30, Math.max(60, tv ? tv.x1 - tv.x0 - 20 : 100));
    const top = tv ? tv.y0 - 20 : 70;
    const fh = Math.min(40, top - 20);
    if (fh > 15) fire = { x0: cx - fw / 2, x1: cx + fw / 2, y0: top - fh, y1: top, depth: back };
  }

  const fronts: MediaFront[] = [];
  const doors = (key: string, x0: number, x1: number, y0: number, y1: number, kind: MediaFront["kind"], each: number) => {
    const n = Math.max(1, Math.round((x1 - x0) / each));
    pairHinges(n).forEach((hinge, i) => fronts.push({ key: `${key}${i}`, kind, x0: x0 + (i * (x1 - x0)) / n, x1: x0 + ((i + 1) * (x1 - x0)) / n, y0, y1, hinge }));
  };

  const shelves: MediaWallLayout["shelves"] = [];
  const inset = 8;
  for (const { side, sign, what } of sides) {
    if (what === "plain") continue;
    const a = sign * (w / 2 - inset);
    const b = sign * (w / 2 - usual + inset);
    const [x0, x1] = [Math.min(a, b), Math.max(a, b)];
    const y1 = h - 25;
    if (what === "doors") {
      doors(`${side}Cupboard`, x0, x1, FOOT_CM, y1, "door", 45);
      continue;
    }
    let y0 = 45;
    if (what === "cupboard") {
      const top = Math.max(FOOT_CM + 20, Math.min(h - 90, q.cupboardCm ?? 80));
      doors(`${side}Cupboard`, x0, x1, FOOT_CM, top, "door", 45);
      y0 = top + 6;
    }
    const rise = q.sideArch ? Math.min((x1 - x0) / 2, 40, (y1 - y0) * 0.4) : 0;
    const boards: number[] = [];
    if (q.shelves !== undefined) {
      const n = Math.max(1, Math.min(7, Math.round(q.shelves)));
      // the space under an arch has its curve on top of its own height
      const step = (y1 - rise * 0.6 - y0) / n;
      for (let i = 1; i < n; i++) boards.push(y0 + i * step);
    } else for (let y = y0 + 40; y < y1 - Math.max(15, rise + 5); y += 40) boards.push(y);
    shelves.push({ x0, x1, y0, y1, depth: back, boards, side, rise });
  }

  if (q.lowUnit && q.lowUnit !== "none") {
    const top = Math.min(FOOT_CM + 45, (fire ? fire.y0 : tv ? tv.y0 : 70) - 8);
    if (top - FOOT_CM >= 14) doors("low", middle.x0 + 12, middle.x1 - 12, FOOT_CM, top, q.lowUnit === "drawers" ? "drawer" : "door", q.lowUnit === "drawers" ? 75 : 50);
  }

  const face = around({ ...middle, y0: 0, y1: h }, [...[tv, fire].filter((o) => o !== null), ...fronts]);
  return { tv, fire, shelves, fronts, middle, face };
}

type Input = Parameters<typeof mediaWallLayout>[0];

/** Thickness of a side shelf's board. */
export const SHELF_BOARD_CM = 2.5;

/** A hollow in the front of a media wall: the TV alcove, or the space above one of the side shelves. */
export interface Hollow extends Opening {
  key: string;
}

/** The alcove first, then each side's shelves from the bottom up. The fire's recess is taken by the fire. */
export function mediaWallHollows(p: Input): Hollow[] {
  const L = mediaWallLayout(p);
  const sides = L.shelves.flatMap((s) =>
    [s.y0, ...s.boards].map((y0, i, all): Hollow => ({ key: `${s.side}${i}`, x0: s.x0, x1: s.x1, y0, y1: i + 1 < all.length ? all[i + 1] - SHELF_BOARD_CM : s.y1 - s.rise * 0.6, depth: s.depth })),
  );
  return [...(L.tv ? [{ ...L.tv, key: "alcove" }] : []), ...sides];
}

/** Does it have an alcove or shelves that things can go in? */
export const hasHollows = (p: Pick<Input, "params">) => p.params.recessInches !== 0 || (["left", "right"] as const).some((s) => ["shelves", "cupboard"].includes(mediaSide(p, s)));

/** Where things stand in a media wall, for the same rules as shelves and bookcases (see shelving.ts), and what each level is called. */
export function mediaWallShelving(p: Input): ShelvingLayout & { names: string[]; keys: Map<ShelfSpace, string> } {
  const hollows = mediaWallHollows(p);
  const levels = [...new Set(hollows.map((h) => (h.key === "alcove" ? -1 : h.y0)))].sort((a, b) => (a < 0 ? hollows[0].y0 : a) - (b < 0 ? hollows[0].y0 : b));
  const shelves = levels.filter((l) => l >= 0);
  const keys = new Map<ShelfSpace, string>();
  const spaces = hollows.map((h) => {
    const space: ShelfSpace = { x0: h.x0, x1: h.x1, z0: -p.depthCm / 2 + h.depth, z1: p.depthCm / 2, row: levels.indexOf(h.key === "alcove" ? -1 : h.y0), y: h.y0, clear: h.y1 - h.y0 };
    keys.set(space, h.key);
    return space;
  });
  const names = levels.map((l) => {
    const i = shelves.indexOf(l);
    return l < 0 ? "Alcove" : i === 0 ? "Bottom shelf" : i === shelves.length - 1 ? "Top shelf" : `Shelf ${i + 1}`;
  });
  return { boards: [], panels: [], spaces, rows: levels.length, cupboardH: 0, names, keys };
}

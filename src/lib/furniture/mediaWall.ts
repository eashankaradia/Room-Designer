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

type Side = "left" | "right";

/** A stretch of the build-out: `back` is the plaster left behind its recesses and `front` its face, both measured from the room's wall. */
export interface MediaBody {
  x0: number;
  x1: number;
  back: number;
  front: number;
}

type Flat = { x0: number; x1: number; y0: number; y1: number };

export interface MediaWallLayout {
  tv: Opening | null;
  fire: Opening | null;
  /** `rise` is the height of an arched top (0 when it is square). A side can have more than one column. */
  shelves: (Opening & { boards: number[]; side: Side; col: number; rise: number })[];
  /** Tall hollows stacked with logs. */
  logs: Opening[];
  /** Cupboards at the sides, and what is along the bottom of the middle. */
  fronts: MediaFront[];
  /** The stretch between the sides, where the TV and fire are. */
  middle: { x0: number; x1: number };
  /** Off the floor by this much. */
  base: number;
  bodies: MediaBody[];
  /** How far the ends are rounded (0 when square). */
  round: Record<Side, number>;
  /** Lines of light up the front. */
  lines: Flat[];
  /** The front of the middle around the openings and cupboards, for what it is faced with. */
  face: Flat[];
}

/** Centre of a TV in the recess, for placing a TV there: height of its bottom edge. */
export const TV_BOTTOM_CM = 105;
/** Bottom of the cupboards: a plinth's height off the floor. */
const FOOT_CM = 8;
/** How far a floating one is off the floor. */
const FLOAT_CM = 18;
/** How far the sides are set back from a chimney breast, and the plaster left behind their shelves. */
const SET_BACK_CM = 14;
const ALCOVE_BACK_CM = 4;
/** A column of shelves is no narrower than this; between two there is a post. */
const COLUMN_CM = 22;
const POST_CM = 3;
const LINE_CM = 1.6;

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
  const columns = Math.max(1, Math.min(3, Math.round(q.mediaColumns ?? 1)));
  const usual = q.mediaSideCm ? Math.max(25, Math.min((w - 80) / 2, q.mediaSideCm)) : Math.min(70 * columns, Math.max(30, w * (columns > 1 ? 0.26 : 0.18)));
  const [left, right] = sides.map((s) => (s.what === "plain" ? 0 : usual));
  const middle = { x0: -w / 2 + left, x1: w / 2 - right };
  const cx = (middle.x0 + middle.x1) / 2;
  const centreW = middle.x1 - middle.x0;
  const base = q.mediaFloat ? FLOAT_CM : 0;
  const foot = base + (base ? 5 : FOOT_CM);
  const curved = q.mediaShape === "curved";
  const chimney = q.mediaShape === "chimney" && left + right > 0;
  const sideFront = chimney ? d - Math.min(SET_BACK_CM, d * 0.3) : d;
  const sideBack = chimney ? Math.min(ALCOVE_BACK_CM, back) : back;
  // rounded ends need clear plaster beside the openings
  const clear = curved && left * right === 0 ? 32 : 0;

  let tv: Opening | null = null;
  if (inches > 0) {
    const s = tvSize(inches, "wall");
    const tw = Math.min(centreW - 20, s.widthCm + 16);
    const th = Math.min(h - 40, s.heightCm + 16);
    const y0 = Math.max(base + 10, Math.min(q.recessBottomCm ?? TV_BOTTOM_CM - 8, h - th - (q.topStyle === "cornice" ? 18 : 10)));
    tv = { x0: cx - tw / 2, x1: cx + tw / 2, y0, y1: y0 + th, depth: back };
  }

  let fire: Opening | null = null;
  if (q.fire) {
    const most = centreW - Math.max(30, clear * 2);
    const fw = q.fireWide ? most : Math.min(most, Math.max(60, tv ? tv.x1 - tv.x0 - 20 : 100));
    const top = tv ? tv.y0 - 20 : 70;
    const fh = Math.min(40, top - Math.max(20, base + 10));
    // open round an end only where there is no side in the way
    const wrap = q.fireWrap && !curved;
    if (fh > 15) fire = { x0: wrap && !left ? -w / 2 : cx - fw / 2, x1: wrap && !right ? w / 2 : cx + fw / 2, y0: top - fh, y1: top, depth: back };
  }

  const fronts: MediaFront[] = [];
  const doors = (key: string, x0: number, x1: number, y0: number, y1: number, kind: MediaFront["kind"], each: number) => {
    const n = Math.max(1, Math.round((x1 - x0) / each));
    pairHinges(n).forEach((hinge, i) => fronts.push({ key: `${key}${i}`, kind, x0: x0 + (i * (x1 - x0)) / n, x1: x0 + ((i + 1) * (x1 - x0)) / n, y0, y1, hinge }));
  };

  const shelves: MediaWallLayout["shelves"] = [];
  const logs: Opening[] = [];
  const inset = 8;
  for (const { side, sign, what } of sides) {
    if (what === "plain") continue;
    const a = sign * (w / 2 - inset);
    const b = sign * (w / 2 - usual + inset);
    const [x0, x1] = [Math.min(a, b), Math.max(a, b)];
    const y1 = h - 25;
    if (what === "doors") {
      doors(`${side}Cupboard`, x0, x1, foot, y1, "door", 45);
      continue;
    }
    if (what === "logs") {
      logs.push({ x0, x1, y0: foot + 4, y1, depth: sideBack });
      continue;
    }
    let y0 = 45;
    if (what === "cupboard") {
      const top = Math.max(foot + 20, Math.min(h - 90, q.cupboardCm ?? 80));
      doors(`${side}Cupboard`, x0, x1, foot, top, "door", 45);
      y0 = top + 6;
    }
    const cols = Math.max(1, Math.min(columns, Math.floor((x1 - x0 + POST_CM) / (COLUMN_CM + POST_CM))));
    const each = (x1 - x0 + POST_CM) / cols;
    const rise = q.sideArch ? Math.min((each - POST_CM) / 2, 40, (y1 - y0) * 0.4) : 0;
    const boards: number[] = [];
    if (q.shelves !== undefined) {
      const n = Math.max(1, Math.min(7, Math.round(q.shelves)));
      // the space under an arch has its curve on top of its own height
      const step = (y1 - rise * 0.6 - y0) / n;
      for (let i = 1; i < n; i++) boards.push(y0 + i * step);
    } else for (let y = y0 + 40; y < y1 - Math.max(15, rise + 5); y += 40) boards.push(y);
    for (let col = 0; col < cols; col++) shelves.push({ x0: x0 + col * each, x1: x0 + (col + 1) * each - POST_CM, y0, y1, depth: sideBack, boards, side, col, rise });
  }

  if (q.lowUnit && q.lowUnit !== "none") {
    const top = Math.min(foot + 45, (fire ? fire.y0 : tv ? tv.y0 : 70) - 8);
    const gap = Math.max(12, clear);
    if (top - foot >= 14) doors("low", middle.x0 + gap, middle.x1 - gap, foot, top, q.lowUnit === "drawers" ? "drawer" : "door", q.lowUnit === "drawers" ? 75 : 50);
  }

  const holes = [...[tv, fire].filter((o) => o !== null), ...shelves, ...logs, ...fronts];
  const upTo = (room: number) => (curved ? Math.max(0, Math.min(28, d - back - 1, room - 2)) : 0);
  const round = { left: upTo(Math.min(...holes.map((o) => o.x0), 0) + w / 2), right: upTo(w / 2 - Math.max(...holes.map((o) => o.x1), 0)) };
  const flat = { x0: middle.x0 + (left ? 0 : round.left), x1: middle.x1 - (right ? 0 : round.right) };

  // midway between the openings and the end of the middle, and never over an opening
  const inMiddle = [tv, fire && (fire.x1 - fire.x0 < centreW - 60 ? fire : null)].filter((o) => o !== null);
  const [a, b] = [Math.min(...inMiddle.map((o) => o.x0), cx - 60), Math.max(...inMiddle.map((o) => o.x1), cx + 60)];
  const lines = !q.mediaLines ? [] : [(flat.x0 + a) / 2, (flat.x1 + b) / 2].flatMap((x) => around({ x0: x - LINE_CM / 2, x1: x + LINE_CM / 2, y0: base, y1: h }, holes));

  // brick or stone carries on round a log store, as it does round a real one
  const rough = q.mediaFace === "brick" || q.mediaFace === "stone";
  const dressed = { x0: rough && logs.some((o) => o.x1 < 0) ? -w / 2 + round.left : flat.x0, x1: rough && logs.some((o) => o.x0 > 0) ? w / 2 - round.right : flat.x1 };
  const face = around({ ...(chimney ? flat : dressed), y0: base, y1: h }, [...holes, ...lines]);
  const bodies: MediaBody[] = chimney
    ? [
        ...(left ? [{ x0: -w / 2, x1: middle.x0, back: sideBack, front: sideFront }] : []),
        { ...middle, back, front: d },
        ...(right ? [{ x0: middle.x1, x1: w / 2, back: sideBack, front: sideFront }] : []),
      ]
    : [{ x0: -w / 2, x1: w / 2, back, front: d }];
  return { tv, fire, shelves, logs, fronts, middle, base, bodies, round, lines, face };
}

/** How far the face stands off the room's wall behind something from x0 to x1: the furthest forward of what it is over. */
export function mediaFrontAt(p: Input, x0: number, x1: number = x0): number {
  const over = mediaWallLayout(p).bodies.filter((b) => b.x0 < x1 - 0.5 && b.x1 > x0 + 0.5);
  return over.length ? Math.max(...over.map((b) => b.front)) : p.depthCm;
}

type Input = Parameters<typeof mediaWallLayout>[0];

/** Thickness of a side shelf's board. */
export const SHELF_BOARD_CM = 2.5;

/** A hollow in the front of a media wall: the TV alcove, or the space above one of the side shelves. */
export interface Hollow extends Opening {
  key: string;
  /** How far its front is from the room's wall. */
  front: number;
  /** Which column of its side's shelves, and how many there are. */
  col: number;
  cols: number;
}

/** The alcove first, then each side's shelves from the bottom up. The fire's recess is taken by the fire. */
export function mediaWallHollows(p: Input): Hollow[] {
  const L = mediaWallLayout(p);
  const sides = L.shelves.flatMap((s) =>
    [s.y0, ...s.boards].map((y0, i, all): Hollow => ({ key: s.col ? `${s.side}${i}c${s.col}` : `${s.side}${i}`, front: mediaFrontAt(p, s.x0, s.x1), col: s.col, cols: L.shelves.filter((o) => o.side === s.side).length, x0: s.x0, x1: s.x1, y0, y1: i + 1 < all.length ? all[i + 1] - SHELF_BOARD_CM : s.y1 - s.rise * 0.6, depth: s.depth })),
  );
  return [...(L.tv ? [{ ...L.tv, key: "alcove", front: p.depthCm, col: 0, cols: 1 }] : []), ...sides];
}

/** Does it have an alcove or shelves that things can go in? */
export const hasHollows = (p: Pick<Input, "params">) => p.params.recessInches !== 0 || (["left", "right"] as const).some((s) => ["shelves", "cupboard"].includes(mediaSide(p, s)));

/** Where things stand in a media wall, for the same rules as shelves and bookcases (see shelving.ts), and what each level is called. */
export function mediaWallShelving(p: Input): ShelvingLayout & { names: string[]; keys: Map<ShelfSpace, string>; columns: Map<ShelfSpace, Pick<Hollow, "col" | "cols">> } {
  const hollows = mediaWallHollows(p);
  const levels = [...new Set(hollows.map((h) => (h.key === "alcove" ? -1 : h.y0)))].sort((a, b) => (a < 0 ? hollows[0].y0 : a) - (b < 0 ? hollows[0].y0 : b));
  const shelves = levels.filter((l) => l >= 0);
  const keys = new Map<ShelfSpace, string>();
  const columns = new Map<ShelfSpace, Pick<Hollow, "col" | "cols">>();
  const spaces = hollows.map((h) => {
    const space: ShelfSpace = { x0: h.x0, x1: h.x1, z0: -p.depthCm / 2 + h.depth, z1: -p.depthCm / 2 + h.front, row: levels.indexOf(h.key === "alcove" ? -1 : h.y0), y: h.y0, clear: h.y1 - h.y0 };
    keys.set(space, h.key);
    columns.set(space, h);
    return space;
  });
  const names = levels.map((l) => {
    const i = shelves.indexOf(l);
    return l < 0 ? "Alcove" : i === 0 ? "Bottom shelf" : i === shelves.length - 1 ? "Top shelf" : `Shelf ${i + 1}`;
  });
  return { boards: [], panels: [], spaces, rows: levels.length, cupboardH: 0, names, keys, columns };
}

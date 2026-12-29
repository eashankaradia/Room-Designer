import type { FurniturePlacement, ProceduralParams, ShelfGlow } from "../types";
import { backOf, bookcaseKind, shelfKind, shelvingLayout } from "./shelving";

/** An area lit by a strip of light along one edge of it: where the strip is, and the back it washes over. */
export interface Lit {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  /** The back, and how far in front of it the area reaches. */
  z0: number;
  z1: number;
  /** The strip lies on the shelf below and glows up; left out, it is under the shelf above and glows down. */
  up?: boolean;
  /** Glow only, with no strip: under an arch there is nowhere to fix one. */
  noStrip?: boolean;
}

/** Which way a piece's shelf lights glow: below each shelf unless chosen. */
export const glowWay = (q: Pick<ProceduralParams, "ledGlow">): ShelfGlow => q.ledGlow ?? "below";

/** The same areas lit from above, from below, or both. */
export const litFrom = (areas: Lit[], way: ShelfGlow): Lit[] => [
  ...(way === "above" ? [] : areas),
  ...(way === "below" ? [] : areas.map((a) => ({ ...a, up: true, noStrip: undefined }))),
];

/** How far the glow reaches over a wall with no other shelf in the way. */
const REACH = 45;

/** What the lights of a wall shelf or bookcase light up. `ceilingCm` is the room's, so that no glow goes through it. */
export function shelfGlow(p: FurniturePlacement, ceilingCm = Infinity): Lit[] {
  const lay = shelvingLayout(p);
  const kind = p.category === "shelf" ? shelfKind(p) : bookcaseKind(p);
  const way = glowWay(p.params);
  const back = -p.depthCm / 2;
  if (lay.panels.some((b) => b.y1 > p.heightCm * 0.5) && kind !== "ledge")
    return litFrom(
      lay.spaces
        .filter((s) => s.clear !== Infinity && (!s.front || s.front === "glass"))
        .map((s) => ({ x0: s.x0, x1: s.x1, y0: s.y, y1: s.y + s.clear, z0: s.z0 + (backOf(p) === "boarded" ? 0.9 : 0), z1: s.z1 - (s.front ? 3 : 0) })),
      way,
    );
  // boards on their own: the light falls on the wall behind them
  const narrow = kind === "corner" ? 0.7 : 1;
  // corner shelves have a board up the wall behind them
  const wall = back + (kind === "corner" ? 1.2 : 0);
  const out: Lit[] = [];
  lay.boards.forEach((b, i) => {
    const across = { x0: b.x0 * narrow, x1: b.x1 * narrow, z0: wall, z1: b.z1 };
    const under = i ? lay.boards[i - 1].y1 : b.y0 - REACH;
    if (way !== "above" && under + p.elevationCm > 0) out.push({ ...across, y0: under, y1: b.y0 });
    // a picture ledge has a lip up its back, and the light sits on top of it
    const from = kind === "ledge" ? p.heightCm : b.y1;
    const over = lay.boards[i + 1]?.y0 ?? Math.min(from + REACH, ceilingCm - p.elevationCm);
    if (way !== "below") out.push({ ...across, y0: from, y1: over, up: true });
  });
  return out;
}

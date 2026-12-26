import type { FurniturePlacement } from "@/lib/types";
import type { ShelfSpace, ShelvingLayout } from "./shelving";
import { tvSize } from "./tvSize";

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

export interface MediaWallLayout {
  tv: Opening | null;
  fire: Opening | null;
  shelves: (Opening & { boards: number[] })[];
}

/** Centre of a TV in the recess, for placing a TV there: height of its bottom edge. */
export const TV_BOTTOM_CM = 105;

export function mediaWallLayout(p: Pick<FurniturePlacement, "widthCm" | "depthCm" | "heightCm" | "params">): MediaWallLayout {
  const w = p.widthCm;
  const d = p.depthCm;
  const h = p.heightCm;
  const inches = p.params.recessInches ?? 65;
  const back = Math.max(4, Math.min(12, d * 0.3)); // plasterboard left behind each recess
  const shelves = p.params.sideShelves ? 1 : 0;
  // side columns take up to a fifth of the width each when there are shelves
  const sideW = shelves ? Math.min(70, Math.max(30, w * 0.18)) : 0;
  const centreW = w - 2 * sideW;

  let tv: Opening | null = null;
  if (inches > 0) {
    const s = tvSize(inches, "wall");
    const tw = Math.min(centreW - 20, s.widthCm + 16);
    const th = Math.min(h - 40, s.heightCm + 16);
    const y0 = Math.min(TV_BOTTOM_CM - 8, h - th - 10);
    tv = { x0: -tw / 2, x1: tw / 2, y0, y1: y0 + th, depth: back };
  }

  let fire: Opening | null = null;
  if (p.params.fire) {
    const fw = Math.min(centreW - 30, Math.max(60, tv ? tv.x1 - tv.x0 - 20 : 100));
    const top = tv ? tv.y0 - 20 : 70;
    const fh = Math.min(40, top - 20);
    if (fh > 15) fire = { x0: -fw / 2, x1: fw / 2, y0: top - fh, y1: top, depth: back };
  }

  const out: MediaWallLayout["shelves"] = [];
  if (shelves) {
    const inset = 8;
    const y0 = 45;
    const y1 = h - 25;
    const boards: number[] = [];
    for (let y = y0 + 40; y < y1 - 15; y += 40) boards.push(y);
    for (const sign of [-1, 1]) {
      const a = sign * (w / 2 - inset);
      const b = sign * (w / 2 - sideW + inset);
      out.push({ x0: Math.min(a, b), x1: Math.max(a, b), y0, y1, depth: back, boards });
    }
  }
  return { tv, fire, shelves: out };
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
  const sides = L.shelves.flatMap((s, side) =>
    [s.y0, ...s.boards].map((y0, i, all): Hollow => ({ key: `${side ? "right" : "left"}${i}`, x0: s.x0, x1: s.x1, y0, y1: i + 1 < all.length ? all[i + 1] - SHELF_BOARD_CM : s.y1, depth: s.depth })),
  );
  return [...(L.tv ? [{ ...L.tv, key: "alcove" }] : []), ...sides];
}

/** Does it have an alcove or shelves that things can go in? */
export const hasHollows = (p: Pick<Input, "params">) => !!p.params.sideShelves || p.params.recessInches !== 0;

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

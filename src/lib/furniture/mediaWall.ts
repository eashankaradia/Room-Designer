import type { FurniturePlacement } from "@/lib/types";
import { tvSize } from "./catalog";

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

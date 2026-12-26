import type { FurniturePlacement } from "../types";

/**
 * Where the screen of a computer monitor or a laptop is, shared by the models
 * and by the light it gives out. Local cm: y up from the piece's bottom, front towards +z.
 */
type Sized = Pick<FurniturePlacement, "params" | "widthCm" | "depthCm" | "heightCm">;

/** Black round a monitor's picture, and the slightly deeper strip along its bottom edge. */
export const BEZEL_CM = 0.7;
const CHIN_CM = 1.8;
/** Desk to the bottom of the screen, as a monitor is usually set. */
const STAND_CM = 10;

const shapeOf = (wide: boolean | undefined) => (wide ? 9 / 21 : 9 / 16);

/** Monitors as they are sold: the diagonal, and whether it is an ultrawide. */
export const MONITOR_SIZES: Array<{ inches: number; wide?: boolean }> = [{ inches: 24 }, { inches: 27 }, { inches: 32 }, { inches: 34, wide: true }, { inches: 49, wide: true }];

/** Real size of a monitor on its stand, from its diagonal. */
export function monitorSize(inches: number, wide = false) {
  const ratio = shapeOf(wide);
  const w = (inches * 2.54) / Math.hypot(1, ratio);
  const r = (v: number) => Math.round(v * 10) / 10;
  return { widthCm: r(w + 2 * BEZEL_CM), heightCm: r(w * ratio + BEZEL_CM + CHIN_CM + STAND_CM), depthCm: inches >= 32 ? 24 : 20 };
}

export function monitorLayout(p: Sized) {
  const glassW = p.widthCm - 2 * BEZEL_CM;
  const glassH = Math.max(4, Math.min(glassW * shapeOf(p.params.screenWide), p.heightCm - BEZEL_CM - CHIN_CM - 4));
  const y1 = p.heightCm - BEZEL_CM;
  return {
    glass: { w: glassW, h: glassH, y: y1 - glassH / 2 },
    /** Bottom of the case. */
    y0: y1 - glassH - CHIN_CM,
    /** The front of the case, a little ahead of the stand's neck. */
    z: Math.min(3, p.depthCm * 0.15),
  };
}

/** A light bar along the top of a monitor: held out in front of the screen, so it lights the desk and not the picture. */
export function lightBarLayout(p: Sized) {
  const m = monitorLayout(p);
  return { w: Math.round(Math.min(46, p.widthCm * 0.76)), y: p.heightCm + 1.3, z: m.z + 4.2, r: 1.15 };
}

/** How far a laptop's lid leans back past upright. */
const LEAN = 0.24;
export function laptopLayout(p: Sized) {
  const lid = Math.min(p.depthCm, p.widthCm * 0.66);
  const base = 1.5;
  // the lid leans back over the last of the footprint
  const hinge = -p.depthCm / 2 + Math.sin(LEAN) * lid;
  const mid = lid / 2 + 0.3;
  return {
    lid,
    base,
    hinge,
    lean: LEAN,
    glass: { w: p.widthCm - 1.4, h: lid - 1.9 },
    /** Middle of the screen, and the way it faces. */
    at: [0, base + mid * Math.cos(LEAN), hinge - mid * Math.sin(LEAN) + 0.2] as [number, number, number],
    dir: [0, Math.sin(LEAN), Math.cos(LEAN)] as [number, number, number],
  };
}

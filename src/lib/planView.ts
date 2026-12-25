/**
 * Looking around a plan: which part of it is on screen and how big.
 * Plan lengths are centimetres; the screen is in CSS pixels.
 */

/** The plan point in the middle of the screen, and how many pixels a centimetre takes up. */
export interface PlanCamera {
  x: number;
  z: number;
  /** Pixels per centimetre. */
  scale: number;
}

export interface PlanFrame {
  x: number;
  z: number;
  w: number;
  h: number;
}

export interface ScreenSize {
  w: number;
  h: number;
}

/** Closest zoom: a centimetre is this many pixels. */
const CLOSEST = 5;

/** The whole frame, centred, as large as fits the screen. */
export function fitCamera(frame: PlanFrame, size: ScreenSize): PlanCamera {
  return { x: frame.x + frame.w / 2, z: frame.z + frame.h / 2, scale: Math.min(size.w / frame.w, size.h / frame.h) };
}

/** The part of the plan on screen. */
export function cameraFrame(c: PlanCamera, size: ScreenSize): PlanFrame {
  const w = size.w / c.scale;
  const h = size.h / c.scale;
  return { x: c.x - w / 2, z: c.z - h / 2, w, h };
}

/** The plan point under a point on screen (px from the plan's top left). */
export function planPoint(c: PlanCamera, size: ScreenSize, at: { x: number; y: number }) {
  return { x: c.x + (at.x - size.w / 2) / c.scale, z: c.z + (at.y - size.h / 2) / c.scale };
}

/** Is this closer than the whole plan? */
export const isZoomedIn = (c: PlanCamera, frame: PlanFrame, size: ScreenSize) => c.scale > fitCamera(frame, size).scale * 1.02;

/**
 * The camera at a new scale that keeps a plan point under a point on screen,
 * so the plan stays under the fingers. Never smaller than the whole plan, and
 * never dragged off the screen.
 */
export function cameraHolding(point: { x: number; z: number }, at: { x: number; y: number }, scale: number, frame: PlanFrame, size: ScreenSize): PlanCamera {
  const fit = fitCamera(frame, size).scale;
  const s = Math.min(Math.max(scale, fit), Math.max(CLOSEST, fit * 2));
  const within = (n: number, from: number, length: number) => Math.min(Math.max(n, from), from + length);
  return {
    x: within(point.x - (at.x - size.w / 2) / s, frame.x, frame.w),
    z: within(point.z - (at.y - size.h / 2) / s, frame.z, frame.h),
    scale: s,
  };
}

import type { FurniturePlacement } from "../types";

/**
 * Pull-out TV brackets: the TV hangs on folding arms, so it can be pulled away
 * from the wall and turned.
 *
 * The placement itself never moves: it stays where the TV is when pushed back,
 * so everything that works along the wall (dragging, TV panels, centring over a
 * unit) is the same as for a flat bracket. `tvPose` says where the screen is now,
 * and is the single source for the 3D model, the plan, the light it gives out
 * and the layout checks.
 */

type Tv = Pick<FurniturePlacement, "category" | "params" | "widthCm" | "depthCm">;

/** Thickness of the screen itself. */
export const TV_PANEL_CM = 4;
/** How far out a TV is pulled when nobody has said. */
export const DEFAULT_OUT_CM = 45;
export const MIN_OUT_CM = 15;
/** Most large brackets stop between 50 and 70 cm. */
const LONGEST_REACH_CM = 70;
const MOST_TURN_DEG = 60;
/** Space kept between the wall and the corner that swings back towards it. */
const CORNER_GAP_CM = 1;
/** Where each arm is fixed, either side of the middle. */
export const ARM_PIVOT_CM = 5;

export const tvOnArm = (p: Pick<FurniturePlacement, "category" | "params">) => p.category === "tv" && p.params.tvMount === "wall" && !!p.params.tvArm;

/** Length of each half of an arm: folded, it has to hide behind the screen. */
export const armLength = (widthCm: number) => Math.max(10, Math.min(36, widthCm / 2 - ARM_PIVOT_CM - 3));

/** The furthest the back of the screen comes from the wall. */
export const maxOut = (widthCm: number) => Math.max(MIN_OUT_CM, Math.min(LONGEST_REACH_CM, Math.floor(2 * armLength(widthCm))));

/** The furthest it turns at a distance: a wide screen's corner meets the wall first. */
export function maxTurn(widthCm: number, outCm: number): number {
  const s = Math.max(0, outCm - CORNER_GAP_CM) / (widthCm / 2);
  return Math.floor(Math.min(MOST_TURN_DEG, s >= 1 ? 90 : (Math.asin(s) * 180) / Math.PI));
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** How far out and how far round a TV on an arm goes when pulled out. Turn is clockwise from above, like rotationDeg. */
export function pulledSetting(p: Tv): { outCm: number; turnDeg: number } {
  const outCm = clamp(p.params.tvOutCm ?? DEFAULT_OUT_CM, MIN_OUT_CM, maxOut(p.widthCm));
  const most = maxTurn(p.widthCm, outCm);
  return { outCm, turnDeg: clamp(p.params.tvTurnDeg ?? 0, -most, most) };
}

export interface TvPose {
  /** Middle of the back of the screen, forward of the middle of the footprint (local Z). */
  backZ: number;
  /** Clockwise from above, on top of the piece's own rotation. */
  turnDeg: number;
  /** From the wall to the back of the screen. */
  gapCm: number;
}

/** Where the screen of a TV pulled out on its bracket is; null for every other TV and one pushed back. */
export function tvPose(p: Tv): TvPose | null {
  if (!tvOnArm(p) || !p.params.tvPulled) return null;
  const { outCm, turnDeg } = pulledSetting(p);
  return { backZ: outCm - p.depthCm / 2, turnDeg, gapCm: outCm };
}

/** A point of the pulled-out screen (`x` across it, `z` forward of its back) in the piece's own frame. */
export function onScreen(pose: TvPose, x: number, z: number): { x: number; z: number } {
  const a = (pose.turnDeg * Math.PI) / 180;
  return { x: x * Math.cos(a) - z * Math.sin(a), z: pose.backZ + x * Math.sin(a) + z * Math.cos(a) };
}

/** The two arms seen from above, each from the wall to its elbow to the screen (piece's own frame). */
export function armLines(p: Tv, pose: TvPose | null): Array<[number, number][]> {
  const gap = pose?.gapCm ?? Math.max(4, p.depthCm - TV_PANEL_CM);
  const z0 = -p.depthCm / 2 + 1.5;
  const z1 = -p.depthCm / 2 + gap - 1.5;
  const half = (z1 - z0) / 2;
  const elbow = Math.sqrt(Math.max(0, armLength(p.widthCm) ** 2 - half ** 2));
  const turn = pose?.turnDeg ?? 0;
  // turned, both elbows go to the side that swings forward, clear of the corner that swings back
  return [-1, 1].map((side) => {
    const out = Math.abs(turn) < 5 ? side : Math.sign(turn);
    const x = side * ARM_PIVOT_CM;
    return [[x, z0], [x + out * elbow, (z0 + z1) / 2], [x, z1]];
  });
}

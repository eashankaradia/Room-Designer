import type { FurniturePlacement } from "../types";

/**
 * Layout of a sofa in its local frame (cm): X = width, Z = depth with the front
 * facing +Z, origin at the centre of the bounding footprint. "Left" and "right"
 * are as you stand facing the sofa, so left is the -X end. The 3D model, the
 * floor plan and the collision footprint all come from this one layout, so they
 * can't disagree.
 */
export interface LRect {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

export interface SofaSeat {
  /** Cushion area. */
  rect: LRect;
  /** Direction the seat faces: +Z ("front"), or -X / +X for a corner return. */
  facing: "front" | "towardLeft" | "towardRight";
  kind: "seat" | "corner" | "chaise";
  recliner: boolean;
}

export interface SofaLayout {
  /** Closed footprint, as rectangles (an L-shape is two). */
  parts: LRect[];
  /** Extra floor the open recliners' footrests take. */
  openParts: LRect[];
  arms: LRect[];
  backs: LRect[];
  seats: SofaSeat[];
  /** Seat platform areas under the cushions. */
  bases: LRect[];
  sectionDepth: number;
  seatHeight: number;
  armHeight: number;
  legHeight: number;
  backThickness: number;
}

type SofaInput = Pick<FurniturePlacement, "widthCm" | "depthCm" | "heightCm" | "params" | "category">;

const SEAT_W = 72;

function splitRun(a: number, b: number, target = SEAT_W) {
  const len = Math.max(0, b - a);
  const n = Math.max(1, Math.min(6, Math.round(len / target)));
  return Array.from({ length: n }, (_, i) => [a + (i * len) / n, a + ((i + 1) * len) / n] as const);
}

export function sofaLayout(p: SofaInput): SofaLayout {
  const w = p.widthCm;
  const d = p.depthCm;
  const h = p.heightCm;
  const q = p.params;
  const single = p.category === "armchair";
  const corner = single ? "none" : q.corner ?? "none";
  const chaise = single || corner !== "none" ? "none" : q.chaise ?? "none";
  const legHeight = q.legs === "none" || q.legs === "plinth" ? 0 : Math.min(q.legHeightCm ?? Math.min(14, h * 0.15), h * 0.5);
  const seatHeight = Math.min(q.seatHeightCm ?? 45, h - 5);
  const armW = Math.min(q.armWidthCm ?? Math.min(20, w * 0.12), w / 3);
  const armHeight = Math.min(h, q.armHeightCm ?? seatHeight + 20);
  const sd = chaise !== "none" || corner !== "none" ? Math.min(d, w, q.seatDepthCm ?? 95) : d;
  const backThickness = Math.max(8, Math.min(sd * 0.6, q.cushionDepthCm ? sd - q.cushionDepthCm : Math.min(22, sd * 0.25)));
  const arms = q.arms ?? "both";
  const back = -d / 2;
  const front = back + sd;
  const L = -w / 2;
  const R = w / 2;
  const recl = new Set(q.recliners ?? []);
  const openExtra = Math.max(0, (q.openDepthCm ?? sd + 60) - sd);

  const parts: LRect[] = [];
  const openParts: LRect[] = [];
  const armsR: LRect[] = [];
  const backs: LRect[] = [];
  const seats: SofaSeat[] = [];
  const bases: LRect[] = [];
  const push = (rect: LRect, facing: SofaSeat["facing"], kind: SofaSeat["kind"]) => {
    const recliner = kind !== "chaise" && recl.has(seats.length);
    seats.push({ rect, facing, kind, recliner });
    if (recliner && openExtra > 0) {
      if (facing === "front") openParts.push({ x0: rect.x0, x1: rect.x1, z0: rect.z1, z1: rect.z1 + openExtra });
      else if (facing === "towardLeft") openParts.push({ x0: rect.x0 - openExtra, x1: rect.x0, z0: rect.z0, z1: rect.z1 });
      else openParts.push({ x0: rect.x1, x1: rect.x1 + openExtra, z0: rect.z0, z1: rect.z1 });
    }
  };

  if (corner === "none") {
    const leftArm = arms === "both" || arms === "left";
    const rightArm = arms === "both" || arms === "right";
    const ix0 = L + (leftArm ? armW : 0);
    const ix1 = R - (rightArm ? armW : 0);
    parts.push({ x0: L, x1: R, z0: back, z1: front });
    backs.push({ x0: ix0, x1: ix1, z0: back, z1: back + backThickness });
    bases.push({ x0: L, x1: R, z0: back, z1: front });
    const cw = Math.min(q.chaiseWidthCm ?? Math.min(w * 0.4, 95), ix1 - ix0);
    const cx0 = chaise === "right" ? ix1 - cw : ix0;
    const cx1 = chaise === "right" ? ix1 : ix0 + cw;
    if (leftArm) armsR.push({ x0: L, x1: L + armW, z0: back, z1: chaise === "left" ? d / 2 : front });
    if (rightArm) armsR.push({ x0: R - armW, x1: R, z0: back, z1: chaise === "right" ? d / 2 : front });
    if (chaise === "none") {
      for (const [a, b] of splitRun(ix0, ix1, single ? 1e9 : SEAT_W)) push({ x0: a, x1: b, z0: back + backThickness, z1: front }, "front", "seat");
    } else {
      const chaiseX0 = chaise === "right" ? cx0 : chaise === "left" && leftArm ? L : cx0;
      const chaiseX1 = chaise === "left" ? cx1 : rightArm ? R : cx1;
      parts.push({ x0: chaiseX0, x1: chaiseX1, z0: front, z1: d / 2 });
      bases.push({ x0: cx0, x1: cx1, z0: front, z1: d / 2 });
      const runA = chaise === "left" ? cx1 : ix0;
      const runB = chaise === "left" ? ix1 : cx0;
      const run = splitRun(runA, runB).map(([a, b]) => ({ x0: a, x1: b, z0: back + backThickness, z1: front }));
      const chaiseSeat: LRect = { x0: cx0, x1: cx1, z0: back + backThickness, z1: d / 2 };
      if (chaise === "left") {
        push(chaiseSeat, "front", "chaise");
        run.forEach((r) => push(r, "front", "seat"));
      } else {
        run.forEach((r) => push(r, "front", "seat"));
        push(chaiseSeat, "front", "chaise");
      }
    }
  } else {
    // L-shape: a run along the back, turning forward at the corner end.
    const right = corner === "right";
    const farArm = arms !== "none";
    const endArm = (q.returnEnd ?? "arm") === "arm";
    const outer = right ? R : L;
    const inner = right ? R - sd : L + sd;
    parts.push({ x0: L, x1: R, z0: back, z1: front });
    parts.push({ x0: Math.min(outer, inner), x1: Math.max(outer, inner), z0: front, z1: d / 2 });
    bases.push(...parts);
    const far = right ? L : R;
    const farIn = right ? L + (farArm ? armW : 0) : R - (farArm ? armW : 0);
    if (farArm) armsR.push(right ? { x0: L, x1: L + armW, z0: back, z1: front } : { x0: R - armW, x1: R, z0: back, z1: front });
    void far;
    const endZ = d / 2 - (endArm ? armW : 0);
    if (endArm) armsR.push({ x0: Math.min(outer, inner), x1: Math.max(outer, inner), z0: endZ, z1: d / 2 });
    // backs: along the back wall, and down the outer side of the return
    backs.push(right ? { x0: farIn, x1: R, z0: back, z1: back + backThickness } : { x0: L, x1: farIn, z0: back, z1: back + backThickness });
    backs.push(right ? { x0: R - backThickness, x1: R, z0: back + backThickness, z1: endZ } : { x0: L, x1: L + backThickness, z0: back + backThickness, z1: endZ });
    const cornerSeat: LRect = right
      ? { x0: inner, x1: R - backThickness, z0: back + backThickness, z1: front }
      : { x0: L + backThickness, x1: inner, z0: back + backThickness, z1: front };
    const run = right ? splitRun(farIn, inner) : splitRun(inner, farIn);
    const runSeats = run.map(([a, b]) => ({ x0: a, x1: b, z0: back + backThickness, z1: front }));
    const ret = splitRun(front, endZ);
    const facing = right ? "towardLeft" : "towardRight";
    const retSeats = ret.map(([a, b]) => (right ? { x0: inner, x1: R - backThickness, z0: a, z1: b } : { x0: L + backThickness, x1: inner, z0: a, z1: b }));
    if (right) {
      runSeats.forEach((r) => push(r, "front", "seat"));
      push(cornerSeat, "front", "corner");
    } else {
      push(cornerSeat, "front", "corner");
      runSeats.forEach((r) => push(r, "front", "seat"));
    }
    retSeats.forEach((r, i) => push(r, facing, !endArm && i === retSeats.length - 1 ? "chaise" : "seat"));
  }

  return { parts, openParts: q.reclined ? openParts : [], arms: armsR, backs, seats, bases, sectionDepth: sd, seatHeight, armHeight, legHeight, backThickness };
}

export const isSofa = (p: Pick<FurniturePlacement, "category">) => p.category === "sofa" || p.category === "armchair";

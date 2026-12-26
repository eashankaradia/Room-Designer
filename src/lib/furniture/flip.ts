import type { FurniturePlacement, ProceduralParams } from "../types";

const norm = (deg: number) => ((Math.round(deg) % 360) + 360) % 360;

/** Turn a piece round on the spot so it faces the other way. */
export function turnRound(p: Pick<FurniturePlacement, "rotationDeg">): Partial<FurniturePlacement> {
  return { rotationDeg: norm(p.rotationDeg + 180) };
}

const swap = <T extends string>(v: T | undefined): T | undefined => (v === ("left" as T) ? ("right" as T) : v === ("right" as T) ? ("left" as T) : v);

/** Pieces that come in left- and right-handed versions (chaise, corner, one arm, drawers on one side). */
export function isHanded(p: Pick<FurniturePlacement, "params">): boolean {
  const q = p.params;
  return q.chaise === "left" || q.chaise === "right" || q.corner === "left" || q.corner === "right" || q.arms === "left" || q.arms === "right" || q.pedestal === "left" || q.pedestal === "right" || q.fittingSide === "left" || q.fittingSide === "right" || (q.mediaLeft ?? "") !== (q.mediaRight ?? "");
}

/** Swap a handed piece left for right (a left-hand chaise becomes a right-hand one), in place. */
export function mirrorHand(p: Pick<FurniturePlacement, "params">): Partial<FurniturePlacement> {
  const q = p.params;
  const params: ProceduralParams = {
    ...q,
    chaise: swap(q.chaise),
    corner: swap(q.corner),
    arms: swap(q.arms),
    pedestal: swap(q.pedestal),
    fittingSide: swap(q.fittingSide),
    mediaLeft: q.mediaRight,
    mediaRight: q.mediaLeft,
  };
  for (const k of ["mediaLeft", "mediaRight"] as const) if (params[k] === undefined) delete params[k];
  for (const k of ["chaise", "corner", "arms", "pedestal", "fittingSide"] as const) if (q[k] === undefined) delete params[k];
  return { params };
}

import type { FurniturePlacement } from "../types";

/**
 * The height of the ground in a garden: 0 on the lawn, or the top of the
 * highest patio, path or deck laid under a point. Things stand on it, and go up
 * and down with it.
 */

type Area = Pick<FurniturePlacement, "id" | "category" | "xCm" | "zCm" | "widthCm" | "depthCm" | "heightCm" | "elevationCm" | "rotationDeg" | "params">;

/** Is a plan point on this area? Round ones are ovals. */
export function onArea(a: Area, x: number, z: number): boolean {
  const r = (a.rotationDeg * Math.PI) / 180;
  const dx = x - a.xCm;
  const dz = z - a.zCm;
  const u = (dx * Math.cos(r) + dz * Math.sin(r)) / (a.widthCm / 2);
  const v = (-dx * Math.sin(r) + dz * Math.cos(r)) / (a.depthCm / 2);
  return a.params.shape === "round" ? u * u + v * v <= 1 : Math.abs(u) <= 1 && Math.abs(v) <= 1;
}

/** Centres of a run of stepping stones, in the piece's own frame (cm). */
export function steppingStones(widthCm: number, depthCm: number): { x: number; z: number; r: number }[] {
  const n = Math.max(1, Math.round(depthCm / 62));
  const r = Math.min(widthCm / 2, 27);
  return Array.from({ length: n }, (_, i) => ({ x: (i % 2 ? 1 : -1) * Math.max(0, widthCm / 2 - r) * 0.7, z: -depthCm / 2 + ((i + 0.5) * depthCm) / n, r }));
}

/** Is a plan point covered, so no grass grows there? */
export function coversGrass(a: Area, x: number, z: number): boolean {
  if (a.params.area !== "steppingStones") return onArea({ ...a, widthCm: a.widthCm + 6, depthCm: a.depthCm + 6 }, x, z);
  const t = (a.rotationDeg * Math.PI) / 180;
  const u = (x - a.xCm) * Math.cos(t) + (z - a.zCm) * Math.sin(t);
  const v = -(x - a.xCm) * Math.sin(t) + (z - a.zCm) * Math.cos(t);
  return steppingStones(a.widthCm, a.depthCm).some((s) => Math.hypot(u - s.x, v - s.z) < s.r + 3);
}

export function groundUnder(p: { id?: string; xCm: number; zCm: number }, others: Area[]): number {
  let top = 0;
  for (const o of others) {
    if (o.category !== "gardenArea" || o.id === p.id) continue;
    if (o.params.area && o.params.area !== "plain") continue; // beds, ponds and stepping stones have uneven ground
    if (onArea(o, p.xCm, p.zCm)) top = Math.max(top, o.elevationCm + o.heightCm);
  }
  return Math.round(top * 10) / 10;
}

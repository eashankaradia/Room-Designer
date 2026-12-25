import type { FurniturePlacement, Room } from "../types";
import { roomToHouse } from "../house";
import { turnY } from "../doorways";
import { outerCorners, type Pt } from "../geometry/shape";
import { isGarden } from "./boundaries";
import { houseInRoom } from "./outside";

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

/**
 * What is left of a rectangular patio, deck or lawn where the house doesn't
 * stand on it, in pieces in its own frame (cm), or null when that's all of it.
 * One laid up to a bay goes round it instead of showing through its floor.
 */
export function areaRoundHouse(p: Pick<FurniturePlacement, "xCm" | "zCm" | "widthCm" | "depthCm" | "rotationDeg">, garden: Room, rooms: Room[]): Pt[][] | null {
  const t = (p.rotationDeg * Math.PI) / 180;
  const [c, s] = [Math.cos(t), Math.sin(t)];
  const [hw, hd] = [p.widthCm / 2, p.depthCm / 2];
  const at = houseInRoom(garden);
  const house = rooms
    .filter((r) => r.projectId === garden.projectId && !isGarden(r) && r.house.level === garden.house.level)
    .map((r) =>
      outerCorners(r, r.wallThicknessCm).map((q) => {
        const h = roomToHouse(r, q.x, q.z);
        const g = turnY(h.x, h.z, at.turnDeg);
        const [x, z] = [g.x + at.x - p.xCm, g.z + at.z - p.zCm];
        return { x: x * c + z * s, z: -x * s + z * c };
      }),
    )
    .filter((pts) => Math.min(...pts.map((q) => q.x)) < hw && Math.max(...pts.map((q) => q.x)) > -hw && Math.min(...pts.map((q) => q.z)) < hd && Math.max(...pts.map((q) => q.z)) > -hd);
  if (!house.length) return null;
  // strips between every corner of the house, and wherever its walls meet the edge: in each, a wall is one straight line
  const edges = house.map((pts) => pts.map((a, i) => [a, pts[(i + 1) % pts.length]] as const));
  const cuts = [-hw, hw];
  for (const [a, b] of edges.flat()) {
    cuts.push(a.x);
    for (const z of [-hd, hd]) if (a.z > z !== b.z > z) cuts.push(a.x + ((b.x - a.x) * (z - a.z)) / (b.z - a.z));
  }
  const xs = cuts.filter((x) => x >= -hw && x <= hw).sort((a, b) => a - b).filter((x, i, all) => !i || x - all[i - 1] > 0.05);
  const out: Pt[][] = [];
  let left = 0;
  for (let i = 1; i < xs.length; i++) {
    const [x0, x1] = [xs[i - 1], xs[i]];
    const mid = (x0 + x1) / 2;
    const zAt = ([a, b]: readonly [Pt, Pt], x: number) => Math.min(hd, Math.max(-hd, a.z + ((b.z - a.z) * (x - a.x)) / (b.x - a.x)));
    // where the house covers this strip, top to bottom
    const covered = edges.flatMap((es) => {
      const hits = es.filter(([a, b]) => a.x > mid !== b.x > mid).sort((e, f) => e[0].z + ((e[1].z - e[0].z) * (mid - e[0].x)) / (e[1].x - e[0].x) - (f[0].z + ((f[1].z - f[0].z) * (mid - f[0].x)) / (f[1].x - f[0].x)));
      return hits.flatMap((e, k) => (k % 2 || !hits[k + 1] ? [] : [{ l0: zAt(e, x0), r0: zAt(e, x1), l1: zAt(hits[k + 1], x0), r1: zAt(hits[k + 1], x1) }]));
    }).sort((a, b) => a.l0 + a.r0 - b.l0 - b.r0);
    let [l, r] = [-hd, -hd];
    for (const { l0, r0, l1, r1 } of [...covered, { l0: hd, r0: hd, l1: hd, r1: hd }]) {
      if (l0 + r0 - l - r > 0.2) {
        out.push([{ x: x0, z: l }, { x: x1, z: r }, { x: x1, z: r0 }, { x: x0, z: l0 }]);
        left += ((l0 - l + r0 - r) / 2) * (x1 - x0);
      }
      if (l1 + r1 > l + r) [l, r] = [l1, r1];
    }
  }
  // wholly under the house it is left as it is, to be seen and moved
  return left < 100 || left > p.widthCm * p.depthCm - 1 ? null : out;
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

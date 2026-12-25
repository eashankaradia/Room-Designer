import type { FurniturePlacement, Room } from "../types";
import type { Pt } from "../geometry/shape";
import { sofaLayout } from "../furniture/sofa";

/** Where someone can lie down: a side of a bed, or along a sofa. Room plan coordinates, cm; headings as three.js turns about Y (0 faces +Z). */
export interface Lying {
  id: string;
  pieceId: string;
  on: "bed" | "sofa";
  /** Where the top of the head goes, and the way the feet point. */
  head: Pt;
  heading: number;
  /** Height of what they lie on, and how much of it there is from the head on. */
  topCm: number;
  lengthCm: number;
  /** Ways onto it: where to stand, and where they sit first, on its edge. Best first. */
  ways: Array<{ stand: Pt; edge: Pt; heading: number }>;
}

/** Top of a bed's mattress and duvet, as the 3D model builds it. */
export const bedTop = (p: Pick<FurniturePlacement, "heightCm" | "params">) => Math.min((p.params.bedBase ?? "frame") === "frame" ? 32 : 40, p.heightCm * 0.35) + 22 + 3;

export const bedSides = (p: Pick<FurniturePlacement, "widthCm">) => (p.widthCm >= 120 ? 2 : 1);

/** Shorter than this and nobody could lie on it, even with their knees up. */
const SHORTEST_SOFA = 125;

/** The part of a sofa someone can lie along, in its own frame: the longest straight run of seats. */
function sofaRun(p: FurniturePlacement) {
  if (p.category !== "sofa") return null;
  const lay = sofaLayout(p);
  const run = lay.seats.filter((s) => s.facing === "front");
  if (!run.length) return null;
  const x0 = Math.min(...run.map((s) => s.rect.x0));
  const x1 = Math.max(...run.map((s) => s.rect.x1));
  if (x1 - x0 < SHORTEST_SOFA) return null;
  const z0 = Math.min(...run.map((s) => s.rect.z0));
  const z1 = Math.min(...run.map((s) => s.rect.z1));
  return { x0, x1, z0, z1, topCm: p.elevationCm + lay.seatHeight };
}

export const canLieOn = (p: FurniturePlacement) => sofaRun(p) !== null;

export function lyingIn(room: Pick<Room, "furniture">): Lying[] {
  const out: Lying[] = [];
  for (const f of room.furniture) {
    const a = (f.rotationDeg * Math.PI) / 180;
    const at = (x: number, z: number): Pt => ({ x: f.xCm + x * Math.cos(a) - z * Math.sin(a), z: f.zCm + x * Math.sin(a) + z * Math.cos(a) });
    const facing = (x: number, z: number) => {
      const o = at(x, z);
      return Math.atan2(o.x - f.xCm, o.z - f.zCm);
    };
    const w = f.widthCm / 2;
    const d = f.depthCm / 2;
    if (f.category === "bed") {
      const sides = bedSides(f);
      for (let i = 0; i < sides; i++) {
        const x = sides === 1 ? 0 : (i ? 1 : -1) * w * 0.46;
        const beside = (sgn: number) => ({ stand: at(sgn * (w + 40), 5), edge: at(sgn * (w - 20), 5), heading: facing(sgn, 0) });
        const foot = { stand: at(x, d + 42), edge: at(x, d - 20), heading: facing(0, 1) };
        out.push({
          id: `lie:${f.id}:${i}`,
          pieceId: f.id,
          on: "bed",
          head: at(x, -d + 22),
          heading: facing(0, 1),
          topCm: f.elevationCm + bedTop(f),
          lengthCm: f.depthCm - 22,
          ways: i || sides === 1 ? [beside(1), foot, beside(-1)] : [beside(-1), foot, beside(1)],
        });
      }
      continue;
    }
    const run = sofaRun(f);
    if (!run) continue;
    const mid = (run.x0 + run.x1) / 2;
    const seat = (x: number) => ({ stand: at(x, run.z1 + 28), edge: at(x, run.z1 - 26), heading: facing(0, 1) });
    out.push({
      id: `lie:${f.id}:0`,
      pieceId: f.id,
      on: "sofa",
      head: at(run.x0 + 6, (run.z0 + run.z1) / 2),
      heading: facing(1, 0),
      topCm: run.topCm,
      lengthCm: run.x1 - run.x0 - 8,
      ways: [seat(mid), seat(run.x0 + 40), seat(run.x1 - 40)],
    });
  }
  return out;
}

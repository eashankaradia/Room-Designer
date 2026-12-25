import type { FurniturePlacement, Room } from "../types";
import { pieceTraits } from "./household";
import { isSeating, seatTop } from "./seating";
import { sofaLayout } from "./sofa";

/**
 * Seats a person can be put on, in room plan coordinates: where the person's
 * centre goes, which way they face, and how high the seat is.
 */
export interface Seat {
  pieceId: string;
  xCm: number;
  zCm: number;
  rotationDeg: number;
  seatCm: number;
  /** From the person's centre to the front edge of the seat, where the knees bend. */
  frontCm: number;
  /** Has a soft back to lean on. */
  soft: boolean;
}

const norm = (d: number) => ((Math.round(d) % 360) + 360) % 360;

function toPlan(p: Pick<FurniturePlacement, "xCm" | "zCm" | "rotationDeg">, lx: number, lz: number) {
  const a = (p.rotationDeg * Math.PI) / 180;
  // rotation is clockwise seen from above (x east, z south)
  return { x: p.xCm + lx * Math.cos(a) - lz * Math.sin(a), z: p.zCm + lx * Math.sin(a) + lz * Math.cos(a) };
}

export function seatsIn(room: Pick<Room, "furniture">): Seat[] {
  const out: Seat[] = [];
  for (const f of room.furniture) {
    if (f.category === "sofa" || f.category === "armchair") {
      const lay = sofaLayout(f);
      for (const s of lay.seats) {
        const c = toPlan(f, (s.rect.x0 + s.rect.x1) / 2, (s.rect.z0 + s.rect.z1) / 2);
        // a corner return's seats face along the sofa: toward -X ("left") or +X
        const turn = s.facing === "towardLeft" ? 90 : s.facing === "towardRight" ? -90 : 0;
        out.push({ pieceId: f.id, xCm: c.x, zCm: c.z, rotationDeg: norm(f.rotationDeg + turn), seatCm: f.elevationCm + lay.seatHeight, frontCm: (turn ? s.rect.x1 - s.rect.x0 : s.rect.z1 - s.rect.z0) / 2, soft: true });
      }
    } else if (f.category === "diningChair" || f.category === "officeChair" || f.category === "barStool") {
      const seat = isSeating(f) ? seatTop(f) : f.params.seatHeightCm ?? (f.category === "barStool" ? 65 : f.category === "officeChair" ? 48 : 46);
      out.push({ pieceId: f.id, xCm: f.xCm, zCm: f.zCm, rotationDeg: norm(f.rotationDeg), seatCm: f.elevationCm + seat, frontCm: Math.min(28, f.depthCm / 2), soft: false });
    } else if (pieceTraits(f)?.sitOn) {
      const seat = pieceTraits(f)?.seatCm;
      for (const [x, z, turn] of pieceTraits(f)?.seats ?? []) {
        const c = toPlan(f, x * f.widthCm, z * f.depthCm);
        out.push({ pieceId: f.id, xCm: c.x, zCm: c.z, rotationDeg: norm(f.rotationDeg - turn), seatCm: f.elevationCm + Math.min(seat ?? f.heightCm, f.heightCm * 0.7), frontCm: 28, soft: true });
      }
      if (!pieceTraits(f)?.seats) out.push({ pieceId: f.id, xCm: f.xCm, zCm: f.zCm, rotationDeg: norm(f.rotationDeg), seatCm: f.elevationCm + (seat ? Math.min(seat, f.heightCm * 0.7) : f.heightCm), frontCm: Math.min(28, f.depthCm / 2), soft: false });
    } else if (f.category === "bed") {
      // sit on the foot of the bed, facing out
      const c = toPlan(f, 0, f.depthCm / 2 - 25);
      out.push({ pieceId: f.id, xCm: c.x, zCm: c.z, rotationDeg: norm(f.rotationDeg), seatCm: f.elevationCm + Math.min(55, f.heightCm * 0.5), frontCm: 25, soft: false });
    }
  }
  return out;
}

/** The free seat nearest to a point, within `maxCm`. Seats already taken by another person don't count. */
export function nearestSeat(room: Pick<Room, "furniture">, x: number, z: number, maxCm: number, personId?: string): Seat | null {
  const taken = room.furniture.filter((f) => f.category === "person" && f.id !== personId && f.params.pose === "sit");
  let best: Seat | null = null;
  let bestD = maxCm;
  for (const s of seatsIn(room)) {
    if (taken.some((t) => Math.hypot(t.xCm - s.xCm, t.zCm - s.zCm) < 15)) continue;
    const d = Math.hypot(s.xCm - x, s.zCm - z);
    if (d <= bestD) {
      best = s;
      bestD = d;
    }
  }
  return best;
}

import type { FurniturePlacement } from "@/lib/types";

/**
 * Staircase layout in the piece's local frame (cm): origin at the footprint
 * centre on the floor, X = width, Z = depth, front = +Z. You start at the front
 * and climb towards the back. A turning stair climbs one side, crosses a square
 * landing in the back corner and finishes along the back, heading left or right.
 * The plan and the 3D model both draw from this, so they always agree.
 */

/** UK building regs: a rise of at most 22 cm for a private stair. */
export const MAX_RISE_CM = 22;

export interface Tread {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  /** Height of the top of the tread. */
  top: number;
  landing?: boolean;
}

export interface Flight {
  treads: Tread[];
  /** Unit direction of travel going up, in plan. */
  dir: { x: number; z: number };
  /** Edges along the flight (bottom to top), on the left and right as you go up. */
  left: [{ x: number; z: number }, { x: number; z: number }];
  right: [{ x: number; z: number }, { x: number; z: number }];
  /** Tread heights at the bottom and top of the flight. */
  y0: number;
  y1: number;
}

export interface StairLayout {
  risers: number;
  riseCm: number;
  /** Going of the first flight's treads. */
  goingCm: number;
  flights: Flight[];
  /** Every tread including the landing. */
  treads: Tread[];
  stairWidth: number;
}

export function stairLayout(p: Pick<FurniturePlacement, "widthCm" | "depthCm" | "heightCm" | "params">): StairLayout {
  const w = p.widthCm;
  const d = p.depthCm;
  const H = Math.max(20, p.heightCm);
  const shape = p.params.stairShape ?? "straight";
  const risers = Math.max(2, Math.ceil(H / MAX_RISE_CM));
  const rise = H / risers;

  if (shape === "straight") {
    const n = risers - 1; // the last riser steps onto the floor above
    const going = d / n;
    const treads: Tread[] = Array.from({ length: n }, (_, i) => ({ x0: -w / 2, x1: w / 2, z1: d / 2 - i * going, z0: d / 2 - (i + 1) * going, top: (i + 1) * rise }));
    return {
      risers,
      riseCm: rise,
      goingCm: going,
      stairWidth: w,
      treads,
      flights: [
        { treads, dir: { x: 0, z: -1 }, left: [{ x: -w / 2, z: d / 2 }, { x: -w / 2, z: -d / 2 }], right: [{ x: w / 2, z: d / 2 }, { x: w / 2, z: -d / 2 }], y0: rise, y1: n * rise },
      ],
    };
  }

  // turning stair: build it turning left (lower flight on the right), then mirror for a right turn
  const sw = Math.min(p.params.stairWidthCm ?? 90, w - 20, d - 20);
  const lowLen = d - sw;
  const upLen = w - sw;
  const treadCount = risers - 2; // treads besides the landing
  const g = (lowLen + upLen) / Math.max(1, treadCount);
  const nL = Math.max(1, Math.min(treadCount - 1, Math.round(lowLen / g)));
  const nU = Math.max(0, treadCount - nL);
  const gL = lowLen / nL;
  const gU = nU ? upLen / nU : 0;
  const xr = w / 2;
  const lower: Tread[] = Array.from({ length: nL }, (_, i) => ({ x0: xr - sw, x1: xr, z1: d / 2 - i * gL, z0: d / 2 - (i + 1) * gL, top: (i + 1) * rise }));
  const landing: Tread = { x0: xr - sw, x1: xr, z0: -d / 2, z1: -d / 2 + sw, top: (nL + 1) * rise, landing: true };
  const upper: Tread[] = Array.from({ length: nU }, (_, j) => ({ x1: xr - sw - j * gU, x0: xr - sw - (j + 1) * gU, z0: -d / 2, z1: -d / 2 + sw, top: (nL + 2 + j) * rise }));
  let flights: Flight[] = [
    { treads: lower, dir: { x: 0, z: -1 }, left: [{ x: xr - sw, z: d / 2 }, { x: xr - sw, z: -d / 2 + sw }], right: [{ x: xr, z: d / 2 }, { x: xr, z: -d / 2 }], y0: rise, y1: nL * rise },
    ...(nU
      ? [{ treads: upper, dir: { x: -1, z: 0 }, left: [{ x: xr - sw, z: -d / 2 + sw }, { x: -w / 2, z: -d / 2 + sw }], right: [{ x: xr, z: -d / 2 }, { x: -w / 2, z: -d / 2 }], y0: (nL + 2) * rise, y1: (nL + 1 + nU) * rise } as Flight]
      : []),
  ];
  let treads = [...lower, landing, ...upper];
  if (shape === "turnRight") {
    const mx = (t: Tread): Tread => ({ ...t, x0: -t.x1, x1: -t.x0 });
    const mp = (q: { x: number; z: number }) => ({ x: -q.x, z: q.z });
    treads = treads.map(mx);
    // mirroring swaps left and right
    flights = flights.map((f) => ({ ...f, treads: f.treads.map(mx), dir: { x: -f.dir.x, z: f.dir.z }, left: [mp(f.right[0]), mp(f.right[1])], right: [mp(f.left[0]), mp(f.left[1])] }));
  }
  return { risers, riseCm: rise, goingCm: gL, stairWidth: sw, treads, flights };
}

/**
 * Where the under-stairs cupboard door goes: on the open side of the first
 * flight (the banister side, else the right), near its tall end. Local frame,
 * cm. Null when the space is too low for a door.
 */
export function cupboardDoor(p: Pick<FurniturePlacement, "widthCm" | "depthCm" | "heightCm" | "params">): { x: number; z: number; rotY: number; width: number; height: number } | null {
  const L = stairLayout(p);
  const f = L.flights[0];
  if (!f) return null;
  const side = p.params.banister === "left" ? f.left : f.right;
  const [a, b] = side;
  const len = Math.hypot(b.x - a.x, b.z - a.z);
  if (len < 60) return null;
  const u = { x: (b.x - a.x) / len, z: (b.z - a.z) / len };
  const width = Math.min(75, len * 0.4);
  const s0 = len - 12 - width; // the door's low edge, measured from the bottom of the flight
  // underside height at a point along the flight, under the tread above it
  const heightAt = (s: number) => (L.riseCm * (1 + (s / len) * Math.max(1, f.treads.length - 1))) - 4;
  const height = Math.min(190, heightAt(s0) - 10);
  if (height < 80) return null;
  const sc = s0 + width / 2;
  return { x: a.x + u.x * sc, z: a.z + u.z * sc, rotY: Math.atan2(-u.z, u.x), width, height };
}

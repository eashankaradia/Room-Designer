import type { FurniturePlacement, Room } from "../types";
import { boundaryOf, isFenceSide, sideHeight } from "../garden/boundaries";
import { gardenItemOf } from "../garden/items";
import { potSpan } from "../furniture/plants";
import { sillUnder } from "../windowAlcove";
import { footprint } from "./furniture";
import { offWall } from "./wallPlace";
import { wallsOf, type Pt, type Wall } from "./shape";

/**
 * Plants against walls. Leaves are soft: a plant pushed up to a wall folds the
 * leaves that would go through it back along the wall, and only its pot has to
 * fit. This finds the walls a plant reaches; the folding itself is in
 * lib/furniture/plantFold.ts.
 */

/** A flat face in a plant's own frame: a point (x, z) is `nx·x + nz·z + d` cm in front of it. */
export interface FoldPlane {
  nx: number;
  nz: number;
  d: number;
}

/** How far in front of a wall leaves begin to bend. */
export const FOLD_REACH_CM = 6;

type FoldPiece = Pick<FurniturePlacement, "category" | "params" | "modelKind">;

const SOFT_HEADINGS = new Set<string>(["shrubs", "flowers", "leaves", "exotic"]);

/** Plants whose leaves give way to a wall. Not cacti, clipped hedges, climbers, trees that lean over the fence, or a shop's own 3D file. */
export function foldsAtWalls(p: FoldPiece): boolean {
  if (p.modelKind === "manufacturer") return false;
  if (p.category === "plant") return p.params.plantSpecies !== "cactus";
  const item = gardenItemOf(p);
  return !!item?.heading && SOFT_HEADINGS.has(item.heading) && !item.overhead && item.onWallCm === undefined;
}

/** The part of a piece that can't give way: a plant's pot (or its stems, in a border), everything else whole. */
export function solidPart<P extends FoldPiece & Pick<FurniturePlacement, "widthCm" | "depthCm">>(p: P): P {
  if (!foldsAtWalls(p)) return p;
  const pot = p.category === "plant" ? potSpan(p as unknown as FurniturePlacement) : { widthCm: p.widthCm * 0.35, depthCm: p.depthCm * 0.35 };
  return { ...p, ...pot };
}

type WallRoom = Pick<Room, "lengthCm" | "widthCm" | "ceilingHeightCm" | "features"> & Partial<Pick<Room, "shape" | "kind" | "boundary" | "boundaries">>;

const along = (w: Wall, q: Pt) => (q.x - w.a.x) * w.dir.x + (q.z - w.a.z) * w.dir.z;

/** The recess in a wall a plant stands in, if any: its ends along the wall and how deep it is (0 for a bay, whose walls vary). */
function recessAt(room: WallRoom, p: FurniturePlacement, w: Wall, u: number, d: number): { u0: number; u1: number; depthCm: number } | null {
  const sill = sillUnder(room, p);
  const pot = solidPart(p);
  for (const f of room.features) {
    if (f.wall !== w.id || u <= f.offsetCm || u >= f.offsetCm + f.widthCm) continue;
    const span = { u0: f.offsetCm, u1: f.offsetCm + f.widthCm };
    if (f.id === sill?.id) return { ...span, depthCm: sill.alcoveCm ?? 0 };
    if (d >= Math.min(pot.widthCm, pot.depthCm) / 2 - 1 || p.elevationCm < f.elevationCm - 1 || p.elevationCm >= f.elevationCm + f.heightCm) continue;
    if (f.type === "alcove" && d > -f.depthCm) return { ...span, depthCm: f.depthCm };
    if (f.type === "bayWindow") return { ...span, depthCm: 0 };
  }
  return null;
}

/** The faces (walls, chimney breasts, boxing) a plant's leaves would go through where it stands, in its own frame. */
export function foldPlanes(room: WallRoom, p: FurniturePlacement): FoldPlane[] {
  if (!foldsAtWalls(p)) return [];
  const c = { x: p.xCm, z: p.zCm };
  const pts = footprint(p);
  const top = p.elevationCm + p.heightCm;
  const walls = wallsOf(room);
  const found: { n: Pt; d: number }[] = [];

  walls.forEach((w, i) => {
    const d = offWall(w, c);
    // past the face of the wall it is only somewhere real in a recess
    if ((d <= 0 && !recessAt(room, p, w, along(w, c), d)) || Math.min(...pts.map((q) => offWall(w, q))) >= FOLD_REACH_CM) return;
    // a low fence, or nothing at all: the plant leans over it
    if (isFenceSide(room, w.id) && (boundaryOf(room, w.id).style === "open" || sideHeight(room, w.id) < top * 0.75)) return;
    const us = pts.map((q) => along(w, q));
    if (Math.max(...us) <= 0 || Math.min(...us) >= w.length) return;
    // past the end of this wall, round an outside corner: only the face the plant is more in front of counts
    const u = along(w, c);
    if (u < 0 || u > w.length) {
      const next = walls[(i + (u < 0 ? walls.length - 1 : 1)) % walls.length];
      const dn = offWall(next, c);
      const un = along(next, c);
      if (dn > 0 && ((un >= 0 && un <= next.length) || dn > d || (dn === d && next.index < i))) return;
    }
    const into = recessAt(room, p, w, u, d);
    if (into) {
      // on a windowsill or in a niche: its back and sides are what the leaves meet
      if (into.depthCm) found.push({ n: w.normal, d: d + into.depthCm }, { n: w.dir, d: u - into.u0 }, { n: { x: -w.dir.x, z: -w.dir.z }, d: into.u1 - u });
      return;
    }
    found.push({ n: w.normal, d });
  });

  for (const f of room.features) {
    if (f.type !== "chimneyBreast" && f.type !== "structural" && f.type !== "cupboard") continue;
    if (f.elevationCm >= top || f.elevationCm + f.heightCm <= p.elevationCm) continue;
    const w = walls.find((x) => x.id === f.wall);
    if (!w) continue;
    const us = pts.map((q) => along(w, q));
    const u0 = f.offsetCm;
    const u1 = f.offsetCm + f.widthCm;
    if (Math.min(...us) >= u1 + FOLD_REACH_CM || Math.max(...us) <= u0 - FOLD_REACH_CM || Math.min(...pts.map((q) => offWall(w, q))) >= f.depthCm + FOLD_REACH_CM) continue;
    const u = along(w, c);
    // the one side of it the plant stands on
    const best = [
      { n: w.normal, d: offWall(w, c) - f.depthCm },
      { n: { x: -w.dir.x, z: -w.dir.z }, d: u0 - u },
      { n: w.dir, d: u - u1 },
    ].reduce((a, b) => (b.d > a.d ? b : a));
    if (best.d > 0) found.push(best);
  }

  // turned into the plant's own frame; where two faces look the same way, the nearer one is in front
  const a = (p.rotationDeg * Math.PI) / 180;
  const out: FoldPlane[] = [];
  const r = (v: number) => Math.round(v * 1e4) / 1e4;
  for (const { n, d } of found.sort((x, y) => x.d - y.d)) {
    const plane = { nx: r(n.x * Math.cos(a) + n.z * Math.sin(a)), nz: r(n.z * Math.cos(a) - n.x * Math.sin(a)), d: r(d) };
    if (!out.some((o) => o.nx * plane.nx + o.nz * plane.nz > 0.999)) out.push(plane);
  }
  return out;
}

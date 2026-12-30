"use client";

import * as React from "react";
import * as THREE from "three";
import type { ThreeEvent } from "@react-three/fiber";
import type { ExteriorDesign } from "@/lib/types";
import type { ExteriorPick } from "@/lib/exterior/pick";
import { wallKey, type WallStretch } from "@/lib/exterior/design";
import { trimOf } from "@/lib/exterior/trim";
import type { OutsideRoom, OutsideWall } from "@/lib/garden/outside";
import { openingRect } from "@/lib/geometry/room";
import type { buildHouse } from "../viewport/garden/buildHouse";

/** A finger or mouse that moved further than this was turning the view. */
const TAP_SLIP = 6;

/** Works out what of the house a tap on its mesh number `i` meant: a window or door, the wall round it, or a roof. */
export function tapHouse(house: ReturnType<typeof buildHouse>, i: number, design: ExteriorDesign, e: ThreeEvent<MouseEvent>, onPick: (p: ExteriorPick) => void) {
  if (e.delta > TAP_SLIP || !e.face) return;
  e.stopPropagation();
  const at = e.face.a;
  const run = house.meshes[i].runs.find((r) => at >= r.start && at < r.start + r.count);
  if (!run) return;
  const { room, wall, on } = house.parts[run.part];
  const p = e.eventObject.worldToLocal(e.point.clone());
  if (on) return onPick({ kind: "wall", roomId: room.room.id, wall: on.wall.id, y: p.y });
  if (!wall) return onPick({ kind: "roof", roomId: room.room.id });
  // where on the wall: a window or door there is what was meant, its sill and frame too
  const { a, dir } = wall.wall;
  const u = (p.x - a.x) * dir.x + (p.z - a.z) * dir.z;
  const y = p.y - room.floor;
  // a canopy or porch stands well clear of the wall, over and beside its door
  const clear = -((p.x - a.x) * wall.wall.normal.x + (p.z - a.z) * wall.wall.normal.z) - wall.thick > 6;
  const f = wall.features.find((x) => {
    const r = openingRect(x)!;
    if (clear && trimOf(design, x, room.room.house.level).canopy !== "none" && u > r.x0 - 36 && u < r.x1 + 36 && y < r.y1 + 110) return true;
    return u > x.offsetCm - 3 && u < x.offsetCm + x.widthCm + 3 && y > r.y0 - 6 && y < r.y1 + 1;
  });
  onPick(f ? { kind: "opening", roomId: room.room.id, featureId: f.id } : { kind: "wall", roomId: room.room.id, wall: wall.wall.id, y: p.y });
}

/** The stretches of a wall seen from outside, from its bottom to its top. */
function stretches(w: OutsideWall): [number, number][] {
  const out: [number, number][] = [];
  let from = w.x0;
  for (const g of w.gaps.filter((q) => q.y0 <= 0 && q.y1 >= w.y1).sort((p, q) => p.x0 - q.x0)) {
    if (g.x0 > from + 1) out.push([from, Math.min(g.x0, w.x1)]);
    from = Math.max(from, g.x1);
  }
  if (from < w.x1 - 1) out.push([from, w.x1]);
  return out;
}

/** Lines round what is picked, in house plan centimetres. */
export function Outline({ outside, picked, lit }: { outside: OutsideRoom[]; picked: ExteriorPick | null; lit: WallStretch[] }) {
  const geometry = React.useMemo(() => {
    const pts: number[] = [];
    const box = (r: OutsideRoom, w: OutsideWall, x0: number, x1: number, y0: number, y1: number, out: number) => {
      const { a, dir, normal } = w.wall;
      const at = (u: number, y: number) => [a.x + dir.x * u - normal.x * out, r.floor + y, a.z + dir.z * u - normal.z * out];
      const c = [at(x0, y0), at(x1, y0), at(x1, y1), at(x0, y1)];
      for (let i = 0; i < 4; i++) pts.push(...c[i], ...c[(i + 1) % 4]);
    };
    for (const r of outside)
      for (const w of r.walls) {
        if (picked?.kind === "opening" && picked.roomId === r.room.id) {
          const f = w.features.find((x) => x.id === picked.featureId);
          if (f) box(r, w, f.offsetCm - 2, f.offsetCm + f.widthCm + 2, f.elevationCm - 2, f.elevationCm + f.heightCm + 2, w.thick + 1.5 + (f.type === "bayWindow" ? f.projectionCm : 0));
        } else if (picked?.kind === "wall") {
          const key = wallKey(r.room.id, w.wall.id);
          for (const s of lit) if (s.key === key || s.key === `${key}^`) for (const [x0, x1] of stretches(w)) box(r, w, x0, x1, Math.max(0, s.from - r.floor), s.to - r.floor, w.thick + 1.5);
        }
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
    return pts.length ? g : null;
  }, [outside, picked, lit]);
  React.useEffect(() => () => geometry?.dispose(), [geometry]);
  if (!geometry) return null;
  return (
    <lineSegments geometry={geometry} renderOrder={10} raycast={() => null}>
      <lineBasicMaterial color="#d98a35" toneMapped={false} transparent opacity={0.95} />
    </lineSegments>
  );
}

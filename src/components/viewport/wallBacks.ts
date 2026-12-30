"use client";

import * as React from "react";
import * as THREE from "three";
import type { Room, WallId } from "@/lib/types";
import type { Rect } from "@/lib/geometry/room";
import { decomposeWall } from "@/lib/geometry/walls";
import { isOutsideAt, outsideWallsOf, type WallBack } from "@/lib/outsideWalls";
import { useShownRooms } from "@/lib/live/liveStore";
import { useHouseRoom, useWholeFloor } from "./houseContext";

/** A face that isn't drawn, though the solid behind it still stops the light: the next room's own wall is what you see there. */
export const UNSEEN = new THREE.MeshBasicMaterial({ visible: false });

/** The backs of a room's walls, by wall: which stretches are on the outside of the house, and which the next room hides. */
export function useWallBacks(room: Room): Record<WallId, WallBack> | undefined {
  const house = useHouseRoom();
  const rooms = useShownRooms();
  const floor = useWholeFloor();
  const inHouse = house?.backs ?? floor?.backs.get(room.id);
  // the same answer comes back until a wall somewhere changes, so furniture on the move rebuilds nothing
  const alone = React.useMemo(() => (inHouse ? undefined : outsideWallsOf(rooms.filter((r) => r.projectId === room.projectId)).get(room.id)), [inHouse, rooms, room.projectId, room.id]);
  return React.useMemo(
    // on its own, a room has no neighbour in front of its walls: they need their backs
    () => inHouse ?? (alone && Object.fromEntries(Object.entries(alone).map(([id, b]) => [id, { ...b, covered: [] }]))),
    [inHouse, alone],
  );
}

/** The rectangles of a wall's back to draw, outside and in. `rise` is how far walls carry on above their ceilings. */
export function backParts(back: WallBack, length: number, height: number, rise: number, openings: Rect[]): { outside: Rect[]; inside: Rect[] } {
  const top = height + rise;
  const covered = back.covered.map((c) => (rise > 0 && c.y1 >= height - 0.01 ? { ...c, y1: top } : c));
  const out: { outside: Rect[]; inside: Rect[] } = { outside: [], inside: [] };
  for (const r of back.runs) {
    const [x0, x1] = [Math.max(0, r.x0), Math.min(length, r.x1)];
    if (x1 - x0 < 0.01) continue;
    if (r.outside) out.outside.push(...decomposeWall(x0, x1, top, openings));
    else out.inside.push(...decomposeWall(x0, x1, top, [...openings, ...covered]));
  }
  return out;
}

/** Is there nothing of a wall's back to see at this place, floor to ceiling? */
export const hiddenAt = (back: WallBack | undefined, x: number, height: number) => !!back && !isOutsideAt(back, x) && back.covered.some((c) => x > c.x0 && x < c.x1 && c.y0 < 1 && c.y1 > height - 1);

/** Flat rectangles facing out of the back of a wall `t` thick, in the wall's own frame, with UVs in cm as on its other faces. */
export function backGeometry(rects: Rect[], t: number): THREE.BufferGeometry {
  const at: number[] = [];
  const uv: number[] = [];
  for (const r of rects)
    for (const [x, y] of [[r.x1, r.y0], [r.x0, r.y0], [r.x0, r.y1], [r.x1, r.y0], [r.x0, r.y1], [r.x1, r.y1]]) {
      at.push(x, y, -t);
      uv.push(x, y);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

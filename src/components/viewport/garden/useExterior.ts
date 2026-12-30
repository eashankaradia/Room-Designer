"use client";

import * as React from "react";
import type * as THREE from "three";
import type { ExteriorDesign, Room, WallId } from "@/lib/types";
import { activeExterior, wallOf } from "@/lib/exterior/design";
import { boundaryOf, isGarden } from "@/lib/garden/boundaries";
import { outsideFinish, wallBehind } from "@/lib/garden/outside";
import { wallsOf } from "@/lib/geometry/shape";
import { houseWalls } from "@/lib/sharedDoors";
import type { RoomMaterials } from "../materials";
import { exteriorWallMaterial } from "./exteriorMaterial";
import { useProjectStore } from "@/lib/store/projectStore";

/** How a home looks from outside now: the scheme in use, or what it is before anyone has chosen. */
export function useExterior(projectId: string | null): ExteriorDesign {
  const project = useProjectStore((s) => s.projects.find((p) => p.id === projectId));
  const chosen = activeExterior(project)?.design;
  const plain = useProjectStore((s) => (chosen ? "" : JSON.stringify(outsideFinish(s.rooms.filter((r) => r.projectId === projectId && isGarden(r))))));
  return React.useMemo(() => chosen ?? { wall: JSON.parse(plain) }, [chosen, plain]);
}

/** A room's materials with the backs of its walls in the finish chosen for the outside of the house, once one has been. */
export function useOutsideFinishes(room: Room, mats: RoomMaterials): RoomMaterials {
  const design = useProjectStore((s) => activeExterior(s.projects.find((p) => p.id === room.projectId))?.design);
  const ids = wallsOf(room).map((w) => w.id).join();
  return React.useMemo(() => {
    if (!design) return mats;
    const exteriors = Object.fromEntries(ids.split(",").map((id) => [id, exteriorWallMaterial(wallOf(design, room.id, id), false)])) as Record<WallId, THREE.MeshStandardMaterial>;
    return { ...mats, exterior: exteriorWallMaterial(design.wall, false), exteriors };
  }, [design, ids, room.id, mats]);
}

/** A garden's materials with its house walls in the finish chosen for the outside of the house, once one has been. */
export function useHouseWallFinish(garden: Room, rooms: Room[], mats: RoomMaterials): RoomMaterials {
  const design = useProjectStore((s) => activeExterior(s.projects.find((p) => p.id === garden.projectId))?.design);
  return React.useMemo(() => {
    if (!design) return mats;
    const walls = { ...mats.walls };
    for (const w of houseWalls(garden)) {
      if (boundaryOf(garden, w.id).style !== "house") continue;
      const behind = wallBehind(garden, w, rooms);
      walls[w.id] = { ...walls[w.id], lower: exteriorWallMaterial(behind ? wallOf(design, behind.roomId, behind.wall) : design.wall, false), upper: null, split: null, span: null, rail: null, railBars: [] };
    }
    return { ...mats, walls };
  }, [design, garden, rooms, mats]);
}

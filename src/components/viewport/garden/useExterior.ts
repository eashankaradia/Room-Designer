"use client";

import * as React from "react";
import type * as THREE from "three";
import type { ExteriorDesign, HouseFacing, Room, WallId } from "@/lib/types";
import { activeExterior, mainStretch, stretchesOf, wayOut } from "@/lib/exterior/design";
import { boundaryOf, isGarden } from "@/lib/garden/boundaries";
import { outsideFinish, wallBehind } from "@/lib/garden/outside";
import { storeyHeights } from "@/lib/house";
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
  const floor = useProjectStore((s) => (design?.splitCm === undefined ? 0 : (storeyHeights(s.rooms.filter((r) => r.projectId === room.projectId && !isGarden(r))).get(room.house.level) ?? 0)));
  const { level } = room.house;
  const top = floor + room.ceilingHeightCm;
  const ids = houseWalls(room).map((w) => `${w.id}:${wayOut(w)}`).join();
  return React.useMemo(() => {
    if (!design) return mats;
    const exteriors = Object.fromEntries(ids.split(",").map((x) => x.split(":") as [WallId, HouseFacing]).map(([id, way]) => [id, exteriorWallMaterial(mainStretch(stretchesOf(design, room.id, id, { level, way, y0: floor, y1: top })).wall, false)])) as Record<WallId, THREE.MeshStandardMaterial>;
    return { ...mats, exterior: exteriorWallMaterial(design.wall, false), exteriors };
  }, [design, ids, room.id, level, floor, top, mats]);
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
      // the house faces into the garden here
      const way = wayOut({ normal: { x: -w.normal.x, z: -w.normal.z } });
      const [low, high] = stretchesOf(design, behind?.roomId ?? "", behind?.wall ?? "", { level: garden.house.level, way, y0: 0, y1: garden.ceilingHeightCm });
      walls[w.id] = { ...walls[w.id], lower: exteriorWallMaterial(low.wall, false), upper: high ? exteriorWallMaterial(high.wall, false) : null, split: high ? high.from : null, span: null, rail: null, railBars: [] };
    }
    return { ...mats, walls };
  }, [design, garden, rooms, mats]);
}

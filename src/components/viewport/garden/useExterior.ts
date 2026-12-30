"use client";

import * as React from "react";
import type { ExteriorDesign, Room } from "@/lib/types";
import { activeExterior, wallOf } from "@/lib/exterior/design";
import { boundaryOf, isGarden } from "@/lib/garden/boundaries";
import { outsideFinish, wallBehind } from "@/lib/garden/outside";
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

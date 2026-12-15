"use client";

import { ARCHITECTURE_CATEGORIES, placementFromPreset, type FurniturePreset } from "@/lib/furniture/catalog";
import { mountTvOnWall, nearestUnit, standTv } from "@/lib/furniture/tvMount";
import { useProjectStore } from "@/lib/store/projectStore";
import { useUIStore } from "@/lib/store/uiStore";

/** Place a library piece in the active room and select it. */
export function useAddFurniture() {
  return (preset: FurniturePreset) => {
    const { rooms, activeRoomId, addFurniture, addArchitecturePiece } = useProjectStore.getState();
    const room = rooms.find((r) => r.id === activeRoomId);
    if (!room) return;
    let item = placementFromPreset(preset, room);
    // TVs go straight onto the wall above the TV unit, or onto the unit, when there is one
    if (item.category === "tv" && (item.params.tvMount === "wall" || nearestUnit(item, room))) {
      item = { ...item, ...(item.params.tvMount === "wall" ? mountTvOnWall(item, room) : standTv(item, room)).patch };
    }
    // staircases run floor to ceiling
    if (item.category === "staircase") item = { ...item, heightCm: room.ceilingHeightCm };
    if (ARCHITECTURE_CATEGORIES.has(item.category)) addArchitecturePiece(room.id, item);
    else addFurniture(room.id, item);
    const ui = useUIStore.getState();
    ui.setShowFurniture(true);
    ui.setGizmo("move");
    ui.select({ kind: "furniture", id: item.id });
  };
}

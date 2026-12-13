"use client";

import { placementFromPreset, type FurniturePreset } from "@/lib/furniture/catalog";
import { useProjectStore } from "@/lib/store/projectStore";
import { useUIStore } from "@/lib/store/uiStore";

/** Place a library piece in the active room and select it. */
export function useAddFurniture() {
  return (preset: FurniturePreset) => {
    const { rooms, activeRoomId, addFurniture } = useProjectStore.getState();
    const room = rooms.find((r) => r.id === activeRoomId);
    if (!room) return;
    const item = placementFromPreset(preset, room);
    addFurniture(room.id, item);
    const ui = useUIStore.getState();
    ui.setShowFurniture(true);
    ui.setGizmo("move");
    ui.select({ kind: "furniture", id: item.id });
  };
}

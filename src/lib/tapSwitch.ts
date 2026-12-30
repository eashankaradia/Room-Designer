import { monitorLayout } from "./furniture/screens";
import { isOn, powerOf, switched } from "./furniture/switches";
import { isLight, isShining } from "./lighting";
import { isViewOnly } from "./share/viewOnly";
import { useProjectStore } from "./store/projectStore";
import { useUIStore } from "./store/uiStore";
import type { FurniturePlacement } from "./types";

/*
 * Only looking round a room (on a view-only link, or with the buttons hidden),
 * a tap on a light or a screen works its switch.
 */

/** Only looking round: on a view-only link, or with the buttons hidden. A tap then works lights and screens. */
export const justLooking = () => {
  const ui = useUIStore.getState();
  return !ui.live && (isViewOnly() || ui.controlsHidden);
};

type Piece = Pick<FurniturePlacement, "category" | "params" | "widthCm" | "depthCm" | "heightCm"> & Partial<Pick<FurniturePlacement, "modelKind">>;

/** Which switch of this piece a tap `upCm` above its foot works, if it has one. A monitor and the light bar on it have one each. */
export function switchAt(p: Piece, upCm = 0): "power" | "light" | null {
  const light = isLight(p);
  if (!powerOf(p)) return light ? "light" : null;
  if (!light || p.category !== "monitor") return "power";
  const { glass } = monitorLayout(p);
  return upCm > glass.y + glass.h / 2 ? "light" : "power";
}

/** Work the switch of one piece. False if it has none. */
export function tapSwitch(roomId: string, id: string, upCm?: number): boolean {
  const s = useProjectStore.getState();
  const room = s.rooms.find((r) => r.id === roomId);
  const p = room?.furniture.find((f) => f.id === id);
  const which = p && switchAt(p, upCm);
  if (!room || !which) return false;
  if (which === "light") s.switchLights(roomId, id, !isShining(p, room.lighting), true);
  else s.updateFurniture(roomId, id, { params: switched(p, !isOn(p)) });
  return true;
}

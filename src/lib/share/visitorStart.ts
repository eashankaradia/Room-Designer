import { isGarden } from "../garden/boundaries";
import { isLight, switchLights } from "../lighting";
import { apertures } from "../realisticLight";
import { useProjectStore } from "../store/projectStore";
import { useUIStore } from "../store/uiStore";
import type { DesignContent, Room, WindowDressing } from "../types";

/** How a shared link looks when it's first opened. Nothing here is saved: the owner's rooms stay as they left them. */

const lightsOn = <T extends Pick<DesignContent, "furniture" | "lighting">>(c: T): T => ({ ...c, ...switchLights(c.furniture, c.lighting, null, true) });

const drawnBack = (d: WindowDressing): WindowDressing => ({ ...d, closedPct: 0, ...(d.blind ? { blind: drawnBack(d.blind) } : {}) });

/** Every light on, in every design, and every curtain and blind open. */
export function brightRoom(room: Room): Room {
  return {
    ...lightsOn(room),
    designs: room.designs.map(lightsOn),
    features: room.features.map((f) => ((f.type === "window" || f.type === "bayWindow") && f.dressing ? { ...f, dressing: drawnBack(f.dressing) } : f)),
  };
}

/** Is there anything to light the room by? With realistic lighting, a room with nothing is black. */
export const hasLight = (room: Room): boolean => isGarden(room) || room.furniture.some(isLight) || (room.lighting.daylight > 0 && apertures(room).length > 0);

/**
 * Start a visitor with realistic lighting on and measurements off. A room with nothing
 * to light it opens in the plain view instead of black, until the visitor picks for
 * themselves. Returns a function that stops following the room on screen.
 */
export function startVisitorView(): () => void {
  const ui = useUIStore.getState;
  const onScreen = () => {
    const s = useProjectStore.getState();
    return s.rooms.find((r) => r.id === s.activeRoomId);
  };
  const fits = () => {
    const room = onScreen();
    return !room || hasLight(room);
  };
  let chosen = fits();
  ui().updateSettings({ realisticLighting: chosen, showDimensions: false });
  return useProjectStore.subscribe((s, prev) => {
    if (s.activeRoomId === prev.activeRoomId || ui().settings.realisticLighting !== chosen) return;
    const next = fits();
    if (next === chosen) return;
    chosen = next;
    ui().updateSettings({ realisticLighting: next });
  });
}

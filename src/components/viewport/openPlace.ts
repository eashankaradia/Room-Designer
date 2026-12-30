import type { Room } from "@/lib/types";
import { useProjectStore } from "@/lib/store/projectStore";
import { useUIStore, type Selection } from "@/lib/store/uiStore";

type Vec = [number, number, number];

/** Open an outdoor place in 3D with something in it selected, seen from this spot (metres from its middle). */
export function openPlace(place: Room, what: Selection, position: Vec, target: Vec, zoom?: number) {
  const ui = useUIStore.getState();
  ui.goToView({ id: "", name: "", mode: "orbit", projection: ui.projection, position, target, zoom, createdAt: "" });
  useProjectStore.getState().setActiveRoom(place.id);
  ui.select(what);
}

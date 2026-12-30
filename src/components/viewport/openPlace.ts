import type * as THREE from "three";
import type { Room } from "@/lib/types";
import { pointAcross } from "@/lib/garden/wholeOutside";
import { useProjectStore } from "@/lib/store/projectStore";
import { useUIStore, type Selection } from "@/lib/store/uiStore";

type Vec = [number, number, number];

/** Open an outdoor place in 3D with something in it selected, seen from this spot (metres from its middle). */
export function openPlace(place: Room, what: Selection, position: Vec, target: Vec, zoom?: number, mode: "orbit" | "dollhouse" | "top" = "orbit") {
  const ui = useUIStore.getState();
  ui.goToView({ id: "", name: "", mode, projection: ui.projection, position, target, zoom, createdAt: "" });
  useProjectStore.getState().setActiveRoom(place.id);
  ui.select(what);
}

/** Open another room of the floor that is all being shown, with something in it selected, without the view moving. */
export function openBeside(get: () => { camera: THREE.Camera; controls: unknown }, from: Room, to: Room, what: Selection) {
  const { camera, controls } = get();
  const target = (controls as { target?: THREE.Vector3 } | null)?.target;
  const ui = useUIStore.getState();
  if (!target || ui.viewMode === "house" || ui.viewMode === "plan" || ui.viewMode === "walk") return;
  // pieces chosen together, and walls hidden by hand, belong to the room being left
  ui.setPicking(false);
  ui.setPicked([]);
  ui.showAllWalls();
  openPlace(to, what, pointAcross(from, to, camera.position.toArray()), pointAcross(from, to, target.toArray()), (camera as THREE.OrthographicCamera).zoom, ui.viewMode);
}

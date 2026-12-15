import type { Room, SavedView, WallId } from "@/lib/types";
import { useUIStore } from "@/lib/store/uiStore";
import { flatWallView, viewSize } from "@/lib/views";

/** Look at a wall flat, straight on, remembering the current camera to come back to. */
export async function openWallFlat(room: Room, wall: WallId) {
  const view = flatWallView(room, wall, viewSize());
  if (!view) return;
  const ui = useUIStore.getState();
  let back: SavedView | null = null;
  if (!ui.wallFlat && ui.viewMode !== "plan" && ui.viewMode !== "house") {
    const { currentCamera } = await import("./Viewport3D");
    const cam = currentCamera();
    if (cam) back = { id: "back", name: "Before the flat wall", mode: ui.viewMode, projection: ui.projection, ...cam, createdAt: new Date().toISOString() };
  }
  useUIStore.getState().openWallView(wall, view, back);
}

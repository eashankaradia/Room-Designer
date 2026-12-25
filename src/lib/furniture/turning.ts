import type { FurniturePlacement } from "../types";
import { useProjectStore } from "../store/projectStore";
import { useUIStore } from "../store/uiStore";

/** Show a piece at an angle while it is being turned, without saving it. */
export function previewTurn(item: FurniturePlacement, rotationDeg: number) {
  useUIStore.getState().setPreview({ id: item.id, xCm: item.xCm, zCm: item.zCm, elevationCm: item.elevationCm, rotationDeg });
}

/** Let go: save the angle on screen, as one step to undo. */
export function commitTurn(roomId: string, id: string) {
  const { preview, setPreview } = useUIStore.getState();
  if (preview?.id !== id) return;
  setPreview(null);
  const was = useProjectStore.getState().rooms.find((r) => r.id === roomId)?.furniture.find((f) => f.id === id);
  if (was && was.rotationDeg !== preview.rotationDeg) useProjectStore.getState().updateFurniture(roomId, id, { rotationDeg: preview.rotationDeg });
}

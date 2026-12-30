import { together } from "@/lib/furniture/groups";
import { useProjectStore } from "@/lib/store/projectStore";
import { useUIStore } from "@/lib/store/uiStore";

/** Copy and delete the selected piece with everything that goes with it: its group, or those chosen together. */

const allOf = (roomId: string, id: string) => together(useProjectStore.getState().rooms.find((r) => r.id === roomId)?.furniture ?? [], id, useUIStore.getState().picked);

export function duplicateTogether(roomId: string, id: string) {
  const store = useProjectStore.getState();
  const ui = useUIStore.getState();
  const all = allOf(roomId, id);
  if (all.length < 2) {
    const copy = store.duplicateFurniture(roomId, id);
    if (copy) ui.select({ kind: "furniture", id: copy });
    return;
  }
  const copies = store.duplicateMany(roomId, all.map((f) => f.id));
  if (!copies.length) return;
  ui.setPicking(false);
  ui.setPicked([]);
  ui.select({ kind: "furniture", id: copies[0] });
}

export function deleteTogether(roomId: string, id: string) {
  const store = useProjectStore.getState();
  const all = allOf(roomId, id);
  if (all.length < 2) store.deleteFurniture(roomId, id);
  else store.deleteMany(roomId, all.map((f) => f.id));
}

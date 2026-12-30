import * as React from "react";
import type { Room } from "@/lib/types";
import { isGarden } from "@/lib/garden/boundaries";
import { hasMoreOutside } from "@/lib/garden/wholeOutside";
import { useProjectStore } from "@/lib/store/projectStore";
import { useUIStore } from "@/lib/store/uiStore";

/** Could everything outside be shown round this room, and is there anything to show? */
export function useCanShowOutside(room: Room | null | undefined): boolean {
  return useProjectStore((s) => !!room && isGarden(room) && hasMoreOutside(room, s.rooms));
}

/** Is the room's 3D view showing everything outside (see lib/garden/wholeOutside)? */
export function useWholeOutside(room: Room): boolean {
  const can = useCanShowOutside(room);
  const now = useUIStore((s) => s.wholeOutside && s.viewMode === "orbit" && !s.wallFlat);
  // behind the plan or the house view the 3D view rests, and is kept as it was so coming back is instant
  const resting = useUIStore((s) => s.viewMode === "plan" || s.viewMode === "house");
  const [last, setLast] = React.useState(now);
  if (!resting && last !== now) setLast(now);
  return can && (resting ? last : now);
}

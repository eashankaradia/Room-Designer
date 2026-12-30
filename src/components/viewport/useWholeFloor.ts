import * as React from "react";
import type { Room } from "@/lib/types";
import { doorsWithin, floorBacks, floorRooms } from "@/lib/floorView";
import { isGarden } from "@/lib/garden/boundaries";
import { useProjectStore } from "@/lib/store/projectStore";
import { onlyLooking, useUIStore } from "@/lib/store/uiStore";
import type { WholeFloor } from "./houseContext";

/** Is there more of this room's floor to show than the room itself? */
export function useCanShowFloor(room: Room | null | undefined): boolean {
  return useProjectStore((s) => !!room && !isGarden(room) && floorRooms(room, s.rooms).length > 1);
}

/** Is the whole floor being shown round this room, in the 3D and overhead views (see lib/floorView)? */
export function useFloorShown(room: Room): boolean {
  const can = useCanShowFloor(room);
  const now = useUIStore((s) => s.wholeFloor && (s.viewMode === "orbit" || s.viewMode === "dollhouse" || s.viewMode === "top") && !s.wallFlat && !onlyLooking(s));
  // behind the plan or the house view the 3D view rests, and is kept as it was so coming back is instant
  const resting = useUIStore((s) => s.viewMode === "plan" || s.viewMode === "house");
  const [last, setLast] = React.useState(now);
  if (!resting && last !== now) setLast(now);
  return can && (resting ? last : now);
}

/** The floor round this room while it is shown, or null. */
export function useWholeFloorOf(room: Room): WholeFloor | null {
  const shown = useFloorShown(room);
  const all = useProjectStore((s) => s.rooms);
  return React.useMemo(() => {
    if (!shown) return null;
    const rooms = floorRooms(room, all);
    return { rooms, backs: floorBacks(rooms, all), doors: doorsWithin(rooms) };
  }, [shown, room, all]);
}

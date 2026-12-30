"use client";

import * as React from "react";
import { X } from "lucide-react";
import { IconButton } from "@/components/ui";
import type { Room } from "@/lib/types";
import { useProjectStore } from "@/lib/store/projectStore";
import { useUIStore } from "@/lib/store/uiStore";
import { ExteriorPanel } from "./ExteriorPanel";
import { useOutsideRooms } from "./ExteriorView";

/** The outside of the house, for whatever of it was tapped from the 3D view of a garden or drive. */
export function OutsidePanel({ place, className }: { place: Room; className?: string }) {
  const all = useProjectStore((s) => s.rooms);
  const rooms = React.useMemo(() => all.filter((r) => r.projectId === place.projectId), [all, place.projectId]);
  const outside = useOutsideRooms(rooms);
  const picked = useUIStore((s) => s.outsidePick);
  const reach = useUIStore((s) => s.outsideReach);
  const onReach = useUIStore((s) => s.setOutsideReach);
  const select = useUIStore((s) => s.select);
  return (
    <div className={className} data-testid="outside-panel">
      <div className="flex items-center justify-between border-b border-line px-4 py-2">
        <span className="label-caps">Outside of the house</span>
        <IconButton size="sm" label={`Back to ${place.name}`} onClick={() => select(null)}>
          <X className="h-4 w-4" />
        </IconButton>
      </div>
      <ExteriorPanel className="" projectId={place.projectId} rooms={rooms} outside={outside} picked={picked} reach={reach} onReach={onReach} />
    </div>
  );
}

"use client";

import { ChevronLeft, ChevronRight, LayoutGrid, Lock } from "lucide-react";
import { IconButton, cx } from "@/components/ui";
import { useProjectStore } from "@/lib/store/projectStore";
import { useUIStore } from "@/lib/store/uiStore";
import { activeDesign, neighbourDesign } from "@/lib/designs";
import { viewerMay } from "@/lib/share/viewOnly";
import type { Room } from "@/lib/types";
import { DesignOwnerTags } from "../household/Whose";

/**
 * Step through a room's designs with two arrows, or see them all together,
 * wherever the room is shown.
 * Shows nothing until the room has a second design.
 */
export function DesignCycler({ room, className }: { room: Room; className?: string }) {
  const design = activeDesign(room);
  if (room.designs.length < 2 || !design) return null;
  const go = (step: 1 | -1) => {
    const next = neighbourDesign(room, step);
    if (!next) return;
    // a selected piece belongs to the design being left
    if (useProjectStore.getState().activeRoomId === room.id && useUIStore.getState().selection?.kind === "furniture") useUIStore.getState().select(null);
    viewerMay(() => useProjectStore.getState().switchDesign(room.id, next.id));
  };
  return (
    <div role="group" aria-label={`Designs of ${room.name}`} data-testid="design-cycler" className={cx("flex min-w-0 items-center rounded-lg bg-panel/70", className)}>
      <IconButton label={`Previous design of ${room.name}`} onClick={() => go(-1)}>
        <ChevronLeft className="h-4 w-4" />
      </IconButton>
      <span className="flex min-w-0 flex-1 flex-wrap items-center justify-center gap-x-1 py-0.5 text-[12px] text-ink-soft" aria-live="polite">
        <span className="max-w-full truncate font-medium" title={design.name}>{design.name}</span>
        <DesignOwnerTags room={room} design={design} />
        {design.lockedBy && <Lock className="h-3 w-3 shrink-0 text-muted" aria-label="Locked" />}
        <span className="shrink-0 tabular-nums text-muted">
          {room.designs.indexOf(design) + 1}/{room.designs.length}
        </span>
      </span>
      <IconButton label={`Next design of ${room.name}`} onClick={() => go(1)}>
        <ChevronRight className="h-4 w-4" />
      </IconButton>
      <IconButton label={`See all designs of ${room.name} together`} onClick={() => useUIStore.getState().openDesigns(room.id)} data-testid="see-designs">
        <LayoutGrid className="h-4 w-4" />
      </IconButton>
    </div>
  );
}

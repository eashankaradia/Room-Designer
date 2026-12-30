"use client";

import * as React from "react";
import { Select } from "@/components/ui";
import { useActiveRoom, useProjectStore } from "@/lib/store/projectStore";
import { useUIStore } from "@/lib/store/uiStore";
import { activeDesign } from "@/lib/designs";
import { roomOptions } from "@/lib/house";
import { DesignOwnerTags } from "../household/Whose";

/**
 * Says which room (and which of its designs) a panel is changing, and lets you
 * switch room right there. Finishes and lighting belong to a room's design.
 */
export function RoomContextBar({ what }: { what: string }) {
  const room = useActiveRoom();
  const allRooms = useProjectStore((s) => s.rooms);
  if (!room) return null;
  const rooms = allRooms.filter((r) => r.projectId === room.projectId);
  const design = activeDesign(room);
  return (
    <div className="border-b border-line bg-accent-soft/40 px-4 py-3" data-testid="room-context">
      <p className="text-[11.5px] text-ink-soft">
        {what} for <strong className="font-semibold text-ink">{room.name}</strong>
        {room.designs.length > 1 && design && (
          <>
            {" "}in the design <strong className="font-semibold text-ink">{design.name}</strong> <DesignOwnerTags room={room} design={design} className="align-middle" />
          </>
        )}
      </p>
      {rooms.length > 1 && (
        <div className="mt-2">
          <Select
            ariaLabel="Room to edit"
            value={room.id}
            onChange={(id) => {
              useUIStore.getState().select(null);
              useProjectStore.getState().setActiveRoom(id);
            }}
            options={roomOptions(rooms)}
          />
        </div>
      )}
    </div>
  );
}

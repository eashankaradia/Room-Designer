"use client";

import * as React from "react";
import { Switch } from "@/components/ui";
import type { Room } from "@/lib/types";
import { useProjectStore } from "@/lib/store/projectStore";
import { sharedWith } from "@/lib/sharedDoors";
import { OPEN_VALUE, doorsOf, isOpen } from "@/lib/doorways";

/**
 * Every door in the room, open or shut, like the light switches. A door into
 * another room shows that room through it, and lets its light in.
 */
export function DoorSwitches({ room }: { room: Room }) {
  const rooms = useProjectStore((s) => s.rooms);
  const updateFeature = useProjectStore((s) => s.updateFeature);
  const doors = doorsOf(room);
  if (!doors.length) return <p className="text-[11.5px] text-muted">No doors in this room.</p>;
  return (
    <div className="space-y-0.5" data-testid="door-switches">
      {doors.length > 1 && (
        <div className="mb-1 flex gap-1.5">
          <button className="rounded-md border border-line px-2 py-1 text-[11.5px] hover:border-line-strong" onClick={() => doors.forEach((f) => updateFeature(room.id, f.id, { openAngleDeg: OPEN_VALUE(f) }))}>
            Open all
          </button>
          <button className="rounded-md border border-line px-2 py-1 text-[11.5px] hover:border-line-strong" onClick={() => doors.forEach((f) => updateFeature(room.id, f.id, { openAngleDeg: 0 }))}>
            Close all
          </button>
        </div>
      )}
      {doors.map((f) => {
        const next = sharedWith(rooms, room.id, f);
        const open = isOpen(f);
        const where = next ? `To the ${next.name}` : f.type === "door" && f.leadsOutside ? "To outside" : "";
        return (
          <Switch
            key={f.id}
            label={f.label}
            description={[open ? "Open" : "Closed", where].filter(Boolean).join(" · ")}
            checked={open}
            onChange={(o) => updateFeature(room.id, f.id, { openAngleDeg: o ? OPEN_VALUE(f) : 0 })}
          />
        );
      })}
    </div>
  );
}

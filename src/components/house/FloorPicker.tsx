"use client";

import * as React from "react";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { ArrowUpDown, Check } from "lucide-react";
import { IconButton, Select } from "@/components/ui";
import { isGarden } from "@/lib/garden/boundaries";
import { floorChoices, levelName } from "@/lib/house";
import { isViewOnly } from "@/lib/share/viewOnly";
import { useProjectStore } from "@/lib/store/projectStore";
import type { Room } from "@/lib/types";

/** The floors this room can be on, and whether it can move at all. */
function useFloors(room: Room) {
  const allRooms = useProjectStore((s) => s.rooms);
  const houseLocked = useProjectStore((s) => !!s.projects.find((p) => p.id === room.projectId)?.houseLocked);
  const levels = React.useMemo(() => floorChoices(allRooms.filter((r) => r.projectId === room.projectId)), [allRooms, room.projectId]);
  return { levels, houseLocked, locked: houseLocked || isViewOnly() };
}

/** Which floor of the house a room is on; picking another moves it there. Gardens have no floor to pick. */
export function FloorSelect({ room, onMoved, explainLock }: { room: Room; onMoved?: (level: number) => void; explainLock?: boolean }) {
  const { levels, houseLocked, locked } = useFloors(room);
  if (isGarden(room)) return null;
  return (
    <div data-testid="floor-select">
      <Select<string>
        label="Floor of the house"
        value={String(room.house.level)}
        disabled={locked}
        onChange={(v) => {
          useProjectStore.getState().moveRoomToFloor(room.id, Number(v));
          onMoved?.(Number(v));
        }}
        options={levels.map((l) => ({ value: String(l), label: levelName(l) }))}
      />
      {explainLock && houseLocked && <p className="mt-1.5 text-[11.5px] text-muted">Rooms are locked in place. Unlock them with the padlock in the house view.</p>}
    </div>
  );
}

/** A small button that moves a room to another floor, for lists of rooms. */
export function FloorMenu({ room }: { room: Room }) {
  const { levels, houseLocked, locked } = useFloors(room);
  if (isGarden(room)) return null;
  const item = "flex h-9 cursor-pointer items-center gap-2 rounded-md px-2 text-[13px] outline-none data-[highlighted]:bg-panel data-[disabled]:cursor-default data-[disabled]:opacity-50";
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <IconButton size="sm" label="Move to another floor">
          <ArrowUpDown className="h-3.5 w-3.5" />
        </IconButton>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content sideOffset={4} align="end" collisionPadding={8} className="z-50 min-w-[180px] max-w-[260px] rounded-lg border border-line bg-surface p-1 shadow-float">
          <DropdownMenu.Label className="label-caps px-2 pb-1 pt-1.5">Move to</DropdownMenu.Label>
          {levels.map((l) => (
            <DropdownMenu.Item key={l} disabled={locked} onSelect={() => useProjectStore.getState().moveRoomToFloor(room.id, l)} className={item}>
              <span className="w-4">{l === room.house.level && <Check className="h-3.5 w-3.5 text-accent" />}</span>
              {levelName(l)}
            </DropdownMenu.Item>
          ))}
          {houseLocked && <p className="px-2 pb-1.5 pt-1 text-[11.5px] text-muted">Rooms are locked in place. Unlock them with the padlock in the house view.</p>}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

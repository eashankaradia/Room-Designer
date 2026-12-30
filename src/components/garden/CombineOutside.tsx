"use client";

import * as React from "react";
import { Combine } from "lucide-react";
import { Button } from "@/components/ui";
import { currentUserId } from "@/lib/cloud/me";
import { placeNoun } from "@/lib/garden/boundaries";
import { combineLocked, halfOf } from "@/lib/garden/combine";
import { isViewOnly } from "@/lib/share/viewOnly";
import { useProjectStore } from "@/lib/store/projectStore";
import type { Room } from "@/lib/types";

/** Makes a front garden and the driveway beside it one place. Only there when the two meet. */
export function CombineButton({ room, className }: { room: Room; className?: string }) {
  const rooms = useProjectStore((s) => s.rooms);
  const houseLocked = useProjectStore((s) => !!s.projects.find((p) => p.id === room.projectId)?.houseLocked);
  const combineOutside = useProjectStore((s) => s.combineOutside);
  const pair = React.useMemo(() => (room.outside === "frontGarden" || room.outside === "driveway" ? halfOf(room, rooms) : null), [room, rooms]);
  if (!pair || isViewOnly()) return null;
  const { garden, drive } = pair;
  const other = room.id === garden.id ? drive : garden;
  const theirs = combineLocked([garden, drive], currentUserId());
  return (
    <div className={className} data-testid="combine-outside">
      <Button size="sm" className="w-full" disabled={theirs || houseLocked} onClick={() => combineOutside(garden.id, drive)}>
        <Combine className="h-3.5 w-3.5" /> Combine with the {placeNoun(other)}
      </Button>
      <p className="mt-1 text-[11.5px] text-muted">
        {theirs ? "Someone else has locked a design of one of them." : houseLocked ? "Rooms are locked in place. Unlock them in the house view first." : "Makes them one place. Everything stays where it is, and you can undo it."}
      </p>
    </div>
  );
}

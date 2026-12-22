"use client";

import * as React from "react";
import type { Room } from "@/lib/types";
import { useProjectStore } from "@/lib/store/projectStore";
import { useUIStore } from "@/lib/store/uiStore";
import { daylightSetup, type Glow } from "@/lib/realisticLight";
import { doorwayBounce, doorwaysOf, type Doorway } from "@/lib/doorways";

/** The doorways from this room into the next rooms, with how much of each room's light comes through. */
export function useDoorways(room: Room): Doorway[] {
  const rooms = useProjectStore((s) => s.rooms);
  const sky = useUIStore((s) => s.settings.sky);
  return React.useMemo(() => {
    if (!room.features.some((f) => f.sharedId || f.type === "window")) return [];
    return doorwaysOf(room, rooms, daylightSetup(room, room.lighting, sky));
  }, [room, rooms, sky]);
}

/** Light from the next rooms, for the light map and the realistic room: glowing doorways and their even bounce (lux). */
export function useDoorwayGlow(room: Room): { glows: Glow[]; bounce: number; key: string } {
  const doorways = useDoorways(room);
  return React.useMemo(() => {
    const glows = doorways
      .filter((d) => d.transmission > 0 && d.glow.luminance > 0)
      .map((d) => ({ wall: d.feature.wall, rect: d.rect, luminance: d.glow.luminance, transmission: d.transmission }));
    const bounce = doorwayBounce(room, doorways);
    return { glows, bounce, key: JSON.stringify([glows, Math.round(bounce * 100)]) };
  }, [doorways, room]);
}

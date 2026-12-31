"use client";

import * as React from "react";
import { useThree } from "@react-three/fiber";
import type { FurniturePlacement, Room } from "@/lib/types";
import { CANDELA_TO_SCENE, effectiveLevel, isLight, kelvinToHex, lightOf, pointCandela } from "@/lib/lighting";
import { houseRect } from "@/lib/house";
import { isGarden } from "@/lib/garden/boundaries";
import { CM_PER_UNIT } from "@/lib/units";
import { touchShadows } from "../viewport/redraw";

/** Time between pictures (ms) of the whole house while its day plays: there is much more to draw than in one room. */
const EVERY_MS = 55;
/** The sun's shadows of the whole house are drawn again only every so many pictures. */
const SHADOWS_EVERY = 12;

/** Keeps the whole house moving, with one clock for the people in all its rooms. */
export function HouseClock() {
  const get = useThree((s) => s.get);
  React.useEffect(() => {
    let n = 0;
    let timer: ReturnType<typeof setTimeout>;
    let due = performance.now();
    const go = () => {
      n += 1;
      if (n % SHADOWS_EVERY === 0) touchShadows();
      get().invalidate();
      // a device that is late gets as long again to rest
      const late = Math.max(0, performance.now() - due);
      const wait = EVERY_MS + Math.min(150, late);
      due = performance.now() + wait;
      timer = setTimeout(go, wait);
    };
    go();
    return () => clearTimeout(timer);
  }, [get]);
  return null;
}

/** Most rooms that can have their lights on at once in the picture of the whole house. */
const MOST = 8;

interface RoomLight {
  lumens: number;
  kelvin: number;
}
function lightIn(room: Room): RoomLight {
  let lumens = 0;
  let warm = 0;
  for (const f of room.furniture) {
    if (!isLight(f)) continue;
    const lm = lightOf(f).lumens * effectiveLevel(f, room.lighting);
    lumens += lm;
    warm += lm * lightOf(f).kelvin;
  }
  return { lumens, kelvin: lumens ? warm / lumens : 2700 };
}

/** The lamps that are on in the home, as bright as they are dimmed to: what the eye adjusts to at night. */
export function houseLights(rooms: Room[]): FurniturePlacement[] {
  return rooms.flatMap((r) => r.furniture.filter(isLight).map((f) => ({ ...f, light: { ...lightOf(f), lumens: lightOf(f).lumens * effectiveLevel(f, r.lighting) } })));
}

/**
 * One light for each room of the house whose lamps are on. The house has many
 * more lamps than a phone could light it with, and they go on and off as its
 * day plays, which would build every shader again: these are always there, at no
 * brightness when the room is dark or on a floor that isn't the one looked at.
 */
export function HouseLamps({ rooms, storeys, floor }: { rooms: Room[]; storeys: Map<number, number>; floor: number | null }) {
  const indoor = rooms.filter((r) => !isGarden(r) && r.furniture.some(isLight));
  const count = Math.min(MOST, indoor.length);
  const lit = indoor.map((room) => ({ room, light: floor === null || room.house.level === floor ? lightIn(room) : { lumens: 0, kelvin: 2700 } }));
  // each room keeps its own light as long as there are enough to go round
  const shown = lit.length <= MOST ? lit : [...lit].sort((a, b) => b.light.lumens - a.light.lumens).slice(0, MOST);
  return (
    <>
      {Array.from({ length: count }, (_, i) => {
        const { room, light } = shown[i];
        const r = houseRect(room);
        const reach = Math.hypot(r.x1 - r.x0, r.z1 - r.z0) / 2 / CM_PER_UNIT;
        return (
          <pointLight
            key={i}
            position={[(r.x0 + r.x1) / 2 / CM_PER_UNIT, ((floor === null ? (storeys.get(room.house.level) ?? 0) : 0) + room.ceilingHeightCm * 0.8) / CM_PER_UNIT, (r.z0 + r.z1) / 2 / CM_PER_UNIT]}
            color={kelvinToHex(light.kelvin)}
            intensity={pointCandela(Math.min(4000, light.lumens)) * CANDELA_TO_SCENE}
            // no further than its own walls, which cast no shadows here
            distance={reach * 1.5}
            decay={1.4}
          />
        );
      })}
    </>
  );
}

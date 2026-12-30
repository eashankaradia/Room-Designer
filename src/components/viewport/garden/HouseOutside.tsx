"use client";

import * as React from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import type { Room } from "@/lib/types";
import { CM_PER_UNIT } from "@/lib/units";
import { useShownRooms } from "@/lib/live/liveStore";
import { useUIStore } from "@/lib/store/uiStore";
import { placeNextTo, sameMoment } from "@/lib/doorways";
import { gardensTogether, houseFromOutside, houseInRoom, beforeAll, inTheWay, keepInView, realHouseSides } from "@/lib/garden/outside";
import { useExterior } from "./useExterior";
import { SHADOW_ONLY_LAYER } from "../cutaway";
import { HouseRoomContext, type HouseRoomContextValue } from "../houseContext";
import { LightingContext } from "../lightingContext";
import { RoomScene } from "../RoomScene";
import { buildHouse, houseFootprint, houseShadow, showParts } from "./buildHouse";

/**
 * What is around a garden: the outside of the house and the gardens that join
 * on to it. Drawn beside the garden's own scene, in metres from its centre.
 */
export function GardenSurroundings({ garden }: { garden: Room }) {
  const rooms = useShownRooms();
  const gardens = React.useMemo(() => gardensTogether(garden, rooms), [garden, rooms]);
  return (
    <>
      <HouseOutside from={garden} gardens={gardens} open />
      {gardens.slice(1).map((g) => (
        <GardenBeside key={g.id} from={garden} garden={g} cutaway />
      ))}
    </>
  );
}

const noop = () => {};

/** Another garden, drawn where it is from the centre of `from`. Only to look at. Without `cutaway` it is seen from indoors, and leaves its house wall to HouseOutside. */
export function GardenBeside({ from, garden, cutaway = false }: { from: Room; garden: Room; cutaway?: boolean }) {
  const place = React.useMemo(() => placeNextTo(from, garden), [from, garden]);
  const lighting = React.useMemo(() => ({ room: sameMoment(garden.lighting, from.lighting), shadowIds: new Set<string>() }), [garden.lighting, from.lighting]);
  const house = React.useMemo<HouseRoomContextValue>(() => ({ onOpen: noop, lit: true, viewFrom: from.id, cutaway, houseDrawn: !cutaway }), [from.id, cutaway]);
  return (
    <group position={[place.x / CM_PER_UNIT, 0, place.z / CM_PER_UNIT]} rotation={[0, (place.turnDeg * Math.PI) / 180, 0]}>
      <HouseRoomContext.Provider value={house}>
        <LightingContext.Provider value={lighting}>
          <RoomScene room={garden} />
        </LightingContext.Provider>
      </HouseRoomContext.Provider>
    </group>
  );
}

const footprintMaterial = new THREE.MeshStandardMaterial({ color: "#8d8880", roughness: 1 });
const shadowMaterial = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, shadowSide: THREE.DoubleSide });
const _eye = new THREE.Vector3();

/**
 * The outside of the house, placed round the centre of `from`. You only ever
 * see the walls you are in front of. With `open`, a part of the house that
 * comes between you and the garden as you turn it steps out of the way, leaving
 * its floor; without it, all of the house wall is drawn here, even where a
 * garden has a house wall of its own. Seen from a room, whose floor is at
 * `indoorsAt` (cm above the ground floor), roofs that high are only there from
 * underneath: from above you look into the room through them. `panes` are the
 * middles of the windows it's seen through (world); what comes before the glass
 * on the way to them, such as the back of the room you look in from, isn't outside.
 */
export function HouseOutside({ from, gardens, open = false, indoorsAt = Infinity, panes }: { from: Room; gardens: Room[]; open?: boolean; indoorsAt?: number; panes?: { of: string; now: (camera: THREE.Camera) => THREE.Vector3[] } }) {
  const rooms = useShownRooms();
  const outside = React.useMemo(() => houseFromOutside(rooms, gardens, !open), [rooms, gardens, open]);
  // furniture moving about indoors changes nothing out here
  const design = useExterior(from.projectId);
  const key = JSON.stringify([outside.map((r) => [r.floor, r.top, r.under, r.edge, r.room.id, r.walls.map((w) => [w.wall.id, w.x0, w.x1, w.y0, w.y1, w.gaps, w.features, w.rails])]), design]);
  const house = React.useMemo(() => ({ ...buildHouse(outside, design), shadow: houseShadow(outside, design), footprint: houseFootprint(outside) }), [key]); // eslint-disable-line react-hooks/exhaustive-deps
  React.useEffect(
    () => () => {
      house.meshes.forEach((m) => m.geometry.dispose());
      house.shadow?.dispose();
      house.footprint?.dispose();
    },
    [house],
  );
  const real = React.useMemo(() => (open ? realHouseSides(from, rooms) : null), [open, from, rooms]);
  const targets = React.useMemo(() => keepInView(from), [from]);
  const ref = React.useRef<THREE.Group>(null);
  const was = React.useRef<{ house: unknown; shown: string }>({ house: null, shown: "" });
  useFrame(({ camera }) => {
    if (!ref.current) return;
    const eye = ref.current.worldToLocal(_eye.copy(camera.position));
    const ui = useUIStore.getState();
    const clear = open && ((ui.cutaway && (ui.viewMode === "orbit" || ui.viewMode === "dollhouse")) || !!ui.wallFlat);
    const blocks = new Map(clear ? outside.map((r) => [r.room.id, inTheWay(r, eye, targets)] as const) : []);
    const at = panes?.now(camera).map((q) => ref.current!.worldToLocal(q));
    const nearer = new Set(at?.length ? outside.filter((r) => r.room.id !== panes!.of && beforeAll(r, eye, at)).map((r) => r.room.id) : []);
    // hiding a side of the garden by hand hides the walls of the house that stand there
    const byHand = new Set(ui.hiddenWalls.flatMap((id) => real?.get(id) ?? []).map((w) => `${w.roomId}/${w.wall}`));
    const shown = house.parts.map(({ room, wall, roofOver }) => {
      if (nearer.has(room.room.id) || roofOver?.some((id) => nearer.has(id) || blocks.get(id))) return false;
      if (wall) {
        if (byHand.has(`${room.room.id}/${wall.wall.id}`)) return false;
        const { a, normal } = wall.wall;
        if ((eye.x - a.x) * normal.x + (eye.z - a.z) * normal.z > -wall.thick) return false;
        if (at?.length && !at.some((q) => (q.x - a.x) * normal.x + (q.z - a.z) * normal.z < -wall.thick - 1)) return false;
      } else if (room.floor >= indoorsAt && eye.y > room.floor + room.top) return false;
      // a room goes with whatever stands on it
      return ![room.room.id, ...room.over].some((id) => blocks.get(id));
    });
    const now = shown.map(Number).join("");
    if (was.current.house === house && was.current.shown === now) return;
    was.current = { house, shown: now };
    showParts(house.meshes, shown);
  });
  const at = houseInRoom(from);
  if (!house.parts.length) return null;
  return (
    <group scale={1 / CM_PER_UNIT} position={[-from.lengthCm / 200, 0, -from.widthCm / 200]}>
      <group ref={ref} name="house-outside" position={[at.x, 0, at.z]} rotation={[0, (at.turnDeg * Math.PI) / 180, 0]}>
        {house.meshes.map((m, i) => (
          <mesh key={i} geometry={m.geometry} material={m.material} receiveShadow frustumCulled={false} raycast={() => null} />
        ))}
        {house.footprint && <mesh geometry={house.footprint} material={footprintMaterial} receiveShadow raycast={() => null} />}
        {house.shadow && <mesh ref={(m) => void m?.layers.set(SHADOW_ONLY_LAYER)} geometry={house.shadow} material={shadowMaterial} castShadow raycast={() => null} />}
      </group>
    </group>
  );
}

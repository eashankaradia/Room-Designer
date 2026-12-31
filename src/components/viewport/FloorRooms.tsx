"use client";

import * as React from "react";
import { useThree } from "@react-three/fiber";
import type { Room } from "@/lib/types";
import { HouseLamps } from "@/components/live/HouseLife";
import { houseInRoom } from "@/lib/garden/outside";
import { CM_PER_UNIT } from "@/lib/units";
import { sameMoment } from "@/lib/doorways";
import { drawnAt, wallsAgainst } from "@/lib/floorView";
import { useUIStore, type Selection } from "@/lib/store/uiStore";
import { HouseRoomContext, WholeFloorContext, type HouseRoomContextValue, type WholeFloor } from "./houseContext";
import { LightingContext } from "./lightingContext";
import { openBeside } from "./openPlace";
import { RoomScene } from "./RoomScene";
import { SceneLabel } from "./SceneLabel";

/**
 * Every room of a floor, in metres from the middle of the open one (see lib/floorView). They are all in one list, so opening
 * another of them only changes which one is open: nothing is built again.
 */
export function FloorRooms({ open, floor }: { open: Room; floor: WholeFloor }) {
  return (
    <WholeFloorContext.Provider value={floor}>
      <FloorLamps open={open} rooms={floor.rooms} />
      {floor.rooms.map((r) => <FloorRoom key={r.id} room={r.id === open.id ? open : r} open={open} />)}
    </WholeFloorContext.Provider>
  );
}

/** One light for each room with lamps, placed from the middle of the open one. */
function FloorLamps({ open, rooms }: { open: Room; rooms: Room[] }) {
  const at = houseInRoom(open);
  return (
    <group position={[(at.x - open.lengthCm / 2) / CM_PER_UNIT, 0, (at.z - open.widthCm / 2) / CM_PER_UNIT]} rotation={[0, (at.turnDeg * Math.PI) / 180, 0]}>
      <HouseLamps rooms={rooms} storeys={NO_STOREYS} floor={open.house.level} />
    </group>
  );
}
const NO_STOREYS = new Map<number, number>();

const noop = () => {};

function FloorRoom({ room, open }: { room: Room; open: Room }) {
  const beside = room.id !== open.id;
  const get = useThree((s) => s.get);
  const here = useOpenLighting();
  const at = drawnAt(open, room);
  // only what decides where things are, so furniture moving about in the open room leaves the others alone
  const against = JSON.stringify(beside ? [...wallsAgainst(open, room)] : []);
  const low = React.useMemo(() => new Set<string>(JSON.parse(against)), [against]);
  const latest = React.useRef({ room, open });
  React.useLayoutEffect(() => void (latest.current = { room, open }));
  const onPick = React.useCallback((what: Selection) => openBeside(get, latest.current.open, latest.current.room, what), [get]);
  const house = React.useMemo<HouseRoomContextValue | null>(() => (beside ? { onOpen: noop, onPick, cutaway: true, floor: low, stairs: "alone" } : null), [beside, onPick, low]);
  const moment = JSON.stringify(beside ? sameMoment(room.lighting, open.lighting) : null);
  const lighting = React.useMemo(() => ({ room: JSON.parse(moment), shadowIds: new Set<string>() }), [moment]);
  return (
    <group position={at.position} rotation={[0, at.turn, 0]}>
      <HouseRoomContext.Provider value={house}>
        <LightingContext.Provider value={beside ? lighting : here}>
          <Scene room={room} />
        </LightingContext.Provider>
      </HouseRoomContext.Provider>
      <RoomName room={room} hidden={!beside} />
    </group>
  );
}

const Scene = React.memo(RoomScene);
const useOpenLighting = () => React.useContext(LightingContext);

/** What a room beside the open one is called. */
function RoomName({ room, hidden }: { room: Room; hidden: boolean }) {
  const on = useUIStore((s) => s.settings.showDimensions && !hidden);
  return (
    <SceneLabel position={[0, 0.02, 0]} zIndex={18} style={{ pointerEvents: "none", display: on ? undefined : "none" }}>
      <div data-testid="floor-room-name" className="whitespace-nowrap rounded-full border border-line bg-surface/85 px-2 py-0.5 text-[11px] font-medium text-ink-soft shadow-soft">
        {room.name}
      </div>
    </SceneLabel>
  );
}


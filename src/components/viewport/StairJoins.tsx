"use client";

import * as React from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { MeshPortalMaterial } from "@react-three/drei";
import type { Room, Stairwell } from "@/lib/types";
import { CM_PER_UNIT } from "@/lib/units";
import { CANDELA_TO_SCENE } from "@/lib/lighting";
import { bounceLux, emittersOf } from "@/lib/lightMap";
import { daylightBounce, daylightSetup } from "@/lib/realisticLight";
import { sameMoment, setupFor } from "@/lib/doorways";
import { distToSegment, type Pt } from "@/lib/geometry/shape";
import { wallFrame, wallToPlan } from "@/lib/geometry/room";
import { cutsIn, landingRail } from "@/lib/stairwells";
import { stairLayout } from "@/lib/furniture/stairs";
import { useShownRooms } from "@/lib/live/liveStore";
import { useUIStore } from "@/lib/store/uiStore";
import { HouseRoomContext, RoomRootContext, SceneRoomContext, useHouseRoom, useWholeFloor, WholeFloorContext, type HouseRoomContextValue } from "./houseContext";
import { LightingContext, OUTDOOR_GROUND } from "./lightingContext";
import { RoomScene, useFloorSurface, wallHidden } from "./RoomScene";
import { Studio } from "./Studio";
import { EaseLights } from "./EaseLights";
import { SmoothPortal } from "./redraw";
import { STAIR_PANE } from "./portals";
import { outdoorColours } from "./Viewport3D";
import { outdoorState } from "./garden/OutdoorLight";
import { flatPieces, upright } from "./flatPieces";
import { surfaceMaterial } from "./surfaceMaterials";
import { FurnitureModel } from "./furniture/models";
import { Rails, StairRail, usePostMaterial } from "./furniture/StairRail";

/**
 * What joins a staircase to the floor above, in the room's centimetres. The
 * opening itself is cut out of the floor, the slab and the ceiling (RoomScene);
 * here are its lined sides, the last riser, the rail round it, and the other
 * floor seen through it.
 *
 * With the whole house drawn both floors are simply there. A room on its own
 * has only its own floor, so the opening is a pane onto a scene of the rooms
 * at the other end of the stairs, as its doorways are (NextDoor).
 */
export function StairJoins({ room }: { room: Room }) {
  const house = useHouseRoom();
  const { up, down } = room.wells ?? { up: [], down: [] };
  if (!up.length && !down.length) return null;
  const how = house ? house.stairs : "alone";
  return (
    <group name="stair-joins">
      {up.map((w) => (
        <React.Fragment key={w.stair.id}>
          <LandingRail room={room} w={w} />
          {how === "alone" && !house?.away && <FromAbove room={room} w={w} />}
          {!how && <Dark room={room} w={w} y={-0.3} facingUp />}
        </React.Fragment>
      ))}
      {down.map((w) => (
        <React.Fragment key={w.stair.id}>
          {how === "whole" && <WellTrim room={room} w={w} />}
          {how === "alone" && !house && <FromBelow room={room} w={w} />}
          {!how && <Dark room={room} w={w} y={room.ceilingHeightCm + 0.3} facingUp={false} />}
        </React.Fragment>
      ))}
    </group>
  );
}

function useGeometry(build: () => THREE.BufferGeometry, key: string) {
  const g = React.useMemo(() => build(), [key]); // eslint-disable-line react-hooks/exhaustive-deps
  React.useEffect(() => () => g.dispose(), [g]);
  return g;
}
function useMaterial<T extends THREE.Material>(make: () => T, key: string) {
  const m = React.useMemo(() => make(), [key]); // eslint-disable-line react-hooks/exhaustive-deps
  React.useEffect(() => () => m.dispose(), [m]);
  return m;
}

const darkMaterial = new THREE.MeshStandardMaterial({ color: "#6f675e", roughness: 1 });
/** Through an opening that is itself only seen from another room: dim, as beyond a door that leads nowhere. */
function Dark({ room, w, y, facingUp }: { room: Room; w: Stairwell; y: number; facingUp: boolean }) {
  const g = useGeometry(() => flatPieces(cutsIn(room, w.parts), y, facingUp), JSON.stringify([w.parts, y]));
  return <mesh geometry={g} material={darkMaterial} raycast={() => null} />;
}

/** The rail round the opening upstairs, in the same look as the stairs' own, on a flat board along the edge. */
function LandingRail({ room, w }: { room: Room; w: Stairwell }) {
  const posts = usePostMaterial(w.stair);
  const key = JSON.stringify([room.lengthCm, room.widthCm, room.shape, w.outline, w.arrival, w.stair.params]);
  const layout = React.useMemo(() => landingRail(room, w), [key]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!layout.banisters.length) return null;
  return (
    <group>
      <Rails layout={layout} p={w.stair} posts={posts} />
      {layout.banisters.map((r, i) => {
        const s = (r.s0 + r.s1) / 2;
        return (
          <mesh key={i} material={posts} position={[r.at.x + r.dir.x * s, 0.75, r.at.z + r.dir.z * s]} rotation={[0, -Math.atan2(r.dir.z, r.dir.x), 0]} castShadow receiveShadow>
            <boxGeometry args={[r.s1 - r.s0 + 9, 1.5, 9]} />
          </mesh>
        );
      })}
    </group>
  );
}

/** The lined sides of the opening, from the ceiling below to the floor above, and the last step up. In the plan of the room the stairs stand in. */
function WellTrim({ room, w }: { room: Room; w: Stairwell }) {
  const { a, b, dir } = w.arrival;
  const lining = useGeometry(() => {
    // facing into the opening: the outline the other way round
    const edges = w.outline.map((p, i): [Pt, Pt] => [w.outline[(i + 1) % w.outline.length], p]);
    return upright(edges, w.ceilingCm, w.riseCm);
  }, JSON.stringify([w.outline, w.ceilingCm, w.riseCm]));
  const plaster = useMaterial(() => new THREE.MeshStandardMaterial({ color: room.ceilingColor, roughness: 0.95, userData: { finish: "paint" } }), room.ceilingColor);
  const board = useMaterial(() => new THREE.MeshStandardMaterial({ color: "#f3f0ea", roughness: 0.85 }), "");
  const finish = w.stair.finish?.main;
  const wood = useMaterial(() => surfaceMaterial(w.stair.color, finish, { roughness: 0.55 }), JSON.stringify([w.stair.color, finish]));
  const step = stairLayout(w.stair).riseCm;
  const wide = Math.hypot(b.x - a.x, b.z - a.z);
  const turn = Math.atan2(dir.x, dir.z);
  const open = !!w.stair.params.openRisers;
  const foot = w.riseCm - Math.max(step, 20);
  // local +Z is the way you are going; 0 is the edge you step off at
  return (
    <group>
      <mesh geometry={lining} material={plaster} receiveShadow />
      {w.hall && <Ledge hall={w.hall} y={w.riseCm} />}
      <group position={[(a.x + b.x) / 2, 0, (a.z + b.z) / 2]} rotation={[0, turn, 0]}>
        {/* the face of the floor above, which is the last riser */}
        <mesh material={open ? wood : board} position={[0, (foot + w.riseCm - 3.5) / 2, 0.4]} castShadow receiveShadow>
          <boxGeometry args={[wide, w.riseCm - 3.5 - foot, 1.4]} />
        </mesh>
        {/* its nosing, and on through the wall when the room begins behind one */}
        <mesh material={wood} position={[0, w.riseCm - 1.65, (w.gapCm + 7 - 2) / 2]} castShadow receiveShadow>
          <boxGeometry args={[wide, 3.7, w.gapCm + 7 + 2]} />
        </mesh>
        {w.gapCm > 0.5 && (
          <mesh material={plaster} position={[0, w.riseCm - 3.5 - 8.25, w.gapCm / 2 + 1]}>
            <boxGeometry args={[wide, 16.5, w.gapCm]} />
          </mesh>
        )}
      </group>
    </group>
  );
}

/** The bits of floor upstairs between a railing and the opening it looks down on, laid as the landing is. */
function Ledge({ hall, y }: { hall: NonNullable<Stairwell["hall"]>; y: number }) {
  const rooms = useShownRooms();
  const inHere = React.useContext(SceneRoomContext);
  const g = useGeometry(() => flatPieces(hall.ledge, y - 0.1, true), JSON.stringify([hall.ledge, y]));
  const floor = useFloorSurface({ floorMaterial: rooms.find((r) => r.id === hall.floorOf)?.floorMaterial ?? inHere!.floorMaterial });
  return <mesh geometry={g} material={floor} receiveShadow raycast={() => null} />;
}

/** Walls and a ceiling round a stairwell no room upstairs covers, seen from inside it. `y`: the height of the floor above. */
function Shaft({ room, w, y }: { room: Room; w: Stairwell; y: number }) {
  const { a, b } = w.arrival;
  const top = y + 240;
  const g = useGeometry(
    () =>
      upright(
        w.hall?.walls ?? w.outline.map((p, i): [Pt, Pt] => [w.outline[(i + 1) % w.outline.length], p]).filter(([p, q]) => distToSegment(p, a, b) > 2 || distToSegment(q, a, b) > 2),
        y,
        top,
      ),
    JSON.stringify([w.hall?.walls, w.outline, a, b, y]),
  );
  const lid = useGeometry(() => flatPieces(w.hall ? [w.hall.lid] : w.parts, top, false), JSON.stringify([w.hall?.lid, w.parts, top]));
  const m = useMaterial(() => new THREE.MeshStandardMaterial({ color: room.wallFinish.kind === "paint" ? room.wallFinish.color : room.ceilingColor, roughness: 0.95, userData: { finish: "paint" } }), JSON.stringify([room.wallFinish, room.ceilingColor]));
  return (
    <group>
      <mesh geometry={g} material={m} receiveShadow />
      <mesh geometry={lid} material={m} />
    </group>
  );
}

/** A piece of the other floor stood in this room's plan. */
const placed = (w: Stairwell, y: number) => ({ position: [w.stair.xCm, w.stair.elevationCm + y, w.stair.zCm] as [number, number, number], rotation: [0, -THREE.MathUtils.degToRad(w.stair.rotationDeg), 0] as [number, number, number] });

/** From upstairs: the stairs coming up through the floor, or to an opening in the wall. */
function FromAbove({ room, w }: { room: Room; w: Stairwell }) {
  const posts = usePostMaterial(w.stair);
  const floor = useGeometry(() => flatPieces(cutsIn(room, w.parts), -0.1, true), JSON.stringify([room.lengthCm, room.widthCm, room.shape, w.parts]));
  const gaps = (room.wells?.gaps ?? []).filter((g) => g.stairId === w.stair.id);
  const over = (room.wells?.over ?? []).filter((o) => o.stairId === w.stair.id);
  // from outside the room a pane over a railing would stand there like the wall that was taken away: only a walk looks through it
  const walking = useUIStore((s) => s.viewMode === "walk");
  const hasFloor = floor.getAttribute("position").count > 0;
  return (
    <group>
      {/* the part of the rail that stands above the floor; the rest is behind the pane, which shows it too */}
      {hasFloor && (
        <group {...placed(w, -w.riseCm)}>
          <StairRail p={w.stair} posts={posts} />
        </group>
      )}
      {hasFloor && <Pane room={room} w={w} geometry={floor} />}
      {gaps.map((g) => (
        <GapPane key={g.wall} room={room} w={w} g={g} step={over.some((o) => o.wall === g.wall && o.x0 <= g.x0 + 1 && o.x1 >= g.x1 - 1)}>
          {w.uncovered && <Shaft room={room} w={w} y={0} />}
        </GapPane>
      ))}
      {walking && over.map((o) => (
        <OverPane key={o.featureId} room={room} w={w} o={o} />
      ))}
    </group>
  );
}

/** Over a railing: the stairs, the floor below and the walls round them. */
function OverPane({ room, w, o }: { room: Room; w: Stairwell; o: { wall: string; x0: number; x1: number } }) {
  const geometry = useWallPane(room, { ...o, heightCm: room.ceilingHeightCm });
  return (
    <Pane room={room} w={w} geometry={geometry} wall={o.wall} back>
      <Shaft room={room} w={w} y={0} />
    </Pane>
  );
}

/** An upright pane filling an opening in a wall. */
function useWallPane(room: Room, g: { wall: string; x0: number; x1: number; heightCm: number }) {
  const t = useHouseRoom()?.walls?.[g.wall] ?? room.wallThicknessCm;
  return useGeometry(() => {
    const f = wallFrame(room, g.wall);
    // on the far face of the wall, facing back into the room
    const [p, q] = [wallToPlan(f, g.x0, -t + 0.05), wallToPlan(f, g.x1, -t + 0.05)];
    const into = wallToPlan(f, g.x0, 1);
    const out = wallToPlan(f, g.x0, 0);
    const n = { x: into.x - out.x, z: into.z - out.z };
    // upright faces look left of the way they go
    const left = { x: q.z - p.z, z: -(q.x - p.x) };
    return upright([left.x * n.x + left.z * n.z > 0 ? [p, q] : [q, p]], 0, g.heightCm);
  }, JSON.stringify([room.lengthCm, room.widthCm, room.shape, g, t]));
}

/** Where the stairs arrive through a wall. `step`: only the top step, where a railing's own opening shows the rest. */
function GapPane({ room, w, g, step, children }: { room: Room; w: Stairwell; g: { wall: string; x0: number; x1: number; heightCm: number }; step: boolean; children?: React.ReactNode }) {
  const t = useHouseRoom()?.walls?.[g.wall] ?? room.wallThicknessCm;
  const geometry = useWallPane(room, g);
  const f = wallFrame(room, g.wall);
  const finish = w.stair.finish?.main;
  const wood = useMaterial(() => surfaceMaterial(w.stair.color, finish, { roughness: 0.55 }), JSON.stringify([w.stair.color, finish]));
  return (
    <group>
      {!step && (
        <Pane room={room} w={w} geometry={geometry} wall={g.wall}>
          {children}
        </Pane>
      )}
      {/* the top step carries on through the wall to the room's floor */}
      <group position={[f.originX, 0, f.originZ]} rotation={[0, f.rotationY, 0]}>
        <mesh material={wood} position={[(g.x0 + g.x1) / 2, -0.8, -t / 2 + 1]} receiveShadow raycast={() => null}>
          <boxGeometry args={[g.x1 - g.x0, 2, t + 2]} />
        </mesh>
      </group>
    </group>
  );
}

/** From downstairs, inside the room: up through the ceiling to the floor above. */
function FromBelow({ room, w }: { room: Room; w: Stairwell }) {
  const pane = useGeometry(() => flatPieces(cutsIn(room, w.parts), room.ceilingHeightCm + 0.1, false), JSON.stringify([room.lengthCm, room.widthCm, room.shape, room.ceilingHeightCm, w.parts]));
  return (
    <Pane room={room} w={w} geometry={pane} ceiling>
      <group {...placed(w, 0)}>
        <FurnitureModel p={w.stair} ceilingCm={room.ceilingHeightCm} />
      </group>
      <WellTrim room={room} w={w} />
      {w.uncovered && <Shaft room={room} w={w} y={w.riseCm} />}
    </Pane>
  );
}

const noop = () => {};
const INSIDE: HouseRoomContextValue = { onOpen: noop, stairs: "whole" };
const LIT: HouseRoomContextValue = { ...INSIDE, lit: true };

/** A pane in an opening, through which the rooms at the other end of the stairs are seen where they really are. */
function Pane({ room, w, geometry, wall, ceiling = false, back = false, children }: { room: Room; w: Stairwell; geometry: THREE.BufferGeometry; wall?: string; ceiling?: boolean; /** This room shows too, where it has another opening onto the same stairs. */ back?: boolean; children?: React.ReactNode }) {
  const root = React.useContext(RoomRootContext);
  const inHouse = useHouseRoom();
  const house = !!inHouse;
  const floor = useWholeFloor();
  const sun = inHouse?.sun;
  const sky = useUIStore((s) => s.settings.sky);
  const rooms = useShownRooms();
  const realistic = useUIStore((s) => s.settings.realisticLighting) && !house && !floor;
  const cameraKey = useThree((s) => s.camera.uuid);
  const ref = React.useRef<THREE.Mesh>(null);
  const world = React.useRef<THREE.Group>(null);
  useFrame(({ camera }) => {
    const g = root?.current;
    if (g && world.current) {
      // the scene beyond has the same centimetres as this room
      g.updateWorldMatrix(true, false);
      world.current.matrix.copy(g.matrixWorld);
      world.current.matrixWorldNeedsUpdate = true;
    }
    if (!ref.current) return;
    const ui = useUIStore.getState();
    // as the ceiling is, and as the wall it is in
    if (ceiling) ref.current.visible = (ui.showCeiling || ui.viewMode === "walk") && ui.viewMode !== "top" && camera.position.y * CM_PER_UNIT < room.ceilingHeightCm;
    else if (wall) ref.current.visible = !wallHidden(camera, root, room, wall, inHouse?.floor ?? house);
  }, -3);
  const beyond = React.useMemo(
    () =>
      [...w.others, ...(back ? [{ roomId: room.id, x: room.lengthCm / 2, y: 0, z: room.widthCm / 2, turnDeg: 0 }] : [])].flatMap((o) => {
        const r = rooms.find((x) => x.id === o.roomId);
        return r ? [{ ...o, room: { ...r, lighting: sameMoment(r.lighting, room.lighting) } }] : [];
      }),
    [w.others, rooms, room.id, room.lengthCm, room.widthCm, room.lighting, back],
  );
  const colours = outdoorColours(Math.min(1, (sun ?? room).lighting.daylight));
  // the house stands in real daylight, with the eye used to it: plain colours are made as bright to match
  const bright = sun ? 1 / outdoorState(sun, sky).exposure : 1;
  const outdoor = { background: new THREE.Color(colours.background).multiplyScalar(bright), ground: new THREE.Color(colours.ground).multiplyScalar(bright) };
  return (
    <mesh ref={ref} key={cameraKey} name={STAIR_PANE} geometry={geometry} raycast={() => null}>
      <WholeFloorContext.Provider value={null}>
      <MeshPortalMaterial worldUnits events={false} blur={0} resolution={64}>
        <color attach="background" args={[outdoor.background]} />
        <SmoothPortal pane={ref}>
          <EaseLights inside />
          {sun ? <ShadeLighting sun={sun} beyond={beyond} /> : <BeyondLighting room={room} beyond={beyond} realistic={realistic} />}
          <group ref={world} matrixAutoUpdate={false}>
            <RoomRootContext.Provider value={world}>{children}</RoomRootContext.Provider>
            {/* the ground outside, for what shows past an open door or window */}
            {!ceiling && w.others[0] && (
              <mesh name={OUTDOOR_GROUND} rotation={[-Math.PI / 2, 0, 0]} position={[0, w.others[0].y - 21, 0]}>
                <circleGeometry args={[8000, 48]} />
                <meshBasicMaterial color={outdoor.ground} />
              </mesh>
            )}
            {beyond.map((o) => (
              <group key={o.roomId} position={[o.x, o.y, o.z]} rotation={[0, -THREE.MathUtils.degToRad(o.turnDeg), 0]} scale={CM_PER_UNIT}>
                <HouseRoomContext.Provider value={realistic ? LIT : INSIDE}>
                  <LightingContext.Provider value={{ room: o.room.lighting, shadowIds: new Set() }}>
                    <RoomScene room={o.room} />
                  </LightingContext.Provider>
                </HouseRoomContext.Provider>
              </group>
            ))}
          </group>
        </SmoothPortal>
      </MeshPortalMaterial>
      </WholeFloorContext.Provider>
    </mesh>
  );
}

/** The floor below in the whole-house view: the open sky's light, as in the shade of the other rooms, and its own lamps. */
function ShadeLighting({ sun, beyond }: { sun: Room; beyond: { room: Room }[] }) {
  const sky = useUIStore((s) => s.settings.sky);
  const live = useUIStore((s) => s.live);
  const day = outdoorState(sun, sky).o.skyLux * CANDELA_TO_SCENE;
  const lamps = React.useMemo(() => (live ? Math.max(0, ...beyond.map((o) => bounceLux(o.room, emittersOf(o.room, o.room.lighting)))) * CANDELA_TO_SCENE : 0), [live, beyond]);
  return (
    <>
      <hemisphereLight args={["#f2f5fb", "#b9ad9d", day]} />
      <ambientLight intensity={lamps} color="#ffe2bd" />
    </>
  );
}

/** Even light for the other floor: what its own windows and lamps give it. No sun: the floors between would have to shade it. */
function BeyondLighting({ room, beyond, realistic }: { room: Room; beyond: { room: Room; turnDeg: number }[]; realistic: boolean }) {
  const sky = useUIStore((s) => s.settings.sky);
  const L = room.lighting;
  const lux = React.useMemo(() => {
    if (!realistic) return 0;
    const setup = daylightSetup(room, L, sky);
    // the light of the two floors mixes in the stairwell
    const all = [{ room, turnDeg: 0 }, ...beyond].map((o) => daylightBounce(o.room, setupFor(setup, -o.turnDeg)) + bounceLux(o.room, emittersOf(o.room, o.room.lighting)));
    return all.reduce((n, x) => n + x, 0) / all.length;
  }, [realistic, room, L, sky, beyond]);
  const day = Math.min(1, L.daylight);
  if (realistic) {
    const ambient = lux * CANDELA_TO_SCENE;
    return (
      <>
        <ambientLight intensity={ambient} color="#ffeedd" />
        <Studio next intensity={Math.min(0.5, ambient / 12)} />
      </>
    );
  }
  const skyC = new THREE.Color("#2a3346").lerp(new THREE.Color("#fff8ee"), day);
  const groundC = new THREE.Color("#3a3530").lerp(new THREE.Color("#e2d6c4"), day);
  return (
    <>
      <hemisphereLight args={[skyC, groundC, 0.03 + L.ambient * (0.45 + 0.95 * day) * 0.8]} />
      <ambientLight intensity={L.ambient * 0.3} color={skyC} />
      <directionalLight position={[3, 10, 5]} intensity={0.9 * day} color="#fff4e4" />
      <Studio next intensity={0.08 + 0.92 * day} />
    </>
  );
}

"use client";

import { useFillingStorage } from "../furniture/StorageSection";
import { SceneLabel } from "./SceneLabel";

import { forgetCutaway, markCutaway, markStub } from "./cutaway";
import { CommentPins } from "../share/Comments";
import { LightMap3D } from "../lighting/LightMap";
import { RealisticDaylight } from "./RealisticDaylight";
import { NextDoor } from "./NextDoor";

import * as React from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { useFrame } from "@react-three/fiber";

import type { ArchitecturalFeature, Room, WallId } from "@/lib/types";
import { cornerPostQuads, outerCorners, outline, wallIds, wallsOf, type Pt } from "@/lib/geometry/shape";
import { featureDepth, openingRect, wallFrame, type Rect } from "@/lib/geometry/room";
import { decomposeWall, floorRuns, runsAtHeight, finishParts, uprightRuns } from "@/lib/geometry/walls";
import { useFloorPicture } from "./surfaceMaterials";
import { floorMaterial, floorTexture } from "@/lib/materials/floors";
import { WEAVE_CM, addWeave } from "./furniture/rugSurface";
import { getImageUrl } from "@/lib/images";
import { CM_PER_UNIT } from "@/lib/units";
import { onlyLooking, useUIStore } from "@/lib/store/uiStore";
import { Box, clickHandler } from "./primitives";
import { cutFor, openFrom, RoomRootContext, SceneRoomContext, useHouseRoom, useWholeFloor } from "./houseContext";
import { END_STRIP, exteriorOf, useRoomMaterials, type RoomMaterials } from "./materials";
import { FeatureMesh } from "./features/Features";
import { WallRail } from "./features/WallRail";
import { openCorner, railed, standing } from "@/lib/wallRail";
import { FurnitureLayer } from "./furniture/FurnitureLayer";
import { isFenceSide, isGarden, sideHeight } from "@/lib/garden/boundaries";
import { SEEN_WINDOW, withHouseWindows } from "@/lib/garden/houseWindows";
import { useShownRooms } from "@/lib/live/liveStore";
import { houseBehind, realHouseSides, storeyAbove } from "@/lib/garden/outside";
import { useHouseWallFinish, useOutsideFinishes } from "./garden/useExterior";
import { Eaves, FenceSide, GardenGround } from "./garden/GardenShell";
import { StreetModel } from "./garden/Street";
import { MODEL_BEYOND_CM, STREET_BEYOND_CM, streetOf } from "@/lib/garden/street";
import { hideButKeepShadow } from "./cutaway";
import { isOutsideAt } from "@/lib/outsideWalls";
import { backGeometry, backParts, hiddenAt, UNSEEN, useWallBacks } from "./wallBacks";
import { cutsIn, trianglesOf } from "@/lib/stairwells";
import { subtract } from "@/lib/geometry/cut";
import { flatPieces, merged } from "./flatPieces";
import { StairJoins } from "./StairJoins";
import { wallBackAt } from "@/lib/windowAlcove";

/**
 * The room is modelled in centimetres inside a group scaled by 1/100, so the
 * scene itself is in metres. Plan coordinates map directly: the room's
 * north-west interior corner is plan (0, 0); the group is offset so the room's
 * centre sits at the scene origin.
 */
export function RoomScene({ room, wholeOutside = false }: { room: Room; /** An outdoor place with the house and every other place drawn round it. */ wholeOutside?: boolean }) {
  return isGarden(room) ? <GardenScene room={room} wholeOutside={wholeOutside} /> : <IndoorScene room={room} />;
}

/** A garden: ground, sky above, and fences, walls and hedges round it; a side against the house is a real wall with its doors and windows. */
function GardenScene({ room, wholeOutside }: { room: Room; wholeOutside: boolean }) {
  const rooms = useShownRooms();
  const shown = React.useMemo(() => withHouseWindows(room, rooms), [room, rooms]);
  const real = React.useMemo(() => realHouseSides(room, rooms), [room, rooms]);
  const mats = useHouseWallFinish(room, rooms, useRoomMaterials(room));
  const uiSelect = useUIStore((s) => s.select);
  const showDimensions = useUIStore((s) => s.settings.showDimensions && !onlyLooking(s));
  const filling = useFillingStorage(room);
  const viewMode = useUIStore((s) => s.viewMode);
  const looking = useUIStore(onlyLooking);
  const house = useHouseRoom();
  const select: typeof uiSelect = house ? (what) => openFrom(house, what) : uiSelect;
  const rootRef = React.useRef<THREE.Group>(null);
  const all = wholeOutside || !!house?.wholeOutside;
  const behind = React.useMemo(() => new Set(all ? wallIds(room).filter((id) => houseBehind(room, id, rooms)) : []), [all, room, rooms]);
  // in the whole-house view the rooms themselves are the house wall
  const whole = !!house && (!house.lit || !!house.houseDrawn);
  // the garden you're in draws its own road past, so one beside it on the same road leaves it out
  const beside = house?.cutaway && !all ? house.viewFrom : undefined;
  const street = React.useMemo(() => {
    if (!room.street) return false;
    const from = beside && rooms.find((r) => r.id === beside);
    return !from || streetOf(from, rooms, 0)?.leader !== streetOf(room, rooms, 0)?.leader;
  }, [room, rooms, beside]);
  // standing outside or looking out of a window, the road runs off into the distance
  const standing = all ? false : house?.lit ? !!house.houseDrawn || viewMode === "walk" : !house && viewMode === "walk";
  return (
    <RoomRootContext.Provider value={rootRef}>
    <SceneRoomContext.Provider value={room}>
    <SelectContext.Provider value={select}>
    <group ref={rootRef} scale={1 / CM_PER_UNIT} position={[-room.lengthCm / 200, 0, -room.widthCm / 200]}>
      <GardenGround room={room} onSelect={() => select({ kind: "room" })} />
      {street && <StreetModel room={room} rooms={rooms} whole={whole || all} beyond={standing ? STREET_BEYOND_CM : MODEL_BEYOND_CM} onSelect={(wall) => select({ kind: "wall", wall })} />}
      {wallsOf(room).map((w) =>
        isFenceSide(room, w.id) ? (
          <FenceSide key={w.id} room={room} side={w.id} select={select} hidden={wallHidden} />
        ) : (all ? behind.has(w.id) : whole) ? null : !all && real.has(w.id) ? (
          <HouseSide key={w.id} room={room} side={w.id} onSelect={() => select({ kind: "wall", wall: w.id })} />
        ) : (
          <React.Fragment key={w.id}>
            <Wall room={shown} side={w.id} mats={mats} />
            {!storeyAbove(room, w.id, rooms) && <Eaves room={shown} side={w.id} hidden={wallHidden} />}
          </React.Fragment>
        ),
      )}
      {!house && <FloorPlanUnderlay room={room} />}
      {/* the whole house is drawn with its doors shut */}
      {!house && !all && <NextDoor room={room} />}
      <FurnitureLayer room={room} />
      {!house && <SelectionBox room={room} />}
      {!house && !looking && <CommentPins room={room} />}
      {!house && <RoomDimensions room={room} hidden={!showDimensions || filling || viewMode === "walk" || viewMode === "plan"} />}
    </group>
    </SelectContext.Provider>
    </SceneRoomContext.Provider>
    </RoomRootContext.Provider>
  );
}

/** A side of a garden where the house itself is drawn (HouseOutside): only something to tap, standing in for its wall. */
function HouseSide({ room, side, onSelect }: { room: Room; side: WallId; onSelect: () => void }) {
  const frame = wallFrame(room, side);
  return (
    <group position={[frame.originX, 0, frame.originZ]} rotation={[0, frame.rotationY, 0]}>
      <mesh name={`house-side-${side}`} position={[frame.length / 2, room.ceilingHeightCm / 2, 0]} onClick={clickHandler(onSelect)}>
        <planeGeometry args={[frame.length, room.ceilingHeightCm]} />
        <meshBasicMaterial colorWrite={false} depthWrite={false} />
      </mesh>
    </group>
  );
}

function IndoorScene({ room }: { room: Room }) {
  const showLightMap = useUIStore((s) => s.lightMap.show);
  const realistic = useUIStore((s) => s.settings.realisticLighting);
  const mats = useOutsideFinishes(room, useRoomMaterials(room));
  const uiSelect = useUIStore((s) => s.select);
  const showDimensions = useUIStore((s) => s.settings.showDimensions && !onlyLooking(s));
  const filling = useFillingStorage(room);
  const viewMode = useUIStore((s) => s.viewMode);
  const looking = useUIStore(onlyLooking);
  const house = useHouseRoom();
  const floor = useWholeFloor();
  const select: typeof uiSelect = house ? (what) => openFrom(house, what) : uiSelect;
  const rootRef = React.useRef<THREE.Group>(null);

  return (
    <RoomRootContext.Provider value={rootRef}>
    <SceneRoomContext.Provider value={room}>
    <SelectContext.Provider value={select}>
    <group ref={rootRef} scale={1 / CM_PER_UNIT} position={[-room.lengthCm / 200, 0, -room.widthCm / 200]}>
      <Floor room={room} onSelect={() => select({ kind: "room" })} />
      <Ceiling room={room} mats={mats} />
      {/* structural slab under the floor and walls */}
      <Slab room={room} mats={mats} />
      {wallsOf(room).map((w) => (
        <Wall key={w.id} room={room} side={w.id} mats={mats} />
      ))}
      <CornerPosts room={room} mats={mats} />
      <StairJoins room={room} />
      {!house && <FloorPlanUnderlay room={room} />}
      {!house && showLightMap && <LightMap3D room={room} />}
      {(!house || house.lit) && realistic && !floor && <RealisticDaylight room={room} />}
      {/* the next rooms are really there when the whole floor is */}
      {!house && !floor && <NextDoor room={room} />}
      <FurnitureLayer room={room} />
      {!house && <SelectionBox room={room} />}
      {!house && !looking && <CommentPins room={room} />}
      {/* kept mounted and hidden via CSS: mounting/unmounting drei <Html> while views switch races its DOM cleanup */}
      {!house && <RoomDimensions room={room} hidden={!showDimensions || filling || viewMode === "walk" || viewMode === "plan"} />}
    </group>
    </SelectContext.Provider>
    </SceneRoomContext.Provider>
    </RoomRootContext.Provider>
  );
}

/** Clicks inside the room select things, or open the room when it is part of the house view. */
const SelectContext = React.createContext<(s: Parameters<ReturnType<typeof useUIStore.getState>["select"]>[0]) => void>(() => {});

const _cam = new THREE.Vector3();
const _dir = new THREE.Vector3();
/** Camera position in the room's plan coordinates (cm), wherever the room sits in the scene. */
function cameraInRoom(camera: THREE.Camera, root: React.RefObject<THREE.Group | null> | null, room: Pick<Room, "lengthCm" | "widthCm">) {
  const g = root?.current;
  if (g) return g.worldToLocal(_cam.copy(camera.position));
  return _cam.set(camera.position.x * CM_PER_UNIT + room.lengthCm / 2, camera.position.y * CM_PER_UNIT, camera.position.z * CM_PER_UNIT + room.widthCm / 2);
}

/* ---------------------------------- Floor ---------------------------------- */

/** How thick each wall is drawn: the room's own, unless the whole house needs it thicker to line its floors up. */
function useWallThickness(room: Room) {
  const walls = useHouseRoom()?.walls;
  const t = room.wallThicknessCm;
  const key = JSON.stringify([t, walls]);
  return React.useMemo(() => ({ key, of: (id: WallId) => walls?.[id] ?? t }), [key]); // eslint-disable-line react-hooks/exhaustive-deps
}

/** A flat shape in the plan (x, z) as geometry lying on the floor (y = 0), facing up or down. */
function planShapeGeometry(pts: Pt[], facingUp: boolean) {
  const shape = new THREE.Shape(pts.map((p) => new THREE.Vector2(p.x, facingUp ? -p.z : p.z)));
  const g = new THREE.ShapeGeometry(shape);
  g.rotateX(facingUp ? -Math.PI / 2 : Math.PI / 2);
  return g;
}

/** The openings stairs need through this room's floor, or its ceiling, as far as they are inside it. */
function useStairCuts(room: Room, which: "up" | "down") {
  const key = JSON.stringify([outline(room), room.wells?.[which].map((w) => w.parts)]);
  const cuts = React.useMemo(() => (room.wells?.[which] ?? []).flatMap((w) => cutsIn(room, w.parts)), [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return { cuts, key };
}

function Floor({ room, onSelect }: { room: Room; onSelect: () => void }) {
  const { cuts, key } = useStairCuts(room, "up");
  const geometry = React.useMemo(() => (cuts.length ? flatPieces(subtract(trianglesOf(outline(room)), cuts), 0, true) : planShapeGeometry(outline(room), true)), [key]); // eslint-disable-line react-hooks/exhaustive-deps
  React.useEffect(() => () => geometry.dispose(), [geometry]);
  const material = useFloorSurface(room);
  return <mesh name="floor" geometry={geometry} material={material} receiveShadow onClick={clickHandler(onSelect)} />;
}

/** A room's floor as a material, for flat shapes with their UVs in cm (x, -z). */
export function useFloorSurface(room: Pick<Room, "floorMaterial">): THREE.Material {
  const def = floorMaterial(room.floorMaterial);
  const texture = React.useMemo(() => {
    const t = floorTexture(room.floorMaterial).clone();
    // the outline's UVs are in cm (x, -z)
    t.repeat.set(1 / def.tileCm, 1 / def.tileCm);
    t.rotation = def.rotation ?? 0;
    t.needsUpdate = true;
    return t;
  }, [room.floorMaterial, def.tileCm, def.rotation]);
  useFloorPicture(room.floorMaterial, texture);
  const material = React.useMemo(
    () => {
      const look = { map: texture, roughness: def.roughness, metalness: 0, userData: { floor: def.id } };
      if (def.group === "Carpet") return addWeave(new THREE.MeshStandardMaterial(look), "pile", new THREE.Vector2(1, 1).multiplyScalar(def.tileCm / WEAVE_CM));
      return new THREE.MeshStandardMaterial({ ...look, bumpMap: texture, bumpScale: 0.6 });
    },
    [texture, def.roughness, def.group, def.id, def.tileCm],
  );
  React.useEffect(() => () => material.dispose(), [material]);
  return material;
}

function Ceiling({ room, mats }: { room: Room; mats: RoomMaterials }) {
  const ref = React.useRef<THREE.Mesh>(null);
  const showCeiling = useUIStore((s) => s.showCeiling);
  const viewMode = useUIStore((s) => s.viewMode);
  const root = React.useContext(RoomRootContext);
  const thick = useWallThickness(room);
  const { cuts, key: cutKey } = useStairCuts(room, "down");
  const key = JSON.stringify([cutKey, thick.key]);
  const geometry = React.useMemo(() => (cuts.length ? flatPieces(subtract(trianglesOf(outerCorners(room, thick.of)), cuts), 0, false) : planShapeGeometry(outerCorners(room, thick.of), false)), [key]); // eslint-disable-line react-hooks/exhaustive-deps
  React.useEffect(() => () => geometry.dispose(), [geometry]);
  useFrame(({ camera }) => {
    if (!ref.current) return;
    const camY = cameraInRoom(camera, root, room).y;
    ref.current.visible = (showCeiling || viewMode === "walk") && camY < room.ceilingHeightCm && viewMode !== "top";
  });
  return <mesh ref={ref} name="ceiling" geometry={geometry} position={[0, room.ceilingHeightCm, 0]} material={mats.ceiling} castShadow />;
}

/** The concrete slab under the floor and walls. */
function Slab({ room, mats }: { room: Room; mats: RoomMaterials }) {
  const thick = useWallThickness(room);
  const backs = useWallBacks(room);
  const { cuts, key: cutKey } = useStairCuts(room, "up");
  const key = JSON.stringify([cutKey, thick.key]);
  const geometry = React.useMemo(() => {
    const pts = outerCorners(room, thick.of);
    if (cuts.length) {
      // with the stairs' opening right through it; its sides are lined with the stairs (StairJoins)
      const left = subtract(trianglesOf(pts), cuts);
      const g = merged([flatPieces(left, -0.2, true), flatPieces(left, -20, false)]);
      g.addGroup(0, g.getAttribute("position").count, 0);
      return g;
    }
    const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map((p) => new THREE.Vector2(p.x, -p.z))), { depth: 19.8, bevelEnabled: false });
    g.rotateX(-Math.PI / 2);
    g.translate(0, -20, 0);
    // top and bottom only: its edge goes with the walls standing on it
    const lids = g.groups.filter((x) => x.materialIndex === 0);
    g.clearGroups();
    for (const l of lids) g.addGroup(l.start, l.count, 0);
    return g;
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  React.useEffect(() => () => geometry.dispose(), [geometry]);
  const edge = React.useMemo(() => {
    const out: { g: THREE.BufferGeometry; wall: WallId | null }[] = [];
    const corners = outerCorners(room, thick.of);
    for (const outside of [true, false]) {
      const sides = wallsOf(room).flatMap((w, i) => {
        const along = (p: Pt) => (p.x - w.a.x) * w.dir.x + (p.z - w.a.z) * w.dir.z;
        const [from, to] = [along(corners[i]), along(corners[(i + 1) % corners.length])];
        const runs = backs?.[w.id]?.runs ?? [{ x0: from, x1: to, outside: true }];
        const rects = runs.filter((r) => r.outside === outside).map((r) => ({ x0: Math.max(from, r.x0), x1: Math.min(to, r.x1), y0: -20, y1: -0.2 })).filter((r) => r.x1 > r.x0);
        if (!rects.length) return [];
        const f = wallFrame(room, w.id);
        return [{ wall: w.id, g: backGeometry(rects, thick.of(w.id)).rotateY(f.rotationY).translate(f.originX, 0, f.originZ) }];
      });
      // each outside wall can have a finish of its own; the inside ones are all alike
      if (outside) out.push(...sides);
      else if (sides.length) {
        out.push({ g: mergeGeometries(sides.map((s) => s.g))!, wall: null });
        sides.forEach((s) => s.g.dispose());
      }
    }
    return out;
  }, [key, backs]); // eslint-disable-line react-hooks/exhaustive-deps
  React.useEffect(() => () => edge.forEach((e) => e.g.dispose()), [edge]);
  return (
    <>
      <mesh geometry={geometry} material={[mats.section]} receiveShadow />
      {edge.map((e) => <mesh key={e.wall ?? "inside"} geometry={e.g} material={e.wall ? exteriorOf(mats, e.wall) : mats.inside} receiveShadow />)}
    </>
  );
}

/** Is a wall hidden right now (by hand, or cut away because the camera is outside it)? */
export function wallHidden(camera: THREE.Camera, root: React.RefObject<THREE.Group | null> | null, room: Room, side: WallId, house: boolean | "beside" | ReadonlySet<WallId>) {
  const ui = useUIStore.getState();
  // a picture of a design always looks in over the nearest walls, whatever the room view is set to
  const still = !!camera.userData.still;
  if (house === true && !still) return false;
  // walls hidden by hand are this room's, not the garden's next to it
  if (!house && ui.hiddenWalls.includes(side)) return true;
  const auto = still || (ui.cutaway && (ui.viewMode === "orbit" || ui.viewMode === "dollhouse" || ui.viewMode === "house"));
  if (!auto) return false;
  const w = wallsOf(room).find((x) => x.id === side);
  if (!w) return false;
  if (typeof house === "object" && house.has(side)) return true;
  // you look over a garden fence from above; from low down it would be all you see
  if (isFenceSide(room, side) && camera.getWorldDirection(_dir).y < -0.47) return false;
  const c = cameraInRoom(camera, root, room);
  return (c.x - w.a.x) * w.normal.x + (c.z - w.a.z) * w.normal.z < 0;
}

/** What a post's outer face is made of, by its place in the post's materials. */
const POST_OUTSIDE = 1;
const POST_INSIDE = 3;
const POST_UNSEEN = 4;
const POST_OUTSIDE_NEXT = 5;

/**
 * The two faces of a post that touch the walls' ends (they meet at the room's corner) take the wall's paint, material 2, so no
 * brick shows through the joint. The other two carry on the back of a wall each: `outer` says what is there, from the face's middle.
 */
function paintPost(g: THREE.BufferGeometry, corner: Pt, outer: (middle: Pt) => number) {
  const at = g.getAttribute("position");
  const sides = g.groups.find((x) => x.materialIndex === 1);
  if (!sides) return;
  const lids = g.groups.filter((x) => x !== sides);
  g.clearGroups();
  for (const l of lids) g.addGroup(l.start, l.count, l.materialIndex);
  // each side is one flat face of two triangles
  for (let i = sides.start; i < sides.start + sides.count; i += 6) {
    let inner = false;
    const xs: number[] = [];
    const zs: number[] = [];
    for (let k = i; k < i + 6; k++) {
      xs.push(at.getX(k));
      zs.push(at.getZ(k));
      if (Math.hypot(at.getX(k) - corner.x, at.getZ(k) - corner.z) < 0.01) inner = true;
    }
    g.addGroup(i, 6, inner ? 2 : outer({ x: (Math.min(...xs) + Math.max(...xs)) / 2, z: (Math.min(...zs) + Math.max(...zs)) / 2 }));
  }
}

/**
 * Fill the outside corner where two walls meet (each wall is built square to
 * its own length), as a post the height of the room. Inside corners need none.
 */
function CornerPosts({ room, mats }: { room: Room; mats: RoomMaterials }) {
  const thick = useWallThickness(room);
  const houseRoom = useHouseRoom();
  const backs = useWallBacks(room);
  const H = room.ceilingHeightCm + (houseRoom?.riseCm ?? 0);
  // a part-height finish stops at the same line in the corner as on its wall
  const splitOf = (id: WallId) => mats.walls[id].split;
  const key = JSON.stringify([outline(room), thick.key, H, wallsOf(room).map((w) => splitOf(w.id)), cornerPostQuads(room, thick.of).map(({ walls: [a, b] }) => openCorner(room, a, b))]);
  const posts = React.useMemo(() => {
    const sides = new Map(wallsOf(room).map((w) => [w.id, w]));
    return cornerPostQuads(room, thick.of).flatMap(({ quad, walls }) => {
      // the face carrying on a wall's back is the one lying along it, a wall's thickness out
      const outer = (m: Pt) => {
        for (const [n, id] of walls.entries()) {
          const w = sides.get(id)!;
          if (Math.abs((m.x - w.a.x) * w.normal.x + (m.z - w.a.z) * w.normal.z + thick.of(id)) > 0.1) continue;
          const x = (m.x - w.a.x) * w.dir.x + (m.z - w.a.z) * w.dir.z;
          if (isOutsideAt(backs?.[id], x)) return n ? POST_OUTSIDE_NEXT : POST_OUTSIDE;
          return hiddenAt(backs?.[id], x, room.ceilingHeightCm) ? POST_UNSEEN : POST_INSIDE;
        }
        return POST_OUTSIDE;
      };
      // with both walls gone there is only a rail here, under whatever carries on above the ceiling
      const from = openCorner(room, walls[0], walls[1]) ? room.ceilingHeightCm : 0;
      if (from >= H) return [];
      const split = from ? null : splitOf(walls[1]);
      const lengths = split === null ? [{ y0: from, y1: H, above: false }] : [{ y0: 0, y1: split, above: false }, { y0: split, y1: H, above: true }];
      return lengths.map(({ y0, y1, above }) => {
        const g = new THREE.ExtrudeGeometry(new THREE.Shape(quad.map((q) => new THREE.Vector2(q.x, -q.z))), { depth: y1 - y0, bevelEnabled: false });
        g.rotateX(-Math.PI / 2);
        g.translate(0, y0, 0);
        paintPost(g, quad[0], outer);
        return { g, walls, above };
      });
    });
  }, [key, backs]); // eslint-disable-line react-hooks/exhaustive-deps
  React.useEffect(() => () => posts.forEach((p) => p.g.dispose()), [posts]);
  const refs = React.useRef<Array<THREE.Mesh | null>>([]);
  const root = React.useContext(RoomRootContext);
  const house = houseRoom?.floor ?? !!houseRoom;
  useFrame(({ camera }) => {
    posts.forEach((p, i) => {
      const m = refs.current[i];
      if (!m) return;
      m.visible = !p.walls.some((id) => wallHidden(camera, root, room, id, house));
      markCutaway(m, !m.visible);
    });
  });
  return (
    <group>
      {posts.map((p, i) => (
        <mesh key={i} ref={(m) => { refs.current[i] = m; }} geometry={p.g} material={[mats.section, exteriorOf(mats, p.walls[0]), ((p.above || (mats.walls[p.walls[1]].span?.[0] ?? 0) > 0) && mats.walls[p.walls[1]].upper) || mats.walls[p.walls[1]].lower, mats.inside, UNSEEN, exteriorOf(mats, p.walls[1])]} castShadow receiveShadow />
      ))}
    </group>
  );
}

/* ---------------------------------- Walls ---------------------------------- */

function Wall({ room: own, side, mats }: { room: Room; side: WallId; mats: RoomMaterials }) {
  const thick = useWallThickness(own);
  const t = thick.of(side);
  // doors and windows sit in the wall as deep as it is drawn
  const room = React.useMemo(() => (t === own.wallThicknessCm ? own : { ...own, wallThicknessCm: t }), [own, t]);
  const frame = wallFrame(room, side);
  const H = room.ceilingHeightCm;
  // corners are filled by CornerPosts, so each wall runs exactly its own length
  const ext = 0;
  const features = room.features.filter((f) => f.wall === side);
  // where stairs arrive through this wall
  const gaps = (own.wells?.gaps ?? []).filter((g) => g.wall === side);
  const openings = [...features.map(openingRect).filter((r): r is Rect => r !== null), ...gaps.map((g) => ({ x0: g.x0, x1: g.x1, y0: 0, y1: g.heightCm }))];
  const openingKey = JSON.stringify(openings);
  const select = React.useContext(SelectContext);

  const solids = React.useMemo(() => decomposeWall(-ext, frame.length + ext, H, openings), [ext, frame.length, H, openingKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const stubHeight = Math.max(3, Math.min(room.skirtingHeightCm || 10, 15));
  const stub = React.useMemo(() => decomposeWall(-ext, frame.length + ext, stubHeight, openings), [ext, frame.length, stubHeight, openingKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const runs = React.useMemo(() => floorRuns(0, frame.length, openings, room.skirtingHeightCm), [frame.length, openingKey, room.skirtingHeightCm]); // eslint-disable-line react-hooks/exhaustive-deps

  const fullRef = React.useRef<THREE.Group>(null);
  const stubRef = React.useRef<THREE.Group>(null);
  const root = React.useContext(RoomRootContext);
  const house = useHouseRoom();
  const garden = isGarden(room);

  // Cut-away: hide the wall when the camera is on its outer side (dollhouse view).
  useFrame(({ camera }) => {
    const hidden = wallHidden(camera, root, room, side, cutFor(house));
    if (garden) hideButKeepShadow(fullRef.current, hidden);
    else if (fullRef.current) fullRef.current.visible = !hidden;
    if (stubRef.current) stubRef.current.visible = hidden;
    // mirrors still see a cut-away wall
    if (!garden) markCutaway(fullRef.current, hidden);
    markStub(stubRef.current, hidden);
  });
  React.useEffect(() => {
    const full = fullRef.current;
    const stub = stubRef.current;
    return () => {
      forgetCutaway(full);
      forgetCutaway(stub);
    };
  }, []);

  const outsideMats = React.useMemo(() => (mats.exteriors ? { ...mats, exterior: exteriorOf(mats, side) } : mats), [mats, side]);
  // the back of the wall: brick only where it is on the outside of the house, and nothing where the next room's own wall is in front
  const backs = useWallBacks(own)?.[side];
  const rise = house?.riseCm ?? 0;
  const plain = !backs || (!backs.covered.length && backs.runs.length === 1);
  const backMat = !plain ? UNSEEN : isOutsideAt(backs, 0) ? outsideMats.exterior : mats.inside;
  const backMeshes = React.useMemo(() => {
    if (plain) return [];
    const { outside, inside } = backParts(backs!, frame.length, H, rise, openings);
    return [{ outside: true, rects: outside }, { outside: false, rects: inside }].filter((b) => b.rects.length).map((b) => ({ outside: b.outside, g: backGeometry(b.rects, t) }));
  }, [plain, backs, frame.length, H, rise, openingKey, t]); // eslint-disable-line react-hooks/exhaustive-deps
  React.useEffect(() => () => backMeshes.forEach((b) => b.g.dispose()), [backMeshes]);
  // an alcove or a boxed-out window shows its outside only if the wall does there
  const insideMats = React.useMemo(() => ({ ...mats, exterior: mats.inside }), [mats]);

  const wm = mats.walls[side];
  // where the finish starts and stops along the wall, and how high it goes
  const [from, to] = wm.span ?? [0, frame.length];
  const top = wm.split ?? H;
  // the wall over and under an opening laps a hair into the wall beside it, or a thread of light shows down the joint
  const lap = (r: Rect): Rect => (r.y1 - r.y0 > H - 0.01 ? r : { ...r, x0: Math.max(-ext, r.x0 - LAP_CM), x1: Math.min(frame.length + ext, r.x1 + LAP_CM) });
  const [parts, stubParts] = React.useMemo(() => {
    const paint = (rects: Rect[]) => (wm.upper ? finishParts(rects, { x0: from, x1: to, y1: top }).map(({ r, covered }) => ({ r, m: covered ? wm.lower : wm.upper! })) : rects.map((r) => ({ r, m: wm.lower })));
    return [paint(solids), paint(stub)];
  }, [solids, stub, wm, from, to, top]);
  const railRuns = React.useMemo(
    () => (wm.split === null ? [] : runsAtHeight(from, to, openings, wm.split)),
    [wm.split, from, to, openingKey], // eslint-disable-line react-hooks/exhaustive-deps
  );
  // an upright strip at each end of the panelling, unless it ends in the room's corner
  const ends = React.useMemo(() => {
    if (!wm.span) return [];
    const strips = [from > 0.5 && [from, from + END_STRIP.wide], to < frame.length - 0.5 && [to - END_STRIP.wide, to]].filter((s): s is number[] => !!s);
    return strips.flatMap(([x0, x1]) => uprightRuns(x0, x1, top, openings).map(([y0, y1]) => ({ x0, x1, y0, y1 })));
  }, [wm.span, from, to, top, frame.length, openingKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const solidMaterial = (r: Rect, face: THREE.Material) => [
    // the ends meet the next wall: the same finish, so no brick shows in the corner
    face,
    face,
    r.y1 >= H - 0.01 ? mats.section : face,
    face,
    face,
    backMat,
  ];
  // a click on a wall selects it and offers the flat view (WallViewPrompt); it never moves the camera by itself
  const onClick = clickHandler(() => {
    const ui = useUIStore.getState();
    if (!house && ui.viewMode !== "walk" && ui.wallFlat?.wall !== side) ui.offerWallView(side);
    else select({ kind: "wall", wall: side });
  });

  return (
    <group position={[frame.originX, 0, frame.originZ]} rotation={[0, frame.rotationY, 0]}>
      <group ref={fullRef}>
        {parts.map(({ r, m }, i) => (
          <Box key={i} uvCm name={`wall-${side}`} x0={lap(r).x0} x1={lap(r).x1} y0={r.y0} y1={r.y1} z0={-t} z1={lap(r) === r ? 0 : 0.015} material={solidMaterial(r, m)} onClick={onClick} />
        ))}
        {!!house?.riseCm && (
          <Box uvCm name={`wall-${side}`} x0={0} x1={frame.length} y0={H} y1={H + house.riseCm} z0={-t} z1={0} material={[mats.section, mats.section, mats.section, mats.section, mats.section, backMat]} onClick={onClick} />
        )}
        {backMeshes.map((b) => <mesh key={String(b.outside)} name={`back-${side}`} geometry={b.g} material={b.outside ? outsideMats.exterior : mats.inside} castShadow receiveShadow raycast={() => null} />)}
        {wm.rail &&
          railRuns.map(([a, b], i) => (
            <group key={`rail${i}`}>
              {wm.railBars.map((bar, k) => (
                <Box key={k} x0={a} x1={b} y0={wm.split! - bar.below} y1={wm.split! + bar.above} z0={0} z1={bar.out} material={wm.rail!} castShadow={bar.out > 2} />
              ))}
            </group>
          ))}
        {wm.rail && ends.map((r, i) => <Box key={`end${i}`} {...r} z0={0} z1={END_STRIP.out} material={wm.rail!} castShadow={false} />)}
        {room.skirtingHeightCm > 0 &&
          runs.map(([a, b], i) => <Skirting key={`sk${i}`} x0={a} x1={b} height={room.skirtingHeightCm} profile={room.skirtingProfile} material={mats.skirting} />)}
        {gaps.filter((g) => !railed(own, g)).map((g, i) => (
          <GapLining key={`gap${i}`} g={g} t={t} material={mats.skirting} />
        ))}
        {features.map((f) => (
          <group key={f.id} name={`feature-${f.id}`} onClick={clickHandler(() => select(f.id.startsWith(SEEN_WINDOW) ? { kind: "wall", wall: side } : { kind: "feature", id: f.id }))}>
            {f.id.startsWith(SEEN_WINDOW) && <DarkInside f={f} t={t} />}
            <FeatureMesh feature={f} room={room} mats={isOutsideAt(backs, f.offsetCm + f.widthCm / 2) ? outsideMats : insideMats} />
          </group>
        ))}
      </group>
      {features.map((f) => f.type === "railing" && <WallRail key={f.id} feature={f} room={room} thick={thick} onClick={clickHandler(() => select({ kind: "feature", id: f.id }))} />)}
      {/* What's left of a cut-away wall: not clickable, so clicks reach the room behind it. */}
      <group ref={stubRef} visible={false}>
        {stubParts.map(({ r, m }, i) => (
          <Box key={i} uvCm x0={r.x0} x1={r.x1} y0={r.y0} y1={r.y1} z0={-t} z1={0} material={[m, m, mats.section, m, m, isOutsideAt(backs, (r.x0 + r.x1) / 2) ? outsideMats.exterior : mats.inside]} />
        ))}
      </group>
    </group>
  );
}

/** How far wall pieces overlap at an opening. */
const LAP_CM = 0.05;

/** The wooden lining round an opening that stairs arrive through, with a flat trim on the room side. */
function GapLining({ g, t, material }: { g: { x0: number; x1: number; heightCm: number }; t: number; material: THREE.Material }) {
  const deep = 2.2;
  const wide = 6.5;
  return (
    <group>
      {([[g.x0, g.x0 + deep], [g.x1 - deep, g.x1]] as const).map(([a, b], i) => <Box key={`l${i}`} x0={a} x1={b} y0={0} y1={g.heightCm} z0={-t} z1={0} material={material} />)}
      <Box x0={g.x0} x1={g.x1} y0={g.heightCm - deep} y1={g.heightCm} z0={-t} z1={0} material={material} />
      {([[g.x0 - wide, g.x0 + 0.5], [g.x1 - 0.5, g.x1 + wide]] as const).map(([a, b], i) => <Box key={`t${i}`} x0={a} x1={b} y0={0} y1={g.heightCm + wide} z0={0} z1={1.8} material={material} castShadow={false} />)}
      <Box x0={g.x0 + 0.5} x1={g.x1 - 0.5} y0={g.heightCm - 0.5} y1={g.heightCm + wide} z0={0} z1={1.8} material={material} castShadow={false} />
    </group>
  );
}

/** Behind a window seen from the garden: the unlit inside of the house. */
function DarkInside({ f, t }: { f: ArchitecturalFeature; t: number }) {
  return (
    <mesh position={[f.offsetCm + f.widthCm / 2, f.elevationCm + f.heightCm / 2, -t - 0.2]} raycast={() => null}>
      <planeGeometry args={[f.widthCm, f.heightCm]} />
      <meshStandardMaterial color="#20262a" roughness={1} envMapIntensity={0.5} />
    </mesh>
  );
}

/** Skirting board along a wall run, in one of three profiles. */
function Skirting({ x0, x1, height, profile, material }: { x0: number; x1: number; height: number; profile: Room["skirtingProfile"]; material: THREE.Material }) {
  if (profile === "bullnose") {
    const r = Math.min(0.9, height / 2);
    return (
      <group>
        <Box x0={x0} x1={x1} y0={0} y1={height - r} z0={0} z1={1.8} material={material} castShadow={false} />
        <mesh position={[(x0 + x1) / 2, height - r, 1.8 - r]} rotation={[0, 0, Math.PI / 2]} material={material}>
          <cylinderGeometry args={[r, r, x1 - x0, 12]} />
        </mesh>
        <Box x0={x0} x1={x1} y0={height - r} y1={height} z0={0} z1={1.8 - r} material={material} castShadow={false} />
      </group>
    );
  }
  if (profile === "ogee") {
    return (
      <group>
        <Box x0={x0} x1={x1} y0={0} y1={height * 0.72} z0={0} z1={2} material={material} castShadow={false} />
        <Box x0={x0} x1={x1} y0={height * 0.72} y1={height * 0.86} z0={0} z1={1.5} material={material} castShadow={false} />
        <Box x0={x0} x1={x1} y0={height * 0.86} y1={height} z0={0} z1={0.9} material={material} castShadow={false} />
        <mesh position={[(x0 + x1) / 2, height * 0.72, 1.5]} rotation={[0, 0, Math.PI / 2]} material={material}>
          <cylinderGeometry args={[0.5, 0.5, x1 - x0, 10]} />
        </mesh>
      </group>
    );
  }
  return <Box x0={x0} x1={x1} y0={0} y1={height} z0={0} z1={1.8} material={material} castShadow={false} />;
}

/* -------------------------------- Selection -------------------------------- */

function featureBounds(f: ArchitecturalFeature, room: Room) {
  const t = room.wallThicknessCm;
  let z0 = 0;
  let z1 = Math.max(featureDepth(f), 1);
  if (f.type === "door" || f.type === "window" || f.type === "alcove") z0 = -(f.type === "alcove" ? Math.max(f.depthCm, t) : t);
  if (f.type === "door") z1 = !f.garage && f.swing === "inward" && f.openAngleDeg > 0 ? f.widthCm : 2;
  if (f.type === "window") z0 = -wallBackAt(f, t);
  if (f.type === "bayWindow") {
    z0 = -f.projectionCm - 10;
    z1 = 1;
  }
  if (f.type === "radiator") z1 = 4 + f.depthCm;
  if (f.type === "railing") [z0, z1] = [-t, 0];
  if (f.type === "balcony") [z0, z1] = [-t - Math.max(f.depthCm, 8), -t];
  const y0 = f.type === "bayWindow" ? 0 : f.elevationCm;
  return { x0: f.offsetCm, x1: f.offsetCm + f.widthCm, y0, y1: f.elevationCm + f.heightCm, z0, z1 };
}

function SelectionBox({ room }: { room: Room }) {
  const selection = useUIStore((s) => s.selection);
  const feature = selection?.kind === "feature" ? room.features.find((f) => f.id === selection.id) : undefined;
  const wallSel = selection?.kind === "wall" ? selection.wall : feature?.wall;
  const geometry = React.useMemo(() => {
    // a handrail has no outline, and nor does the part of a wall it stands in for
    if (!wallSel || feature?.type === "railing") return null;
    const boxes = feature
      ? [featureBounds(feature, room)]
      : standing(room, wallSel).map(([x0, x1]) => ({ x0, x1, y0: 0, y1: Math.max(2, sideHeight(room, wallSel)), z0: -room.wallThicknessCm, z1: 0 }));
    if (!boxes.length) return null;
    const pad = 1;
    const parts = boxes.map((b) => {
      const box = new THREE.BoxGeometry(b.x1 - b.x0 + pad * 2, b.y1 - b.y0 + pad * 2, b.z1 - b.z0 + pad * 2);
      box.translate((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, (b.z0 + b.z1) / 2);
      const edges = new THREE.EdgesGeometry(box);
      box.dispose();
      return edges;
    });
    if (parts.length === 1) return parts[0];
    const all = mergeGeometries(parts)!;
    parts.forEach((g) => g.dispose());
    return all;
  }, [feature, wallSel, room]);
  React.useEffect(() => () => geometry?.dispose(), [geometry]);
  if (!wallSel || !geometry) return null;
  const frame = wallFrame(room, wallSel);
  return (
    <group position={[frame.originX, 0, frame.originZ]} rotation={[0, frame.rotationY, 0]}>
      <lineSegments geometry={geometry} renderOrder={10}>
        <lineBasicMaterial toneMapped={false} color={feature ? "#b07a3e" : "#8f8173"} depthTest={false} transparent opacity={0.95} />
      </lineSegments>
    </group>
  );
}

/* -------------------------------- Dimensions ------------------------------- */

function Label({ position, children, hidden }: { position: [number, number, number]; children: React.ReactNode; hidden: boolean }) {
  return (
    <SceneLabel position={position} zIndex={20} style={{ pointerEvents: "none", display: hidden ? "none" : undefined }}>
      <div className="whitespace-nowrap rounded-full border border-line bg-surface/90 px-2 py-0.5 text-[11px] font-medium tabular-nums text-ink shadow-soft backdrop-blur">
        {children}
      </div>
    </SceneLabel>
  );
}

function RoomDimensions({ room, hidden }: { room: Room; hidden: boolean }) {
  const L = room.lengthCm;
  const W = room.widthCm;
  const y = 2;
  if (room.shape) {
    const walls = wallsOf(room);
    const corner = walls[0].a;
    return (
      <group>
        {walls.map((w) => (
          <Label key={w.id} hidden={hidden} position={[(w.a.x + w.b.x) / 2 + w.normal.x * 22, y, (w.a.z + w.b.z) / 2 + w.normal.z * 22]}>
            {Math.round(w.length * 10) / 10} cm
          </Label>
        ))}
        {!isGarden(room) && <Label hidden={hidden} position={[corner.x + 22 * (walls[0].dir.x + walls[0].normal.x), room.ceilingHeightCm / 2, corner.z + 22 * (walls[0].dir.z + walls[0].normal.z)]}>↕ {room.ceilingHeightCm} cm</Label>}
      </group>
    );
  }
  return (
    <group>
      <Label hidden={hidden} position={[L / 2, y, 22]}>{L} cm</Label>
      <Label hidden={hidden} position={[L - 22, y, W / 2]}>{W} cm</Label>
      {!isGarden(room) && <Label hidden={hidden} position={[22, room.ceilingHeightCm / 2, 22]}>↕ {room.ceilingHeightCm} cm</Label>}
    </group>
  );
}

/* ---------------------------- Floor plan underlay --------------------------- */

function FloorPlanUnderlay({ room }: { room: Room }) {
  const plan = room.floorPlan;
  const [texture, setTexture] = React.useState<{ tex: THREE.Texture; aspect: number } | null>(null);
  React.useEffect(() => {
    let cancelled = false;
    let loaded: THREE.Texture | null = null;
    if (!plan?.imageKey || !plan.showIn3D) {
      setTexture(null);
      return;
    }
    getImageUrl(plan.imageKey).then((url) => {
      if (!url || cancelled) return;
      new THREE.TextureLoader().load(url, (tex) => {
        if (cancelled) return tex.dispose();
        tex.colorSpace = THREE.SRGBColorSpace;
        loaded = tex;
        const img = tex.image as HTMLImageElement;
        setTexture({ tex, aspect: img.height / img.width });
      });
    });
    return () => {
      cancelled = true;
      loaded?.dispose();
    };
  }, [plan?.imageKey, plan?.showIn3D]);
  if (!plan || !plan.showIn3D || !texture) return null;
  const w = plan.widthCm;
  const h = plan.widthCm * texture.aspect;
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[plan.offsetXCm + w / 2, 0.4, plan.offsetZCm + h / 2]} renderOrder={1}>
      <planeGeometry args={[w, h]} />
      <meshBasicMaterial map={texture.tex} transparent opacity={plan.opacity} depthWrite={false} toneMapped={false} />
    </mesh>
  );
}

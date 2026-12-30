"use client";

import * as React from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import type { DoorFeature, FurniturePlacement, Room, WallId } from "@/lib/types";
import { boundaryHeightAt, boundaryOf, boundaryThickness, isFenceSide } from "@/lib/garden/boundaries";
import { coversGrass, dugOutOf, groundArea, groundUnder, houseAlong, houseOutlines } from "@/lib/garden/ground";
import { sideWallDef, surfaceOf, terrainOf } from "@/lib/garden/terrain";
import { areaPolygon, areaPolygonInPlan, cutShape, fromPlan } from "@/lib/geometry/areaShape";
import { isOverhead } from "@/lib/garden/items";
import { distToSegment, outline, pointInPolygon, wallById, wallsOf, type Pt } from "@/lib/geometry/shape";
import { footprintParts } from "@/lib/geometry/furniture";
import { wallFrame } from "@/lib/geometry/room";
import { useProjectStore } from "@/lib/store/projectStore";
import { mulberry32 } from "@/lib/materials/patterns";
import { clickHandler } from "../primitives";
import { RoomRootContext, useHouseRoom } from "../houseContext";
import { hideButKeepShadow } from "../cutaway";
import { boardDoor } from "./woodwork";
import { tint } from "./plantForms";
import { buildBoundary, runsBetween } from "./buildBoundary";
import { cardsGeometry } from "./foliage";
import { leafMaterial } from "./gardenMaterials";
import { groundAs } from "./groundMaterial";
import { Kit } from "./kit";
import { KitModel } from "./KitModel";

type Hidden = (camera: THREE.Camera, root: React.RefObject<THREE.Group | null> | null, room: Room, side: WallId, house: boolean | "beside") => boolean;
type Select = (s: { kind: "wall"; wall: WallId } | { kind: "feature"; id: string } | { kind: "room" }) => void;

/** The ground of a garden, with real blades of grass standing on a lawn. */
export function GardenGround({ room, onSelect }: { room: Room; onSelect: () => void }) {
  // left out where the garden is dug down
  const pits = dugOutOf(null, room.furniture).map(areaPolygonInPlan);
  const key = JSON.stringify([outline(room), pits]);
  const house = useHouseRoom();
  const geometry = React.useMemo(() => {
    const shape = (pts: Pt[]) => new THREE.Shape(pts.map((p) => new THREE.Vector2(p.x, -p.z)));
    const g = new THREE.ShapeGeometry(pits.length ? cutShape(outline(room), pits).map(shape) : shape(outline(room)));
    g.rotateX(-Math.PI / 2);
    return g;
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  React.useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <>
      <mesh name="floor" geometry={geometry} material={groundAs(room.floorMaterial, room.floorLaying)} receiveShadow onClick={clickHandler(onSelect)} />
      {!house && <Grass room={room} />}
    </>
  );
}

const TUFT_CM = 7;
const GRASSY: ReadonlySet<string> = new Set(["lawn", "meadow"]);

/** Tufts of grass over the lawn, kept off patios, beds and anything standing on the ground. */
function Grass({ room }: { room: Room }) {
  const ref = React.useRef<THREE.InstancedMesh>(null);
  const standing = room.furniture.filter((f) => f.category !== "person" && (f.category === "gardenArea" || f.elevationCm < 1 || Math.abs(f.elevationCm - groundUnder(f, room.furniture)) < 1));
  const key = JSON.stringify([outline(room), room.floorMaterial, standing.map((f) => [f.xCm, f.zCm, f.rotationDeg, f.widthCm, f.depthCm, f.params.shape, f.params.area, f.params.outline, ...(f.category === "gardenArea" ? [f.heightCm, f.elevationCm, f.params.ground, f.params.terrain, f.params.sideWall, f.params.laying] : [])])]);
  const tufts = React.useMemo(() => {
    const mown = GRASSY.has(room.floorMaterial);
    if (!mown && !standing.some((f) => f.category === "gardenArea" && (GRASSY.has(f.params.ground ?? "") || f.params.terrain?.bankCm))) return [];
    const poly = outline(room);
    const rand = mulberry32(12);
    const area = room.lengthCm * room.widthCm;
    const n = Math.min(30000, Math.round(area / 36));
    const areas = room.furniture.filter((f) => f.category === "gardenArea");
    const solid = standing.filter((f) => f.category !== "gardenArea" && !isOverhead(f) && f.params.shape !== "round").flatMap((f) => footprintParts(f));
    // lawns laid on the garden grow too, wherever they are the top of what lies there
    const lawns = areas.filter((a) => (a.params.area ?? "plain") === "plain" && (GRASSY.has(a.params.ground ?? "") || terrainOf(a).bankCm));
    const out: { x: number; y: number; z: number; s: number; r: number; c: number; on?: FurniturePlacement }[] = [];
    for (let i = 0; i < n; i++) {
      const q: (typeof out)[number] = { x: rand() * room.lengthCm, y: 0, z: rand() * room.widthCm, s: 0.7 + rand() * 0.6, r: rand() * 6.3, c: rand() };
      if (!pointInPolygon(poly, q, -2)) continue;
      const over = areas.filter((a) => coversGrass(a, q.x, q.z));
      if (over.length) {
        const on = groundArea(q.x, q.z, areas);
        if (!on || !lawns.includes(on) || over.some((a) => a !== on && a.elevationCm + a.heightCm > on.elevationCm + surfaceOf(on).at(fromPlan(on, q)))) continue;
        const margin = sideWallDef(on.params.sideWall).widthCm + 2;
        const own = fromPlan(on, q);
        const side = areaPolygon(on).reduce((n, a, k, all) => Math.min(n, distToSegment(own, a, all[(k + 1) % all.length])), Infinity);
        const bank = terrainOf(on).bankCm;
        if ((!bank && side < margin) || (bank && !GRASSY.has(on.params.ground ?? "") && side > bank - 2)) continue;
        q.y = on.elevationCm + surfaceOf(on).at(own);
        if (GRASSY.has(on.params.ground ?? "")) q.on = on;
      } else if (!mown) continue;
      if (solid.some((s) => pointInPolygon(s, q, 0))) continue;
      out.push(q);
    }
    return out;
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const geometry = React.useMemo(() => {
    const rand = mulberry32(3);
    const long = room.floorMaterial === "meadow" ? 1.7 : 1;
    const g = cardsGeometry(Array.from({ length: 2 }, () => ({ at: new THREE.Vector3(rand() * 3 - 1.5, 0, rand() * 3 - 1.5), out: new THREE.Vector3(0, 1, 0), size: TUFT_CM, light: 1 })), "#ffffff", 4, { upright: true, hueVary: 0 });
    g.scale(1, 0.62 * long, 1);
    // blades catch the light like the lawn they grow out of
    const nor = g.attributes.normal;
    for (let i = 0; i < nor.count; i++) nor.setXYZ(i, 0, 1, 0);
    return g;
  }, [room.floorMaterial]);
  React.useEffect(() => () => geometry.dispose(), [geometry]);
  React.useLayoutEffect(() => {
    const m = ref.current;
    if (!m) return;
    const o = new THREE.Object3D();
    const c = new THREE.Color();
    // the blades take the colour chosen for the lawn
    const chosen = groundAs(room.floorMaterial, room.floorLaying).color;
    tufts.forEach((t, i) => {
      o.position.set(t.x, t.y, t.z);
      o.rotation.set(0, t.r, 0);
      o.scale.setScalar(t.s);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
      m.setColorAt(i, c.setHSL(0.225 + t.c * 0.035, 0.52, 0.19 + ((t.c * 7) % 1) * 0.08).multiply(t.on ? groundAs(t.on.params.ground!, t.on.params.laying).color : chosen));
    });
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.computeBoundingSphere();
  }, [tufts, room.floorMaterial, room.floorLaying]);
  if (!tufts.length) return null;
  return <instancedMesh key={tufts.length} ref={ref} args={[geometry, leafMaterial("blade"), tufts.length]} receiveShadow raycast={() => null} />;
}

/** One side of a garden: its fence, wall or hedge, with any gates in it. */
export function FenceSide({ room, side, select, hidden }: { room: Room; side: WallId; select: Select; hidden: Hidden }) {
  const b = boundaryOf(room, side);
  const frame = wallFrame(room, side);
  const ref = React.useRef<THREE.Group>(null);
  const root = React.useContext(RoomRootContext);
  const house = useHouseRoom();
  useFrame(({ camera }) => hideButKeepShadow(ref.current, hidden(camera, root, room, side, house?.cutaway ? "beside" : !!house)));
  const gates = room.features.filter((f): f is DoorFeature => f.type === "door" && f.wall === side);
  const rooms = useProjectStore((s) => s.rooms);
  const behind = React.useMemo(() => {
    const wall = wallById(room, side);
    return wall ? houseAlong(wall, houseOutlines(room, rooms)) : [];
  }, [room, side, rooms]);
  // where a room of the house stands on the line, that is what's there
  const gaps = [...gates.map((f): [number, number] => [f.offsetCm, f.offsetCm + f.widthCm]), ...behind];
  const corner = behind.some(([from]) => from < 1) ? 0 : outsideCorner(room, side);
  // sides overlap where they meet at a corner: a hair's difference in height, so their tops don't flicker
  const hair = 1 + (wallsOf(room).findIndex((w) => w.id === side) % 3) * 0.0008;
  if (b.style === "open" || b.style === "house") return null;
  return (
    <group position={[frame.originX, 0, frame.originZ]} rotation={[0, frame.rotationY, 0]}>
      <group ref={ref} name={`fence-${side}`}>
        <group
          scale={[1, hair, 1]}
          onClick={clickHandler(() => {
            select({ kind: "wall", wall: side });
          })}
        >
          <KitModel id={JSON.stringify([b, frame.length, gaps, corner])} build={() => buildBoundary({ style: b.style, lengthCm: frame.length, heightCm: b.heightCm, endHeightCm: b.endHeightCm, thicknessCm: b.thicknessCm, finish: b.finish, color: b.color, gaps, cornerCm: corner })} />
        </group>
        {gates.map((f) => (
          <group key={f.id} onClick={clickHandler(() => select({ kind: "feature", id: f.id }))}>
            <Gate f={f} room={room} side={side} />
          </group>
        ))}
      </group>
    </group>
  );
}

/** How far a side runs on past its start to fill the corner with the side before it. */
function outsideCorner(room: Room, side: WallId): number {
  const ws = wallsOf(room);
  const i = ws.findIndex((w) => w.id === side);
  const w = ws[i];
  const prev = ws[(i + ws.length - 1) % ws.length];
  // an inside corner needs nothing
  if (prev.dir.x * w.dir.z - prev.dir.z * w.dir.x <= 0.01) return 0;
  if (!isFenceSide(room, prev.id)) return 0;
  const p = boundaryOf(room, prev.id);
  if (p.style === "open") return 0;
  // back to where the side before it ends on the outside: less at a gentle bend
  const cos = prev.dir.x * w.dir.x + prev.dir.z * w.dir.z;
  const sin = prev.dir.x * w.dir.z - prev.dir.z * w.dir.x;
  return Math.min(boundaryThickness(p) * (cos > 0 ? sin : 1), boundaryThickness(boundaryOf(room, side)) * 1.6);
}

/** A gate in a fence or wall, swinging on its hinges like the doors indoors. */
function Gate({ f, room, side }: { f: DoorFeature; room: Room; side: WallId }) {
  const b = boundaryOf(room, side);
  const h = Math.max(60, Math.min(f.heightCm, boundaryHeightAt(b, wallFrame(room, side).length, f.offsetCm, f.offsetCm + f.widthCm)) - 2);
  const t = boundaryThickness(b);
  const angle = THREE.MathUtils.degToRad(Math.min(110, Math.max(0, f.openAngleDeg)));
  const post = 8;
  const z = -Math.min(t / 2 + 1, 14);
  const clear = f.widthCm - 2 * post;
  const leaves = f.leaves === 2 ? [{ left: true, w: clear / 2 }, { left: false, w: clear / 2 }] : [{ left: f.hinge === "left", w: clear }];
  const metal = b.style === "railings";
  const id = JSON.stringify([f.widthCm, h, f.color, b.style, f.leaves, t]);
  const posts = () => {
    const k = new Kit(5);
    for (const x of [post / 2, f.widthCm - post / 2]) {
      if (metal) k.box("metal", b.color, x - 3, x + 3, 0, h + 6, z - 3, z + 3);
      else k.box("wood", tint(f.color, -0.1), x - post / 2, x + post / 2, 0, h + 4, z - 5, z + 5);
    }
    return k.build();
  };
  const leaf = (w: number) => () => {
    const k = new Kit(9);
    if (metal) {
      for (const y of [8, h - 6]) k.box("metal", b.color, 0, w, y, y + 2, -1.2, 1.2);
      for (const x of [1, w - 1]) k.box("metal", b.color, x - 1.4, x + 1.4, 5, h, -1.4, 1.4);
      const n = Math.max(2, Math.round(w / 11));
      for (let i = 1; i < n; i++) k.rod("metal", b.color, [(w * i) / n, 8, 0], [(w * i) / n, h - 2, 0], 0.8, 0.8, 8);
      return k.build();
    }
    boardDoor(k, f.color, 0.5, w - 0.5, 5, h, -1);
    return k.build();
  };
  return (
    <group position={[f.offsetCm, 0, 0]}>
      <KitModel id={`posts${id}`} build={posts} />
      {leaves.map((l, i) => (
        <group key={i} position={[l.left ? post : f.widthCm - post, 0, z]} rotation={[0, (f.swing === "inward" ? -1 : 1) * (l.left ? 1 : -1) * angle, 0]}>
          <group scale={[l.left ? 1 : -1, 1, 1]}>
            <KitModel id={`leaf${id}${l.w}`} build={leaf(l.w)} />
          </group>
        </group>
      ))}
    </group>
  );
}

/** The bottom edge of the roof along a side that is the house: fascia, gutter and a downpipe. */
export function Eaves({ room, side, hidden }: { room: Room; side: WallId; hidden: Hidden }) {
  const frame = wallFrame(room, side);
  const ref = React.useRef<THREE.Group>(null);
  const root = React.useContext(RoomRootContext);
  const house = useHouseRoom();
  useFrame(({ camera }) => hideButKeepShadow(ref.current, hidden(camera, root, room, side, house?.cutaway ? "beside" : !!house)));
  const L = frame.length;
  const H = room.ceilingHeightCm;
  const doors = room.features.filter((f) => f.wall === side).map((f): [number, number] => [f.offsetCm - 14, f.offsetCm + f.widthCm + 14]);
  // the downpipe goes where there's bare wall, as near an end as it can
  const bare = runsBetween(6, L - 6, doors);
  const x = bare.length ? bare[bare.length - 1][1] - 6 : -1;
  return (
    <group position={[frame.originX, 0, frame.originZ]} rotation={[0, frame.rotationY, 0]}>
      <group ref={ref}>
        <KitModel
          id={JSON.stringify([L, H, room.wallThicknessCm, x])}
          raycast={false}
          build={() => {
            const k = new Kit(2);
            k.box("plastic", "#eeece6", 0, L, H, H + 2, -room.wallThicknessCm, 24);
            k.box("plastic", "#eeece6", 0, L, H, H + 19, 22, 24);
            k.box("felt", "#5a4a44", 0, L, H + 19, H + 22, -room.wallThicknessCm, 27);
            k.rod("plastic", "#26282a", [0, H + 13, 30], [L, H + 13, 30], 5.5, 5.5, 14);
            if (x > 0) {
              k.rod("plastic", "#26282a", [x, 0, 5], [x, H - 22, 5], 3.4, 3.4, 14);
              k.rod("plastic", "#26282a", [x, H - 22, 5], [x, H + 10, 30], 3.4, 3.4, 14);
              for (const y of [30, H * 0.5, H - 30]) k.box("plastic", "#26282a", x - 5, x + 5, y - 1.5, y + 1.5, 0, 5);
            }
            return k.build();
          }}
        />
      </group>
    </group>
  );
}

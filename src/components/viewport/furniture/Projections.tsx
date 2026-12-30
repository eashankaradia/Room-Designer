"use client";

import * as React from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import type { FurniturePlacement, Room, WallId } from "@/lib/types";
import { isProjector, pictureParts, projectionOf, type Projection } from "@/lib/furniture/projection";
import { isOn } from "@/lib/furniture/switches";
import { wallFrame, type Rect } from "@/lib/geometry/room";
import { shutIn } from "@/lib/geometry/shelves";
import { CANDELA_TO_SCENE } from "@/lib/lighting";
import { justLooking, tapSwitch } from "@/lib/tapSwitch";
import { useUIStore } from "@/lib/store/uiStore";
import { openFrom, RoomRootContext, useHouseRoom } from "../houseContext";
import { forgetCutaway, markCutaway } from "../cutaway";
import { clickHandler } from "../primitives";
import { wallHidden } from "../RoomScene";
import { programmeTexture } from "./programme";
import { inView } from "./screens";

/** Just off the wall, in front of its finish. */
const OFF_WALL_CM = 0.7;
/** What reaches the wall from a good portable projector, and how much of it pale paint sends back. */
const LUMENS = 900;
const PAINT = 0.8;

/** The pictures thrown on the walls by the room's projectors. `only`: just the ones on this wall. */
export function Projections({ room, only }: { room: Room; only?: WallId }) {
  return room.furniture.filter(isProjector).map((p) => <Picture key={p.id} p={p} room={room} only={only} />);
}

/** The whole picture and its parts on the wall, as text: a room that changes elsewhere rebuilds nothing. */
const layoutOf = (room: Room, t: Projection | null) => JSON.stringify(t ? [t.rect, pictureParts(room, t)] : [null, []]);

/** The parts of the picture as flat pieces just off the wall. */
function pictureGeometry(layout: string) {
  const g = new THREE.BufferGeometry();
  const [r, parts] = JSON.parse(layout) as [Rect | null, Rect[]];
  const [at, uv, index]: [number[], number[], number[]] = [[], [], []];
  if (r)
    for (const q of parts) {
      const n = at.length / 3;
      for (const [x, y] of [[q.x0, q.y0], [q.x1, q.y0], [q.x1, q.y1], [q.x0, q.y1]]) {
        at.push(x, y, OFF_WALL_CM);
        uv.push((x - r.x0) / (r.x1 - r.x0), (y - r.y0) / (r.y1 - r.y0));
      }
      index.push(n, n + 1, n + 2, n, n + 2, n + 3);
    }
  g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

function Picture({ p, room, only }: { p: FurniturePlacement; room: Room; only?: WallId }) {
  const ref = React.useRef<THREE.Group>(null);
  const root = React.useContext(RoomRootContext);
  const house = useHouseRoom();
  const realistic = useUIStore((s) => s.settings.realisticLighting);
  const invalidate = useThree((s) => s.invalidate);
  const t = projectionOf(room, p);
  const on = !!t && isOn(p) && (!only || t.wall.id === only) && !shutIn(p, room.furniture);

  // cut round windows and doorways, each part showing its own piece of the picture
  const layout = layoutOf(room, t);
  const geometry = React.useMemo(() => pictureGeometry(layout), [layout]);
  React.useEffect(() => () => geometry.dispose(), [geometry]);

  // light added to the wall rather than a panel in front of it: what is dark in the film stays wall
  const material = React.useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#000000",
        roughness: 1,
        envMapIntensity: 0,
        emissive: new THREE.Color("#ffffff"),
        emissiveMap: programmeTexture(),
        transparent: true,
        depthWrite: false,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -4,
      }),
    [],
  );
  React.useEffect(() => () => material.dispose(), [material]);
  const areaM2 = t ? ((t.rect.x1 - t.rect.x0) * (t.rect.y1 - t.rect.y0)) / 10000 : 1;
  React.useLayoutEffect(() => {
    // the same light spread over a bigger picture is dimmer
    const nits = (LUMENS * PAINT) / (Math.PI * areaM2);
    material.emissiveIntensity = realistic ? nits * CANDELA_TO_SCENE : 1.15;
    // the plain view has no real light levels, so there the picture is kept easy to see by day
    material.opacity = realistic ? 0.5 : 0.85;
    material.userData.nits = nits;
    invalidate();
  }, [material, realistic, areaM2, on, invalidate]);

  // gone with its wall when that is cut away
  const side = t?.wall.id;
  useFrame(({ camera }) => {
    const g = ref.current;
    if (!g || !side) return;
    const hidden = wallHidden(camera, root, room, side, house?.cutaway ? "beside" : !!house);
    g.visible = !hidden;
    markCutaway(g, hidden);
  });
  React.useEffect(() => {
    const g = ref.current;
    return () => forgetCutaway(g);
  }, [side]);

  if (!t || !side) return null;
  const frame = wallFrame(room, side);
  return (
    <group ref={ref} position={[frame.originX, 0, frame.originZ]} rotation={[0, frame.rotationY, 0]}>
      <mesh
        name={`picture-${p.id}`}
        visible={on}
        geometry={geometry}
        material={material}
        onBeforeRender={inView("tv", on && !house)}
        onClick={clickHandler(() => (house ? openFrom(house, { kind: "furniture", id: p.id }) : justLooking() && tapSwitch(room.id, p.id) ? undefined : useUIStore.getState().select({ kind: "furniture", id: p.id })))}
      />
    </group>
  );
}

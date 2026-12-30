"use client";

import * as React from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { MeshPortalMaterial } from "@react-three/drei";
import type { Room } from "@/lib/types";
import { CM_PER_UNIT } from "@/lib/units";
import { alcoveOf, wallBackAt } from "@/lib/windowAlcove";
import { wallFrame } from "@/lib/geometry/room";
import { placeNextTo, sameMoment, type RoomGlow } from "@/lib/doorways";
import { openingsOntoGardens, outsideRect, gardensTogether, type WayOut } from "@/lib/garden/outside";
import { isGarden } from "@/lib/garden/boundaries";
import { storeyHeights } from "@/lib/house";
import { useShownRooms } from "@/lib/live/liveStore";
import { useUIStore } from "@/lib/store/uiStore";
import { useStillOpen } from "../features/doorMotion";
import { RoomRootContext } from "../houseContext";
import { EaseLights } from "../EaseLights";
import { ONCE_MOVED, SmoothPortal } from "../redraw";
import { wallHidden } from "../RoomScene";
import { outdoorColours, realisticExposure } from "../Viewport3D";
import { GardenBeside, HouseOutside } from "./HouseOutside";
import { OutdoorLighting, outdoorState, pitsBeside, roadsBeside, seenFromInside } from "./OutdoorLight";

/** The garden seen through a room's windows and open or glazed doors, or nothing if none of them looks onto one. */
export function OutsideView({ room, realistic, here }: { room: Room; realistic: boolean; here: RoomGlow }) {
  const rooms = useShownRooms();
  // a door on its way shut still shows what's outside
  const closing = useStillOpen(room.features);
  const seen = React.useMemo(() => openingsOntoGardens(room, rooms, closing), [room, rooms, closing]);
  if (!seen.length) return null;
  return <Outside room={room} rooms={rooms} seen={seen} realistic={realistic} here={here} />;
}

/** The panes of an opening, in its wall's own frame: at the far face of the wall, so frames, glass and curtains are in front of them. */
function panesOf(f: WayOut, t: number, ceilingCm: number): THREE.Vector3[][] {
  const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  if (f.type !== "bayWindow") {
    const r = outsideRect(f, ceilingCm);
    const z = -wallBackAt(f, t) + 0.05;
    return [[v(r.x0, r.y0, z), v(r.x1, r.y0, z), v(r.x1, r.y1, z), v(r.x0, r.y1, z)]];
  }
  // the three sides of the bay, just outside its glass
  const d = Math.max(1, f.projectionCm);
  const o = Math.max(10, t * 0.75) * 0.9;
  const [x0, x1] = [f.offsetCm, f.offsetCm + f.widthCm];
  if (x1 - x0 - 2 * d < 10) return [];
  const [y0, y1] = [f.elevationCm + 2.5, f.elevationCm + f.heightCm];
  const pts = [[x0, 0], [x0 + d, -d], [x1 - d, -d], [x1, 0]];
  return pts.slice(0, 3).map(([ax, az], i) => {
    const [bx, bz] = pts[i + 1];
    const len = Math.hypot(bx - ax, bz - az);
    const nx = ((bz - az) / len) * o;
    const nz = (-(bx - ax) / len) * o;
    return [v(ax + nx, y0, az + nz), v(bx + nx, y0, bz + nz), v(bx + nx, y1, bz + nz), v(ax + nx, y1, az + nz)];
  });
}

const _frustum = new THREE.Frustum();
const _m = new THREE.Matrix4();
const _box = new THREE.Box3();
const _eye = new THREE.Vector3();

/** Dots across the picture of outdoors for each one on the screen, where speed matters more than the finest twigs. */
const SOFTER = 0.75;
const _screen = new THREE.Vector2();
/**
 * The portal draws its picture as sharp as the screen, smoothed eight times
 * over. Behind glass, a little less looks the same and is about half the work.
 */
function lighten(mesh: THREE.Mesh, gl: THREE.WebGLRenderer) {
  const target = (mesh.material as THREE.ShaderMaterial & { map?: THREE.Texture | null }).map?.renderTarget;
  if (!target) return;
  const ui = useUIStore.getState();
  const fine = ui.settings.quality === "high" || ui.render.status === "rendering";
  gl.getDrawingBufferSize(_screen).multiplyScalar(fine ? 1 : SOFTER).floor();
  if (target.width === _screen.x && target.height === _screen.y) return;
  target.samples = fine ? 8 : 4;
  target.setSize(_screen.x, _screen.y);
}

/**
 * Everything outdoors is one scene, drawn once however many windows look onto
 * it: they are all panes of one mesh. A pane that can't be seen (its wall is cut
 * away, it is out of view or you are behind it) is left out, and with none left
 * nothing outdoors is drawn at all.
 */
function Outside({ room, rooms, seen, realistic, here }: { room: Room; rooms: Room[]; seen: ReturnType<typeof openingsOntoGardens>; realistic: boolean; here: RoomGlow }) {
  const sky = useUIStore((s) => s.settings.sky);
  const root = React.useContext(RoomRootContext);
  const ref = React.useRef<THREE.Mesh>(null);
  const t = room.wallThicknessCm;
  const key = JSON.stringify([seen.map((s) => [s.opening.type, s.opening.wall, s.opening.offsetCm, s.opening.widthCm, s.opening.elevationCm, s.opening.heightCm, s.opening.type === "bayWindow" ? s.opening.projectionCm : alcoveOf(s.opening)]), t, room.ceilingHeightCm, room.shape, room.lengthCm, room.widthCm]);
  const { geometry, panes } = React.useMemo(() => {
    const pos: number[] = [];
    const list: { wall: string; at: THREE.Vector3; into: THREE.Vector3; box: THREE.Box3 }[] = [];
    for (const { opening } of seen) {
      const f = wallFrame(room, opening.wall);
      const m = new THREE.Matrix4().makeRotationY(f.rotationY).setPosition(f.originX, 0, f.originZ);
      for (const quad of panesOf(opening, t, room.ceilingHeightCm)) {
        const q = quad.map((p) => p.applyMatrix4(m));
        q.forEach((p) => pos.push(p.x, p.y, p.z));
        const into = q[1].clone().sub(q[0]).cross(q[3].clone().sub(q[0])).normalize();
        list.push({ wall: opening.wall, at: q[0], into, box: new THREE.Box3().setFromPoints(q) });
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(list.flatMap(() => [0, 0, 1, 0, 1, 1, 0, 1]), 2));
    g.setIndex(list.flatMap((_, i) => [0, 1, 2, 0, 2, 3].map((k) => i * 4 + k)));
    g.computeVertexNormals();
    return { geometry: g, panes: list };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  React.useEffect(() => () => geometry.dispose(), [geometry]);
  const was = React.useRef<{ geometry: unknown; shown: string }>({ geometry: null, shown: "" });
  /** Which panes can be seen now; `aside`: or could be, if you turned your head. */
  const inSight = (mesh: THREE.Mesh, camera: THREE.Camera, aside = false) => {
    _frustum.setFromProjectionMatrix(_m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const eye = mesh.worldToLocal(_eye.copy(camera.position));
    const straightDown = useUIStore.getState().viewMode === "top";
    return panes.map((p) => !straightDown && (eye.x - p.at.x) * p.into.x + (eye.y - p.at.y) * p.into.y + (eye.z - p.at.z) * p.into.z > 0 && (aside || _frustum.intersectsBox(_box.copy(p.box).applyMatrix4(mesh.matrixWorld))) && !wallHidden(camera, root, room, p.wall, false));
  };
  const seenThrough = {
    of: room.id,
    now: (camera: THREE.Camera) => {
      const mesh = ref.current;
      if (!mesh) return [];
      const shown = inSight(mesh, camera);
      return panes.filter((_, i) => shown[i]).map((p) => mesh.localToWorld(p.box.getCenter(new THREE.Vector3())));
    },
  };
  useFrame(({ camera, gl }) => {
    const mesh = ref.current;
    if (!mesh) return;
    lighten(mesh, gl);
    showPanes(mesh, inSight(mesh, camera));
  }, ONCE_MOVED);
  const showPanes = (mesh: THREE.Mesh, shown: boolean[]) => {
    mesh.visible = shown.includes(true);
    const now = shown.map(Number).join("");
    if (was.current.geometry === geometry && was.current.shown === now) return;
    was.current = { geometry, shown: now };
    const index = geometry.index!;
    let n = 0;
    shown.forEach((s, i) => s && [0, 1, 2, 0, 2, 3].forEach((k) => index.setX(n++, i * 4 + k)));
    index.needsUpdate = true;
    geometry.setDrawRange(0, n);
  };
  // the next frame puts back the panes the view itself needs
  const latest = React.useRef<(camera: THREE.Camera) => void>(() => {});
  React.useEffect(() => {
    latest.current = (camera) => ref.current && showPanes(ref.current, inSight(ref.current, camera, true));
  });
  const widen = React.useCallback((camera: THREE.Camera) => latest.current(camera), []);

  // the nearest garden sets the scene; the others are drawn beside it
  const main = seen[0].gardens[0];
  const gardens = React.useMemo(() => {
    const ids = new Map([main, ...seen.flatMap((s) => s.gardens)].flatMap((g) => gardensTogether(g, rooms)).map((g) => [g.id, g] as const));
    return [...ids.values()];
  }, [main, seen, rooms]);
  const place = placeNextTo(room, main);
  const floors = React.useMemo(() => storeyHeights(rooms.filter((r) => r.projectId === room.projectId && !isGarden(r))), [rooms, room.projectId]);
  const down = (floors.get(room.house.level) ?? 0) - (floors.get(main.house.level) ?? 0);
  const lit = React.useMemo(() => ({ ...main, lighting: sameMoment(main.lighting, room.lighting) }), [main, room.lighting]);
  const roads = React.useMemo(() => roadsBeside(main, gardens, rooms), [main, gardens, rooms]);
  const pits = React.useMemo(() => pitsBeside(main, gardens), [main, gardens]);
  const outdoor = outdoorColours(Math.min(1, lit.lighting.daylight));
  return (
    <mesh ref={ref} name="garden-view" geometry={geometry} raycast={() => null}>
      <MeshPortalMaterial worldUnits events={false} blur={0} resolution={64}>
        <color attach="background" args={[outdoor.background]} />
        <SmoothPortal pane={ref} widen={widen}>
          <EaseLights inside />
          <group position={[place.x / CM_PER_UNIT, -down / CM_PER_UNIT, place.z / CM_PER_UNIT]} rotation={[0, (place.turnDeg * Math.PI) / 180, 0]}>
            <OutdoorLighting room={lit} sky={sky} roads={roads} pits={pits} trees expose={false} scale={seenFromInside(outdoorState(lit, sky).exposure, realistic ? realisticExposure(here.luminance * Math.PI * 1.3) : room.lighting.exposure)} />
            <HouseOutside from={lit} gardens={gardens} indoorsAt={floors.get(room.house.level) ?? 0} panes={seenThrough} />
            {gardens.map((g) => (
              <GardenBeside key={g.id} from={lit} garden={g} />
            ))}
          </group>
        </SmoothPortal>
      </MeshPortalMaterial>
    </mesh>
  );
}

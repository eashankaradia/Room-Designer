"use client";

import * as React from "react";
import * as THREE from "three";
import { Canvas, useThree } from "@react-three/fiber";
import { useProgress } from "@react-three/drei";
import { keepSnapshot, snapshotFailed } from "@/lib/designSnapshots";
import { isGarden } from "@/lib/garden/boundaries";
import { defaultRoomLighting } from "@/lib/lighting";
import { useProjectStore } from "@/lib/store/projectStore";
import type { Room } from "@/lib/types";
import { CM_PER_UNIT } from "@/lib/units";
import { OutdoorLighting } from "../viewport/garden/OutdoorLight";
import { HouseRoomContext } from "../viewport/houseContext";
import { LightingContext } from "../viewport/lightingContext";
import { thoroughMirrors } from "../viewport/mirrorPass";
import { SmoothRender } from "../viewport/redraw";
import { RoomScene } from "../viewport/RoomScene";
import { Lighting } from "../viewport/Viewport3D";

export interface SnapshotJob {
  key: string;
  /** Where the picture is kept. */
  place: string;
  /** The room as it looks in the design. */
  room: Room;
}

const WIDTH = 720;
const HEIGHT = 540;
/** Pictures drawn, and time passed, before keeping one: shadows, textures and surroundings land a little after the furniture. */
const SETTLE_DRAWS = 8;
const SETTLE_MS = 600;
/** Keep what there is after this long, if a photo or 3D file never arrives. */
const MAX_LOAD_MS = 12000;

/**
 * Draws the pictures still missing, one after the other, on a canvas out of
 * sight. Only there while something is missing, so it costs nothing afterwards.
 */
export default function SnapshotMaker({ job }: { job: SnapshotJob }) {
  return (
    <div aria-hidden className="pointer-events-none fixed left-0 top-0 -z-10 opacity-0" style={{ width: WIDTH, height: HEIGHT }} data-testid="snapshot-maker">
      <GiveUp job={job}>
        <Canvas frameloop="demand" dpr={1} shadows="percentage" gl={{ antialias: true }} camera={{ fov: 38, near: 0.05, far: 400 }}>
          <Shot key={job.key} job={job} />
        </Canvas>
      </GiveUp>
    </div>
  );
}

/** A design that can't be drawn keeps its plan, and the next one gets its turn. */
class GiveUp extends React.Component<{ job: SnapshotJob; children: React.ReactNode }, { failed: string | null }> {
  state = { failed: null as string | null };
  static getDerivedStateFromError() {
    return { failed: "?" };
  }
  componentDidCatch() {
    this.setState({ failed: this.props.job.key });
    snapshotFailed(this.props.job.key);
  }
  componentDidUpdate(before: { job: SnapshotJob }) {
    if (before.job.key !== this.props.job.key && this.state.failed) this.setState({ failed: null });
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

function Shot({ job }: { job: SnapshotJob }) {
  const get = useThree((s) => s.get);
  const garden = isGarden(job.room);
  // the same clear daylight for every design, so they can be compared; its own lamps stay as they are
  const room = React.useMemo<Room>(() => {
    const { fixtures, overhead } = job.room.lighting;
    // people wander about: the picture is of the room
    return { ...job.room, furniture: job.room.furniture.filter((f) => f.category !== "person"), lighting: { ...defaultRoomLighting(), fixtures, overhead } };
  }, [job.room]);
  // no windows to take into account: drawn curtains would leave the picture dark
  const litAs = React.useMemo<Room>(() => ({ ...room, features: [] }), [room]);
  const lighting = React.useMemo(() => ({ room: room.lighting, shadowIds: new Set<string>() }), [room]);

  React.useLayoutEffect(() => {
    const { camera, invalidate } = get();
    camera.userData.still = true;
    frame(camera as THREE.PerspectiveCamera, room, WIDTH / HEIGHT);
    invalidate();
  }, [get, room]);

  const seen = React.useRef({ draws: 0, since: 0, last: false, done: false });
  const onDrawn = React.useCallback(() => {
    const s = seen.current;
    if (s.done) return;
    const { gl, invalidate } = get();
    const now = performance.now();
    if (!s.draws) s.since = now;
    s.draws += 1;
    const waited = now - s.since;
    const loading = useProgress.getState().active && waited < MAX_LOAD_MS;
    if (s.draws < SETTLE_DRAWS || waited < SETTLE_MS || loading) return invalidate();
    if (!s.last) {
      // once more, with every mirror sharp
      s.last = true;
      thoroughMirrors(gl, true);
      return invalidate();
    }
    thoroughMirrors(gl, false);
    s.done = true;
    // straight after drawing, while the picture is still in the canvas
    gl.domElement.toBlob((blob) => (blob ? void keepSnapshot(job.place, job.key, blob, job.room, useProjectStore.getState().products) : snapshotFailed(job.key)), "image/jpeg", 0.85);
  }, [get, job]);

  return (
    <>
      <color attach="background" args={[garden ? "#cfdbe4" : "#ece7df"]} />
      <SmoothRender onDrawn={onDrawn} />
      {garden ? <OutdoorLighting room={room} sky="sunny" /> : <Lighting room={litAs} />}
      <HouseRoomContext.Provider value={STILL}>
        <LightingContext.Provider value={lighting}>
          <RoomScene room={room} />
        </LightingContext.Provider>
      </HouseRoomContext.Provider>
    </>
  );
}
const STILL = { onOpen: () => {}, still: true };

/** Look in from above at an angle, as close as still shows the whole room. */
function frame(camera: THREE.PerspectiveCamera, room: Room, aspect: number) {
  const x = (room.lengthCm / 2 + room.wallThicknessCm) / CM_PER_UNIT;
  const z = (room.widthCm / 2 + room.wallThicknessCm) / CM_PER_UNIT;
  // a garden's fences are lower than its "ceiling", which is only sky
  const top = isGarden(room) ? 1.8 : room.ceilingHeightCm / CM_PER_UNIT;
  const dir = new THREE.Vector3(0.5, 1.05, 0.9).normalize();
  const target = new THREE.Vector3(0, top * 0.3, 0);
  camera.position.copy(target).add(dir);
  camera.lookAt(target);
  const inv = camera.quaternion.clone().invert();
  const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * 0.95;
  let dist = 1;
  for (const px of [-x, x])
    for (const pz of [-z, z])
      for (const py of [0, top]) {
        const p = new THREE.Vector3(px, py, pz).sub(target).applyQuaternion(inv);
        dist = Math.max(dist, p.z + Math.abs(p.y) / tan, p.z + Math.abs(p.x) / (tan * aspect));
      }
  camera.position.copy(target).addScaledVector(dir, dist);
  camera.updateProjectionMatrix();
}

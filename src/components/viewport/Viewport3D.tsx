"use client";

import * as React from "react";
import * as THREE from "three";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Environment, Grid, Lightformer, OrbitControls, OrthographicCamera, PerspectiveCamera } from "@react-three/drei";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import type { Room } from "@/lib/types";
import { CM_PER_UNIT } from "@/lib/units";
import { useUIStore } from "@/lib/store/uiStore";
import { RoomScene } from "./RoomScene";

/** Live renderer handles, used for screenshots. */
export const sceneHandles: { gl: THREE.WebGLRenderer | null; scene: THREE.Scene | null; camera: THREE.Camera | null } = {
  gl: null,
  scene: null,
  camera: null,
};

export function captureScreenshot(): string | null {
  const { gl, scene, camera } = sceneHandles;
  if (!gl || !scene || !camera) return null;
  gl.render(scene, camera);
  return gl.domElement.toDataURL("image/png");
}

export default function Viewport3D({ room, paused = false }: { room: Room; paused?: boolean }) {
  const select = useUIStore((s) => s.select);
  const settings = useUIStore((s) => s.settings);
  return (
    <Canvas
      frameloop={paused ? "never" : "always"}
      shadows={settings.shadows ? "soft" : false}
      dpr={settings.quality === "high" ? [1, 2] : [1, 1.5]}
      gl={{ antialias: true, powerPreference: "high-performance" }}
      onPointerMissed={(e) => e.button === 0 && select(null)}
      className="!absolute inset-0"
      data-testid="viewport-canvas"
    >
      <color attach="background" args={["#ece7df"]} />
      <Handles />
      <Cameras room={room} />
      <Lighting room={room} />
      <RoomScene room={room} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.012, 0]} receiveShadow>
        <circleGeometry args={[80, 64]} />
        <meshStandardMaterial color="#e3ddd3" roughness={1} />
      </mesh>
      {settings.showGrid && (
        <Grid
          position={[0, -0.009, 0]}
          infiniteGrid
          cellSize={0.1}
          cellThickness={0.5}
          cellColor="#cfc6b8"
          sectionSize={1}
          sectionThickness={1}
          sectionColor="#ad9f8c"
          fadeDistance={35}
          fadeStrength={1.5}
        />
      )}
    </Canvas>
  );
}

function Handles() {
  const { gl, scene, camera } = useThree();
  React.useEffect(() => {
    sceneHandles.gl = gl;
    sceneHandles.scene = scene;
    sceneHandles.camera = camera;
  }, [gl, scene, camera]);
  return null;
}

/* --------------------------------- Lighting -------------------------------- */

function Lighting({ room }: { room: Room }) {
  const quality = useUIStore((s) => s.settings.quality);
  const span = Math.max(room.lengthCm, room.widthCm) / CM_PER_UNIT;
  const H = room.ceilingHeightCm / CM_PER_UNIT;
  const lightRef = React.useRef<THREE.DirectionalLight>(null);
  const r = span / 2 + 2;
  React.useEffect(() => {
    const l = lightRef.current;
    if (!l) return;
    const cam = l.shadow.camera;
    cam.left = -r;
    cam.right = r;
    cam.top = r;
    cam.bottom = -r;
    cam.near = 0.5;
    cam.far = 60;
    cam.updateProjectionMatrix();
  }, [r]);
  const mapSize = quality === "high" ? 4096 : 2048;
  return (
    <>
      <hemisphereLight args={["#fff8ee", "#e2d6c4", 1.1]} />
      <ambientLight intensity={0.25} />
      <directionalLight
        ref={lightRef}
        position={[-span * 0.9, span * 1.6 + 6, span * 1.1 + 2]}
        intensity={2.0}
        color="#fff1dc"
        castShadow
        shadow-mapSize={[mapSize, mapSize]}
        shadow-bias={-0.0003}
        shadow-normalBias={0.02}
      />
      <pointLight position={[0, H - 0.3, 0]} intensity={9} distance={0} decay={2} color="#ffe6c4" />
      <Environment resolution={128} frames={1}>
        <Lightformer form="rect" intensity={1.5} color="#fff4e6" position={[0, 6, -8]} scale={[16, 6, 1]} />
        <Lightformer form="rect" intensity={0.8} color="#e8eef4" position={[8, 4, 6]} scale={[10, 4, 1]} />
        <Lightformer form="circle" intensity={2} color="#ffffff" position={[0, 12, 0]} scale={[8, 8, 1]} rotation-x={Math.PI / 2} />
      </Environment>
    </>
  );
}

/* --------------------------------- Cameras --------------------------------- */

function Cameras({ room }: { room: Room }) {
  const viewMode = useUIStore((s) => s.viewMode);
  const projection = useUIStore((s) => s.projection);
  const ortho = viewMode === "top" || (projection === "orthographic" && viewMode !== "walk");
  return (
    <>
      {ortho ? (
        <OrthographicCamera makeDefault near={0.1} far={400} position={[10, 10, 10]} zoom={60} />
      ) : (
        <PerspectiveCamera makeDefault fov={viewMode === "walk" ? 70 : 45} near={0.05} far={400} position={[8, 8, 8]} />
      )}
      {viewMode === "walk" ? (
        <WalkControls room={room} />
      ) : (
        <OrbitControls
          makeDefault
          enableDamping
          dampingFactor={0.12}
          enableRotate={viewMode !== "top"}
          screenSpacePanning
          maxPolarAngle={viewMode === "orbit" ? Math.PI * 0.495 : Math.PI / 2}
          minDistance={0.3}
          maxDistance={80}
        />
      )}
      <Framer room={room} ortho={ortho} />
    </>
  );
}

/** Positions the camera for the current view whenever the view, projection or room changes. */
function Framer({ room, ortho }: { room: Room; ortho: boolean }) {
  const { camera, controls, size } = useThree();
  const viewMode = useUIStore((s) => s.viewMode);
  const frameRequest = useUIStore((s) => s.frameRequest);
  const L = room.lengthCm / CM_PER_UNIT;
  const W = room.widthCm / CM_PER_UNIT;
  const H = room.ceilingHeightCm / CM_PER_UNIT;
  const t = (2 * room.wallThicknessCm) / CM_PER_UNIT;

  React.useEffect(() => {
    if (viewMode === "walk" || viewMode === "plan") return;
    const orbit = controls as unknown as OrbitControlsImpl | null;
    const target = new THREE.Vector3(0, viewMode === "orbit" ? H * 0.35 : 0, 0);
    const dir =
      viewMode === "top"
        ? new THREE.Vector3(0, 1, 0.0001)
        : viewMode === "dollhouse"
          ? new THREE.Vector3(0.55, 1.05, 0.85)
          : new THREE.Vector3(0.62, 0.45, 0.85);
    dir.normalize();
    const radius = 0.5 * Math.sqrt((L + t) ** 2 + (W + t) ** 2 + H ** 2);

    if (camera instanceof THREE.OrthographicCamera) {
      camera.position.copy(target).addScaledVector(dir, 40);
      const spanX = viewMode === "top" ? L + t + 1 : radius * 2.3;
      const spanY = viewMode === "top" ? W + t + 1 : radius * 1.9;
      camera.zoom = Math.max(5, Math.min(size.width / spanX, size.height / spanY));
      camera.updateProjectionMatrix();
    } else if (camera instanceof THREE.PerspectiveCamera) {
      const fov = THREE.MathUtils.degToRad(camera.fov);
      const fit = Math.max(1, size.width / size.height < 1 ? (size.height / size.width) : 1);
      const dist = (radius / Math.sin(fov / 2)) * 1.2 * fit;
      camera.position.copy(target).addScaledVector(dir, dist);
    }
    camera.up.set(0, 1, 0);
    camera.lookAt(target);
    if (orbit) {
      orbit.target.copy(target);
      orbit.update();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [frameRequest, room.id, L, W, H, ortho, camera, controls, viewMode]);
  return null;
}

/* ------------------------------ Walk controls ------------------------------ */

/**
 * Eye-level walkthrough. Drag to look around, WASD / arrow keys to walk,
 * Shift to move faster. The viewer stays inside the room's interior.
 */
function WalkControls({ room }: { room: Room }) {
  const { camera, gl } = useThree();
  const eyeHeight = useUIStore((s) => s.settings.eyeHeightCm) / CM_PER_UNIT;
  const speed = useUIStore((s) => s.settings.walkSpeedCmPerSec) / CM_PER_UNIT;
  const frameRequest = useUIStore((s) => s.frameRequest);
  const keys = React.useRef(new Set<string>());
  const yaw = React.useRef(0);
  const pitch = React.useRef(0);

  React.useEffect(() => {
    camera.position.set(0, eyeHeight, Math.min(room.widthCm / CM_PER_UNIT / 2 - 0.4, 1));
    yaw.current = 0;
    pitch.current = -0.05;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [camera, room.id, frameRequest]);

  React.useEffect(() => {
    const el = gl.domElement;
    let dragging = false;
    let lastX = 0;
    let lastY = 0;
    const down = (e: PointerEvent) => {
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
      el.setPointerCapture(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      if (!dragging) return;
      yaw.current += (e.clientX - lastX) * 0.004;
      pitch.current = THREE.MathUtils.clamp(pitch.current + (e.clientY - lastY) * 0.004, -1.35, 1.35);
      lastX = e.clientX;
      lastY = e.clientY;
    };
    const up = (e: PointerEvent) => {
      dragging = false;
      if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
    };
    const isTyping = () => {
      const a = document.activeElement;
      return a instanceof HTMLInputElement || a instanceof HTMLTextAreaElement || (a as HTMLElement | null)?.isContentEditable;
    };
    const kd = (e: KeyboardEvent) => {
      if (isTyping()) return;
      if (["KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "ShiftLeft", "ShiftRight"].includes(e.code)) {
        keys.current.add(e.code);
        if (e.code.startsWith("Arrow")) e.preventDefault();
      }
    };
    const ku = (e: KeyboardEvent) => keys.current.delete(e.code);
    const blur = () => keys.current.clear();
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    window.addEventListener("keydown", kd);
    window.addEventListener("keyup", ku);
    window.addEventListener("blur", blur);
    el.style.cursor = "grab";
    return () => {
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      window.removeEventListener("keydown", kd);
      window.removeEventListener("keyup", ku);
      window.removeEventListener("blur", blur);
      el.style.cursor = "";
    };
  }, [gl]);

  useFrame((_, delta) => {
    const k = keys.current;
    const f = (k.has("KeyW") || k.has("ArrowUp") ? 1 : 0) - (k.has("KeyS") || k.has("ArrowDown") ? 1 : 0);
    const s = (k.has("KeyD") || k.has("ArrowRight") ? 1 : 0) - (k.has("KeyA") || k.has("ArrowLeft") ? 1 : 0);
    const v = speed * (k.has("ShiftLeft") || k.has("ShiftRight") ? 2 : 1) * Math.min(delta, 0.1);
    // camera looks down -Z at yaw 0; yaw rotates clockwise as you drag right
    const fx = Math.sin(yaw.current);
    const fz = -Math.cos(yaw.current);
    camera.position.x += (fx * f + -fz * s) * v;
    camera.position.z += (fz * f + fx * s) * v;
    const margin = 0.2;
    const hx = room.lengthCm / CM_PER_UNIT / 2 - margin;
    const hz = room.widthCm / CM_PER_UNIT / 2 - margin;
    camera.position.x = THREE.MathUtils.clamp(camera.position.x, -hx, hx);
    camera.position.z = THREE.MathUtils.clamp(camera.position.z, -hz, hz);
    camera.position.y = eyeHeight;
    camera.rotation.set(-pitch.current, -yaw.current, 0, "YXZ");
  });
  return null;
}

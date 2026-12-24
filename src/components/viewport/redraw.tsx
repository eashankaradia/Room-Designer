"use client";

import * as React from "react";
import * as THREE from "three";
import { useFrame, useThree, type RootState } from "@react-three/fiber";
import { useProgress } from "@react-three/drei";
import { useProjectStore } from "@/lib/store/projectStore";
import { useUIStore } from "@/lib/store/uiStore";

/*
 * Keeping the 3D view light on a phone. Three things used to make it stick:
 * drawing the same still picture over and over, drawing the sun's shadows again
 * for every one of those pictures, and stopping dead while the graphics chip
 * built new shaders (every material needs a new one when the number of lights
 * in the room changes).
 */

/* ------------------------------ When to draw ------------------------------ */

/** Frames drawn after a change, so effects, shadows and reflections that follow it a frame later all land. */
const SETTLE_FRAMES = 6;
/** Now and then anyway, in case something finished loading without saying so. */
const BACKSTOP_MS = 2000;

/** Draw at least `n` more frames (React Three Fiber's own invalidate(n) adds up, so a drag would leave a long tail). */
function drawFrames(state: RootState, n: number) {
  const left = state.internal.frames;
  state.invalidate();
  state.internal.frames = Math.max(left, n);
}

/**
 * Draws a `frameloop="demand"` canvas while something is changing and lets it
 * rest otherwise. Camera controls ask for their own frames.
 */
export function DrawOnChange({ paused = false }: { paused?: boolean }) {
  const get = useThree((s) => s.get);
  React.useEffect(() => {
    if (paused) return;
    const wake = () => drawFrames(get(), SETTLE_FRAMES);
    wake();
    const offs = [useProjectStore.subscribe(wake), useUIStore.subscribe(wake), useProgress.subscribe(wake)];
    const id = setInterval(() => get().invalidate(), BACKSTOP_MS);
    return () => {
      clearInterval(id);
      offs.forEach((off) => off());
    };
  }, [get, paused]);
  // what is cut away, and what is seen through doors, follows the camera a frame behind
  const last = React.useRef(new THREE.Matrix4());
  useFrame((state) => {
    if (last.current.equals(state.camera.matrixWorld)) return;
    last.current.copy(state.camera.matrixWorld);
    drawFrames(state, 3);
  });
  return null;
}

/* --------------------------------- Shadows -------------------------------- */

let shadowStamp = 0;
/** Something that casts a shadow moved or went out of view outside React (a wall cut away, a person walking). */
export const touchShadows = () => void (shadowStamp += 1);

/**
 * Draw a light's shadows again only while something changes (and now and then,
 * for pictures and models still loading), not for every frame: with plants and
 * furniture they are among the slowest parts of the picture on a phone.
 */
export function useSettledShadows(ref: React.RefObject<THREE.DirectionalLight | null>) {
  const settle = React.useRef(0);
  const stamp = React.useRef(-1);
  React.useEffect(() => {
    const wake = () => void (settle.current = 0);
    const offs = [useProjectStore.subscribe(wake), useUIStore.subscribe(wake), useProgress.subscribe(wake)];
    return () => offs.forEach((off) => off());
  }, []);
  React.useEffect(() => void (settle.current = 0));
  useFrame(() => {
    const shadow = ref.current?.shadow;
    if (!shadow) return;
    shadow.autoUpdate = false;
    if (stamp.current !== shadowStamp) {
      stamp.current = shadowStamp;
      settle.current = 0;
    }
    settle.current += 1;
    if (settle.current < 4 || settle.current % 45 === 0) shadow.needsUpdate = true;
  });
}

/* --------------------------------- Shaders -------------------------------- */

/** Give up waiting and draw anyway after this long. */
const MAX_WAIT_MS = 10000;

/**
 * How often a material has changed. three.js marks two-sided see-through ones as
 * changed every time it draws them (back, then front), which means nothing here:
 * counted, a scene with one in it would wait for itself for ever.
 */
const changes = (m: THREE.Material) => (m.transparent && m.side === THREE.DoubleSide && !m.forceSinglePass ? 0 : m.version);

/** Changes whenever the scene may need shaders it hasn't built: other materials, or another set of lights. */
export function shaderSignature(gl: THREE.WebGLRenderer, scene: THREE.Scene): string {
  const lights: Record<string, number> = {};
  let materials = 0;
  let reflects = 0;
  scene.traverseVisible((o) => {
    const l = o as THREE.Light;
    if (l.isLight) {
      const key = l.type + (l.castShadow ? "+" : "");
      lights[key] = (lights[key] ?? 0) + 1;
    }
  });
  // everything, seen or not: a wall coming back into view shouldn't count as something new
  scene.traverse((o) => {
    const m = (o as THREE.Mesh).material;
    // ids only go up, so a new material always moves the total
    if (Array.isArray(m)) for (const x of m) materials = (materials * 31 + x.id * 7 + changes(x)) % 1e12;
    else if (m) materials = (materials * 31 + m.id * 7 + changes(m)) % 1e12;
    if ((o as unknown as { isReflector?: boolean }).isReflector) reflects += 1;
  });
  return JSON.stringify([lights, materials, reflects > 0, scene.environment?.uuid ?? null, gl.toneMapping, gl.shadowMap.enabled]);
}

const programsReady = (gl: THREE.WebGLRenderer) => (gl.info.programs ?? []).every((p) => (p as unknown as { isReady?: () => boolean }).isReady?.() ?? true);

/**
 * The scenes of each canvas (the room, and what is seen through its doors) that
 * are still waiting. While any of them is, none is drawn: drawing one meanwhile
 * only holds up the building of the other's shaders.
 */
const waitingIn = new WeakMap<THREE.WebGLRenderer, Set<ShaderGate>>();
function waiting(gl: THREE.WebGLRenderer) {
  let set = waitingIn.get(gl);
  if (!set) waitingIn.set(gl, (set = new Set()));
  return set;
}

/** Holds a scene back while its shaders are built in the background. */
class ShaderGate {
  private signature = "";
  private since = 0;
  private gl: THREE.WebGLRenderer | null = null;
  /** Raised by the graphics chip once it has got through the work queued before it: works where it can't say how each shader is doing. */
  private fence: WebGLSync | null = null;
  /** Drawing into a texture (a mirror, a doorway) needs its own version of each shader; any target selects it. */
  private target: THREE.WebGLRenderTarget | null = null;

  /** Can this scene be drawn now without stalling? Starts building what it lacks. */
  ready(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, into: "screen" | "texture"): boolean {
    this.gl = gl;
    const queue = waiting(gl);
    const now = shaderSignature(gl, scene);
    if (now !== this.signature) {
      const reflects = into === "screen" && now.includes(",true,");
      const before = gl.getRenderTarget();
      if (into === "texture" || reflects) {
        gl.setRenderTarget((this.target ??= new THREE.WebGLRenderTarget(1, 1)));
        gl.compile(scene, camera);
      }
      if (into === "screen") {
        gl.setRenderTarget(null);
        gl.compile(scene, camera);
      }
      gl.setRenderTarget(before);
      this.signature = now;
      if (!queue.has(this)) this.since = performance.now();
      queue.add(this);
      const ctx = gl.getContext() as WebGL2RenderingContext;
      if (this.fence) ctx.deleteSync(this.fence);
      this.fence = ctx.fenceSync(ctx.SYNC_GPU_COMMANDS_COMPLETE, 0);
      ctx.flush();
    }
    if (queue.has(this) && ((this.passed(gl) && programsReady(gl)) || performance.now() - this.since > MAX_WAIT_MS)) queue.delete(this);
    return !queue.has(this);
  }

  private passed(gl: THREE.WebGLRenderer) {
    if (!this.fence) return true;
    const ctx = gl.getContext() as WebGL2RenderingContext;
    if (!ctx.isContextLost() && ctx.getSyncParameter(this.fence, ctx.SYNC_STATUS) !== ctx.SIGNALED) return false;
    ctx.deleteSync(this.fence);
    this.fence = null;
    return true;
  }

  dispose() {
    if (this.gl) waiting(this.gl).delete(this);
    this.target?.dispose();
    this.target = null;
  }
}

/**
 * Draws the canvas (it takes over from React Three Fiber), but keeps the last
 * picture up while new shaders are being built, so buttons, scrolling and
 * typing keep working instead of the whole page freezing.
 */
export function SmoothRender({ onDrawn }: { onDrawn?: () => void }) {
  const [gate] = React.useState(() => new ShaderGate());
  React.useEffect(() => () => gate.dispose(), [gate]);
  const seen = React.useRef(0);
  const clear = React.useRef(false);
  // first in the frame, so the doorways know whether to draw
  useFrame(({ gl, scene, camera }) => {
    // some lights find their place a frame after the room appears: wait for them, or every shader is built twice
    clear.current = seen.current >= 2 && gate.ready(gl, scene, camera, "screen") && waiting(gl).size === 0;
    if (seen.current < 2) seen.current += 1;
  }, -1);
  useFrame(({ gl, scene, camera, invalidate }) => {
    if (!clear.current || waiting(gl).size > 0) return invalidate();
    gl.render(scene, camera);
    onDrawn?.();
  }, 1);
  return null;
}

/** The same for a scene drawn inside a doorway: it and the room around it wait for each other. */
export function SmoothPortal({ children }: { children: React.ReactNode }) {
  const ref = React.useRef<THREE.Group>(null);
  const [gate] = React.useState(() => new ShaderGate());
  React.useEffect(() => () => gate.dispose(), [gate]);
  useFrame(({ gl, scene, camera }) => {
    const g = ref.current;
    if (!g) return;
    // shown while its lights are counted
    g.visible = true;
    gate.ready(gl, scene as THREE.Scene, camera, "texture");
    g.visible = waiting(gl).size === 0;
  });
  return <group ref={ref}>{children}</group>;
}

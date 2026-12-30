"use client";

import * as React from "react";
import * as THREE from "three";
import { useFrame, useThree, type RootState } from "@react-three/fiber";
import { useProgress } from "@react-three/drei";
import { useProjectStore } from "@/lib/store/projectStore";
import { useUIStore } from "@/lib/store/uiStore";
import { useLive } from "@/lib/live/liveStore";
import { stirMirrors } from "./mirrorPlan";
import { useViewProgress } from "./progress";
import { addPortal, type Portal } from "./portals";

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
export function drawFrames(state: RootState, n: number) {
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
    const wake = () => {
      stirMirrors();
      drawFrames(get(), SETTLE_FRAMES);
    };
    wake();
    const offs = [useProjectStore.subscribe(wake), useUIStore.subscribe(wake), useLive.subscribe(wake), useProgress.subscribe(wake)];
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

/** Share of a turn left to coast after each 60th of a second (OrbitControls' own default). */
const COAST = 0.95;
/**
 * The view coasts to a stop after a turn. OrbitControls slows it down by the
 * same share every frame, so a phone at 15 frames a second was still drawing
 * four times as long after letting go: slow it by the time passed instead.
 */
export function SteadyCoast() {
  useFrame(({ controls }, seconds) => {
    if (controls && "dampingFactor" in controls) (controls as { dampingFactor: number }).dampingFactor = Math.min(0.5, 1 - Math.pow(COAST, Math.max(1, seconds * 60)));
  }, -2);
  return null;
}

/** When, in each frame, what depends on where you look from is worked out: after the controls have moved the camera (-1) and SteadyEye, before what is seen through windows is drawn (0). */
export const ONCE_MOVED = -0.5;
/**
 * What is seen through doors and windows is drawn before the room is. three.js
 * only takes in where the camera has moved to as it draws the room, so the view
 * outside was always one picture behind and slid about in its frame as you
 * turned: take it in as soon as the controls have moved it.
 */
export function SteadyEye() {
  useFrame(({ camera }) => camera.updateMatrixWorld(), -0.75);
  return null;
}

/* --------------------------------- Shadows -------------------------------- */

let shadowStamp = 0;
/** Something that casts a shadow moved or went out of view outside React (a wall cut away, a person walking). */
export function touchShadows() {
  shadowStamp += 1;
  stirMirrors();
}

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
    const offs = [useProjectStore.subscribe(wake), useUIStore.subscribe(wake), useLive.subscribe(wake), useProgress.subscribe(wake)];
    return () => offs.forEach((off) => off());
  }, []);
  React.useEffect(() => void (settle.current = 0));
  useFrame(() => {
    const shadow = ref.current?.shadow;
    if (!shadow) return;
    shadow.autoUpdate = false;
    // no sun, no shadows to draw (it stays in the scene at night, so nightfall doesn't rebuild every shader)
    if (ref.current!.intensity < 0.001 && settle.current > 4) return void (settle.current = 5);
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
/** And after this long even if it is still finding out what it needs: pictures that keep arriving start that again each time. */
const MAX_ASK_MS = 20000;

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
  });
  return JSON.stringify([lights, materials, scene.environment?.uuid ?? null, gl.toneMapping, gl.shadowMap.enabled]);
}

/** How many shaders of this canvas the graphics chip has finished, out of how many. */
function programsDone(gl: THREE.WebGLRenderer): [number, number] {
  const all = gl.info.programs ?? [];
  return [all.filter((p) => (p as unknown as { isReady?: () => boolean }).isReady?.() ?? true).length, all.length];
}

/** Some of a scene's objects, for gl.compile to go through; their lights come from the whole scene. */
class Batch extends THREE.Object3D {
  constructor(private readonly items: THREE.Object3D[]) {
    super();
  }
  override traverse(f: (o: THREE.Object3D) => void) {
    this.items.forEach(f);
  }
  override traverseVisible() {}
}
/** Objects handed over at once, and how long to go on for in one frame. */
const BATCH = 12;
const BUILD_MS = 12;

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
  /** Drawing into a texture (a doorway) needs its own version of each shader; any target selects it. */
  private target: THREE.WebGLRenderTarget | null = null;

  /** Objects whose shaders haven't been asked for yet: into a texture, or for the screen. */
  private todo: { into: "screen" | "texture"; items: THREE.Object3D[] }[] = [];
  private asked = 0;
  private toAsk = 0;
  /** Shaders that were finished before this wait began. */
  private had = 0;

  /**
   * Can this scene be drawn now without stalling? Starts building what it
   * lacks, a little in each frame: asking for it all at once froze the page.
   */
  ready(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, into: "screen" | "texture"): boolean {
    this.gl = gl;
    const queue = waiting(gl);
    const now = shaderSignature(gl, scene);
    if (now !== this.signature) {
      this.signature = now;
      const items: THREE.Object3D[] = [];
      scene.traverse((o) => void ((o as THREE.Mesh).material && items.push(o)));
      // mirrors are drawn with the same shaders as the screen (see mirrorPass)
      this.todo = [{ into, items }];
      this.asked = 0;
      if (!items.length) this.todo = [];
      this.toAsk = items.length * this.todo.length;
      if (!queue.has(this)) {
        this.since = performance.now();
        this.had = programsDone(gl)[0];
      }
      queue.add(this);
    }
    if (!queue.has(this)) return true;
    if (this.todo.length) {
      this.ask(gl, scene, camera);
      if (!this.todo.length) this.raiseFence(gl);
    }
    const [done, total] = programsDone(gl);
    const waited = performance.now() - this.since;
    if (this.todo.length ? waited > MAX_ASK_MS : (this.passed(gl) && done === total) || waited > MAX_WAIT_MS) queue.delete(this);
    return !queue.has(this);
  }

  /** How far it has got, 0 to 1: asking for the shaders is the first fifth, the graphics chip finishing them the rest. */
  progress(): number {
    if (!this.gl) return 0;
    const [done, total] = programsDone(this.gl);
    const built = total > this.had ? Math.max(0, done - this.had) / (total - this.had) : 1;
    return 0.2 * (this.toAsk ? this.asked / this.toAsk : 1) + (this.todo.length ? 0 : 0.8 * built);
  }

  private ask(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) {
    const until = performance.now() + BUILD_MS;
    const before = gl.getRenderTarget();
    while (this.todo.length && performance.now() < until) {
      const { into, items } = this.todo[0];
      gl.setRenderTarget(into === "screen" ? null : (this.target ??= new THREE.WebGLRenderTarget(1, 1)));
      const from = this.asked % items.length;
      const some = items.slice(from, from + BATCH);
      gl.compile(new Batch(some), camera, scene);
      this.asked += some.length;
      if (from + some.length >= items.length) this.todo.shift();
    }
    gl.setRenderTarget(before);
  }

  private raiseFence(gl: THREE.WebGLRenderer) {
    const ctx = gl.getContext() as WebGL2RenderingContext;
    if (this.fence) ctx.deleteSync(this.fence);
    this.fence = ctx.fenceSync(ctx.SYNC_GPU_COMMANDS_COMPLETE, 0);
    ctx.flush();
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
    this.todo = [];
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
  React.useEffect(
    () => () => {
      gate.dispose();
      useViewProgress.getState().setShaders(null);
    },
    [gate],
  );
  const seen = React.useRef(0);
  const clear = React.useRef(false);
  // first in the frame, so the doorways know whether to draw
  useFrame(({ gl, scene, camera }) => {
    // some lights find their place a frame after the room appears: wait for them, or every shader is built twice
    clear.current = seen.current >= 2 && gate.ready(gl, scene, camera, "screen") && waiting(gl).size === 0;
    if (seen.current < 2) seen.current += 1;
  }, -1);
  useFrame(({ gl, scene, camera, invalidate }) => {
    const queue = waiting(gl);
    const { shaders, setShaders } = useViewProgress.getState();
    if (!clear.current || queue.size > 0) {
      if (queue.size > 0) {
        const all = [...queue];
        // never backwards: more work can turn up while waiting
        setShaders(Math.max(shaders ?? 0, all.reduce((n, g) => n + g.progress(), 0) / all.length));
      }
      return invalidate();
    }
    if (shaders !== null) setShaders(null);
    gl.render(scene, camera);
    onDrawn?.();
  }, 1);
  return null;
}

/** The same for a scene drawn inside a doorway: it and the room around it wait for each other. */
export function SmoothPortal({ pane, widen, children }: { pane: React.RefObject<THREE.Mesh | null>; widen?: Portal["widen"]; children: React.ReactNode }) {
  const inside = useThree((s) => s.scene) as THREE.Scene;
  React.useEffect(() => addPortal({ pane, inside, widen }), [pane, inside, widen]);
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

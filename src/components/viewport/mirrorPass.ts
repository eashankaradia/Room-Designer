import * as THREE from "three";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";
import { withCutawayShown } from "./cutaway";
import { mirrorsStirred, planPicture, planeKey } from "./mirrorPlan";

/*
 * How the room's mirrors get their pictures.
 *
 * A mirror's picture is the whole room drawn again, so mirrors are the most
 * expensive thing in it. Left to itself each one is drawn whenever it is met,
 * including inside another mirror's picture: a dressing table facing three
 * mirrored wardrobe doors drew the room up to 15 times for every frame, which
 * froze a phone. So here:
 *
 * - mirrors in one plane (neighbouring wardrobe doors) share one picture;
 * - while something moves, a mirror seen in another mirror is a plain panel
 *   the colour of the walls;
 * - once the view is still, each picture is drawn again with those mirrors
 *   reflecting too, one picture a frame, and is then kept;
 * - on a device that can't keep up, pictures are drawn at half size while
 *   moving.
 */

/** Frames without a change before the pictures are drawn in full (cut-away walls and lights follow the camera a frame or two behind). */
const STILL_FRAMES = 3;
/** Slower than this between frames while moving (ms), and the pictures shrink. */
const SLOW_FRAME_MS = 45;

/** Camera movement too small to see (about a quarter of a pixel): turning the room eases out through many such frames. */
const CREEP = 0.004;

/** How far a camera has moved between two poses: metres, or ten times the turn. */
function moved(a: THREE.Matrix4, b: THREE.Matrix4): number {
  let far = 0;
  for (let i = 0; i < 15; i++) far = Math.max(far, Math.abs(a.elements[i] - b.elements[i]) * (i < 12 ? 10 : 1));
  return far;
}

const BIAS = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);

/** A mirror's glass, and the panel shown in its place where it isn't worth another picture. */
export interface Mirror {
  glass: Reflector;
  panel: THREE.Mesh;
}
const mirrors = new Set<Mirror>();

/** One picture: everything seen in one plane. */
interface Picture {
  key: string;
  /** Draws it. Never part of the scene itself. */
  drawer: Reflector;
  /** The frame it was last used in. */
  used: number;
  /** Where it was drawn from, after which change, and whether it was drawn at all. */
  view: THREE.Matrix4;
  change: number;
  drawn: boolean;
  /** Nothing left to add: other mirrors in it reflect too, or there are none. */
  full: boolean;
}

interface Canvas {
  /** Counts frames, by the canvas's clock. */
  frame: number;
  clock: number;
  /** Frames since anything changed, and how often anything has. */
  still: number;
  changes: number;
  stirred: number;
  view: THREE.Matrix4;
  projection: THREE.Matrix4;
  /** For spotting a slow device: when the last moving frame began, and how long they take. */
  movedAt: number;
  pace: number;
  slow: boolean;
  /** The camera is moving too fast to make out detail. */
  fast: boolean;
  /** Size of the canvas, in pixels. */
  pixels: string;
  /** Every picture in full in every frame: for a picture that is kept. */
  thorough: boolean;
  /** A picture has been drawn in full in this frame. */
  fullFrame: number;
  again: () => void;
  /** Pictures of each scene (the room, and the rooms seen through its doors). */
  scenes: Map<THREE.Object3D, Picture[]>;
  /** For a mirror seen in a mirror. */
  inner: { drawer: Reflector; key: string } | null;
}
const canvases = new WeakMap<THREE.WebGLRenderer, Canvas>();

function canvasOf(gl: THREE.WebGLRenderer): Canvas {
  let c = canvases.get(gl);
  if (!c) {
    c = { frame: 0, clock: -1, still: 0, changes: 0, stirred: -1, view: new THREE.Matrix4(), projection: new THREE.Matrix4(), movedAt: 0, pace: 0, slow: false, fast: false, pixels: "", thorough: false, fullFrame: -1, again: () => {}, scenes: new Map(), inner: null };
    canvases.set(gl, c);
  }
  return c;
}

/** Call at the start of a frame, from every mirror (only the first call counts). `again` asks for one more frame. */
export function beginMirrorFrame(gl: THREE.WebGLRenderer, camera: THREE.Camera, clock: number, again: () => void) {
  const c = canvasOf(gl);
  if (c.clock === clock) return;
  c.clock = clock;
  c.again = again;
  c.frame += 1;
  const pixels = `${gl.domElement.width}x${gl.domElement.height}`;
  const step = moved(c.view, camera.matrixWorld);
  const changed = c.pixels !== pixels || c.stirred !== mirrorsStirred() || step > CREEP || !c.projection.equals(camera.projectionMatrix);
  if (!changed) {
    c.still += 1;
    c.movedAt = 0;
    return;
  }
  c.pixels = pixels;
  c.stirred = mirrorsStirred();
  c.view.copy(camera.matrixWorld);
  c.projection.copy(camera.projectionMatrix);
  c.still = 0;
  c.fast = step > CREEP * 4;
  c.changes += 1;
  const now = performance.now();
  if (c.movedAt > 0) {
    c.pace = c.pace * 0.7 + Math.min(500, now - c.movedAt) * 0.3;
    // stays so: at half size it may well keep up, and going back and forth would flicker
    if (c.pace > SLOW_FRAME_MS) c.slow = true;
  }
  c.movedAt = now;
}

/** While on, mirrors in mirrors are always drawn: for high-quality renders and saved pictures. */
export function thoroughMirrors(gl: THREE.WebGLRenderer, on: boolean) {
  canvasOf(gl).thorough = on;
}

/** How many mirrors deep the drawing is (0: the view itself). */
let depth = 0;
/** The picture being drawn shows a mirror's front. */
let sawMirror = false;

const _p = new THREE.Vector3();
const _n = new THREE.Vector3();
const _v = new THREE.Vector3();
const _size = new THREE.Vector2();

/** Whether the glass faces the camera, as three.js's Reflector judges it. */
function faces(o: THREE.Object3D, camera: THREE.Camera) {
  _p.setFromMatrixPosition(o.matrixWorld);
  _n.setFromMatrixColumn(o.matrixWorld, 2).normalize();
  _v.setFromMatrixPosition(camera.matrixWorld);
  return _p.sub(_v).dot(_n) <= 0;
}

function newDrawer() {
  // drawn in the shape and sharpness of the screen (see size), cut exactly at the glass: no bias,
  // because three.js scales it by the camera's distance in the orthographic view
  return new Reflector(new THREE.PlaneGeometry(1, 1), { textureWidth: 64, textureHeight: 64, clipBias: 0, multisample: 0 });
}

function dispose(drawer: Reflector) {
  drawer.geometry.dispose();
  drawer.dispose();
}

/** The picture is the whole view drawn again from behind the glass, so it is as sharp as the screen, at most 2048 px on its long side. */
function size(gl: THREE.WebGLRenderer, drawer: Reflector, half: boolean) {
  const v = gl.getDrawingBufferSize(_size);
  const k = Math.min(1, 2048 / Math.max(v.x, v.y, 1)) * (half ? 0.5 : 1);
  drawer.getRenderTarget().setSize(Math.max(64, Math.round(v.x * k)), Math.max(64, Math.round(v.y * k)));
}

type DrawArgs = Parameters<THREE.Object3D["onBeforeRender"]>;

/** Draw what the glass sees. `inner`: other mirrors in it reflect too. */
function draw(drawer: Reflector, glass: Reflector, args: DrawArgs, inner: boolean, around: (draw: () => void) => void) {
  drawer.matrixWorld.copy(glass.matrixWorld);
  const swapped: Mirror[] = [];
  const paint = () => {
    if (!inner) {
      for (const m of mirrors) {
        if (!m.glass.visible) continue;
        m.glass.visible = false;
        m.panel.visible = true;
        swapped.push(m);
      }
    }
    drawer.onBeforeRender(...args);
  };
  depth += 1;
  try {
    withCutawayShown(() => around(paint));
  } finally {
    depth -= 1;
    for (const m of swapped) {
      m.glass.visible = true;
      m.panel.visible = false;
    }
  }
}

/** Put a picture on a glass: which part of it falls inside the frame depends on where the glass is. */
function show(glass: Reflector, drawer: Reflector, camera: THREE.Camera) {
  const u = (glass.material as THREE.ShaderMaterial).uniforms;
  const from = drawer.getReflectionCamera(camera);
  u.tDiffuse.value = drawer.getRenderTarget().texture;
  (u.textureMatrix.value as THREE.Matrix4).copy(BIAS).multiply(from.projectionMatrix).multiply(from.matrixWorldInverse).multiply(glass.matrixWorld);
}

function pictureFor(c: Canvas, scene: THREE.Object3D, key: string): Picture {
  let list = c.scenes.get(scene);
  if (!list) c.scenes.set(scene, (list = []));
  const found = list.find((p) => p.key === key);
  if (found) return found;
  // a mirror that was moved leaves its picture behind: use that one again
  const spare = list.filter((p) => p.used < c.frame - 1).sort((a, b) => a.used - b.used)[0];
  if (spare) return Object.assign(spare, { key, drawn: false, full: false });
  const made: Picture = { key, drawer: newDrawer(), used: -1, view: new THREE.Matrix4(), change: -1, drawn: false, full: false };
  list.push(made);
  return made;
}

/**
 * Add a mirror. `around` wraps each drawing of its picture. Returns the way to
 * take it out again.
 */
export function addMirror(mirror: Mirror, around: (args: DrawArgs, draw: () => void) => void): () => void {
  const { glass, panel } = mirror;
  mirrors.add(mirror);
  panel.visible = false;
  panel.onBeforeRender = (_gl, _scene, camera) => {
    if (faces(panel, camera)) sawMirror = true;
  };
  let used: Canvas | null = null;
  glass.onBeforeRender = (...args: DrawArgs) => {
    const [gl, scene, camera] = args;
    if (!faces(glass, camera)) return;
    const c = (used = canvasOf(gl));
    const key = planeKey(glass);
    const wrap = (paint: () => void) => around(args, paint);
    if (depth > 0) {
      sawMirror = true;
      const inner = (c.inner ??= { drawer: newDrawer(), key: "" });
      if (inner.key !== key) {
        inner.key = key;
        size(gl, inner.drawer, false);
        draw(inner.drawer, glass, args, false, wrap);
      }
      show(glass, inner.drawer, camera);
      return;
    }
    const p = pictureFor(c, scene, key);
    // the same view of the same things (while shaders are being built nothing is drawn, so changes can be missed)
    const fresh = p.change === c.changes && moved(p.view, camera.matrixWorld) <= CREEP * 2;
    if (p.used !== c.frame || !fresh || (c.thorough && !p.full)) {
      const still = c.still >= STILL_FRAMES;
      const list = c.scenes.get(scene)!;
      const plan = c.thorough ? "full" : planPicture({ drawn: p.drawn, full: p.full, fresh }, { still, fullTaken: c.fullFrame === c.frame, turn: list[c.frame % list.length] === p });
      if (plan !== "keep") {
        sawMirror = false;
        if (c.inner) c.inner.key = "";
        size(gl, p.drawer, plan === "quick" && c.slow && c.fast && !still);
        draw(p.drawer, glass, args, plan === "full", wrap);
        if (plan === "full") c.fullFrame = c.frame;
        // one that was drawn small is drawn again
        p.full = plan === "full" || (!sawMirror && still);
        p.drawn = true;
        p.view.copy(camera.matrixWorld);
        p.change = c.changes;
      }
      p.used = c.frame;
      if (!p.full) c.again();
    }
    show(glass, p.drawer, camera);
    glass.userData.drawn = true;
  };
  return () => {
    mirrors.delete(mirror);
    if (!used) return;
    // the last mirror of a canvas takes the pictures with it; any mirror left draws its own again
    for (const list of used.scenes.values()) for (const p of list) dispose(p.drawer);
    used.scenes.clear();
    if (used.inner) dispose(used.inner.drawer);
    used.inner = null;
  };
}

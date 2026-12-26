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
 * - at most one picture is drawn in a frame, small while something moves and
 *   sharper once the view is still, and is then kept;
 * - a mirror seen in another mirror shows a snapshot: what someone standing in
 *   front of it sees. It is taken once, when the room has changed and the view
 *   is still, so it costs nothing as you turn the room. Until there is one it
 *   is a plain panel the colour of the walls;
 * - pictures are drawn with the very shaders the view itself uses. Drawn the
 *   usual way, into linear light, every material needed a second, equally
 *   large shader before a room with a mirror could be shown.
 */

/** Frames without a change before the sharper pictures are drawn (cut-away walls and lights follow the camera a frame or two behind). */
const STILL_FRAMES = 3;
/** Slower than this between frames while moving (ms), and the moving pictures shrink further. */
const SLOW_FRAME_MS = 45;
/** Dots per CSS pixel of a picture: moving, moving on a slow device, and still. */
const MOVING = 0.6;
const MOVING_SLOW = 0.45;
/** The view rests and only things in the room move (people walking about): there is time to look at the mirrors. */
const LIVING = 0.95;
const LIVING_SLOW = 0.7;
/** When nothing changes a picture is drawn again this often at most (ms): a TV that is on asks for frames all the time. */
const AGAIN_MS = 1500;
const STILL = 1.1;
/** Side of a snapshot, in dots. */
const SNAPSHOT = 512;
/** Camera movement too small to see (about half a pixel): turning the room eases out through many such frames. */
const CREEP = 0.01;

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
  /** The frames it was last used and last drawn in. */
  used: number;
  drawnAt: number;
  /** When that was (ms). */
  painted: number;
  /** Where it was drawn from, after which change, and whether it was drawn at all. */
  view: THREE.Matrix4;
  change: number;
  drawn: boolean;
  /** Nothing left to add: it is sharp, and the mirrors in it have up-to-date snapshots. */
  full: boolean;
}

/** What a mirror shows inside other mirrors. */
interface Snapshot {
  key: string;
  drawer: Reflector;
  camera: THREE.PerspectiveCamera;
  /** Changes to the room before it was taken. */
  stirred: number;
}

interface Scene {
  pictures: Picture[];
  snapshots: Map<string, Snapshot>;
  /** Mirrors that were seen in a mirror without an up-to-date snapshot. */
  wanted: Map<string, Reflector>;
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
  /** The view itself is turning, not just something in it. */
  turning: boolean;
  /** Size of the canvas, in pixels. */
  pixels: string;
  /** Every picture sharp in every frame: for a view that is kept. */
  thorough: boolean;
  /** The last frame in which a picture or snapshot was drawn. */
  takenAt: number;
  again: () => void;
  /** The room, and the rooms seen through its doors. */
  scenes: Map<THREE.Object3D, Scene>;
}
const canvases = new WeakMap<THREE.WebGLRenderer, Canvas>();

function canvasOf(gl: THREE.WebGLRenderer): Canvas {
  let c = canvases.get(gl);
  if (!c) {
    c = { frame: 0, clock: -1, still: 0, changes: 0, stirred: -1, view: new THREE.Matrix4(), projection: new THREE.Matrix4(), movedAt: 0, pace: 0, slow: false, turning: false, pixels: "", thorough: false, takenAt: -1, again: () => {}, scenes: new Map() };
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
  const turning = (c.turning = step > CREEP || !c.projection.equals(camera.projectionMatrix));
  const changed = turning || c.pixels !== pixels || c.stirred !== mirrorsStirred();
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
  c.changes += 1;
  // people ask for fewer frames than the device can draw: only a turn, drawn as fast as it can, tells how fast it is
  if (!turning) {
    c.movedAt = 0;
    return;
  }
  const now = performance.now();
  if (c.movedAt > 0) {
    c.pace = c.pace * 0.7 + Math.min(500, now - c.movedAt) * 0.3;
    // stays so: at half size it may well keep up, and going back and forth would flicker
    if (c.pace > SLOW_FRAME_MS) c.slow = true;
  }
  c.movedAt = now;
}

/** While on, every picture is drawn sharp in every frame: for high-quality renders and saved pictures. */
export function thoroughMirrors(gl: THREE.WebGLRenderer, on: boolean) {
  canvasOf(gl).thorough = on;
}

/** How many mirrors deep the drawing is (0: the view itself). */
let depth = 0;
/** The picture being drawn shows a mirror that has no up-to-date snapshot. */
let lacking = false;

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

/**
 * What a glass is drawn with: its picture as it is, less the little light a
 * good mirror keeps. The picture already looks as it should on whatever is
 * being drawn on (see newDrawer), so nothing is converted here.
 */
export const GLASS_SHADER = {
  name: "MirrorGlass",
  uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, encoded: { value: 1 } },
  vertexShader: /* glsl */ `
    uniform mat4 textureMatrix;
    varying vec4 vUv;
    void main() {
      vUv = textureMatrix * vec4(position, 1.0);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: /* glsl */ `
    uniform vec3 color;
    uniform sampler2D tDiffuse;
    uniform float encoded;
    varying vec4 vUv;
    void main() {
      vec3 tint = mix(color, pow(color, vec3(1.0 / 2.2)), encoded);
      gl_FragColor = vec4(texture2DProj(tDiffuse, vUv).rgb * tint, 1.0);
    }`,
};

/** `linear`: for a view that is itself drawn into linear light (a doorway, a high-quality render), otherwise for the screen. */
function newDrawer(linear: boolean) {
  // cut exactly at the glass: no bias, because three.js scales it by the camera's distance in the orthographic view
  const drawer = new Reflector(new THREE.PlaneGeometry(1, 1), { textureWidth: 64, textureHeight: 64, clipBias: 0, multisample: 0 });
  if (!linear) {
    const target = drawer.getRenderTarget();
    target.texture.type = THREE.UnsignedByteType;
    target.texture.colorSpace = THREE.SRGBColorSpace;
    // three.js's word for "this target stands in for the screen": the same colours, tone mapping and so the same shaders
    (target as unknown as { isXRRenderTarget: boolean }).isXRRenderTarget = true;
  }
  return drawer;
}

function dispose(drawer: Reflector) {
  drawer.geometry.dispose();
  drawer.dispose();
}

/** The picture is the whole view drawn again from behind the glass, so it has the view's shape: `density` dots per CSS pixel, at most as sharp as the view. */
function size(gl: THREE.WebGLRenderer, drawer: Reflector, density: number) {
  const v = gl.getDrawingBufferSize(_size);
  const k = Math.min(1, density / gl.getPixelRatio(), 2048 / Math.max(v.x, v.y, 1));
  drawer.getRenderTarget().setSize(Math.max(64, Math.round(v.x * k)), Math.max(64, Math.round(v.y * k)));
}

type DrawArgs = Parameters<THREE.Object3D["onBeforeRender"]>;
/** Wraps each drawing of a picture; `linear` as in newDrawer. */
type Around = (args: DrawArgs, linear: boolean, draw: () => void) => void;

const rootOf = (o: THREE.Object3D) => {
  let r = o;
  while (r.parent) r = r.parent;
  return r;
};

/** Which kind of view is being drawn, and whose snapshots its mirrors show. */
let now: { canvas: Canvas; scene: Scene; linear: boolean } | null = null;
const keyOf = (glass: THREE.Object3D, linear: boolean) => planeKey(glass) + (linear ? ",linear" : "");

/** Draw what the glass sees. Mirrors in it show their snapshot, or a plain panel. */
function draw(drawer: Reflector, glass: Reflector, args: DrawArgs, at: NonNullable<typeof now>, around: Around) {
  drawer.matrixWorld.copy(glass.matrixWorld);
  asInMirror(args[1] as unknown as THREE.Object3D, at, (paint) => withCutawayShown(() => around(args, at.linear, paint)), () => drawer.onBeforeRender(...args));
}

/** Draw with every mirror showing its snapshot, or a plain panel if it has none. `wrap` goes round the drawing itself. */
function asInMirror(root: THREE.Object3D, at: NonNullable<typeof now>, wrap: (paint: () => void) => void, drawIt: () => void) {
  const swapped: Mirror[] = [];
  const paint = () => {
    for (const m of mirrors) {
      if (!m.glass.visible || rootOf(m.glass) !== root || at.scene.snapshots.has(keyOf(m.glass, at.linear))) continue;
      m.glass.visible = false;
      m.panel.visible = true;
      swapped.push(m);
    }
    drawIt();
  };
  const before = now;
  now = at;
  depth += 1;
  try {
    wrap(paint);
  } finally {
    depth -= 1;
    now = before;
    for (const m of swapped) {
      m.glass.visible = true;
      m.panel.visible = false;
    }
  }
}

/** Put a picture on a glass: which part of it falls inside the frame depends on where the glass is, and where it was drawn from. */
function show(glass: Reflector, drawer: Reflector, camera: THREE.Camera, linear: boolean) {
  const u = (glass.material as THREE.ShaderMaterial).uniforms;
  const from = drawer.getReflectionCamera(camera);
  u.tDiffuse.value = drawer.getRenderTarget().texture;
  u.encoded.value = linear ? 0 : 1;
  (u.textureMatrix.value as THREE.Matrix4).copy(BIAS).multiply(from.projectionMatrix).multiply(from.matrixWorldInverse).multiply(glass.matrixWorld);
}

function sceneOf(c: Canvas, root: THREE.Object3D): Scene {
  let s = c.scenes.get(root);
  if (!s) c.scenes.set(root, (s = { pictures: [], snapshots: new Map(), wanted: new Map() }));
  return s;
}

function pictureFor(c: Canvas, scene: Scene, key: string, linear: boolean): Picture {
  const list = scene.pictures;
  const found = list.find((p) => p.key === key);
  if (found) return found;
  // a mirror that was moved leaves its picture behind: use that one again
  const spare = list.filter((p) => p.used < c.frame - 1 && p.key.endsWith("linear") === linear).sort((a, b) => a.used - b.used)[0];
  if (spare) return Object.assign(spare, { key, drawn: false, full: false });
  const made: Picture = { key, drawer: newDrawer(linear), used: -1, drawnAt: -1, painted: 0, view: new THREE.Matrix4(), change: -1, drawn: false, full: false };
  list.push(made);
  return made;
}

/** Take one of the snapshots that were missed: what someone two metres in front of the mirror sees in it. */
function takeSnapshot(args: DrawArgs, at: NonNullable<typeof now>, around: Around): boolean {
  const { scene, canvas, linear } = at;
  const next = [...scene.wanted].find(([key]) => key.endsWith("linear") === linear);
  if (!next) return false;
  const [key, glass] = next;
  scene.wanted.delete(key);
  // it may have been moved or taken away since
  if (!glass.parent || keyOf(glass, linear) !== key) return takeSnapshot(args, at, around);
  let s = scene.snapshots.get(key);
  if (!s) {
    // a mirror that was moved leaves its snapshot behind: use that one again
    const inUse = new Set([...mirrors].map((m) => keyOf(m.glass, linear)));
    const left = [...scene.snapshots.values()].find((x) => x.key.endsWith("linear") === linear && !inUse.has(x.key));
    if (left) scene.snapshots.delete(left.key);
    s = left ?? { key, drawer: newDrawer(linear), camera: new THREE.PerspectiveCamera(90, 1, 0.05, 200), stirred: -1 };
    s.key = key;
  }
  _p.setFromMatrixPosition(glass.matrixWorld);
  _n.setFromMatrixColumn(glass.matrixWorld, 2).normalize();
  s.camera.position.copy(_p).addScaledVector(_n, 2);
  s.camera.lookAt(_p);
  s.camera.updateMatrixWorld();
  s.drawer.getRenderTarget().setSize(SNAPSHOT, SNAPSHOT);
  const [gl, root, , ...rest] = args;
  draw(s.drawer, glass, [gl, root, s.camera, ...rest], at, around);
  s.stirred = canvas.stirred;
  scene.snapshots.set(key, s);
  return true;
}

/**
 * Draw a scene once more from another camera (what is in the corner of your
 * eye): its mirrors show their snapshots, as they do in one another, so it
 * costs one drawing whatever hangs in the room. The current target must be
 * like the screen, unless `linear`.
 */
export function drawAside(gl: THREE.WebGLRenderer, root: THREE.Scene, camera: THREE.Camera, linear: boolean) {
  const at = { canvas: canvasOf(gl), scene: sceneOf(canvasOf(gl), root), linear };
  asInMirror(root, at, (paint) => paint(), () => gl.render(root, camera));
}

/** Take a snapshot that drawAside found missing. False when there is none to take. */
export function snapshotAside(gl: THREE.WebGLRenderer, root: THREE.Scene, camera: THREE.Camera): boolean {
  const at = { canvas: canvasOf(gl), scene: sceneOf(canvasOf(gl), root), linear: false };
  return takeSnapshot([gl, root, camera] as unknown as DrawArgs, at, (_args, _linear, drawIt) => drawIt());
}

/**
 * Add a mirror. `around` wraps each drawing of its picture. Returns the way to
 * take it out again.
 */
export function addMirror(mirror: Mirror, around: Around): () => void {
  const { glass, panel } = mirror;
  mirrors.add(mirror);
  panel.visible = false;
  const want = (at: NonNullable<typeof now>, key: string) => {
    lacking = true;
    at.scene.wanted.set(key, glass);
  };
  panel.onBeforeRender = (_gl, _scene, camera) => {
    if (now && faces(panel, camera)) want(now, keyOf(glass, now.linear));
  };
  let used: Canvas | null = null;
  glass.onBeforeRender = (...args: DrawArgs) => {
    const [gl, root, camera] = args;
    if (!faces(glass, camera)) return;
    if (depth > 0) {
      const at = now!;
      const key = keyOf(glass, at.linear);
      const s = at.scene.snapshots.get(key);
      if (!s) return;
      if (s.stirred !== at.canvas.stirred) want(at, key);
      return show(glass, s.drawer, s.camera, at.linear);
    }
    const c = (used = canvasOf(gl));
    const target = gl.getRenderTarget();
    const linear = target !== null && (target as unknown as { isXRRenderTarget?: boolean }).isXRRenderTarget !== true;
    const scene = sceneOf(c, root as unknown as THREE.Object3D);
    const at = { canvas: c, scene, linear };
    const p = pictureFor(c, scene, keyOf(glass, linear), linear);
    const paint = (density: number, still: boolean) => {
      lacking = false;
      size(gl, p.drawer, density);
      draw(p.drawer, glass, args, at, around);
      p.full = still && !lacking;
      p.drawn = true;
      p.drawnAt = c.takenAt = c.frame;
      p.painted = performance.now();
      p.view.copy(camera.matrixWorld);
      p.change = c.changes;
    };
    // the same view of the same things (while shaders are being built nothing is drawn, so changes can be missed)
    const fresh = p.change === c.changes && moved(p.view, camera.matrixWorld) <= CREEP * 2;
    if (c.thorough) {
      if (p.used !== c.frame || !fresh || !p.full) {
        paint(Infinity, true);
        if (lacking) {
          while (takeSnapshot(args, at, around));
          paint(Infinity, true);
          p.full = true;
        }
      }
      p.used = c.frame;
    } else if (p.used !== c.frame) {
      p.used = c.frame;
      const still = c.still >= STILL_FRAMES;
      const list = scene.pictures;
      if (still && p.drawn && c.takenAt !== c.frame && takeSnapshot(args, at, around)) c.takenAt = c.frame;
      // the one that has waited longest, of those in view
      const next = list.every((o) => o === p || o.used < c.frame - 1 || o.drawnAt >= p.drawnAt);
      const plan = planPicture({ drawn: p.drawn, full: p.full, fresh, next }, { still, taken: c.takenAt === c.frame, turn: list[c.frame % list.length] === p && performance.now() - p.painted > AGAIN_MS });
      if (plan !== "keep") paint(plan === "full" ? STILL : c.turning ? (c.slow ? MOVING_SLOW : MOVING) : c.slow ? LIVING_SLOW : LIVING, still);
      if (!p.full || !fresh) c.again();
    }
    show(glass, p.drawer, camera, linear);
    glass.userData.drawn = true;
  };
  return () => {
    mirrors.delete(mirror);
    if (!used) return;
    // any mirror left draws its own again
    for (const s of used.scenes.values()) for (const p of [...s.pictures, ...s.snapshots.values()]) dispose(p.drawer);
    used.scenes.clear();
  };
}

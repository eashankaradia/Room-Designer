import * as THREE from "three";
import type { Act, Agent } from "@/lib/people/life";
import { STRIDE } from "@/lib/people/life";
import { bedOf, coversOf } from "@/lib/people/inBed";
import { DEFAULT_HAIR, DEFAULT_SKIN, type FigureName } from "@/lib/people/figure";

/**
 * A person's body: the figures made by scripts/people (public/people), posed
 * from what the person is doing. Hands and feet are put where they belong (on
 * the floor, on a door handle, on the hips) and the arms and legs follow, so
 * the same poses work for any height and any seat. Lengths are shares of the
 * person's height, origin on the floor, facing +Z, their left at +X.
 */

type V3 = [number, number, number];

interface FigureFile {
  bones: string[];
  parents: number[];
  joints: Record<string, V3>;
  parts: string[];
  scale: number;
  /** The pictures hold colours as shares of this much of a part's own colour. */
  room: number;
  arrays: Record<string, [number, number]>;
}

export interface Figure {
  file: FigureFile;
  geometry: THREE.BufferGeometry;
  part: Uint8Array;
  shade: Uint8Array;
  /** Where the hair starts in the index: it comes last. */
  hairFrom: number;
  colour: THREE.Texture;
  relief: THREE.Texture;
  rough: THREE.Texture;
}

/* --------------------------------- Loading -------------------------------- */

const loaded = new Map<FigureName, Figure>();
const loading = new Map<FigureName, Promise<Figure>>();

function unpack(buffer: ArrayBuffer, [colour, relief, rough]: THREE.Texture[]): Figure {
  const length = new DataView(buffer).getUint32(0, true);
  const file: FigureFile = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, length)));
  const from = (k: string) => 4 + length + file.arrays[k][0];
  const size = (k: string) => file.arrays[k][1];
  const geometry = new THREE.BufferGeometry();
  const k = file.scale / 32767;
  geometry.setAttribute("position", new THREE.BufferAttribute(Float32Array.from(new Int16Array(buffer, from("position"), size("position")), (v) => v * k), 3));
  geometry.setAttribute("normal", new THREE.BufferAttribute(Float32Array.from(new Int16Array(buffer, from("normal"), size("normal")), (v) => v / 32767), 3));
  geometry.setAttribute("uv", new THREE.BufferAttribute(new Uint16Array(buffer, from("uv"), size("uv")), 2, true));
  geometry.setAttribute("skinIndex", new THREE.BufferAttribute(new Uint8Array(buffer, from("skinIndex"), size("skinIndex")), 4));
  geometry.setAttribute("skinWeight", new THREE.BufferAttribute(new Uint8Array(buffer, from("skinWeight"), size("skinWeight")), 4, true));
  geometry.setIndex(new THREE.BufferAttribute(new Uint16Array(buffer, from("index"), size("index")), 1));
  const part = new Uint8Array(buffer, from("part"), size("part"));
  tuck(geometry, part, file);
  const index = geometry.getIndex()!;
  const hair = file.parts.indexOf("hair");
  let hairFrom = 0;
  while (hairFrom < index.count && part[index.getX(hairFrom)] !== hair) hairFrom += 3;
  return { file, geometry, part, shade: new Uint8Array(buffer, from("shade"), size("shade")), hairFrom, colour, relief, rough };
}

/** Trousers sit closer to the body where a top hides them, so a lifted thigh doesn't come through its hem. */
function tuck(g: THREE.BufferGeometry, part: Uint8Array, { parts, joints }: FigureFile) {
  const top = parts.indexOf("top");
  const bottom = parts.indexOf("bottom");
  const at = g.getAttribute("position");
  let hem = Infinity;
  part.forEach((p, i) => p === top && (hem = Math.min(hem, at.getY(i))));
  part.forEach((p, i) => {
    if (p !== bottom) return;
    // towards the middle of the body, not along the normal: pockets and creases face every way
    const x = at.getX(i);
    const z = at.getZ(i) - joints.hips[2];
    const k = (0.012 * THREE.MathUtils.smoothstep(at.getY(i), hem - 0.008, hem + 0.016)) / Math.max(0.03, Math.hypot(x, z));
    if (k) at.setXYZ(i, x * (1 - k), at.getY(i), at.getZ(i) - z * k);
  });
}

async function picture(url: string, colours = false): Promise<THREE.Texture> {
  const t = await new THREE.TextureLoader().loadAsync(url);
  t.flipY = false;
  t.anisotropy = 8;
  if (colours) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export const figureNow = (name: FigureName) => loaded.get(name) ?? null;

/** Fetched once, when the first such person appears. A failed try is made again next time. */
export function loadFigure(name: FigureName): Promise<Figure> {
  let p = loading.get(name);
  if (!p) {
    const shape = fetch(`/people/${name}.bin`).then((r) => {
      if (!r.ok) throw new Error(`${name}: ${r.status}`);
      return r.arrayBuffer();
    });
    p = Promise.all([shape, Promise.all([picture(`/people/${name}-colour.webp`, true), picture(`/people/${name}-relief.webp`), picture(`/people/${name}-rough.webp`)])])
      .then(([b, pictures]) => {
        const f = unpack(b, pictures);
        loaded.set(name, f);
        return f;
      });
    p.catch(() => loading.delete(name));
    loading.set(name, p);
  }
  return p;
}

/* --------------------------------- Colours -------------------------------- */

export interface Looks {
  skin?: string;
  hair?: string;
  top: string;
  bottom: string;
  /** A plain grey figure, to judge sizes by. */
  plain?: boolean;
}

const PLAIN = "#a9a7a2";

function colours(f: Figure, l: Looks): Float32Array {
  const skin = new THREE.Color(l.skin ?? DEFAULT_SKIN);
  const hair = new THREE.Color(l.hair ?? DEFAULT_HAIR);
  // even black hair catches some light
  hair.r += 0.022;
  hair.g += 0.016;
  hair.b += 0.012;
  const plain = new THREE.Color(PLAIN);
  // shoes and eyes have their colours in the picture
  const white = new THREE.Color("#ffffff");
  const of: Record<string, THREE.Color> = { skin, hair, top: new THREE.Color(l.top), bottom: new THREE.Color(l.bottom), shoe: white, eye: white };
  const list = f.file.parts.map((p) => (l.plain ? plain : (of[p] ?? skin)));
  const out = new Float32Array(f.part.length * 3);
  f.part.forEach((p, i) => {
    const c = list[p];
    const s = l.plain ? 1 : f.shade[i] / 200;
    out[i * 3] = c.r * s;
    out[i * 3 + 1] = c.g * s;
    out[i * 3 + 2] = c.b * s;
  });
  return out;
}

/* ---------------------------------- Pose ---------------------------------- */

/** Everything a pose says, as plain numbers so one pose can ease into the next. Angles in radians. */
interface Stance {
  hipX: number; hipY: number; hipZ: number; hipYaw: number;
  /** The back: leaning forward, to the side, and turning. */
  lean: number; tilt: number; twist: number;
  headYaw: number; headPitch: number; headRoll: number;
  lx: number; ly: number; lz: number; lOut: number;
  rx: number; ry: number; rz: number; rOut: number;
  curl: number;
  /** Sinking down (or, more than 0, rising), jumping, feet apart, feet stretched out in front, and knees drawn up when lying. */
  dip: number; hop: number; wide: number; out: number; knees: number;
}
const KEYS: Array<keyof Stance> = ["hipX", "hipY", "hipZ", "hipYaw", "lean", "tilt", "twist", "headYaw", "headPitch", "headRoll", "lx", "ly", "lz", "lOut", "rx", "ry", "rz", "rOut", "curl", "dip", "hop", "wide", "out", "knees"];

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const ease = (t: number) => t * t * (3 - 2 * t);
/** 1 between two moments, easing in and out. */
const during = (t: number, a: number, b: number, soft = 0.4) => clamp((t - a) / soft, 0, 1) * clamp((b - t) / soft, 0, 1);

/** Where a foot is in its stride (0: it has just landed in front): how far ahead, how high, and the foot's tip downwards. */
function footAt(phase: number) {
  const p = phase - Math.floor(phase);
  const s = 0.6 * STRIDE;
  if (p < 0.6) {
    const k = p / 0.6;
    const off = clamp((k - 0.68) / 0.32, 0, 1);
    return { z: s / 2 - s * k, y: 0.038 * off, tip: k < 0.15 ? -0.3 * (1 - k / 0.15) : 0.6 * off };
  }
  const k = (p - 0.6) / 0.4;
  return { z: -s / 2 + s * ease(k), y: 0.038 * (1 - k) + 0.04 * Math.sin(Math.PI * k), tip: mix(0.6, -0.3, k) };
}

const _v = new THREE.Vector3();
const _m = new THREE.Matrix4();
const X = new THREE.Vector3(1, 0, 0);
const Y = new THREE.Vector3(0, 1, 0);
const Z = new THREE.Vector3(0, 0, 1);
const turnBy = (axis: THREE.Vector3, a: number) => new THREE.Quaternion().setFromAxisAngle(axis, a);

/** The turn that takes one pair of directions (along, towards the elbow or knee) to another. */
function between(along: THREE.Vector3, bend: THREE.Vector3, along2: THREE.Vector3, bend2: THREE.Vector3) {
  const frame = (a: THREE.Vector3, b: THREE.Vector3) => {
    const z = new THREE.Vector3().crossVectors(a, b).normalize();
    return new THREE.Quaternion().setFromRotationMatrix(_m.makeBasis(a, new THREE.Vector3().crossVectors(z, a), z));
  };
  return frame(along2, bend2).multiply(frame(along, bend).invert());
}

export class Body {
  readonly mesh: THREE.SkinnedMesh;
  /** What they hold: shown while they use it. */
  readonly phone: THREE.Object3D;
  readonly book: THREE.Object3D;
  private readonly kit: Kit;
  /** Which side they sleep on. */
  private readonly side: number;
  private readonly bones: Record<string, THREE.Bone> = {};
  private readonly at: Record<string, THREE.Vector3> = {};
  private readonly material: THREE.MeshStandardMaterial;
  private readonly geometry: THREE.BufferGeometry;
  private readonly now: Partial<Stance> = {};
  private clock: number;

  constructor(private readonly figure: Figure, looks: Looks, seed: number) {
    const { file } = figure;
    this.clock = seed * 7.3;
    for (const [k, v] of Object.entries(file.joints)) this.at[k] = new THREE.Vector3(...v);
    const list = file.bones.map((name) => {
      const b = new THREE.Bone();
      b.name = name;
      this.bones[name] = b;
      return b;
    });
    file.parents.forEach((p, i) => {
      const at = this.at[file.bones[i]];
      if (p < 0) list[i].position.copy(at);
      else {
        list[p].add(list[i]);
        list[i].position.copy(at).sub(this.at[file.bones[p]]);
      }
    });
    // the shape is shared between people; the colours are their own
    const g = (this.geometry = new THREE.BufferGeometry());
    for (const k of ["position", "normal", "uv", "skinIndex", "skinWeight"]) g.setAttribute(k, figure.geometry.getAttribute(k));
    g.setIndex(figure.geometry.getIndex());
    g.setAttribute("color", new THREE.BufferAttribute(colours(figure, looks), 3));
    this.material = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, alphaTest: 0.35 });
    this.dress(looks);
    this.mesh = new THREE.SkinnedMesh(g, this.material);
    this.mesh.add(list[0]);
    this.mesh.updateMatrixWorld(true);
    this.mesh.bind(new THREE.Skeleton(list));
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    // it moves with its bones, which three.js would have to work out for every vertex to know if it is in view or under the pointer
    this.mesh.frustumCulled = false;
    this.mesh.raycast = () => {};
    this.phone = phone();
    this.book = book();
    this.kit = kit();
    this.side = seed % 2 ? 1 : -1;
    this.mesh.add(this.phone, this.book, ...Object.values(this.kit));
  }

  /** The figure's pictures, or none for a plain one, which goes without hair too. */
  private dress(looks: Looks) {
    const { figure, material: m, geometry: g } = this;
    const plain = !!looks.plain;
    m.map = plain ? null : figure.colour;
    m.normalMap = plain ? null : figure.relief;
    m.roughnessMap = plain ? null : figure.rough;
    m.color.setScalar(plain ? 1 : figure.file.room);
    m.roughness = plain ? 0.85 : 1;
    m.needsUpdate = true;
    g.setDrawRange(0, plain ? figure.hairFrom : Infinity);
  }

  recolour(looks: Looks) {
    if (!!looks.plain !== !this.material.map) this.dress(looks);
    const c = this.mesh.geometry.getAttribute("color") as THREE.BufferAttribute;
    (c.array as Float32Array).set(colours(this.figure, looks));
    c.needsUpdate = true;
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.skeleton.dispose();
    this.material.dispose();
  }

  /** What the body should be doing, for this moment. */
  private aim(a: Agent, t: number): Stance {
    const H = a.heightCm;
    const { at } = this;
    const for_ = a.actFor;
    const sit = a.sit;
    const w = a.pace * (1 - sit);
    const hand = at.handL;
    const sitHipY = a.seatCm / H + 0.05;
    const sitHipZ = Math.max(-0.1, a.frontCm / H - 0.215);
    // hands: hanging when standing, on the thighs when sitting
    const s: Stance = {
      hipX: 0.004 * Math.sin(t * 0.55), hipY: 0, hipZ: 0, hipYaw: 0,
      lean: 0.012 * Math.sin(t * 1.4) + (a.soft ? -0.2 : -0.03) * sit + 0.45 * Math.sin(Math.PI * sit), tilt: 0.008 * Math.sin(t * 0.55), twist: 0,
      headYaw: 0.05 * Math.sin(t * 0.37), headPitch: 0.02 * Math.sin(t * 0.6), headRoll: 0,
      lx: mix(hand.x, 0.066, sit), ly: mix(hand.y, sitHipY + 0.062, sit), lz: mix(hand.z, sitHipZ + 0.17, sit), lOut: 0.1 + 0.25 * sit,
      rx: mix(-hand.x, -0.066, sit), ry: mix(hand.y, sitHipY + 0.062, sit), rz: mix(hand.z, sitHipZ + 0.165, sit), rOut: 0.1 + 0.25 * sit,
      curl: 0.25,
      dip: 0, hop: 0, wide: 0, out: 0, knees: a.knees,
    };
    if (w > 0) {
      const c = Math.cos(2 * Math.PI * a.strides);
      s.hipYaw = -0.09 * c * w;
      s.twist = 0.17 * c * w;
      s.lean += 0.035 * w;
      s.hipX += 0.008 * Math.sin(2 * Math.PI * a.strides) * w;
      s.lz += (-0.11 * c + 0.02) * w;
      s.rz += (0.11 * c + 0.02) * w;
      s.ly += (0.012 + 0.018 * Math.max(0, -c)) * w;
      s.ry += (0.012 + 0.018 * Math.max(0, c)) * w;
    }
    // looking at something: mostly the head, partly the shoulders
    if (a.look) {
      const l = this.toBody(a, a.look);
      const yaw = Math.atan2(l.x, l.z);
      if (Math.abs(yaw) < 2.4) {
        const eyes = (sit > 0.5 ? sitHipY : at.hips.y) + at.eye.y - at.hips.y;
        const y = clamp(yaw, -1.35, 1.35);
        s.twist += y * 0.3;
        s.headYaw += y * 0.7;
        s.headPitch += clamp(Math.atan2(eyes - l.y, Math.max(0.15, Math.hypot(l.x, l.z))), -0.6, 0.75 + 0.35 * a.lie);
      }
    }
    const put = (side: "l" | "r", x: number, y: number, z: number, out: number, k = 1) => {
      s[`${side}x`] = mix(s[`${side}x`], x, k);
      s[`${side}y`] = mix(s[`${side}y`], y, k);
      s[`${side}z`] = mix(s[`${side}z`], z, k);
      s[`${side}Out`] = mix(s[`${side}Out`], out, k);
    };
    // heights in the upper body, moved down with the hips when sitting
    const up = (y: number) => y + (mix(at.hips.y, sitHipY, sit) - at.hips.y);
    const ahead = mix(0, sitHipZ, sit);
    const hold = a.hand ? this.toBody(a, a.hand) : null;
    switch (a.act) {
      case "mirror":
        s.lean += 0.1 * during(for_, 0.2, 7);
        if (a.child) {
          put("r", -0.17 + 0.03 * Math.sin(t * 9), 0.9, 0.1, 0.7, during(for_, 0.8, 3));
          s.headRoll += 0.2 * Math.sin(t * 2) * during(for_, 3, 7);
        } else {
          // tidy the hair, then one cheek and the other
          put("r", -0.085 - 0.012 * Math.sin(t * 5), 0.955 + 0.012 * Math.sin(t * 5), 0.045, 0.75, during(for_, 0.8, 3.4));
          s.headYaw += 0.5 * during(for_, 3.2, 4.9) - 0.5 * during(for_, 4.9, 6.6);
          s.headRoll += 0.08 * during(for_, 0.8, 3.4);
          put("l", 0.045, 0.872, 0.075, 0.45, during(for_, 3.3, 6.4));
        }
        break;
      case "outfit": {
        const smooth = during(for_, 1.2, 3.7);
        const down = 0.66 - 0.1 * ((for_ * 0.75) % 1);
        put("l", 0.06, down, 0.115, 0.4, smooth);
        put("r", -0.06, down, 0.115, 0.4, smooth);
        const right = during(for_, 4, 6.7) + during(for_, 9.1, 11.4);
        const left = during(for_, 6.7, 11.4);
        put("r", -0.118, 0.583, 0.035, 1, Math.min(1, right));
        put("l", 0.118, 0.583, 0.035, 1, left);
        s.hipX += 0.022 * (during(for_, 4, 6.7) - during(for_, 6.7, 9.1));
        s.tilt += 0.05 * (during(for_, 4, 6.7) - during(for_, 6.7, 9.1));
        s.headRoll += 0.1 * during(for_, 9.3, 11.4);
        break;
      }
      case "reach":
        if (hold) {
          put("r", hold.x, hold.y, hold.z - 0.06, 0.15);
          s.lean += 0.06 + 0.5 * Math.max(0, 0.62 - hold.y);
          s.curl = 0.5;
        }
        break;
      case "tend":
        if (hold) {
          put("r", hold.x + 0.03 * Math.sin(t * 1.7), hold.y + 0.03 * Math.sin(t * 2.3), hold.z - 0.05, 0.2);
          put("l", hold.x + 0.09, hold.y - 0.04 + 0.015 * Math.sin(t * 1.9), hold.z - 0.08, 0.2);
          s.lean += 0.12 + 0.5 * Math.max(0, 0.62 - hold.y);
          s.headPitch += 0.15;
        }
        break;
      case "cook":
        if (hold) {
          const y = Math.max(hold.y + 0.05, 0.5);
          put("r", hold.x - 0.07 + 0.025 * Math.cos(t * 3.1), y + 0.012 * Math.sin(t * 2.2), hold.z - 0.05 + 0.025 * Math.sin(t * 3.1), 0.3);
          put("l", hold.x + 0.08, y, hold.z - 0.06 + 0.01 * Math.sin(t * 1.3), 0.3);
          s.lean += 0.08;
          s.headPitch += 0.2;
        }
        break;
      case "work":
        // hands on the desk, typing or writing
        if (hold) {
          put("r", hold.x - 0.055 + 0.006 * Math.sin(t * 5.3), hold.y + 0.03 + 0.005 * Math.sin(t * 9.1), hold.z - 0.03, 0.35);
          put("l", hold.x + 0.055, hold.y + 0.03 + 0.005 * Math.sin(t * 7.7 + 1), hold.z - 0.03 + 0.006 * Math.sin(t * 4.1), 0.35);
          s.lean += 0.05;
          s.curl = 0.35;
        }
        break;
      case "haul":
        if (hold) {
          put("r", hold.x - 0.08, hold.y + 0.01, hold.z - 0.03, 0.25);
          put("l", hold.x + 0.08, hold.y + 0.01, hold.z - 0.03, 0.25);
          s.lean += 0.1 + 0.5 * Math.max(0, 0.55 - hold.y);
          s.curl = 0.7;
        }
        break;
      case "read":
        put("r", -0.05, up(0.655) + 0.09 * a.lie, ahead + 0.165 + 0.05 * a.lie, 0.35);
        put("l", 0.055, up(0.655) + 0.09 * a.lie, ahead + 0.17 + 0.05 * a.lie, 0.35);
        s.headPitch = 0.55 + 0.02 * Math.sin(t * 0.8);
        s.headYaw = 0.1 * Math.sin(t * 0.9);
        s.curl = 0.5;
        break;
      case "phone":
        put("r", -0.03, up(0.655) + 0.1 * a.lie, ahead + 0.16 + 0.06 * a.lie, 0.3);
        put("l", 0.04, up(0.6) + 0.1 * a.lie, ahead + 0.13 + 0.06 * a.lie, 0.3);
        s.headPitch = 0.5 + 0.02 * Math.sin(t * 0.7);
        s.headYaw = 0;
        s.curl = 0.6;
        break;
      case "talk": {
        const k = 0.5 + 0.5 * Math.sin(t * 0.9);
        put("r", -0.1 + 0.02 * Math.sin(t * 2.1), up(0.635) + 0.03 * Math.sin(t * 2.9), ahead + 0.145 + 0.025 * Math.sin(t * 2.3), 0.3, 0.45 + 0.55 * k);
        put("l", 0.1 + 0.02 * Math.sin(t * 1.9 + 1), up(0.625) + 0.03 * Math.sin(t * 2.6 + 2), ahead + 0.14, 0.3, 0.9 - 0.6 * k);
        s.headPitch += 0.04 * Math.sin(t * 3.1);
        s.headRoll += 0.05 * Math.sin(t * 1.3);
        break;
      }
      case "listen":
        s.headPitch += 0.09 * Math.max(0, Math.sin(t * 3.4)) * Math.max(0, Math.sin(t * 0.8));
        s.headRoll += 0.05;
        if (sit < 0.5) {
          put("r", -0.012, 0.545, 0.115, 0.35);
          put("l", 0.012, 0.535, 0.125, 0.35);
        }
        break;
      case "wave":
        put("r", -0.175 + 0.035 * Math.sin(t * 9), up(0.9), ahead + 0.07, 0.7, during(for_, 0, 1.4, 0.25));
        s.curl = 0.05;
        break;
      case "ponder":
        // hand to chin, the other arm across
        put("l", -0.055, 0.665, 0.1, 0.45);
        put("r", -0.012, 0.835, 0.09, 0.15);
        s.headRoll += 0.04;
        s.curl = 0.8;
        break;
      case "sleep":
        // hands on the chest, head to one side, breathing slowly
        put("r", -0.03, 0.6, 0.085 + 0.004 * Math.sin(t * 1.1), 0.7);
        put("l", 0.1, 0.52, 0.03, 0.4);
        s.lean = 0.02 * Math.sin(t * 1.1);
        s.headYaw = this.side * 0.7;
        s.headPitch = sit > 0.5 ? 0.45 : 0.05;
        s.headRoll = sit > 0.5 ? this.side * 0.25 : 0;
        s.hipX = 0;
        break;
      case "recline":
        // sunk back with legs stretched out, one arm along the top of the head now and then
        s.lean -= 0.2 * sit;
        s.out = 1;
        put("r", -0.09, up(0.9), ahead - 0.05, 1, during(t % 24, 6, 17, 1.2));
        put("l", 0.03, up(0.6), ahead + 0.1, 0.5);
        break;
      case "remote":
        put("r", -0.07, up(0.67), ahead + 0.24, 0.15);
        s.lean -= 0.08 * sit;
        break;
      case "laugh": {
        const k = during(for_, 0.1, 2.2);
        s.lean += (-0.1 + 0.035 * Math.sin(t * 17)) * k;
        s.headPitch -= 0.22 * k;
        s.headRoll += 0.06 * Math.sin(t * 3) * k;
        put("r", -0.03, up(0.62), ahead + 0.1, 0.5, k);
        break;
      }
      case "drink": {
        // a sip every so often, the mug held in front the rest of the time
        const k = during(t % 6, 0.4, 2.4, 0.6);
        put("r", mix(-0.05, -0.02, k), up(mix(0.655, 0.835, k)), ahead + mix(0.15, 0.105, k), 0.4);
        s.headPitch -= 0.18 * k;
        s.curl = 0.6;
        break;
      }
      case "snack": {
        const k = during(t % 3.4, 0.3, 1.5, 0.45);
        put("l", 0.05, up(0.6), ahead + 0.14, 0.35);
        put("r", mix(0.0, -0.01, k), up(mix(0.63, 0.85, k)), ahead + mix(0.15, 0.085, k), 0.45);
        s.curl = 0.7;
        break;
      }
      case "eat":
        if (hold) {
          const k = during(t % 3.6, 0.3, 1.6, 0.5);
          put("r", mix(hold.x - 0.05, -0.012, k), mix(hold.y + 0.045, up(0.85), k), mix(hold.z - 0.05, ahead + 0.1, k), 0.35);
          put("l", hold.x + 0.09, hold.y + 0.025, hold.z - 0.07, 0.35);
          s.lean += 0.1;
          s.headPitch = mix(0.4, 0.12, k);
          s.curl = 0.6;
        }
        break;
      case "laptop":
        put("r", -0.05 + 0.004 * Math.sin(t * 9.1), sitHipY + 0.105 + 0.004 * Math.sin(t * 11), ahead + 0.2, 0.4);
        put("l", 0.05 + 0.004 * Math.sin(t * 7.3), sitHipY + 0.105 + 0.004 * Math.sin(t * 10 + 1), ahead + 0.2, 0.4);
        s.headPitch = 0.42;
        s.headYaw = 0.04 * Math.sin(t * 0.7);
        break;
      case "game": {
        const j = Math.sin(t * 1.7) * Math.sin(t * 0.61);
        put("r", -0.045, up(0.6) + 0.006 * Math.sin(t * 13), ahead + 0.17, 0.35);
        put("l", 0.045, up(0.6) + 0.006 * Math.sin(t * 11), ahead + 0.17, 0.35);
        s.lean += 0.32 * sit;
        s.tilt += 0.07 * j;
        s.headRoll += 0.08 * j;
        s.curl = 0.6;
        break;
      }
      case "brush":
        put("r", -0.075 + 0.014 * Math.sin(t * 15), 0.862, 0.115, 0.85);
        put("l", 0.09, 0.6, 0.13, 0.3);
        s.lean += 0.05;
        s.headYaw += 0.12 * Math.sin(t * 0.9);
        s.curl = 0.7;
        break;
      case "sweep": {
        const k = Math.sin(t * 2.6);
        put("r", -0.03 + 0.07 * k, 0.7, 0.17, 0.4);
        put("l", 0.05 + 0.09 * k, 0.52, 0.19, 0.4);
        s.lean += 0.14;
        s.twist += 0.16 * k;
        s.headPitch = 0.45;
        s.curl = 0.8;
        break;
      }
      case "stretch": {
        const k = during(for_ % 9, 0.2, 4.2, 0.9);
        const o = during(for_ % 9, 4.6, 8.6, 0.8);
        put("r", -0.05, up(1.13), ahead + 0.01, 0.8, k);
        put("l", 0.05, up(1.13), ahead + 0.01, 0.8, k);
        s.lean -= 0.12 * k;
        s.headPitch -= 0.25 * k;
        s.tilt += 0.32 * Math.sin((for_ % 9) * 1.55) * o * (1 - sit);
        put("r", -0.12, up(0.58), ahead + 0.02, 1, o);
        put("l", 0.12, up(0.58), ahead + 0.02, 1, o);
        break;
      }
      case "exercise": {
        const at_ = for_ % 14;
        if (at_ < 7) {
          // squats
          const k = 0.5 - 0.5 * Math.cos(at_ * 2.7);
          s.dip = -0.17 * k;
          s.hipZ = -0.09 * k;
          s.lean += 0.5 * k;
          s.wide = 0.35;
          put("r", -0.05, mix(0.55, 0.62, k), mix(0.06, 0.3, k), 0.3);
          put("l", 0.05, mix(0.55, 0.62, k), mix(0.06, 0.3, k), 0.3);
        } else {
          // star jumps
          const p = at_ * 5.5;
          const k = 0.5 - 0.5 * Math.cos(p);
          s.hop = 0.035 * Math.abs(Math.sin(p));
          s.wide = k;
          put("r", -mix(0.14, 0.12, k) - 0.18 * Math.sin(Math.PI * k), mix(0.46, 1.16, k), 0.03, 0.9);
          put("l", mix(0.14, 0.12, k) + 0.18 * Math.sin(Math.PI * k), mix(0.46, 1.16, k), 0.03, 0.9);
        }
        break;
      }
      case "yoga": {
        const at_ = for_ % 18;
        const tall = during(at_, 0.3, 5.6, 1.4);
        const fold = during(at_, 5.8, 11.4, 1.6);
        const warrior = during(at_, 11.8, 17.6, 1.4);
        put("r", -0.012, 1.15, 0, 0.8, tall);
        put("l", 0.012, 1.15, 0, 0.8, tall);
        s.lean += 1.45 * fold;
        s.hipZ -= 0.07 * fold;
        put("r", -0.06, 0.16, 0.2, 0.3, fold);
        put("l", 0.06, 0.16, 0.2, 0.3, fold);
        s.headPitch += 1.3 * fold;
        s.wide += 1.3 * warrior;
        s.dip -= 0.07 * warrior;
        put("r", -0.42, 0.81, 0.01, 0.5, warrior);
        put("l", 0.42, 0.81, 0.01, 0.5, warrior);
        s.headYaw += 1.1 * warrior;
        s.curl = 0.02;
        break;
      }
      case "dance": {
        const b = t * 7.2;
        const k = Math.sin(b / 2);
        s.dip = -0.025 - 0.02 * Math.cos(b);
        s.hipX = 0.035 * k;
        s.hipYaw = 0.22 * k;
        s.twist -= 0.25 * k;
        s.tilt += 0.07 * k;
        s.headRoll += 0.08 * k;
        s.wide = 0.35;
        const high = 0.5 + 0.5 * Math.sin(t * 0.7);
        put("r", -0.17, 0.68 + 0.05 * Math.sin(b) + 0.26 * high * (0.5 + 0.5 * k), 0.12, 0.7);
        put("l", 0.17, 0.68 + 0.05 * Math.sin(b + 2) + 0.26 * high * (0.5 - 0.5 * k), 0.12, 0.7);
        s.curl = 0.4;
        break;
      }
      case "call": {
        const k = 0.5 + 0.5 * Math.sin(t * 0.8);
        put("r", -0.072, up(0.885), ahead + 0.035, 0.3);
        put("l", 0.09, up(0.62) + 0.02 * Math.sin(t * 2.4), ahead + 0.13, 0.35, k);
        s.headRoll -= 0.08;
        s.headYaw += 0.25 * Math.sin(t * 0.5);
        s.curl = 0.6;
        break;
      }
    }
    if (a.lie > 0) {
      // head and shoulders on the pillow, or propped on the arm of the sofa
      const up_ = a.act === "sleep" ? 0.06 : a.knees > 0.2 ? 0.42 : 0.34;
      s.lean = mix(s.lean, s.lean + up_, a.lie);
      if (a.act === "sit") s.headPitch += 0.15 * a.lie;
      s.hipX *= 1 - a.lie;
    }
    return s;
  }

  private toBody(a: Agent, p: { x: number; y: number; z: number }) {
    const c = Math.cos(a.heading);
    const s = Math.sin(a.heading);
    const dx = (p.x - a.x) / a.heightCm;
    const dz = (p.z - a.z) / a.heightCm;
    const y = (p.y - a.y) / a.heightCm;
    const z = dx * s + dz * c;
    // lying down, what is above them is in front of them
    const tip = 0.5 * Math.PI * a.lie;
    return { x: dx * c - dz * s, y: y * Math.cos(tip) - z * Math.sin(tip), z: y * Math.sin(tip) + z * Math.cos(tip) };
  }

  /** Move on by `dt` seconds. `settled`: straight into the pose, for someone who isn't being animated. */
  update(a: Agent, dt: number, settled = false) {
    if (!settled) this.clock += dt;
    const to = this.aim(a, this.clock);
    const n = this.now;
    for (const k of KEYS) {
      const fast = k[0] === "h" && k !== "headRoll" ? 6 : 8;
      n[k] = settled || n[k] === undefined ? to[k] : n[k] + (to[k] - n[k]) * (1 - Math.exp(-dt * fast));
    }
    this.apply(a, n as Stance);
  }

  private apply(a: Agent, s: Stance) {
    const { at, bones } = this;
    const sit = a.sit;
    const w = a.pace * (1 - sit);
    const H = a.heightCm;
    const cycle = a.strides;
    const ankle = at.footL.y;

    /* hips */
    const sitHipY = a.seatCm / H + 0.05;
    const sitHipZ = Math.max(-0.1, a.frontCm / H - 0.215);
    const bob = w * (-0.034 - 0.009 * Math.cos(4 * Math.PI * cycle));
    const hips = new THREE.Vector3(s.hipX * (1 - sit), mix(at.hips.y - 0.006 + bob + s.dip + s.hop, sitHipY, sit), mix(at.hips.z + s.hipZ, sitHipZ + 0.035 * s.out, ease(sit)));
    bones.hips.position.copy(hips);
    const qHips = turnBy(Y, s.hipYaw).multiply(turnBy(X, s.lean * 0.25 * (1 - sit) + (a.soft ? -0.1 : 0) * sit));
    bones.hips.quaternion.copy(qHips);
    const spin = (k: number) => new THREE.Quaternion().setFromEuler(new THREE.Euler(s.lean * k, s.twist * k, s.tilt * k, "YXZ"));
    const qSpine = qHips.clone().multiply(spin(0.5));
    const qChest = qSpine.clone().multiply(spin(0.5));
    bones.spine.quaternion.copy(spin(0.5));
    bones.chest.quaternion.copy(spin(0.5));
    // the head stays level whatever the back does
    const qHead = turnBy(Y, s.hipYaw * 0.3 + s.twist + s.headYaw).multiply(turnBy(X, s.headPitch)).multiply(turnBy(Z, s.headRoll));
    const qNeck = qChest.clone().slerp(qHead, 0.45);
    bones.neck.quaternion.copy(qChest.clone().invert().multiply(qNeck));
    bones.head.quaternion.copy(qNeck.clone().invert().multiply(qHead));

    const spineAt = hips.clone().add(_v.copy(at.spine).sub(at.hips).applyQuaternion(qHips));
    const chestAt = spineAt.clone().add(_v.copy(at.chest).sub(at.spine).applyQuaternion(qSpine));

    for (const side of ["L", "R"] as const) {
      const sgn = side === "L" ? 1 : -1;

      /* arms */
      const shoulder = chestAt.clone().add(_v.copy(at[`arm${side}`]).sub(at.chest).applyQuaternion(qChest));
      const goal = side === "L" ? new THREE.Vector3(s.lx, s.ly, s.lz) : new THREE.Vector3(s.rx, s.ry, s.rz);
      const out = side === "L" ? s.lOut : s.rOut;
      // elbows point back, or out to the side; down when the hand is up
      const high = clamp((goal.y - shoulder.y + 0.18) / 0.2, 0, 1);
      const pole = new THREE.Vector3(sgn * out, -0.25 - 1.1 * high, -(1 - out)).normalize();
      const arm = this.limb(shoulder, goal, `arm${side}`, `fore${side}`, `hand${side}`, new THREE.Vector3(0, 0, -1), pole);
      bones[`collar${side}`].quaternion.identity();
      bones[`arm${side}`].quaternion.copy(qChest.clone().invert().multiply(arm.upper));
      bones[`fore${side}`].quaternion.copy(arm.upper.clone().invert().multiply(arm.lower));
      bones[`fingers${side}`].quaternion.copy(turnBy(Z, -sgn * s.curl));

      /* legs */
      const phase = side === "L" ? cycle : cycle + 0.5;
      const step = footAt(phase);
      const rest = at[`foot${side}`];
      const hip = hips.clone().add(_v.copy(at[`thigh${side}`]).sub(at.hips).applyQuaternion(qHips));
      const foot = new THREE.Vector3(mix(rest.x * (1 - 0.35 * w), rest.x * 1.05, sit), ankle + step.y * w + s.hop, rest.z + step.z * w);
      foot.x += sgn * 0.13 * s.wide * (1 - sit);
      if (a.lie > 0) {
        // one knee higher than the other
        const k = a.lie * s.knees * (side === "L" ? 1 : 0.8);
        foot.y += 0.27 * k;
        foot.z -= 0.02 * k;
      }
      if (sit > 0) {
        const shin = at[`shin${side}`].distanceTo(rest);
        // feet flat on the floor, or hanging from a high stool
        foot.y = mix(foot.y, Math.max(ankle, sitHipY - shin - 0.03), sit);
        foot.z = mix(foot.z, sitHipZ + 0.24 + (side === "L" ? 0.035 : -0.01) + 0.17 * s.out, sit);
        // crossed at the ankles
        if (s.out > 0) foot.x = mix(foot.x, sgn * 0.012, 0.8 * s.out * sit);
        if (s.out > 0 && side === "R") foot.y += 0.03 * s.out * sit;
      }
      const leg = this.limb(hip, foot, `thigh${side}`, `shin${side}`, `foot${side}`, Z, new THREE.Vector3(sgn * mix(0.08, 0.14, sit), 0.15 * sit, 1).normalize());
      bones[`thigh${side}`].quaternion.copy(qHips.clone().invert().multiply(leg.upper));
      bones[`shin${side}`].quaternion.copy(leg.upper.clone().invert().multiply(leg.lower));
      // the foot is level with the floor, tipping as it lands and leaves it
      bones[`foot${side}`].quaternion.copy(leg.lower.clone().invert().multiply(turnBy(Y, sgn * 0.08).multiply(turnBy(X, step.tip * w))));
    }
    this.hold(a, s, sitHipY);
    if (a.act === "call") return;
    this.phone.visible = a.act === "phone" && a.actFor > 0.5;
    this.book.visible = a.act === "read";
    // held between the hands, facing the eyes
    const held = this.phone.visible ? this.phone : this.book;
    held.position.set(this.phone.visible ? s.rx + 0.022 : (s.lx + s.rx) / 2, (s.ly + s.ry) / 2 + 0.05, (s.lz + s.rz) / 2 + 0.05);
    held.quaternion.setFromUnitVectors(Z, _v.set(0, at.eye.y - at.hips.y + hips.y - held.position.y, hips.z - held.position.z).normalize());
  }

  /** The other things in their hands, and the covers over someone in bed. */
  private hold(a: Agent, s: Stance, sitHipY: number) {
    const k = this.kit;
    const on = a.actFor > 0.35;
    const has: Partial<Record<Act, THREE.Object3D>> = { drink: k.mug, snack: k.bowl, eat: k.plate, laptop: k.laptop, game: k.pad, brush: k.brush, sweep: k.broom, remote: k.remote };
    const now = on ? has[a.act] : undefined;
    for (const o of Object.values(k)) if (o !== k.cover) o.visible = o === now;
    const between_ = (o: THREE.Object3D, up: number, out: number) => o.position.set((s.lx + s.rx) / 2, (s.ly + s.ry) / 2 + up, (s.lz + s.rz) / 2 + out);
    switch (now) {
      case k.mug:
        k.mug.position.set(s.rx + 0.03, s.ry + 0.03, s.rz + 0.03);
        k.mug.rotation.x = -4.5 * Math.max(0, s.ry - (sitHipY * a.sit + this.at.hips.y * (1 - a.sit)) - 0.29);
        break;
      case k.bowl:
        k.bowl.position.set(s.lx - 0.03, s.ly + 0.02, s.lz + 0.04);
        break;
      case k.plate:
        if (a.hand) {
          const h = this.toBody(a, a.hand);
          k.plate.position.set(h.x, h.y + 0.004, h.z + 0.02);
        } else k.plate.visible = false;
        break;
      case k.laptop:
        k.laptop.position.set(0, sitHipY + 0.085, (s.lz + s.rz) / 2 + 0.03);
        break;
      case k.pad:
        between_(k.pad, 0.02, 0.035);
        break;
      case k.brush:
        k.brush.position.set(s.rx + 0.045, s.ry + 0.012, s.rz + 0.0);
        break;
      case k.remote:
        k.remote.position.set(s.rx + 0.01, s.ry + 0.015, s.rz + 0.06);
        break;
      case k.broom: {
        // from the hands down to the floor in front
        const top = new THREE.Vector3(s.rx, s.ry + 0.12, s.rz + 0.02);
        const foot = new THREE.Vector3(s.rx + (s.lx - s.rx) * 2.4, 0.01, 0.34);
        k.broom.position.copy(foot);
        k.broom.quaternion.setFromUnitVectors(Y, top.sub(foot).normalize());
        break;
      }
    }
    k.cover.visible = a.covered && a.lie > 0.85;
    if (k.cover.visible) {
      k.cover.scale.set(1, clamp((a.lie - 0.85) / 0.15, 0.05, 1), 1);
      // the same cloth as the rest of the bed
      k.cover.material = coversOf.get(bedOf(a.seat) ?? "") ?? parts().linen;
    }
    if (a.act === "call") {
      this.phone.visible = on;
      this.book.visible = false;
      this.phone.position.set(-0.062, s.ry + 0.022, s.rz + 0.015);
      this.phone.rotation.set(0.35, -Math.PI / 2, 0);
    }
  }

  /** An arm or a leg: how its two halves turn so that it ends at `goal`, bending towards `pole`. */
  private limb(root: THREE.Vector3, goal: THREE.Vector3, a: string, b: string, c: string, restPole: THREE.Vector3, pole: THREE.Vector3) {
    const { at } = this;
    const up = at[b].clone().sub(at[a]);
    const low = at[c].clone().sub(at[b]);
    const l1 = up.length();
    const l2 = low.length();
    const to = goal.clone().sub(root);
    const d = clamp(to.length(), Math.abs(l1 - l2) + 0.02, (l1 + l2) * 0.9995);
    to.normalize();
    const bend = pole.clone().addScaledVector(to, -pole.dot(to));
    if (bend.lengthSq() < 1e-6) bend.copy(restPole);
    bend.normalize();
    const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
    const y = Math.sqrt(Math.max(0, l1 * l1 - x * x));
    const elbow = to.clone().multiplyScalar(x).addScaledVector(bend, y);
    const end = to.clone().multiplyScalar(d);
    return {
      upper: between(up.normalize(), restPole, elbow.clone().normalize(), pole),
      lower: between(low.normalize(), restPole, end.sub(elbow).normalize(), pole),
    };
  }
}

/* --------------------------------- Things held -------------------------------- */

let props: { dark: THREE.Material; screen: THREE.Material; cover: THREE.Material; paper: THREE.Material } | null = null;
const propMaterials = () =>
  (props ??= {
    dark: new THREE.MeshStandardMaterial({ color: "#1d1d20", roughness: 0.4 }),
    screen: new THREE.MeshStandardMaterial({ color: "#9fb6c9", roughness: 0.3 }),
    cover: new THREE.MeshStandardMaterial({ color: "#8c3f3a", roughness: 0.8 }),
    paper: new THREE.MeshStandardMaterial({ color: "#f3eee2", roughness: 0.95 }),
  });

const slab = (w: number, h: number, d: number, m: THREE.Material, x = 0, y = 0, z = 0) => {
  const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  b.position.set(x, y, z);
  b.raycast = () => {};
  return b;
};

function phone() {
  const m = propMaterials();
  const g = new THREE.Group();
  g.add(slab(0.042, 0.088, 0.005, m.dark), slab(0.038, 0.08, 0.001, m.screen, 0, 0, 0.003));
  g.visible = false;
  return g;
}

function book() {
  const m = propMaterials();
  const g = new THREE.Group();
  for (const s of [-1, 1]) {
    const leaf = new THREE.Group();
    leaf.add(slab(0.075, 0.115, 0.004, m.cover, s * 0.0375), slab(0.07, 0.108, 0.006, m.paper, s * 0.036, 0, 0.004));
    leaf.rotation.y = -s * 0.25;
    g.add(leaf);
  }
  g.visible = false;
  return g;
}

interface Kit {
  mug: THREE.Object3D;
  bowl: THREE.Object3D;
  plate: THREE.Object3D;
  laptop: THREE.Object3D;
  pad: THREE.Object3D;
  brush: THREE.Object3D;
  broom: THREE.Object3D;
  remote: THREE.Object3D;
  cover: THREE.Mesh;
}

/** Shapes and materials shared by everybody, made the first time. */
let shared: { [k in "mug" | "tea" | "bowl" | "disc" | "food" | "handle" | "bristles" | "cover"]: THREE.BufferGeometry } & { wood: THREE.Material; food_: THREE.Material; linen: THREE.Material } | null = null;
function parts() {
  if (shared) return shared;
  return (shared = {
    mug: new THREE.CylinderGeometry(0.022, 0.02, 0.05, 14, 1, true),
    tea: new THREE.CircleGeometry(0.021, 14).rotateX(-Math.PI / 2),
    bowl: new THREE.SphereGeometry(0.045, 16, 8, 0, 2 * Math.PI, Math.PI / 2, Math.PI / 2),
    disc: new THREE.CylinderGeometry(0.07, 0.05, 0.008, 24),
    food: new THREE.SphereGeometry(0.036, 12, 6, 0, 2 * Math.PI, 0, Math.PI / 2),
    handle: new THREE.CylinderGeometry(0.007, 0.007, 0.72, 8).translate(0, 0.4, 0),
    bristles: new THREE.BoxGeometry(0.17, 0.07, 0.035).translate(0, 0.03, 0),
    cover: coverGeometry(),
    wood: new THREE.MeshStandardMaterial({ color: "#b98a57", roughness: 0.7 }),
    food_: new THREE.MeshStandardMaterial({ color: "#c98f4a", roughness: 0.9 }),
    linen: new THREE.MeshStandardMaterial({ color: "#e9e4da", roughness: 0.95, side: THREE.DoubleSide }),
  });
}

/** Covers lying over someone from the feet to the chest: raised over the body and down to the mattress at the sides. */
function coverGeometry() {
  const wide = 0.42;
  const across = 24;
  const g = new THREE.PlaneGeometry(wide, 0.82, across, 34);
  const p = g.attributes.position;
  const uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i) + 0.29;
    // tucked in below the feet
    const end = ease(clamp((y + 0.1) / 0.085, 0, 1));
    const over = Math.exp(-Math.pow(Math.abs(x) / 0.15, 2.8)) * end;
    const feet = 0.05 * Math.exp(-Math.pow((y - 0.02) / 0.09, 2));
    const fold = 0.004 * Math.sin(x * 60 + y * 23) + 0.003 * Math.sin(y * 71 - x * 19);
    p.setXYZ(i, x, y, -0.058 + (0.19 + feet) * over + fold);
  }
  // patterns and weaves are laid in cm along the cloth, on someone of about 170 cm
  for (let row = 0; row < p.count; row += across + 1) {
    let along = 0;
    for (let i = row; i <= row + across; i++) {
      if (i > row) along += Math.hypot(p.getX(i) - p.getX(i - 1), p.getZ(i) - p.getZ(i - 1));
      uv.setXY(i, along * 170, p.getY(i) * 170);
    }
  }
  g.computeVertexNormals();
  return g;
}

function kit(): Kit {
  const m = propMaterials();
  const s = parts();
  const mesh = (g: THREE.BufferGeometry, mat: THREE.Material, y = 0) => {
    const x = new THREE.Mesh(g, mat);
    x.position.y = y;
    x.raycast = () => {};
    return x;
  };
  const group = (...of: THREE.Object3D[]) => {
    const g = new THREE.Group();
    g.add(...of);
    g.visible = false;
    return g;
  };
  const lid = slab(0.18, 0.115, 0.004, m.dark, 0, 0.055, 0.085);
  lid.rotation.x = 0.3;
  const glass = slab(0.168, 0.1, 0.001, m.screen, 0, 0.055, 0.0822);
  glass.rotation.x = 0.3;
  const cover = mesh(s.cover, s.linen);
  cover.castShadow = cover.receiveShadow = true;
  cover.visible = false;
  return {
    mug: group(mesh(s.mug, s.linen), mesh(s.tea, m.cover, 0.017), mesh(s.tea, s.linen, -0.024)),
    bowl: group(mesh(s.bowl, s.linen, 0.03), mesh(s.food, s.food_, 0.024)),
    plate: group(mesh(s.disc, s.linen), mesh(s.food, s.food_, 0.004)),
    laptop: group(slab(0.18, 0.006, 0.12, m.dark), lid, glass),
    pad: group(slab(0.085, 0.022, 0.045, m.dark)),
    brush: group(slab(0.1, 0.006, 0.006, m.screen)),
    broom: group(mesh(s.handle, s.wood), mesh(s.bristles, s.food_)),
    remote: group(slab(0.018, 0.01, 0.075, m.dark)),
    cover,
  };
}

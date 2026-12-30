"use client";

import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { mulberry32 } from "@/lib/materials/patterns";
import { cardsGeometry, stripsGeometry, type Card, type Strip } from "./foliage";
import { longestRun, setGrain } from "../furniture/board";
import { leafMaterial, matFor, type LeafLook, type MatName } from "./gardenMaterials";

/**
 * A small kit for building outdoor things out of simple parts, in centimetres.
 * Every part of the same material is merged into one mesh, each part keeping
 * its own colour, so a fence of sixty boards that all differ a little is one
 * draw call. Timber's grain always runs along the longest side of the part.
 */

export type V3 = [number, number, number];

export interface BuiltPart {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  shadow: boolean;
  /** Leaves and flowers, which give way to a wall. */
  leaves?: boolean;
}

export interface PartOpts {
  /** Turn about the part's own centre, radians (x, y, z). */
  rot?: V3;
  /** How much lighter or darker this part may come out than its colour, 0..1. Default depends on the material. */
  vary?: number;
}

const VARY: Partial<Record<MatName, number>> = { wood: 0.16, stone: 0.12, fabric: 0.02 };

export class Kit<M extends string = MatName> {
  private parts = new Map<string, { mat: M; color?: string; geos: THREE.BufferGeometry[] }>();
  private rand: () => number;
  private foliage: BuiltPart[] = [];
  /** Build something in another material than its recipe names ("made of metal"). */
  swap: Partial<Record<string, M>> = {};
  /** The time of year and how leafy a plant is, worked into its leaves and flowers. */
  growing?: { leaf: (color: string) => string | null; bloom: boolean; bloomColor?: string; blossomAs?: string | null; density: number };
  /** The pot a plant's recipe stands it in. */
  potLook?: { style: string; mat: M };

  /** `grained`: parts of this material also tell the furniture finishes which way their grain runs (see furniture/board.ts). */
  constructor(
    seed = 1,
    private grained?: M,
  ) {
    this.rand = mulberry32(seed);
  }

  random() {
    return this.rand();
  }
  between(a: number, b: number) {
    return a + (b - a) * this.rand();
  }

  /** Add a finished geometry (with uv in cm), coloured. */
  add(mat: M, color: string, g: THREE.BufferGeometry, vary?: number) {
    mat = this.swap[mat] ?? mat;
    vary ??= VARY[mat as MatName] ?? 0;
    // petals and fruit made of solid parts, out of their season
    if (this.growing && !this.growing.bloom && color === this.growing.bloomColor) {
      g.dispose();
      return this;
    }
    let geo = g.index ? g.toNonIndexed() : g;
    if (geo !== g) g.dispose();
    for (const name of Object.keys(geo.attributes)) if (!["position", "normal", "uv", "color"].includes(name)) geo.deleteAttribute(name);
    if (!geo.attributes.uv) geo.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2));
    if (!geo.attributes.color) {
      const c = new THREE.Color(mat === "skin" || mat === "roofing" ? "#ffffff" : color);
      const k = 1 + (this.rand() - 0.5) * 2 * vary;
      const n = geo.attributes.position.count;
      const arr = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) arr.set([c.r * k, c.g * k, c.b * k], i * 3);
      geo.setAttribute("color", new THREE.BufferAttribute(arr, 3));
    }
    geo = geo as THREE.BufferGeometry;
    if (mat === this.grained) setGrain(geo, longestRun(geo), this.rand() * 60, this.rand() * 60);
    // brick and the house's own finishes carry their colour in their picture (the mortar is another colour), so it's one mesh per colour
    const own = mat === "brick" || mat === "skin" || mat === "roofing";
    const key = own ? `${mat}:${color}` : mat;
    const slot = this.parts.get(key) ?? { mat, color: own ? color : undefined, geos: [] };
    slot.geos.push(geo);
    this.parts.set(key, slot);
    return this;
  }

  /** A box from its extents. */
  box(mat: M, color: string, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, o: PartOpts = {}) {
    const w = Math.abs(x1 - x0);
    const h = Math.abs(y1 - y0);
    const d = Math.abs(z1 - z0);
    if (w < 0.01 || h < 0.01 || d < 0.01) return this;
    const g = new THREE.BoxGeometry(w, h, d);
    const cx = (x0 + x1) / 2;
    const cy = (y0 + y1) / 2;
    const cz = (z0 + z1) / 2;
    boxUv(g, [w, h, d], [cx, cy, cz], mat === "wood", this.rand() * 500);
    place(g, [cx, cy, cz], o.rot);
    return this.add(mat, color, g, o.vary);
  }

  /** A box between two points: a rail, a leg, a brace. `w` across, `t` thick. */
  beam(mat: M, color: string, a: V3, b: V3, w: number, t: number, o: { vary?: number } = {}) {
    const va = new THREE.Vector3(...a);
    const vb = new THREE.Vector3(...b);
    const len = va.distanceTo(vb);
    if (len < 0.01) return this;
    const g = new THREE.BoxGeometry(w, len, t);
    boxUv(g, [w, len, t], [0, 0, 0], mat === "wood", this.rand() * 500);
    orient(g, va, vb);
    return this.add(mat, color, g, o.vary);
  }

  /** A round bar, pole or cone between two points. */
  rod(mat: M, color: string, a: V3, b: V3, r0: number, r1 = r0, seg = 12, o: { vary?: number; open?: boolean } = {}) {
    const va = new THREE.Vector3(...a);
    const vb = new THREE.Vector3(...b);
    const len = va.distanceTo(vb);
    if (len < 0.01) return this;
    const g = new THREE.CylinderGeometry(r1, r0, len, seg, 1, !!o.open);
    const uv = g.attributes.uv;
    // around, then along, in cm; timber grain runs along the bar
    for (let i = 0; i < uv.count; i++) {
      const u = uv.getX(i) * Math.PI * 2 * Math.max(r0, r1);
      const v = uv.getY(i) * len;
      if (mat === "wood") uv.setXY(i, v, u);
      else uv.setXY(i, u, v);
    }
    orient(g, va, vb);
    return this.add(mat, color, g, o.vary);
  }

  /** A disc or drum standing on (x, y, z). */
  drum(mat: M, color: string, at: V3, r: number, h: number, seg = 32, rTop = r, o: { vary?: number; open?: boolean } = {}) {
    return this.rod(mat, color, at, [at[0], at[1] + h, at[2]], r, rTop, seg, o);
  }

  ball(mat: M, color: string, at: V3, r: number | V3, seg = 16, o: PartOpts & { half?: boolean } = {}) {
    const g = new THREE.SphereGeometry(1, seg, Math.max(6, Math.round(seg * 0.7)), 0, Math.PI * 2, 0, o.half ? Math.PI / 2 : Math.PI);
    const s: V3 = typeof r === "number" ? [r, r, r] : r;
    g.scale(...s);
    g.computeVertexNormals();
    scaleUv(g, Math.PI * 2 * s[0], Math.PI * s[1]);
    place(g, at, o.rot);
    return this.add(mat, color, g, o.vary);
  }

  ring(mat: M, color: string, at: V3, r: number, tube: number, o: PartOpts & { seg?: number; arc?: number; tubeSeg?: number } = {}) {
    const g = new THREE.TorusGeometry(r, tube, o.tubeSeg ?? 8, o.seg ?? 32, o.arc ?? Math.PI * 2);
    scaleUv(g, Math.PI * 2 * r, Math.PI * 2 * tube);
    place(g, at, o.rot);
    return this.add(mat, color, g, o.vary);
  }

  /** A shape turned about the upright axis, from its outline [radius, height]. */
  turned(mat: M, color: string, at: V3, outline: [number, number][], seg = 28, o: PartOpts = {}) {
    const g = new THREE.LatheGeometry(outline.map(([r, y]) => new THREE.Vector2(r, y)), seg);
    const rMax = Math.max(...outline.map(([r]) => r));
    scaleUv(g, Math.PI * 2 * rMax, outline[outline.length - 1][1] - outline[0][1]);
    place(g, at, o.rot);
    return this.add(mat, color, g, o.vary);
  }

  /** A soft-edged cushion or moulded block. */
  pad(mat: M, color: string, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, r = 4, o: PartOpts = {}) {
    const w = x1 - x0;
    const h = y1 - y0;
    const d = z1 - z0;
    if (w <= 0 || h <= 0 || d <= 0) return this;
    const rr = Math.min(r, w / 2 - 0.05, h / 2 - 0.05, d / 2 - 0.05);
    const g = roundedBox(w, h, d, rr);
    place(g, [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], o.rot);
    return this.add(mat, color, g, o.vary);
  }

  /** A flat panel through points (in order round its edge), seen from both sides. */
  panel(mat: M, color: string, pts: V3[], o: { vary?: number } = {}) {
    const pos: number[] = [];
    const uv: number[] = [];
    const v = pts.map((p) => new THREE.Vector3(...p));
    const e1 = v[1].clone().sub(v[0]).normalize();
    const n = e1.clone().cross(v[2].clone().sub(v[0])).normalize();
    const e2 = n.clone().cross(e1);
    const push = (p: THREE.Vector3) => {
      pos.push(p.x, p.y, p.z);
      const q = p.clone().sub(v[0]);
      uv.push(q.dot(e1), q.dot(e2));
    };
    for (let i = 1; i < v.length - 1; i++) [v[0], v[i], v[i + 1]].forEach(push);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.computeVertexNormals();
    return this.add(mat, color, g, o.vary);
  }

  /** Take in everything another kit holds, moved into place. */
  absorb(other: Kit<M>, m: THREE.Matrix4) {
    for (const [key, { mat, color, geos }] of other.parts) {
      const slot = this.parts.get(key) ?? { mat, color, geos: [] };
      for (const g of geos) slot.geos.push(g.applyMatrix4(m));
      this.parts.set(key, slot);
    }
    for (const f of other.foliage) this.foliage.push({ ...f, geometry: f.geometry.applyMatrix4(m) });
    other.parts.clear();
    return this;
  }

  private nudged<T>(x: T): T {
    const by = (r: number) => new THREE.Vector3(this.between(-r, r), this.between(-r, r) * 0.6, this.between(-r, r));
    const c = x as unknown as Partial<Card & Strip>;
    if (c.at) return { ...x, at: c.at.clone().add(by((c.size ?? 10) * 0.4)) };
    const d = by((c.width ?? 2) * 2).setY(0);
    return { ...x, path: c.path!.map((p) => p.clone().add(d)) };
  }

  /** What of these leaves or flowers is there at this time of year. */
  private live<T>(look: LeafLook, color: string, items: T[]): { look: LeafLook; color: string; items: T[] } | null {
    const g = this.growing;
    if (!g) return { look, color, items };
    const flower = look === "bloom" || look === "daisy" || color === g.bloomColor;
    if (flower && g.blossomAs !== undefined) {
      if (!g.blossomAs) return null;
      [look, color] = ["small", g.blossomAs];
    } else if (flower) {
      if (!g.bloom) return null;
    } else {
      const c = g.blossomAs !== undefined ? g.blossomAs : g.leaf(color);
      if (!c) return null;
      color = c;
    }
    const step = g.density;
    // more leaves: some again, a little way off
    if (step > 1) return { look, color, items: [...items, ...items.filter((_, i) => Math.floor((i + 1) * (step - 1)) > Math.floor(i * (step - 1))).map((x) => this.nudged(x))] };
    // evenly thinned, so no side is left bare
    return { look, color, items: step === 1 ? items : items.filter((_, i) => Math.floor((i + 1) * step) > Math.floor(i * step)) };
  }

  /** Leaves, grass or flowers. */
  leaves(look: LeafLook, color: string, cards: Card[], o: { upright?: boolean; hueVary?: number; loose?: number } = {}) {
    const live = this.live(look, color, cards);
    if (!live) return this;
    ({ look, color, items: cards } = live);
    if (cards.length) this.foliage.push({ geometry: cardsGeometry(cards, color, Math.floor(this.rand() * 1e6), o), material: leafMaterial(look), shadow: true, leaves: true });
    return this;
  }

  /** Long leaves along curves: fronds, blades, straps. */
  strips(look: LeafLook, color: string, strips: Strip[], o: { hueVary?: number } = {}) {
    const live = this.live(look, color, strips);
    if (!live) return this;
    ({ look, color, items: strips } = live);
    if (strips.length) this.foliage.push({ geometry: stripsGeometry(strips, color, Math.floor(this.rand() * 1e6), o.hueVary), material: leafMaterial(look), shadow: true, leaves: true });
    return this;
  }

  /** Everything made of parts, merged into one geometry per material name. */
  merged(): Array<{ geometry: THREE.BufferGeometry; mat: M; color?: string; shadow: boolean }> {
    const out: Array<{ geometry: THREE.BufferGeometry; mat: M; color?: string; shadow: boolean }> = [];
    for (const { mat, color, geos } of this.parts.values()) {
      const geometry = mergeGeometries(geos, false);
      geos.forEach((g) => g.dispose());
      if (geometry) out.push({ geometry, mat, color, shadow: mat !== "glass" && !mat.startsWith("pane") && mat !== "water" && mat !== "glow" });
    }
    this.parts.clear();
    return out;
  }

  /** Everything built, one merged geometry per material, in the outdoor materials. */
  build(this: Kit): BuiltPart[] {
    return [...this.foliage.splice(0), ...this.merged().map(({ geometry, mat, color, shadow }) => ({ geometry, material: matFor(mat, color), shadow }))];
  }
}

function place(g: THREE.BufferGeometry, at: V3, rot?: V3) {
  const m = new THREE.Matrix4();
  m.compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...(rot ?? [0, 0, 0]))), new THREE.Vector3(1, 1, 1));
  g.applyMatrix4(m);
}

function orient(g: THREE.BufferGeometry, a: THREE.Vector3, b: THREE.Vector3) {
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  g.applyMatrix4(new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1)));
}

function scaleUv(g: THREE.BufferGeometry, u: number, v: number) {
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * u, uv.getY(i) * v);
}

/** UVs in cm. Timber: u runs along the longest side. Everything else: position in the parent, so patterns line up from part to part. */
function boxUv(g: THREE.BufferGeometry, size: V3, c: V3, grain: boolean, offset: number) {
  const pos = g.attributes.position;
  const nor = g.attributes.normal;
  const uv = g.attributes.uv;
  const long = size[0] >= size[1] && size[0] >= size[2] ? 0 : size[1] >= size[2] ? 1 : 2;
  for (let i = 0; i < pos.count; i++) {
    const p = [pos.getX(i), pos.getY(i), pos.getZ(i)];
    const n = [Math.abs(nor.getX(i)), Math.abs(nor.getY(i)), Math.abs(nor.getZ(i))];
    const face = n[0] > 0.5 ? 0 : n[1] > 0.5 ? 1 : 2;
    if (grain) {
      const axes = [0, 1, 2].filter((a) => a !== face);
      const along = axes.includes(long) ? long : axes[0];
      const across = axes.find((a) => a !== along)!;
      uv.setXY(i, p[along] + offset, p[across] + offset * 1.7);
    } else {
      const q = [p[0] + c[0], p[1] + c[1], p[2] + c[2]];
      if (face === 0) uv.setXY(i, q[2], q[1]);
      else if (face === 1) uv.setXY(i, q[0], q[2]);
      else uv.setXY(i, q[0], q[1]);
    }
  }
}

function roundedBox(w: number, h: number, d: number, r: number) {
  const seg = 5;
  const g = new THREE.BoxGeometry(1, 1, 1, seg, seg, seg);
  const pos = g.attributes.position;
  const nor = g.attributes.normal;
  const uv = g.attributes.uv;
  const half = [w / 2, h / 2, d / 2];
  // the first and last cells of each face hold the rounded edge
  const at = (t: number, H: number) => {
    const k = Math.round((t + 0.5) * seg);
    if (k === 0) return -H;
    if (k === seg) return H;
    if (k === 1) return -H + r * 0.45;
    if (k === seg - 1) return H - r * 0.45;
    return (k / seg - 0.5) * 2 * (H - r);
  };
  const v = new THREE.Vector3();
  const inner = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    const p = [at(pos.getX(i), half[0]), at(pos.getY(i), half[1]), at(pos.getZ(i), half[2])];
    v.set(p[0], p[1], p[2]);
    inner.set(THREE.MathUtils.clamp(p[0], -half[0] + r, half[0] - r), THREE.MathUtils.clamp(p[1], -half[1] + r, half[1] - r), THREE.MathUtils.clamp(p[2], -half[2] + r, half[2] - r));
    v.sub(inner).normalize();
    const face = Math.abs(nor.getX(i)) > 0.5 ? 0 : Math.abs(nor.getY(i)) > 0.5 ? 1 : 2;
    pos.setXYZ(i, inner.x + v.x * r, inner.y + v.y * r, inner.z + v.z * r);
    nor.setXYZ(i, v.x, v.y, v.z);
    if (face === 0) uv.setXY(i, p[2], p[1]);
    else if (face === 1) uv.setXY(i, p[0], p[2]);
    else uv.setXY(i, p[0], p[1]);
  }
  return g;
}

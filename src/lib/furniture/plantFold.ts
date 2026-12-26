import * as THREE from "three";
import type { PlantSpecies } from "../types";
import { FOLD_REACH_CM, type FoldPlane } from "../geometry/plantWalls";
import { PLANT_SPECIES } from "./plants";
import { leafSpecOf, type LeafSpec, type PlantModelData, type PlantPart } from "./plantModel";

/**
 * Folds a plant's leaves back from the walls it stands against. Stems bend up
 * and out along the wall; each leaf keeps its size and shape and turns on its
 * stalk only as far as it needs to lie clear of the wall. Works on the leaves'
 * places alone, so a folded plant is drawn exactly like any other.
 */

/** Leaves come no nearer to a wall than this, cm. */
export const CLEAR_CM = 1.2;
/** Leaves folded flat lie up to this much further out, so they don't all share one plane. */
const LAYER_CM = 2.5;

const off = (f: FoldPlane, v: THREE.Vector3) => f.nx * v.x + f.nz * v.z + f.d;
const push = (f: FoldPlane, v: THREE.Vector3, by: number) => v.set(v.x + f.nx * by, v.y, v.z + f.nz * by);

export interface FoldFrame {
  /** Where the plant grows from: leaves spread along the wall away from here. */
  x: number;
  z: number;
  heightCm: number;
  /** Hanging trails turn down the wall instead of up. */
  down?: boolean;
}

/** Sideways along face `i`, away from the middle of the plant, unless that runs into another wall. */
function sideways(planes: FoldPlane[], i: number, v: THREE.Vector3, at: FoldFrame) {
  const f = planes[i];
  const u = new THREE.Vector3(-f.nz, 0, f.nx);
  const du = (v.x - at.x) * u.x + (v.z - at.z) * u.z;
  u.multiplyScalar(du / (Math.abs(du) + 10));
  return planes.some((o, j) => j !== i && u.x * o.nx + u.z * o.nz < -0.01) ? u.set(0, 0, 0) : u;
}

/** Move a point so it is at least `clear` in front of every face, sliding what went past up and along the wall. Smooth: neighbours stay neighbours. */
export function foldPoint(v: THREE.Vector3, planes: FoldPlane[], at: FoldFrame, clear = CLEAR_CM): THREE.Vector3 {
  const soft = FOLD_REACH_CM - CLEAR_CM;
  planes.forEach((f, i) => {
    const past = clear + soft - off(f, v);
    if (past <= 0) return;
    const by = past - soft + soft / (1 + past / soft);
    const side = sideways(planes, i, v, at);
    push(f, v, by);
    v.addScaledVector(side, by * 0.7);
    // never taller than the plant is, or through what it stands on
    v.y += at.down ? -Math.min(by * 0.7, Math.max(0, v.y) * 0.5) : Math.min(by * 0.7, Math.max(0, at.heightCm - v.y) * 0.5);
  });
  settle(v, planes, clear);
  return v;
}

function settle(v: THREE.Vector3, planes: FoldPlane[], clear: number) {
  for (let k = 0; k < 3; k++) for (const f of planes) push(f, v, Math.max(0, clear - off(f, v)));
}

/** Points round the edge and down the middle of a leaf 1 long. */
function leafPoints(spec: LeafSpec): THREE.Vector3[] {
  const t0 = spec.tStart ?? 0;
  const out: THREE.Vector3[] = [];
  for (let i = 0; i <= 8; i++) {
    const t = t0 + ((1 - t0) * i) / 8;
    const w = Math.max(0, spec.outer(t));
    const y = -(spec.arch ?? 0) * Math.max(0, t) ** 2;
    out.push(new THREE.Vector3(0, y, t), new THREE.Vector3(w, y + (spec.fold ?? 0) * w, t), new THREE.Vector3(-w, y + (spec.fold ?? 0) * w, t));
  }
  return out;
}

const basisOf = (dir: THREE.Vector3, face: THREE.Vector3) => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(face, dir), face, dir));

/** Folds a whole plant. The parts it was given are left as they were. */
export function foldPlant(model: PlantModelData, species: PlantSpecies, heightCm: number, planes: FoldPlane[]): PlantModelData {
  if (!planes.length) return model;
  // the pot stands against the wall, never in it, and the plant with it
  const pot = { ...model.pot };
  const c = new THREE.Vector3(pot.x, 0, pot.z);
  const square = pot.style === "tray";
  for (let k = 0; k < 3; k++)
    for (const f of planes) {
      const half = square ? (Math.abs(f.nx) * pot.widthCm + Math.abs(f.nz) * pot.depthCm) / 2 : pot.widthCm / 2;
      push(f, c, Math.max(0, half + 0.2 - off(f, c)));
    }
  const shift = new THREE.Matrix4().makeTranslation(c.x - pot.x, 0, c.z - pot.z);
  pot.x = c.x;
  pot.z = c.z;
  const at: FoldFrame = { x: c.x, z: c.z, heightCm, down: !!PLANT_SPECIES[species].trailing };
  const points = { leaf: leafPoints(leafSpecOf(species, "leaf")), leaf2: leafPoints(leafSpecOf(species, "leaf2")) };
  const arch = { leaf: leafSpecOf(species, "leaf").arch ?? 0, leaf2: leafSpecOf(species, "leaf2").arch ?? 0 };
  const parts = model.parts.map((part, i): PlantPart => {
    const m = shift.clone().multiply(part.matrix);
    if (part.g === "cyl") foldStem(m, planes, at);
    else if (part.g === "leaf" || part.g === "leaf2") foldLeaf(m, points[part.g], Math.max(0, arch[part.g]), planes, at, ((i * 0.618) % 1) * LAYER_CM);
    else foldBall(m, planes, at);
    return { ...part, matrix: m };
  });
  return { ...model, pot, parts };
}

function foldStem(m: THREE.Matrix4, planes: FoldPlane[], at: FoldFrame) {
  const x = new THREE.Vector3();
  const y = new THREE.Vector3();
  const z = new THREE.Vector3();
  m.extractBasis(x, y, z);
  const a = new THREE.Vector3().setFromMatrixPosition(m);
  const b = a.clone().add(y);
  const clear = Math.max(CLEAR_CM, Math.max(x.length(), z.length()) + 0.1);
  if (planes.every((f) => Math.min(off(f, a), off(f, b)) >= clear + FOLD_REACH_CM - CLEAR_CM)) return;
  foldPoint(a, planes, at, clear);
  foldPoint(b, planes, at, clear);
  const to = b.sub(a);
  if (to.lengthSq() < 1e-6 || y.lengthSq() < 1e-6) return void m.setPosition(a);
  const q = new THREE.Quaternion().setFromUnitVectors(y.clone().normalize(), to.clone().normalize());
  m.makeBasis(x.applyQuaternion(q), to, z.applyQuaternion(q)).setPosition(a);
}

function foldBall(m: THREE.Matrix4, planes: FoldPlane[], at: FoldFrame) {
  const x = new THREE.Vector3();
  const y = new THREE.Vector3();
  const z = new THREE.Vector3();
  m.extractBasis(x, y, z);
  const r = Math.max(...planes.map((f) => Math.hypot(...[x, y, z].map((e) => e.x * f.nx + e.z * f.nz))));
  m.setPosition(foldPoint(new THREE.Vector3().setFromMatrixPosition(m), planes, at, Math.max(CLEAR_CM, r + 0.3)));
}

function foldLeaf(m: THREE.Matrix4, points: THREE.Vector3[], arch: number, planes: FoldPlane[], at: FoldFrame, layer: number) {
  const base = new THREE.Vector3().setFromMatrixPosition(m);
  const stalk = foldPoint(base.clone(), planes, at);
  const lin = m.clone().setPosition(0, 0, 0);
  const edge = points.map((v) => v.clone().applyMatrix4(lin));
  const v = new THREE.Vector3();
  const nearest = (f: FoldPlane, q?: THREE.Quaternion) => {
    let min = Infinity;
    for (const e of edge) min = Math.min(min, off(f, (q ? v.copy(e).applyQuaternion(q) : v.copy(e)).add(stalk)));
    return min;
  };
  const turn = new THREE.Quaternion();
  planes.forEach((f, i) => {
    if (nearest(f) >= CLEAR_CM) return;
    const n = new THREE.Vector3(f.nx, 0, f.nz);
    const X = new THREE.Vector3();
    const Y = new THREE.Vector3();
    const D = new THREE.Vector3();
    lin.extractBasis(X, Y, D);
    X.applyQuaternion(turn);
    D.applyQuaternion(turn).normalize();
    const face = new THREE.Vector3().crossVectors(D, X).normalize();
    // flat against the wall: the way it already points, or up (or down) and out where it points straight at it
    const into = D.dot(n);
    const flat = D.clone().addScaledVector(n, -into);
    flat.addScaledVector(sideways(planes, i, base, at), 0.5 * Math.abs(into));
    flat.y += (at.down ? -0.4 : 0.4) * Math.abs(into);
    planes.forEach((o, j) => {
      const d = flat.x * o.nx + flat.z * o.nz;
      if (j !== i && d < 0) flat.set(flat.x - o.nx * d, flat.y, flat.z - o.nz * d);
    });
    if (flat.lengthSq() < 1e-4) flat.set(0, at.down ? -1 : 1, 0);
    const out = face.dot(n) >= 0 ? 1 : -1;
    // a drooping tip needs the leaf held further off
    flat.normalize().addScaledVector(n, 0.1 + (out > 0 ? arch : 0)).normalize();
    const look = n.clone().multiplyScalar(out);
    look.addScaledVector(flat, -look.dot(flat)).normalize();
    const full = basisOf(flat, look).multiply(basisOf(D, face).invert());
    // only as far as it has to
    const try1 = (w: number) => new THREE.Quaternion().slerp(full, w);
    const clears = (w: number, need: number) => nearest(f, try1(w)) >= need;
    let hi = 1;
    for (let k = 1; k < 8; k++)
      if (clears(k / 8, CLEAR_CM + (layer * k) / 8)) {
        hi = k / 8;
        break;
      }
    let lo = hi - 1 / 8;
    if (hi < 1) for (let k = 0; k < 4; k++) {
      const mid = (lo + hi) / 2;
      if (clears(mid, CLEAR_CM + layer * mid)) hi = mid;
      else lo = mid;
    }
    const q = try1(hi);
    edge.forEach((e) => e.applyQuaternion(q));
    turn.premultiply(q);
  });
  for (let k = 0; k < 4; k++) for (const f of planes) push(f, stalk, Math.max(0, CLEAR_CM - nearest(f)));
  m.copy(new THREE.Matrix4().makeRotationFromQuaternion(turn).multiply(lin)).setPosition(stalk);
}

/**
 * The same for shapes already made into one mesh (garden plants): leaves fold
 * along the wall, everything else is held in front of it. Changes `g` in place.
 */
export function foldGeometry(g: THREE.BufferGeometry, planes: FoldPlane[], heightCm: number, leaves: boolean) {
  const pos = g.attributes.position as THREE.BufferAttribute;
  const at = { x: 0, z: 0, heightCm };
  const v = new THREE.Vector3();
  let moved = false;
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    if (planes.every((f) => off(f, v) >= FOLD_REACH_CM)) continue;
    if (leaves) foldPoint(v, planes, at);
    else settle(v, planes, CLEAR_CM / 2);
    pos.setXYZ(i, v.x, v.y, v.z);
    moved = true;
  }
  if (!moved) return;
  pos.needsUpdate = true;
  g.computeBoundingBox();
  g.computeBoundingSphere();
}

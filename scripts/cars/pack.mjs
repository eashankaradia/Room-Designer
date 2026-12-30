// Second half of build.py: thins the cars out and packs each into one small file.
// Usage: node scripts/cars/pack.mjs <folder build.py wrote> public/cars [car]   (needs `npm i --no-save meshoptimizer`)
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { MeshoptSimplifier } from "meshoptimizer";
import * as THREE from "three";
import { MeshBVH } from "three-mesh-bvh";

const [from, to, only] = process.argv.slice(2);
/** Triangles to keep. Half a body is drawn twice and the wheel four times. */
const KEEP = { half: 21000, whole: 6500, wheel: 4600 };
/** Farthest a point may move, cm. */
const OFF = { half: 0.2, whole: 0.5, wheel: 0.2 };
const SPAN = 320;
/** Light passes through these, or they are thin things on a panel, whose shade the panel's few points would smear into a smudge. */
const CLEAR = new Set(["glass", "lens", "chrome", "plateFront", "plateRear", "amber", "ember", "rearClear"]);
/** The shade on the ground reaches this far out from the car (cm), in steps of `STEP`. */
const ROUND = 60;
const STEP = 12;

/** Directions spread evenly over the half of the sky a surface faces, more of them straight ahead. */
const RAYS = Array.from({ length: 96 }, (_, i) => {
  const up = Math.sqrt(1 - (i + 0.5) / 96);
  const a = i * Math.PI * (3 - Math.sqrt(5));
  const r = Math.sqrt(1 - up * up);
  return [r * Math.cos(a), r * Math.sin(a), up];
});

/** How much of its surroundings a point can see past the car, 0 to 1. The road is as open as it looks: bright ground sends light up too. */
function openness(bvh, p, n) {
  const z = new THREE.Vector3(...n).normalize();
  const x = new THREE.Vector3(Math.abs(z.y) > 0.9 ? 1 : 0, Math.abs(z.y) > 0.9 ? 0 : 1, 0).cross(z).normalize();
  const y = z.clone().cross(x);
  const ray = new THREE.Ray();
  const from = new THREE.Vector3(...p).addScaledVector(z, 0.35);
  let sum = 0;
  for (const [a, b, c] of RAYS) {
    ray.origin.copy(from);
    ray.direction.set(0, 0, 0).addScaledVector(x, a).addScaledVector(y, b).addScaledVector(z, c);
    const hit = bvh.raycastFirst(ray, THREE.DoubleSide);
    // something close by hides the light; something further off sends some of it on
    if (!hit) sum += 1;
    else sum += 0.45 * Math.min(1, hit.distance / 90);
  }
  return sum / RAYS.length;
}

mkdirSync(to, { recursive: true });
await MeshoptSimplifier.ready;

for (const name of only ? [only] : ["c-class", "golf"]) {
  const meta = JSON.parse(readFileSync(`${from}/${name}.json`, "utf8"));
  const chunks = [];
  let size = 0;
  const put = (a) => {
    const b = Buffer.from(a.buffer);
    const at = size;
    chunks.push(b, Buffer.alloc((4 - (b.length % 4)) % 4));
    size += b.length + ((4 - (b.length % 4)) % 4);
    return [at, a.length];
  };
  const done = {};
  const said = [];
  for (const piece of ["half", "whole", "wheel"]) {
    const read = (kind, A) => {
      const b = readFileSync(`${from}/${name}.${piece}.${kind}`);
      return new A(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
    };
    const pos = read("pos", Float32Array);
    const nor = read("nor", Float32Array);
    const idx = read("idx", Uint32Array);
    const part = read("part", Uint8Array);
    // a point on the line between two parts is two points in one place, so the line keeps its shape
    const own = new Map();
    const P = [];
    const N = [];
    const Q = [];
    const index = new Uint32Array(idx.length);
    idx.forEach((v, i) => {
      const key = v * 64 + part[Math.floor(i / 3)];
      let at = own.get(key);
      if (at === undefined) {
        own.set(key, (at = Q.length));
        // turned round to face +Z, with the middle of the car at 0; a wheel keeps its own centre
        const z = piece === "wheel" ? pos[v * 3 + 2] : meta.length / 2 - pos[v * 3 + 2];
        const turn = piece === "wheel" ? 1 : -1;
        P.push(turn * pos[v * 3], pos[v * 3 + 1], z);
        N.push(turn * nor[v * 3], nor[v * 3 + 1], turn * nor[v * 3 + 2]);
        Q.push(part[Math.floor(i / 3)]);
      }
      index[i] = at;
    });
    const p = Float32Array.from(P);
    const scale = MeshoptSimplifier.getScale(p, 3);
    const [thin, off] = MeshoptSimplifier.simplifyWithAttributes(index, p, 3, Float32Array.from(N), 3, [0.35, 0.35, 0.35], null, KEEP[piece] * 3, OFF[piece] / scale, []);
    // one run of triangles for each part
    const tri = Array.from({ length: thin.length / 3 }, (_, i) => i).sort((a, b) => Q[thin[a * 3]] - Q[thin[b * 3]] || a - b);
    const at = new Map();
    const used = [];
    const out = new Uint16Array(thin.length);
    const runs = [];
    tri.forEach((t, i) => {
      const q = Q[thin[t * 3]];
      if (runs.at(-1)?.[0] !== q) runs.push([q, i * 3, 0]);
      runs.at(-1)[2] += 3;
      for (let k = 0; k < 3; k++) {
        const v = thin[t * 3 + k];
        if (!at.has(v)) at.set(v, used.push(v) - 1);
        out[i * 3 + k] = at.get(v);
      }
    });
    if (used.length > 65535) throw new Error(`${name} ${piece}: too many points`);
    const at3 = (A) => used.map((v) => [A[v * 3], A[v * 3 + 1], A[v * 3 + 2]]);
    done[piece] = { p: at3(P), n: at3(N), out, runs, used };
    said.push(`${piece} ${thin.length / 3} (${(off * scale).toFixed(2)} cm)`);
  }
  const { length, width, height, axle } = meta;
  const wheels = [[meta.wheelsAt[0], meta.front], [meta.wheelsAt[1], meta.rear]].map(([x, z]) => [Math.round(x * 100) / 100, axle, Math.round((length / 2 - z) * 100) / 100]);

  // the whole car put together, to see what is in the shade of what
  const all = [];
  const lay = ({ p, out, runs }, side, [dx, dy, dz] = [0, 0, 0], thin = false) => {
    for (const [q, a, n] of runs) if (!CLEAR.has(meta.parts[q]) && !(thin && meta.parts[q] === "trim")) for (let i = a; i < a + n; i++) all.push(side * (p[out[i]][0] + dx), p[out[i]][1] + dy, p[out[i]][2] + dz);
  };
  lay(done.whole, 1, undefined, true);
  for (const side of [1, -1]) {
    lay(done.half, side);
    for (const w of wheels) lay(done.wheel, side, w);
  }
  const solid = new THREE.BufferGeometry();
  solid.setAttribute("position", new THREE.BufferAttribute(Float32Array.from(all), 3));
  const bvh = new MeshBVH(solid);
  const pieces = {};
  for (const [piece, { p, n, out, runs }] of Object.entries(done)) {
    const [dx, dy, dz] = piece === "wheel" ? wheels[0] : [0, 0, 0];
    pieces[piece] = {
      position: put(Int16Array.from(p.flat(), (v) => Math.round((v / SPAN) * 32767))),
      normal: put(Int16Array.from(n.flat(), (v) => Math.round(v * 32767))),
      shade: put(Uint8Array.from(p, (v, i) => Math.round(255 * openness(bvh, [v[0] + dx, v[1] + dy, v[2] + dz], n[i])))),
      index: put(out),
      runs: runs.map(([q, a, k]) => [meta.parts[q], a, k]),
    };
  }
  // and the shade on the ground under it, a grid of points over one half
  const across = Math.ceil((width / 2 + ROUND) / STEP) + 1;
  const along = Math.ceil((length + 2 * ROUND) / STEP) + 1;
  const z0 = (-(along - 1) * STEP) / 2;
  const ground = { across, along, step: STEP, z0, shade: put(Uint8Array.from({ length: across * along }, (_, i) => Math.round(255 * openness(bvh, [(i % across) * STEP, 0.05, z0 + Math.floor(i / across) * STEP], [0, 1, 0])))) };
  // [length of the description][description, padded][arrays, each on a 4 byte boundary]
  let head = JSON.stringify({ length, width, height, wheels, span: SPAN, pieces, ground });
  head = head.padEnd(Math.ceil(head.length / 4) * 4);
  const len = Buffer.alloc(4);
  len.writeUInt32LE(head.length);
  const file = Buffer.concat([len, Buffer.from(head), ...chunks]);
  writeFileSync(`${to}/${name}.bin`, file);
  console.log(name, said.join(", "), Math.round(file.length / 1024), "KB");
}

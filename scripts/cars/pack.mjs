// Second half of build.py: thins the cars out and packs each into one small file.
// Usage: node scripts/cars/pack.mjs <folder build.py wrote> public/cars   (needs `npm i --no-save meshoptimizer`)
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { MeshoptSimplifier } from "meshoptimizer";

const [from, to] = process.argv.slice(2);
/** Triangles to keep. Half a body is drawn twice and the wheel four times. */
const KEEP = { half: 13000, whole: 4200, wheel: 2600 };
/** Farthest a point may move, cm. */
const OFF = { half: 0.35, whole: 0.6, wheel: 0.3 };
const SPAN = 320;
mkdirSync(to, { recursive: true });
await MeshoptSimplifier.ready;

for (const name of ["c-class", "golf"]) {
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
  const pieces = {};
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
    pieces[piece] = {
      position: put(Int16Array.from(used.flatMap((v) => [0, 1, 2].map((k) => Math.round((P[v * 3 + k] / SPAN) * 32767))))),
      normal: put(Int8Array.from(used.flatMap((v) => [0, 1, 2].map((k) => Math.round(N[v * 3 + k] * 127))))),
      index: put(out),
      runs: runs.map(([q, a, n]) => [meta.parts[q], a, n]),
    };
    said.push(`${piece} ${thin.length / 3} (${(off * scale).toFixed(2)} cm)`);
  }
  const { length, width, height, axle } = meta;
  const wheels = [[meta.wheelsAt[0], meta.front], [meta.wheelsAt[1], meta.rear]].map(([x, z]) => [Math.round(x * 100) / 100, axle, Math.round((length / 2 - z) * 100) / 100]);
  // [length of the description][description, padded][arrays, each on a 4 byte boundary]
  let head = JSON.stringify({ length, width, height, wheels, span: SPAN, pieces });
  head = head.padEnd(Math.ceil(head.length / 4) * 4);
  const len = Buffer.alloc(4);
  len.writeUInt32LE(head.length);
  const file = Buffer.concat([len, Buffer.from(head), ...chunks]);
  writeFileSync(`${to}/${name}.bin`, file);
  console.log(name, said.join(", "), Math.round(file.length / 1024), "KB");
}

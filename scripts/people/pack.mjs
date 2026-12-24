// Second half of build.py: thins the figures out and packs each into one small file.
// Usage: node scripts/people/pack.mjs <folder build.py wrote> public/people   (needs `npm i --no-save meshoptimizer`)
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { MeshoptSimplifier } from "meshoptimizer";

const [from, to] = process.argv.slice(2);
const TRIANGLES = 11000;
mkdirSync(to, { recursive: true });
await MeshoptSimplifier.ready;

for (const name of ["guy", "girl", "boy", "little-girl"]) {
  const read = (kind, A) => {
    const b = readFileSync(`${from}/${name}.${kind}`);
    return new A(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
  };
  const meta = JSON.parse(readFileSync(`${from}/${name}.json`, "utf8"));
  const pos = read("pos", Float32Array);
  const nor = read("nor", Float32Array);
  const bone = read("bone", Uint8Array);
  const weight = read("weight", Float32Array);
  const part = read("part", Uint8Array);
  const shade = read("shade", Float32Array);
  const n = part.length;
  // keep the shape of the face, and the lines between skin, lips and cloth
  const attributes = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) attributes.set([nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2], part[i]], i * 4);
  const [thin] = MeshoptSimplifier.simplifyWithAttributes(read("idx", Uint32Array), pos, 3, attributes, 4, [0.04, 0.04, 0.04, 1], null, TRIANGLES * 3, 0.02, ["LockBorder"]);
  const used = [...new Set(thin)].sort((a, b) => a - b);
  const at = new Map(used.map((v, i) => [v, i]));
  const m = used.length;
  const out = { index: new Uint16Array(thin.length), position: new Int16Array(m * 3), normal: new Int8Array(m * 3), skinIndex: new Uint8Array(m * 4), skinWeight: new Uint8Array(m * 4), part: new Uint8Array(m), shade: new Uint8Array(m) };
  thin.forEach((v, i) => (out.index[i] = at.get(v)));
  used.forEach((v, i) => {
    for (let k = 0; k < 3; k++) {
      out.position[i * 3 + k] = Math.round((pos[v * 3 + k] / 1.2) * 32767);
      out.normal[i * 3 + k] = Math.round(nor[v * 3 + k] * 127);
    }
    let left = 255;
    for (let k = 3; k >= 0; k--) {
      const w = k ? Math.round(weight[v * 4 + k] * 255) : left;
      left -= w;
      out.skinWeight[i * 4 + k] = w;
      out.skinIndex[i * 4 + k] = w ? bone[v * 4 + k] : 0;
    }
    out.part[i] = part[v];
    out.shade[i] = Math.round(shade[v] * 255);
  });
  // [length of the description][description, padded][arrays, each on a 4 byte boundary]
  const chunks = [];
  const arrays = {};
  let size = 0;
  for (const [key, a] of Object.entries(out)) {
    const b = Buffer.from(a.buffer);
    arrays[key] = [size, a.length];
    chunks.push(b, Buffer.alloc((4 - (b.length % 4)) % 4));
    size += b.length + ((4 - (b.length % 4)) % 4);
  }
  let head = JSON.stringify({ ...meta, scale: 1.2, arrays });
  head = head.padEnd(Math.ceil(head.length / 4) * 4);
  const len = Buffer.alloc(4);
  len.writeUInt32LE(head.length);
  const file = Buffer.concat([len, Buffer.from(head), ...chunks]);
  writeFileSync(`${to}/${name}.bin`, file);
  console.log(name, m, "vertices", thin.length / 3, "triangles", Math.round(file.length / 1024), "KB");
}

// Writes a minimal binary glTF: a 2 m x 1 m x 1 m box, so the app must scale it to the product's size.
import fs from "node:fs";
const faces = [
  [[1, 0, 0], [[1, -1, -1], [1, 1, -1], [1, 1, 1], [1, -1, 1]]],
  [[-1, 0, 0], [[-1, -1, 1], [-1, 1, 1], [-1, 1, -1], [-1, -1, -1]]],
  [[0, 1, 0], [[-1, 1, -1], [-1, 1, 1], [1, 1, 1], [1, 1, -1]]],
  [[0, -1, 0], [[-1, -1, 1], [-1, -1, -1], [1, -1, -1], [1, -1, 1]]],
  [[0, 0, 1], [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]]],
  [[0, 0, -1], [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]]],
];
const pos = [], nor = [], idx = [];
faces.forEach(([n, vs], f) => {
  vs.forEach(([x, y, z]) => { pos.push(x, y * 0.5 + 0.5, z * 0.5); nor.push(...n); });
  const b = f * 4;
  idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
});
const P = Buffer.from(new Float32Array(pos).buffer), N = Buffer.from(new Float32Array(nor).buffer), I = Buffer.from(new Uint16Array(idx).buffer);
const bin = Buffer.concat([P, N, I, Buffer.alloc((4 - ((P.length + N.length + I.length) % 4)) % 4)]);
const json = {
  asset: { version: "2.0" },
  scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }],
  meshes: [{ primitives: [{ attributes: { POSITION: 0, NORMAL: 1 }, indices: 2, material: 0 }] }],
  materials: [{ pbrMetallicRoughness: { baseColorFactor: [0.2, 0.35, 0.7, 1], roughnessFactor: 0.6 } }],
  buffers: [{ byteLength: bin.length }],
  bufferViews: [
    { buffer: 0, byteOffset: 0, byteLength: P.length },
    { buffer: 0, byteOffset: P.length, byteLength: N.length },
    { buffer: 0, byteOffset: P.length + N.length, byteLength: I.length },
  ],
  accessors: [
    { bufferView: 0, componentType: 5126, count: 24, type: "VEC3", min: [-1, 0, -0.5], max: [1, 1, 0.5] },
    { bufferView: 1, componentType: 5126, count: 24, type: "VEC3" },
    { bufferView: 2, componentType: 5123, count: 36, type: "SCALAR" },
  ],
};
let j = Buffer.from(JSON.stringify(json));
j = Buffer.concat([j, Buffer.alloc((4 - (j.length % 4)) % 4, 0x20)]);
const header = Buffer.alloc(12);
header.writeUInt32LE(0x46546c67, 0); header.writeUInt32LE(2, 4); header.writeUInt32LE(12 + 8 + j.length + 8 + bin.length, 8);
const ch = (len, type) => { const b = Buffer.alloc(8); b.writeUInt32LE(len, 0); b.writeUInt32LE(type, 4); return b; };
fs.writeFileSync(new URL("./chair.glb", import.meta.url), Buffer.concat([header, ch(j.length, 0x4e4f534a), j, ch(bin.length, 0x004e4942), bin]));

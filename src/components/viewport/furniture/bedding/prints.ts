import * as THREE from "three";
import { invalidate } from "@react-three/fiber";
import { mulberry32 } from "@/lib/materials/patterns";
import { surfaceFinish } from "@/lib/materials/surfaces";
import type { BedPrint, PartLook, SurfaceFinishId } from "@/lib/types";
import { surfaceTexture } from "../../surfaceMaterials";
import pictures from "@/lib/materials/textures.json";

/** Bedding fabrics: printed patterns, and the little creases and weave that the light picks out. All are laid on in centimetres of cloth. */

export const PRINTS: Array<{ id: BedPrint; label: string; tileCm: number; colour: string }> = [
  { id: "stripe", label: "Wide stripe", tileCm: 24, colour: "#7c95a8" },
  { id: "ticking", label: "Ticking stripe", tileCm: 12, colour: "#5a7696" },
  { id: "gingham", label: "Gingham", tileCm: 9, colour: "#8fa07c" },
  { id: "windowpane", label: "Windowpane check", tileCm: 26, colour: "#6e6c69" },
  { id: "spots", label: "Spots", tileCm: 16, colour: "#c48e8b" },
  { id: "stars", label: "Stars", tileCm: 34, colour: "#c99a2e" },
  { id: "floral", label: "Floral", tileCm: 46, colour: "#b9707a" },
  { id: "leaves", label: "Leaves", tileCm: 48, colour: "#5f7a62" },
  { id: "scallops", label: "Scallops", tileCm: 24, colour: "#8592a0" },
  { id: "lattice", label: "Lattice", tileCm: 22, colour: "#8c7a66" },
];
const PRINT_BY_ID = Object.fromEntries(PRINTS.map((p) => [p.id, p])) as Record<BedPrint, (typeof PRINTS)[number]>;
export const printColour = (l: PartLook) => l.printColor ?? (l.print ? PRINT_BY_ID[l.print].colour : "#7c95a8");

const mix = (a: string, b: string, t: number) => "#" + new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString();

/** Draw something at a point, and again wherever it crosses the edge of the tile. */
function wrapped(c: CanvasRenderingContext2D, s: number, x: number, y: number, turn: number, draw: () => void) {
  for (const dx of [-s, 0, s])
    for (const dy of [-s, 0, s]) {
      if (x + dx < -s / 3 || x + dx > s * 1.34 || y + dy < -s / 3 || y + dy > s * 1.34) continue;
      c.save();
      c.translate(x + dx, y + dy);
      c.rotate(turn);
      draw();
      c.restore();
    }
}

/** Spots spread evenly but not in rows, the same across the tile's edges. */
function scatter(seed: number, n: number, apart: number): Array<[number, number, number]> {
  const r = mulberry32(seed);
  const out: Array<[number, number, number]> = [];
  for (let tries = 0; tries < 4000 && out.length < n; tries++) {
    const [x, y] = [r(), r()];
    const near = (a: number, b: number) => Math.min(Math.abs(a - b), 1 - Math.abs(a - b));
    if (out.every(([u, v]) => Math.hypot(near(x, u), near(y, v)) > apart)) out.push([x, y, r()]);
  }
  return out;
}

/** Draws one repeat of a pattern, `s` pixels across. */
export function drawPrint(c: CanvasRenderingContext2D, s: number, id: BedPrint, ground: string, ink: string) {
  c.fillStyle = ground;
  c.fillRect(0, 0, s, s);
  c.lineCap = c.lineJoin = "round";
  const leaf = (len: number, fat: number, colour: string) => {
    c.fillStyle = colour;
    c.beginPath();
    c.moveTo(0, 0);
    c.quadraticCurveTo(fat, -len * 0.45, 0, -len);
    c.quadraticCurveTo(-fat, -len * 0.45, 0, 0);
    c.fill();
  };
  switch (id) {
    case "stripe":
      c.fillStyle = ink;
      c.fillRect(s * 0.25, 0, s * 0.5, s);
      break;
    case "ticking":
      c.fillStyle = ink;
      for (const [x, w] of [[0.06, 0.05], [0.18, 0.18], [0.43, 0.05], [0.68, 0.025], [0.78, 0.025]]) c.fillRect(x * s, 0, w * s, s);
      break;
    case "gingham":
      c.fillStyle = mix(ground, ink, 0.5);
      for (const k of [0, 1]) {
        c.fillRect((k * s) / 2, 0, s / 4, s);
        c.fillRect(0, (k * s) / 2, s, s / 4);
      }
      c.fillStyle = ink;
      for (const i of [0, 1]) for (const j of [0, 1]) c.fillRect((i * s) / 2, (j * s) / 2, s / 4, s / 4);
      break;
    case "windowpane":
      c.fillStyle = ink;
      c.fillRect(s * 0.48, 0, s * 0.035, s);
      c.fillRect(0, s * 0.48, s, s * 0.035);
      break;
    case "spots":
      c.fillStyle = ink;
      for (const [x, y] of [[0.25, 0.25], [0.75, 0.25], [0, 0.5], [0.5, 0.5], [1, 0.5], [0.25, 0.75], [0.75, 0.75], [0.5, 0], [0, 0], [1, 0], [0.5, 1], [0, 1], [1, 1]]) {
        c.beginPath();
        c.arc(x * s, y * s, s * 0.062, 0, Math.PI * 2);
        c.fill();
      }
      break;
    case "stars":
      for (const [x, y, k] of scatter(5, 22, 0.16))
        wrapped(c, s, x * s, y * s, k * 6, () => {
          const r = s * (0.018 + 0.03 * k);
          c.fillStyle = ink;
          c.beginPath();
          for (let i = 0; i < 10; i++) {
            const a = (i * Math.PI) / 5, q = i % 2 ? r * 0.45 : r;
            c.lineTo(Math.sin(a) * q, -Math.cos(a) * q);
          }
          c.fill();
        });
      break;
    case "floral": {
      const green = mix(mix(ground, "#6f8460", 0.75), ink, 0.12);
      const soft = mix(ground, ink, 0.45);
      for (const [x, y, k] of scatter(8, 15, 0.2)) {
        const big = k > 0.35;
        wrapped(c, s, x * s, y * s, k * 12, () => {
          const r = s * (big ? 0.062 : 0.034);
          for (const a of [0.6, 2.4, 4.3]) {
            c.save();
            c.rotate(a);
            c.strokeStyle = green;
            c.lineWidth = s * 0.004;
            c.beginPath();
            c.moveTo(0, 0);
            c.quadraticCurveTo(r * 0.5, -r * 1.2, 0, -r * 2.1);
            c.stroke();
            c.translate(0, -r * 0.9);
            leaf(r * 1.3, r * 0.5, green);
            c.rotate(0.9);
            leaf(r * 0.9, r * 0.36, mix(green, ground, 0.3));
            c.restore();
          }
          for (const [n, q, col] of [[6, 1, soft], [5, 0.66, ink], [4, 0.36, mix(ink, "#5a2430", 0.3)]] as const)
            for (let i = 0; i < n; i++) {
              const a = (i / n) * Math.PI * 2 + q * 3;
              c.fillStyle = col;
              c.beginPath();
              c.ellipse(Math.cos(a) * r * q * 0.55, Math.sin(a) * r * q * 0.55, r * q * 0.52, r * q * 0.42, a, 0, Math.PI * 2);
              c.fill();
              c.strokeStyle = mix(col, ground, 0.35);
              c.lineWidth = s * 0.0016;
              c.stroke();
            }
          c.fillStyle = "#d9b45f";
          c.beginPath();
          c.arc(0, 0, r * 0.13, 0, Math.PI * 2);
          c.fill();
        });
      }
      for (const [x, y, k] of scatter(21, 26, 0.12))
        wrapped(c, s, x * s, y * s, k * 9, () => {
          c.fillStyle = k > 0.5 ? soft : green;
          c.beginPath();
          c.arc(0, 0, s * 0.006, 0, Math.PI * 2);
          c.fill();
        });
      break;
    }
    case "leaves":
      for (const [x, y, k] of scatter(12, 13, 0.21))
        wrapped(c, s, x * s, y * s, (k - 0.5) * 2.6, () => {
          const l = s * (0.13 + 0.07 * k);
          const col = mix(ground, ink, 0.55 + 0.45 * ((k * 7) % 1));
          c.strokeStyle = col;
          c.lineWidth = s * 0.0045;
          c.beginPath();
          c.moveTo(0, l * 0.7);
          c.quadraticCurveTo(l * 0.12, 0, 0, -l * 0.75);
          c.stroke();
          for (let i = 0; i < 6; i++)
            for (const side of [-1, 1]) {
              c.save();
              c.translate(l * 0.05, l * (0.5 - i * 0.21));
              c.rotate(side * 0.95);
              leaf(l * (0.48 - i * 0.045), l * 0.13, col);
              c.restore();
            }
          c.save();
          c.translate(0, -l * 0.65);
          leaf(l * 0.36, l * 0.12, col);
          c.restore();
        });
      break;
    case "scallops":
      c.lineWidth = s * 0.012;
      for (let j = 5; j >= -1; j--)
        for (let i = -1; i <= 2; i++) {
          const [x, y] = [(i + (((j % 2) + 2) % 2) / 2) * (s / 2) + s / 4, (j * s) / 4];
          for (const [q, col] of [[1, ink], [0.93, ground], [0.7, ink], [0.63, ground], [0.38, ink]] as const) {
            c.fillStyle = col;
            c.beginPath();
            c.arc(x, y, (s / 4) * q, 0, Math.PI * 2);
            c.fill();
          }
        }
      break;
    case "lattice":
      c.strokeStyle = ink;
      c.lineWidth = s * 0.028;
      for (const k of [-1, 0, 1, 2]) {
        c.beginPath();
        c.moveTo(k * s - s / 2, -s / 2);
        c.lineTo(k * s + s * 1.5, s * 1.5);
        c.moveTo(k * s + s * 0.5, -s / 2);
        c.lineTo(k * s - s * 1.5, s * 1.5);
        c.stroke();
      }
      break;
  }
}

const printed = new Map<string, THREE.CanvasTexture>();
function printTexture(l: PartLook & { print: BedPrint }): THREE.CanvasTexture {
  const key = [l.print, l.color, printColour(l)].join();
  const hit = printed.get(key);
  if (hit) return hit;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1024;
  const c = canvas.getContext("2d")!;
  drawPrint(c, 1024, l.print, l.color, printColour(l));
  // threads, so that close up it is woven rather than flat paint
  const r = mulberry32(9);
  for (let i = 0; i < 512; i++) {
    c.fillStyle = `rgba(${r() < 0.5 ? "0,0,0" : "255,255,255"},${0.02 + r() * 0.035})`;
    if (i % 2) c.fillRect(0, i * 2, 1024, 1);
    else c.fillRect(i * 2, 0, 1, 1024);
  }
  const t = inCm(new THREE.CanvasTexture(canvas), PRINT_BY_ID[l.print].tileCm);
  t.colorSpace = THREE.SRGBColorSpace;
  if (printed.size > 40) printed.clear();
  printed.set(key, t);
  return t;
}

function inCm<T extends THREE.Texture>(t: T, tileCm: number): T {
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1 / tileCm, 1 / tileCm);
  t.anisotropy = 8;
  return t;
}

/** Turns heights (row by row, repeating at the edges) into the directions a surface like that faces. */
function reliefOf(h: Float32Array, n: number, depth: number): THREE.DataTexture {
  const px = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const dx = (h[y * n + ((x + 1) % n)] - h[y * n + ((x + n - 1) % n)]) * depth;
      const dy = (h[((y + 1) % n) * n + x] - h[((y + n - 1) % n) * n + x]) * depth;
      const k = 1 / Math.hypot(dx, dy, 1);
      px.set([(-dx * k * 0.5 + 0.5) * 255, (-dy * k * 0.5 + 0.5) * 255, (k * 0.5 + 0.5) * 255, 255], (y * n + x) * 4);
    }
  const t = new THREE.DataTexture(px, n, n);
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

let creased: THREE.DataTexture | null = null;
const CREASE_CM = 44;
/** The small creases of washed cloth, finer than its shape can show. */
function creaseRelief() {
  if (creased) return creased;
  const n = 512;
  const r = mulberry32(31);
  const h = new Float32Array(n * n);
  // waves that fit the tile a whole number of times, bent by each other
  const waves = (count: number, lo: number, hi: number) => Array.from({ length: count }, () => {
    const a = r() * Math.PI * 2, f = lo + r() * (hi - lo);
    return [Math.round(Math.cos(a) * f), Math.round(Math.sin(a) * f), r() * Math.PI * 2];
  });
  const sets = [waves(5, 1, 3), waves(5, 1, 3), waves(6, 3, 7), waves(6, 6, 13), waves(5, 1, 4)];
  const sum = (w: number[][], x: number, y: number) => w.reduce((s, [a, b, p]) => s + Math.sin((a * x + b * y) * Math.PI * 2 + p), 0) / Math.sqrt(w.length);
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const [x, y] = [i / n, j / n];
      const [u, v] = [x + 0.05 * sum(sets[0], x, y), y + 0.05 * sum(sets[1], x, y)];
      const ridge = (k: number, w: number) => {
        const t = Math.max(0, 1 - Math.abs(k) / w);
        return t * t * (3 - 2 * t);
      };
      const patch = Math.max(0, Math.min(1, 0.5 + 0.6 * sum(sets[4], x, y)));
      h[j * n + i] = ridge(sum(sets[2], u, v), 1.5) * (0.3 + 0.7 * patch) + 0.3 * ridge(sum(sets[3], u, v), 1.4) * (1 - 0.7 * patch);
    }
  return (creased = inCm(reliefOf(h, n, 3.2), CREASE_CM));
}

/** Fabrics thick enough for their weave to stand up. */
const RAISED: Partial<Record<SurfaceFinishId, number>> = { knit: 5, waffle: 2.2, quilted: 3, boucle: 2.4, corduroy: 2.4, tweed: 1.2, wool: 1 };
const raised = new Map<SurfaceFinishId, THREE.DataTexture>();
function weaveRelief(id: SurfaceFinishId): THREE.DataTexture | null {
  const depth = RAISED[id];
  if (!depth) return null;
  const hit = raised.get(id);
  if (hit) return hit;
  const def = surfaceFinish(id);
  const n = 256;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = n;
  const c = canvas.getContext("2d", { willReadFrequently: true })!;
  def.draw!(c, n);
  const d = c.getImageData(0, 0, n, n).data;
  const h = new Float32Array(n * n);
  // pictures start at the top, texture coordinates at the bottom
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) h[(n - 1 - j) * n + i] = d[(j * n + i) * 4] / 255;
  const t = inCm(reliefOf(h, n, depth), def.tileCm);
  raised.set(id, t);
  return t;
}

const TILES = pictures as Record<string, { tileCm: number; colour?: boolean }>;
const woven = new Map<string, THREE.Texture>();
/** A finish's weave, laid along the cloth rather than through space, so that it bends with every fold. */
function weaveMap(id: SurfaceFinishId): THREE.Texture | null {
  const hit = woven.get(id);
  if (hit) return hit;
  const def = surfaceFinish(id);
  const shared = surfaceTexture(def);
  if (!shared) return null;
  const t = inCm(shared.clone(), TILES[id]?.colour ? TILES[id].tileCm : def.tileCm);
  t.needsUpdate = true;
  woven.set(id, t);
  // the drawn weave gives way to a picture of the real thing once that has loaded
  if (TILES[id]?.colour) {
    const img = new Image();
    img.onload = () => setTimeout(() => {
      t.needsUpdate = true;
      invalidate();
    }, 300);
    img.src = `/materials/${id}-small.webp`;
  }
  return t;
}

/** A material for a piece of bedding. `crease`: 0 pressed, 1 soft, 2 rumpled. */
export function clothMaterial(l: PartLook, crease: number): THREE.MeshStandardMaterial {
  const finish = l.finish && l.finish !== "plain" ? l.finish : undefined;
  const def = surfaceFinish(finish);
  const params: THREE.MeshStandardMaterialParameters = { color: l.print ? "#ffffff" : l.color, roughness: finish ? def.roughness : 0.9, metalness: 0, side: THREE.DoubleSide };
  if (l.print) params.map = printTexture({ ...l, print: l.print });
  else if (finish) params.map = weaveMap(finish);
  const relief = (finish && weaveRelief(finish)) || creaseRelief();
  const deep = finish && RAISED[finish] ? 1 : finish === "velvet" ? 0.25 : 0.2 + 0.16 * crease;
  params.normalMap = relief;
  params.normalScale = new THREE.Vector2(deep, deep);
  // a printed cloth says so, or a photo would weave over its pattern
  params.userData = { finish: l.print ? "print" : (finish ?? "plain") };
  if (!def.sheen) return new THREE.MeshStandardMaterial(params);
  return new THREE.MeshPhysicalMaterial({ ...params, sheen: def.sheen, sheenRoughness: 0.45, sheenColor: new THREE.Color(l.color).lerp(new THREE.Color("#ffffff"), 0.35) });
}

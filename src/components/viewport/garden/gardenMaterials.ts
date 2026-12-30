"use client";

import * as THREE from "three";
import { mulberry32 } from "@/lib/materials/patterns";
import { wallPatternTexture } from "../materials";
import { leafTint, weathered } from "./variation";
import { exteriorWallMaterial, roofMaterial } from "./exteriorMaterial";

/**
 * Materials for outdoor things. Each is shared by everything made of it and
 * takes its colour from the parts themselves (vertex colours), over a neutral
 * picture of the grain or surface at real size.
 */

export type MatName = "wood" | "paint" | "metal" | "chrome" | "plastic" | "rubber" | "stone" | "render" | "brick" | "fabric" | "wicker" | "felt" | "soil" | "glass" | "screen" | "water" | "glow" | "skin" | "roofing" | "pane" | "paneTinted" | "paneFrosted" | "coated";

const texCache = new Map<string, THREE.CanvasTexture>();

function canvasTexture(key: string, w: number, h: number, repeatCm: [number, number], draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void, wrap = true) {
  const hit = texCache.get(key);
  if (hit) return hit;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d")!, w, h);
  const t = new THREE.CanvasTexture(c);
  if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1 / repeatCm[0], 1 / repeatCm[1]);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  texCache.set(key, t);
  return t;
}

const grey = (v: number, a = 1) => `rgba(${v},${v},${v},${a})`;

/** Weathered timber: long wavy grain, a knot here and there. Grain along u. 200 x 50 cm. */
const woodTexture = () =>
  canvasTexture("wood", 1024, 256, [200, 50], (ctx, w, h) => {
    const rand = mulberry32(3);
    ctx.fillStyle = grey(222);
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 230; i++) {
      const y = rand() * h;
      const amp = 1 + rand() * 4;
      const f = 1 + Math.floor(rand() * 3);
      const ph = rand() * 7;
      ctx.strokeStyle = rand() < 0.62 ? grey(120, 0.1 + rand() * 0.24) : grey(255, 0.1 + rand() * 0.25);
      ctx.lineWidth = 0.6 + rand() * 1.9;
      for (const dy of [-h, 0, h]) {
        ctx.beginPath();
        for (let t = 0; t <= 64; t++) ctx.lineTo((t / 64) * w, y + dy + Math.sin((t / 64) * Math.PI * 2 * f + ph) * amp);
        ctx.stroke();
      }
    }
    for (let i = 0; i < 7; i++) {
      const x = 40 + rand() * (w - 80);
      const y = 20 + rand() * (h - 40);
      for (let k = 5; k > 0; k--) {
        ctx.strokeStyle = grey(90, 0.32);
        ctx.fillStyle = grey(95, 0.16);
        ctx.beginPath();
        ctx.ellipse(x, y, k * 3.4, k * 1.7, 0, 0, 7);
        ctx.fill();
        ctx.stroke();
      }
    }
  });

/** Rough render or concrete. 80 cm. */
const renderTexture = () =>
  canvasTexture("render", 512, 512, [80, 80], (ctx, w, h) => {
    const rand = mulberry32(5);
    ctx.fillStyle = grey(236);
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 26000; i++) {
      ctx.fillStyle = rand() < 0.5 ? grey(255, rand() * 0.35) : grey(150, rand() * 0.28);
      const s = 1 + rand() * 2.2;
      ctx.fillRect(rand() * w, rand() * h, s, s);
    }
  });

/** Random-sized blocks laid in courses, for stone walls. 120 x 60 cm. */
const stoneTexture = () =>
  canvasTexture("stone", 1024, 512, [120, 60], (ctx, w, h) => {
    const rand = mulberry32(9);
    ctx.fillStyle = grey(96);
    ctx.fillRect(0, 0, w, h);
    const rows = [0, 0.2, 0.34, 0.55, 0.7, 0.86, 1];
    for (let r = 0; r < rows.length - 1; r++) {
      const y0 = rows[r] * h;
      const y1 = rows[r + 1] * h;
      const off = rand() * w;
      let x = 0;
      while (x < w - 1) {
        let bw = (y1 - y0) * (1.1 + rand() * 1.7);
        if (w - x - bw < 70) bw = w - x;
        const l = 178 + rand() * 66;
        const g = 4;
        for (const dx of [off, off - w]) {
          const X = x + dx;
          if (X > w || X + bw < 0) continue;
          ctx.save();
          ctx.beginPath();
          ctx.roundRect(X + g / 2, y0 + g / 2, bw - g, y1 - y0 - g, 9);
          ctx.clip();
          ctx.fillStyle = grey(l);
          ctx.fillRect(X, y0, bw, y1 - y0);
          const rr = mulberry32(Math.floor(x * 31 + r * 977));
          for (let i = 0; i < 90; i++) {
            ctx.fillStyle = rr() < 0.5 ? grey(255, 0.16 * rr()) : grey(80, 0.2 * rr());
            ctx.beginPath();
            ctx.ellipse(X + rr() * bw, y0 + rr() * (y1 - y0), 3 + rr() * 22, 2 + rr() * 7, rr(), 0, 7);
            ctx.fill();
          }
          ctx.strokeStyle = grey(70, 0.45);
          ctx.lineWidth = 6;
          ctx.strokeRect(X, y0 + 2, bw, y1 - y0);
          ctx.restore();
        }
        x += bw;
      }
    }
  });

/** Woven rattan. 6 cm. */
const wickerTexture = () =>
  canvasTexture("wicker", 128, 128, [8, 8], (ctx, w) => {
    ctx.fillStyle = grey(70);
    ctx.fillRect(0, 0, w, w);
    const n = 8;
    const s = w / n;
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        const over = (i + j) % 2 === 0;
        const g = over ? ctx.createLinearGradient(i * s, 0, (i + 1) * s, 0) : ctx.createLinearGradient(0, j * s, 0, (j + 1) * s);
        g.addColorStop(0, grey(130));
        g.addColorStop(0.5, grey(240));
        g.addColorStop(1, grey(130));
        ctx.fillStyle = g;
        ctx.fillRect(i * s + 1, j * s + 1, s - 2, s - 2);
      }
  });

const fabricTexture = () =>
  canvasTexture("outdoor-fabric", 128, 128, [5, 5], (ctx, w) => {
    ctx.fillStyle = grey(235);
    ctx.fillRect(0, 0, w, w);
    for (let i = 0; i < w; i += 4) {
      ctx.fillStyle = grey(200, 0.5);
      ctx.fillRect(i, 0, 1.4, w);
      ctx.fillRect(0, i, w, 1.4);
    }
  });

/** Compost with crumbs in it. 40 cm. */
const soilTexture = () =>
  canvasTexture("soil", 256, 256, [40, 40], (ctx, w) => {
    const rand = mulberry32(21);
    ctx.fillStyle = grey(150);
    ctx.fillRect(0, 0, w, w);
    for (let i = 0; i < 5000; i++) {
      ctx.fillStyle = rand() < 0.5 ? grey(255, rand() * 0.4) : grey(30, rand() * 0.5);
      ctx.beginPath();
      ctx.arc(rand() * w, rand() * w, 0.6 + rand() * 2.2, 0, 7);
      ctx.fill();
    }
  });

/** A fine net or mesh (trampoline, camera grilles). */
const netTexture = () =>
  canvasTexture("net", 64, 64, [4, 4], (ctx, w) => {
    ctx.clearRect(0, 0, w, w);
    ctx.strokeStyle = grey(255);
    ctx.lineWidth = 7;
    ctx.strokeRect(0, 0, w, w);
  });

const mats = new Map<string, THREE.Material>();

/** `color` is the finish itself for a "skin": the outside of the house, as JSON. */
export function matFor(name: MatName, color?: string): THREE.Material {
  if (name === "roofing") return roofMaterial(JSON.parse(color!));
  if (name === "skin") return exteriorWallMaterial(JSON.parse(color!));
  const key = `${name}:${color ?? ""}`;
  const hit = mats.get(key);
  if (hit) return hit;
  const m = make(name, color);
  mats.set(key, m);
  return m;
}

function make(name: MatName, color?: string): THREE.Material {
  const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ vertexColors: true, ...o });
  switch (name) {
    case "wood": {
      const map = woodTexture();
      return weathered(std({ map, bumpMap: map, bumpScale: 0.8, roughness: 0.84 }), 0.2);
    }
    case "metal":
      return std({ roughness: 0.42, metalness: 0.55 });
    case "chrome":
      return std({ roughness: 0.22, metalness: 0.95 });
    case "plastic":
      return std({ roughness: 0.45 });
    case "rubber":
      return std({ roughness: 0.95 });
    case "stone": {
      const map = stoneTexture();
      return weathered(std({ map, bumpMap: map, bumpScale: 2.5, roughness: 0.93 }), 0.16);
    }
    case "render": {
      const map = renderTexture();
      return weathered(std({ map, bumpMap: map, bumpScale: 0.6, roughness: 0.93 }), 0.1);
    }
    case "brick": {
      const map = wallPatternTexture({ kind: "decorative", decorative: "brick", color: color ?? "#a4553c" }, 240);
      return weathered(new THREE.MeshStandardMaterial({ map, bumpMap: map, bumpScale: 1.5, roughness: 0.92 }), 0.14);
    }
    case "fabric":
      return std({ map: fabricTexture(), roughness: 0.95, side: THREE.DoubleSide });
    case "wicker": {
      const map = wickerTexture();
      return std({ map, bumpMap: map, bumpScale: 1, roughness: 0.7 });
    }
    case "felt":
      return std({ map: renderTexture(), roughness: 1, side: THREE.DoubleSide });
    case "soil":
      return std({ map: soilTexture(), roughness: 1 });
    case "pane":
      // the house's own windows, over a dark room: double glazing sends back more of the sky than one sheet
      return new THREE.MeshPhysicalMaterial({ color: "#161d20", transparent: true, opacity: 0.6, roughness: 0.03, metalness: 0, ior: 2.1, envMapIntensity: 1.3, depthWrite: false });
    case "paneTinted":
      return new THREE.MeshPhysicalMaterial({ color: "#07090a", transparent: true, opacity: 0.72, roughness: 0.03, metalness: 0, ior: 2.1, envMapIntensity: 1.1, depthWrite: false });
    case "paneFrosted":
      return new THREE.MeshPhysicalMaterial({ color: "#c3cfd1", transparent: true, opacity: 0.72, roughness: 0.5, metalness: 0, envMapIntensity: 1, depthWrite: false });
    case "coated":
      return std({ roughness: 0.42, metalness: 0.45 });
    case "glass":
      return new THREE.MeshPhysicalMaterial({ color: "#eaf3f2", transparent: true, opacity: 0.18, roughness: 0.04, metalness: 0, envMapIntensity: 1.6, side: THREE.DoubleSide, depthWrite: false });
    case "screen":
      return std({ map: netTexture(), transparent: true, opacity: 0.55, alphaTest: 0.2, side: THREE.DoubleSide, roughness: 0.9 });
    case "water":
      return new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.05, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.03, transparent: true, opacity: 0.9, bumpMap: rippleTexture(), bumpScale: 0.6 });
    case "glow":
      return new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
    default:
      return std({ roughness: 0.6 });
  }
}

const rippleTexture = () =>
  canvasTexture("ripple", 256, 256, [90, 90], (ctx, w) => {
    const img = ctx.createImageData(w, w);
    for (let y = 0; y < w; y++)
      for (let x = 0; x < w; x++) {
        const a = (x / w) * Math.PI * 2;
        const b = (y / w) * Math.PI * 2;
        const v = 128 + 30 * Math.sin(a * 3 + 2 * Math.sin(b * 2)) + 26 * Math.sin(b * 4 + 1.6 * Math.sin(a * 2)) + 18 * Math.sin((a + b) * 5);
        img.data.set([v, v, v, 255], (y * w + x) * 4);
      }
    ctx.putImageData(img, 0, 0);
  });

/** No shine at all. Flat cards standing in for leaves and grass would otherwise glare white when you look along them. */
export const MATT = `#include <lights_physical_fragment>
material.specularColor = vec3(0.0); material.specularColorBlended = vec3(0.0); material.specularF90 = 0.0;`;

/* ---------------------------------- leaves ---------------------------------- */

export type LeafLook = "leaf" | "small" | "needle" | "maple" | "blade" | "bloom" | "daisy" | "frond" | "broad" | "fan" | "strap";

/** A spray of leaves on a clear background, drawn once per look; tinted by each card's own colour. */
function leafTexture(look: LeafLook) {
  return canvasTexture(
    `leaf-${look}`,
    256,
    256,
    [1, 1],
    (ctx, w) => {
      const rand = mulberry32(31 + look.length * 7 + look.charCodeAt(0));
      ctx.clearRect(0, 0, w, w);
      const leaf = (x: number, y: number, len: number, wid: number, a: number, l: number) => {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(a);
        const g = ctx.createLinearGradient(0, -wid, 0, wid);
        g.addColorStop(0, grey(l));
        g.addColorStop(0.5, grey(Math.min(255, l + 22)));
        g.addColorStop(0.52, grey(l - 26));
        g.addColorStop(1, grey(l - 12));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(-len / 2, 0);
        ctx.quadraticCurveTo(-len * 0.05, -wid, len / 2, 0);
        ctx.quadraticCurveTo(-len * 0.05, wid, -len / 2, 0);
        ctx.fill();
        ctx.restore();
      };
      const c = w / 2;
      const spot = () => {
        const a = rand() * Math.PI * 2;
        const r = Math.sqrt(rand()) * w * 0.4;
        return [c + Math.cos(a) * r, c + Math.sin(a) * r, a] as const;
      };
      if (look === "leaf" || look === "small") {
        const n = look === "leaf" ? 46 : 130;
        for (let i = 0; i < n; i++) {
          const [x, y, a] = spot();
          const len = look === "leaf" ? 44 + rand() * 20 : 21 + rand() * 9;
          leaf(x, y, len, len * (look === "leaf" ? 0.42 : 0.5), a + (rand() - 0.5) * 1.8, 150 + (i / n) * 80 + rand() * 20);
        }
      } else if (look === "needle") {
        for (let i = 0; i < 420; i++) {
          const [x, y] = spot();
          ctx.strokeStyle = grey(130 + (i / 420) * 100 + rand() * 22);
          ctx.lineWidth = 2.6;
          const a = -Math.PI / 2 + (x - c) / 90 + (rand() - 0.5) * 1.1;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x + Math.cos(a) * 22, y + Math.sin(a) * 22);
          ctx.stroke();
        }
      } else if (look === "maple") {
        for (let i = 0; i < 34; i++) {
          const [x, y] = spot();
          const a = rand() * 7;
          for (let k = -3; k <= 3; k++) leaf(x + Math.cos(a + k * 0.55) * 11, y + Math.sin(a + k * 0.55) * 11, 28 - Math.abs(k) * 3, 4.4, a + k * 0.55, 160 + (i / 34) * 70 + rand() * 18);
        }
      } else if (look === "blade") {
        // blades growing up from the bottom edge
        for (let i = 0; i < 34; i++) {
          const x0 = w * (0.3 + rand() * 0.4);
          const lean = (rand() - 0.5) * w * 0.85;
          const top = w * (0.02 + rand() * 0.45);
          const half = 3 + rand() * 3;
          ctx.fillStyle = grey(150 + rand() * 90);
          ctx.beginPath();
          ctx.moveTo(x0 - half, w);
          ctx.quadraticCurveTo(x0 - half + lean * 0.2, (w + top) / 2, x0 + lean, top);
          ctx.quadraticCurveTo(x0 + half + lean * 0.25, (w + top) / 2, x0 + half, w);
          ctx.fill();
        }
      } else if (look === "daisy") {
        // petals round an eye. The eye has its own colour, which the petals' colour deepens
        for (const [n, r, l] of [[16, 66, 225], [16, 60, 255]])
          for (let k = 0; k < n; k++) {
            ctx.save();
            ctx.translate(c, c);
            ctx.rotate(((k + (l === 255 ? 0.5 : 0)) / n) * Math.PI * 2);
            ctx.fillStyle = grey(l - (k % 3) * 8);
            ctx.beginPath();
            ctx.ellipse(r, 0, 58, 14, 0, 0, 7);
            ctx.fill();
            ctx.restore();
          }
        ctx.fillStyle = "#b98420";
        ctx.beginPath();
        ctx.arc(c, c, 36, 0, 7);
        ctx.fill();
      } else if (look === "frond") {
        // a feather of leaflets on a midrib, stalk at the bottom
        for (let i = 0; i < 18; i++) {
          const y = w * (0.96 - (i / 18) * 0.9);
          const len = w * 0.5 * Math.pow(Math.sin(Math.PI * (0.12 + (i / 18) * 0.84)), 0.7);
          for (const q of [-1, 1]) leaf(c + q * len * 0.46, y - len * 0.2, len, 12, q > 0 ? -0.42 : Math.PI + 0.42, 160 + rand() * 60);
        }
        ctx.fillStyle = grey(170);
        ctx.fillRect(c - 3, w * 0.03, 6, w * 0.97);
      } else if (look === "broad") {
        // one big leaf with its veins
        ctx.beginPath();
        ctx.moveTo(c, w);
        ctx.bezierCurveTo(-w * 0.14, w * 0.86, w * 0.02, w * 0.2, c, 0);
        ctx.bezierCurveTo(w * 0.98, w * 0.2, w * 1.14, w * 0.86, c, w);
        ctx.fillStyle = grey(205);
        ctx.fill();
        ctx.save();
        ctx.clip();
        for (let i = 0; i < 16; i++) {
          const y = w * (1.02 - i * 0.066);
          for (const q of [-1, 1]) {
            ctx.strokeStyle = grey(i % 2 ? 224 : 182, 0.7);
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.moveTo(c, y);
            ctx.quadraticCurveTo(c + q * w * 0.26, y - w * 0.04, c + q * w * 0.5, y - w * 0.2);
            ctx.stroke();
          }
        }
        ctx.fillStyle = grey(245);
        ctx.fillRect(c - 4, 0, 8, w);
        ctx.restore();
      } else if (look === "fan") {
        // pleated segments spreading from the stalk
        const y0 = w * 0.72;
        for (let i = 0; i < 25; i++) {
          const a = -Math.PI / 2 + ((i - 12) / 12) * 2.2;
          const len = w * 0.62 * (1 - 0.32 * Math.abs((i - 12) / 12));
          leaf(c + Math.cos(a) * len * 0.5, y0 + Math.sin(a) * len * 0.5, len, 15, a, 165 + (i % 2) * 45);
        }
        ctx.fillStyle = grey(180);
        ctx.fillRect(c - 4, y0, 8, w - y0);
      } else if (look === "strap") {
        // one long pointed blade, side by side with its lighter middle
        const g = ctx.createLinearGradient(w * 0.1, 0, w * 0.9, 0);
        g.addColorStop(0, grey(170));
        g.addColorStop(0.5, grey(245));
        g.addColorStop(1, grey(180));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(w * 0.14, w);
        ctx.bezierCurveTo(w * 0.02, w * 0.5, w * 0.3, w * 0.2, c, 0);
        ctx.bezierCurveTo(w * 0.7, w * 0.2, w * 0.98, w * 0.5, w * 0.86, w);
        ctx.fill();
      } else {
        // a flower head: rings of petals
        for (let ring = 3; ring > 0; ring--)
          for (let k = 0; k < 9; k++) {
            const a = (k / 9) * Math.PI * 2 + ring * 0.4;
            const r = ring * 25;
            ctx.save();
            ctx.translate(c + Math.cos(a) * r, c + Math.sin(a) * r);
            ctx.rotate(a);
            ctx.fillStyle = grey(255 - ring * 17 - (k % 2) * 8);
            ctx.beginPath();
            ctx.ellipse(0, 0, 30, 21, 0, 0, 7);
            ctx.fill();
            ctx.restore();
          }
        ctx.fillStyle = grey(190);
        ctx.beginPath();
        ctx.arc(c, c, 16, 0, 7);
        ctx.fill();
      }
    },
    false,
  );
}

/**
 * Leaves as flat cards. The cards' normals point outwards from the middle of the
 * plant, whichever way each card faces, so a bush is lit like a soft round
 * mass: bright on the sunny side, dark underneath. A little light also comes
 * through from behind, as it does through real leaves.
 */
export function leafMaterial(look: LeafLook): THREE.MeshStandardMaterial {
  const key = `leaves:${look}`;
  const hit = mats.get(key);
  if (hit) return hit as THREE.MeshStandardMaterial;
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, map: leafTexture(look), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.78, metalness: 0 });
  m.onBeforeCompile = (s) => {
    leafTint(s);
    // small and far away, a blade's edge picks up the empty (black) parts of its picture: take only its outline from it
    if (look === "blade") s.fragmentShader = s.fragmentShader.replace("#include <map_fragment>", "diffuseColor.a *= texture2D(map, vMapUv).a; diffuseColor.rgb *= 0.62 + 0.5 * vMapUv.y;");
    s.fragmentShader = s.fragmentShader.replace("#include <lights_physical_fragment>", MATT);
    s.fragmentShader = s.fragmentShader.replace("#include <normal_fragment_begin>", THREE.ShaderChunk.normal_fragment_begin.replace("gl_FrontFacing ? 1.0 : - 1.0", "1.0"));
  };
  m.customProgramCacheKey = () => (look === "blade" ? "blades" : "leaves");
  mats.set(key, m);
  return m;
}

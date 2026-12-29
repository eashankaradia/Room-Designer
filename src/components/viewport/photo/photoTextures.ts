import * as THREE from "three";
import table from "@/lib/materials/textures.json";
import { PLANKS, floorMaterial, plankLayout } from "@/lib/materials/floors";
import { herringbonePlanks, mulberry32 } from "@/lib/materials/patterns";
import type { FloorMaterialId } from "@/lib/types";

/** The pictures of surfaces in public/materials, made by scripts/materials/make.py. */
interface SurfacePicture {
  tileCm: number;
  px: number;
  reliefCm: number;
  /** Roughness in the hollows and on the high places. */
  rough: number[];
  /** What to multiply the picture by so that its average is white. */
  gain?: number;
  colour?: boolean;
  height?: boolean;
}
const PICTURES = table as Record<string, SurfacePicture>;

/** A surface ready to put on something: lay it on at `tileCm`. */
export interface Surface {
  tileCm: number;
  map: THREE.Texture | null;
  gain: number;
  bump: THREE.Texture | null;
  reliefCm: number;
  roughness: number;
  roughnessMap: THREE.Texture | null;
}

/** Things that keep the drawing they have on screen, and how deep it is (cm). */
const DRAWN_RELIEF: Record<string, number> = { rattan: 0.18, wicker: 0.25, quilted: 0.6, knit: 0.5, waffle: 0.2, tiles: 0.12, bamboo: 0.04, reclaimed: 0.08 };
export const drawnRelief = (finish: string) => DRAWN_RELIEF[finish];

/** What a piece with no finish chosen is most likely made of: nothing in a real room is a flat colour. */
export function likelyFinish(color: THREE.Color, roughness: number, metalness: number): string | null {
  if (metalness > 0.5) return null;
  if (roughness >= 0.88) return "linen";
  const c = { h: 0, s: 0, l: 0 };
  color.getHSL(c, THREE.SRGBColorSpace);
  const wooden = c.h > 0.03 && c.h < 0.13 && c.s > 0.16 && c.l > 0.1 && c.l < 0.72;
  if (!wooden) return "brushmarks";
  return c.l > 0.5 ? "oak" : c.l > 0.3 ? "walnut" : "darkOak";
}

const wrap = (t: THREE.Texture, colour: boolean) => {
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = colour ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.needsUpdate = true;
  return t;
};

function canvasOf(size: number, h = size) {
  const c = document.createElement("canvas");
  c.width = size;
  c.height = h;
  return { c, ctx: c.getContext("2d", { willReadFrequently: true })! };
}

const SMALL_PX = 1024;

/** What each floor is cut from. */
const FLOOR_PICTURES: Partial<Record<FloorMaterialId, string>> = {
  "natural-oak": "oak",
  "dark-oak": "darkOak",
  walnut: "walnut",
  "herringbone-oak": "oak",
  "carpet-oatmeal": "pile",
  "carpet-grey": "pile",
  "stone-tile": "limestone",
  "polished-concrete": "concrete",
};
const pictureOf = (id: FloorMaterialId) => FLOOR_PICTURES[id];

/** Lays a floor board by board (or tile by tile), exactly where the screen's floor has them, from pictures of the material. `size`: pixels for one repeat. */
function layFloor(id: FloorMaterialId, size: number, colour: HTMLCanvasElement | null, height: HTMLCanvasElement | null) {
  const def = floorMaterial(id);
  const src = pictureOf(id) ? PICTURES[pictureOf(id)!] : null;
  const px = size / def.tileCm;
  const a = canvasOf(size);
  const b = canvasOf(size);
  const layers: Array<[CanvasRenderingContext2D, HTMLCanvasElement | null, boolean]> = [[a.ctx, colour, true], [b.ctx, height, false]];
  const tiled = def.group !== "Wood";
  const groutCm = tiled ? 0.35 : 0;
  // [x, y, across, down, runs down the picture, seed]
  const pieces: Array<[number, number, number, number, boolean, number]> = [];
  if (tiled) {
    const r = mulberry32(5);
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) pieces.push([i * 60 + groutCm / 2, j * 60 + groutCm / 2, 60 - groutCm, 60 - groutCm, false, Math.floor(r() * 1e9)]);
  } else if (PLANKS[id]) for (const k of plankLayout(def.tileCm, PLANKS[id]!.seed, PLANKS[id]!.widthCm)) pieces.push([k.x, k.y, k.length, k.width, false, k.seed]);
  else {
    const r = mulberry32(51);
    for (const k of herringbonePlanks(60, 12)) pieces.push([k.x, k.y, k.w, k.h, k.h > k.w, Math.floor(r() * 1e9)]);
  }
  for (const [ctx, pic, isColour] of layers) {
    if (!pic && src) continue;
    ctx.fillStyle = isColour ? (id === "porcelain-tile" ? "#c9c6c0" : "#6f695f") : "#000000";
    ctx.fillRect(0, 0, size, size);
    const pattern = pic ? ctx.createPattern(pic, "repeat")! : null;
    const perPx = src ? (src.tileCm / pic!.width) * px : 1;
    for (const [x, y, w0, h0, down, seed] of pieces) {
      const r = mulberry32(seed);
      const at = [r(), r()];
      const tone = r() - 0.5;
      const warm = r() - 0.5;
      const flip = r() < 0.5 ? -1 : 1;
      const lift = r();
      for (const ox of [-size, 0, size])
        for (const oy of [-size, 0, size]) {
          const X = x * px + ox, Y = y * px + oy, W = w0 * px, H = h0 * px;
          if (X + W <= 0 || Y + H <= 0 || X >= size || Y >= size) continue;
          ctx.save();
          ctx.beginPath();
          ctx.rect(X, Y, W, H);
          ctx.clip();
          if (pattern) {
            // boards are long, so their grain is stretched along them
            const m = new DOMMatrix().translate(X, Y);
            if (down) m.rotateSelf(90);
            m.scaleSelf(perPx * (tiled ? 1 : 2.1) * flip, perPx).translateSelf(-at[0] * pic!.width, -at[1] * pic!.width);
            pattern.setTransform(m);
            ctx.fillStyle = pattern;
          } else ctx.fillStyle = isColour ? "#f4f3f0" : "#ffffff";
          ctx.fillRect(X, Y, W, H);
          if (isColour) {
            // no two boards, or tiles, are cut from the same place
            const much = tiled ? 0.05 : 0.11;
            ctx.globalCompositeOperation = tone < 0 ? "multiply" : "screen";
            const v = Math.round(255 * (tone < 0 ? 1 + tone * much * 1.6 : tone * much * 0.75));
            ctx.fillStyle = `rgb(${v},${v},${v})`;
            ctx.fillRect(X, Y, W, H);
            ctx.globalCompositeOperation = "multiply";
            const k = tiled ? 4 : 16;
            ctx.fillStyle = `rgb(${255 - Math.max(0, -warm * k)},${252},${255 - Math.max(0, warm * k)})`;
            ctx.fillRect(X, Y, W, H);
          } else {
            // boards never lie perfectly level with each other
            ctx.fillStyle = `rgba(0,0,0,${0.06 + lift * 0.1})`;
            ctx.fillRect(X, Y, W, H);
          }
          if (!tiled) {
            // the eased edges of a board, and the dark line between two
            const edge = Math.max(1, 0.12 * px);
            ctx.globalCompositeOperation = "source-over";
            for (const [wide, alpha] of isColour ? [[edge * 1.1, 0.34], [edge * 0.55, 0.5]] : [[edge * 2.4, 0.35], [edge * 1.2, 0.8]]) {
              ctx.strokeStyle = isColour ? `rgba(32,20,10,${alpha})` : `rgba(0,0,0,${alpha})`;
              ctx.lineWidth = wide * 2;
              ctx.strokeRect(X, Y, W, H);
            }
          }
          ctx.restore();
        }
    }
  }
  return { colour: a.c, height: b.c };
}

/** The same floor for the editing view: one picture in its finished colours, drawn into `canvas`. False when there is none. */
export async function paintFloor(id: FloorMaterialId, canvas: HTMLCanvasElement): Promise<boolean> {
  const w = pictureOf(id);
  const def = floorMaterial(id);
  if (!w || (def.group !== "Wood" && id !== "stone-tile")) return false;
  const store = new SurfaceStore(true);
  const pic = await store.picture(w);
  if (!pic) return false;
  const { colour } = layFloor(id, canvas.width, pic, null);
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(colour, 0, 0);
  tintPixels(ctx, canvas.width, new THREE.Color(def.swatch).multiplyScalar(PICTURES[w].gain ?? 1));
  return true;
}

/** Multiplies a canvas by a colour, as light, which can be brighter than white. */
export function tintPixels(ctx: CanvasRenderingContext2D, size: number, by: THREE.Color) {
  const table = [by.r, by.g, by.b].map((k) => {
    const c = new THREE.Color();
    return Uint8ClampedArray.from({ length: 256 }, (_, v) => {
      c.setRGB(v / 255, v / 255, v / 255, THREE.SRGBColorSpace);
      const lin = Math.min(1, c.r * k);
      return 255 * (lin <= 0.0031308 ? lin * 12.92 : 1.055 * Math.pow(lin, 1 / 2.4) - 0.055);
    });
  });
  const d = ctx.getImageData(0, 0, size, size);
  for (let i = 0; i < d.data.length; i += 4) for (let k = 0; k < 3; k++) d.data[i + k] = table[k][d.data[i + k]];
  ctx.putImageData(d, 0, 0);
}


/** Loads the surfaces a room needs, once each. Free them with `dispose` when the photo is done. */
export class SurfaceStore {
  private pictures = new Map<string, Promise<HTMLCanvasElement | null>>();
  private ready = new Map<string, Surface>();
  private floors = new Map<string, Surface>();
  private made: THREE.Texture[] = [];
  constructor(private small: boolean) {}

  picture(file: string): Promise<HTMLCanvasElement | null> {
    let p = this.pictures.get(file);
    if (!p)
      this.pictures.set(
        file,
        (p = new Promise((done) => {
          const img = new Image();
          img.onload = () => {
            const size = this.small ? Math.min(SMALL_PX, img.width) : img.width;
            const { c, ctx } = canvasOf(size);
            ctx.imageSmoothingQuality = "high";
            ctx.drawImage(img, 0, 0, size, size);
            done(c);
          };
          // a photo without this grain beats no photo
          img.onerror = () => done(null);
          img.src = `/materials/${file}.webp`;
        })),
      );
    return p;
  }

  private texture(c: HTMLCanvasElement, colour: boolean) {
    const t = wrap(new THREE.CanvasTexture(c), colour);
    this.made.push(t);
    return t;
  }

  /** Rougher in the pores and between threads than on top. */
  private roughness(height: HTMLCanvasElement, [low, high]: number[]) {
    const size = Math.min(SMALL_PX, height.width);
    const { c, ctx } = canvasOf(size);
    ctx.drawImage(height, 0, 0, size, size);
    const d = ctx.getImageData(0, 0, size, size);
    for (let i = 0; i < d.data.length; i += 4) {
      const v = 255 * (low + (high - low) * (d.data[i] / 255));
      d.data[i] = d.data[i + 1] = d.data[i + 2] = v;
    }
    ctx.putImageData(d, 0, 0);
    return this.texture(c, false);
  }

  /** Fetches what these finishes and this floor are made of. */
  async load(finishes: Iterable<string>, floor: FloorMaterialId | null) {
    await Promise.all([
      ...[...new Set(finishes)].map(async (id) => {
        const p = PICTURES[id];
        if (!p || this.ready.has(id)) return;
        const [colour, height] = await Promise.all([p.colour ? this.picture(id) : null, p.height ? this.picture(`${id}-height`) : null]);
        if (!colour && !height) return;
        this.ready.set(id, {
          tileCm: p.tileCm,
          map: colour ? this.texture(colour, true) : null,
          gain: colour ? (p.gain ?? 1) : 1,
          bump: height && p.reliefCm > 0 ? this.texture(height, false) : null,
          reliefCm: p.reliefCm,
          roughness: height ? 1 : p.rough[1],
          roughnessMap: height ? this.roughness(height, p.rough) : null,
        });
      }),
      floor ? this.loadFloor(floor) : null,
    ]);
  }

  finish(id: string) {
    return this.ready.get(id);
  }
  floor(id: string) {
    return this.floors.get(id);
  }

  private async loadFloor(id: FloorMaterialId) {
    if (this.floors.has(id)) return;
    const def = floorMaterial(id);
    const w = pictureOf(id);
    if (id !== "porcelain-tile" && !w) return;
    const src = w ? PICTURES[w] : null;
    const [colour, height] = w ? await Promise.all([this.picture(w), this.picture(`${w}-height`)]) : [null, null];
    if (w && (!colour || !height)) return;
    if (id === "polished-concrete" || def.group === "Carpet") {
      this.floors.set(id, {
        tileCm: src!.tileCm,
        map: this.texture(colour!, true),
        gain: src!.gain ?? 1,
        bump: this.texture(height!, false),
        reliefCm: id === "polished-concrete" ? 0.008 : 0.45,
        roughness: id === "polished-concrete" ? 0.34 : 1,
        roughnessMap: null,
      });
      return;
    }
    const { colour: a, height: b } = layFloor(id, this.small ? 2048 : 4096, colour, height);
    const tiled = def.group !== "Wood";
    this.floors.set(id, {
      tileCm: def.tileCm,
      map: this.texture(a, true),
      gain: src?.gain ?? 1,
      bump: this.texture(b, false),
      reliefCm: tiled ? 0.12 : 0.06,
      roughness: id === "porcelain-tile" ? 0.22 : id === "stone-tile" ? 0.55 : 1,
      roughnessMap: tiled ? null : this.roughness(b, [0.7, 0.36]),
    });
  }

  /** A rug's pattern with its pile showing: tufts of real size across all of it. */
  async rug(map: THREE.Texture, [w, d]: [number, number]): Promise<{ map: THREE.Texture; bump: THREE.Texture } | null> {
    const [colour, height] = await Promise.all([this.picture("pile"), this.picture("pile-height")]);
    if (!colour || !height || !map.image) return null;
    const long = this.small ? 1024 : 2048;
    const k = long / Math.max(w, d);
    const lay = (pic: HTMLCanvasElement, under: CanvasImageSource | null) => {
      const { c, ctx } = canvasOf(Math.round(w * k), Math.round(d * k));
      const p = ctx.createPattern(pic, "repeat")!;
      const s = (PICTURES.pile.tileCm * k) / pic.width;
      p.setTransform(new DOMMatrix().scale(s));
      ctx.fillStyle = p;
      ctx.fillRect(0, 0, c.width, c.height);
      if (under) {
        // the pile's own shading over the pattern: brought up to white first, so it only darkens between tufts
        ctx.globalCompositeOperation = "color-dodge";
        ctx.fillStyle = "rgb(72,72,72)";
        ctx.fillRect(0, 0, c.width, c.height);
        ctx.globalCompositeOperation = "multiply";
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(under, 0, 0, c.width, c.height);
      }
      return c;
    };
    const out = { map: this.texture(lay(colour, map.image as CanvasImageSource), true), bump: this.texture(lay(height, null), false) };
    return out;
  }

  dispose() {
    this.made.forEach((t) => t.dispose());
  }
}

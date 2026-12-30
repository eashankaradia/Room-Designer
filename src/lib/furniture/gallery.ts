import { nanoid } from "nanoid";
import type { ArtDesign, FurniturePlacement, Room } from "../types";
import { wallFacedBy } from "../geometry/wallPlace";
import { ART_DESIGNS } from "../art/designs";
import { frameDepthCm, setFrameDepth } from "./frames";

/** Gallery walls: several pictures hung together. Each stays a piece of its own, to move, size and frame as you like. */

/** A frame in a layout, cm from the layout's bottom left corner. */
interface Cell {
  x: number;
  y: number;
  w: number;
  h: number;
}
export type GalleryLayoutId = "row" | "square" | "grid" | "nine" | "stairs" | "feature" | "salon";
export interface GalleryLayout {
  id: GalleryLayoutId;
  label: string;
  cells: Cell[];
}

const GAP = 6;
const grid = (cols: number, rows: number, w: number, h: number): Cell[] =>
  Array.from({ length: cols * rows }, (_, i) => ({ x: (i % cols) * (w + GAP), y: (rows - 1 - Math.floor(i / cols)) * (h + GAP), w, h }));

export const GALLERY_LAYOUTS: GalleryLayout[] = [
  { id: "row", label: "Row of three", cells: grid(3, 1, 42, 56) },
  { id: "square", label: "Four together", cells: grid(2, 2, 42, 52) },
  { id: "grid", label: "Grid of six", cells: grid(3, 2, 40, 50) },
  { id: "nine", label: "Nine squares", cells: grid(3, 3, 32, 32) },
  { id: "stairs", label: "Climbing stairs", cells: Array.from({ length: 4 }, (_, i) => ({ x: i * 44, y: i * 30, w: 36, h: 46 })) },
  { id: "feature", label: "One large, four small", cells: [{ x: 0, y: 0, w: 62, h: 86 }, ...grid(2, 2, 32, 40).map((c) => ({ ...c, x: c.x + 62 + GAP }))] },
  {
    id: "salon",
    label: "Mixed sizes",
    cells: [
      { x: 38, y: 34, w: 60, h: 46 },
      { x: 0, y: 46, w: 32, h: 42 },
      { x: 4, y: 10, w: 28, h: 30 },
      { x: 38, y: 0, w: 28, h: 28 },
      { x: 72, y: -6, w: 34, h: 34 },
      { x: 104, y: 34, w: 36, h: 50 },
      { x: 58, y: 86, w: 40, h: 28 },
    ],
  },
];

const round = (v: number) => Math.round(v * 10) / 10;

/** The other pictures on the same gallery wall, this one first. */
export const galleryOf = (room: Pick<Room, "furniture">, f: FurniturePlacement) => [f, ...(f.params.gallery ? room.furniture.filter((o) => o.id !== f.id && o.category === "wallArt" && o.params.gallery === f.params.gallery) : [])];

/**
 * The room's furniture with this picture's gallery wall arranged in a layout:
 * about where its pictures hang now, on the same wall, made smaller only if
 * they would not fit. Pictures already there are kept in turn; new ones get
 * this one's frame, and any left over are taken down (locked ones stay put).
 */
export function arrangeGallery(room: Room, f: FurniturePlacement, layout: GalleryLayout): FurniturePlacement[] {
  const wall = wallFacedBy(room, f);
  const now = galleryOf(room, f).filter((o) => !o.locked || o.id === f.id);
  const along = (o: FurniturePlacement) => (o.xCm - wall.a.x) * wall.dir.x + (o.zCm - wall.a.z) * wall.dir.z;
  const away = (o: FurniturePlacement) => ({ x: o.xCm - wall.a.x - wall.dir.x * along(o), z: o.zCm - wall.a.z - wall.dir.z * along(o) });
  const span = (lo: number[], hi: number[]) => [Math.min(...lo), Math.max(...hi)];
  const [x0, x1] = span(now.map((o) => along(o) - o.widthCm / 2), now.map((o) => along(o) + o.widthCm / 2));
  const [y0, y1] = span(now.map((o) => o.elevationCm), now.map((o) => o.elevationCm + o.heightCm));

  const [l0, l1] = span(layout.cells.map((c) => c.x), layout.cells.map((c) => c.x + c.w));
  const [b0, b1] = span(layout.cells.map((c) => c.y), layout.cells.map((c) => c.y + c.h));
  const low = 40;
  const high = room.ceilingHeightCm - 8;
  const k = Math.min(1, (wall.length - 10) / (l1 - l0), (high - low) / (b1 - b0));
  const w = (l1 - l0) * k;
  const h = (b1 - b0) * k;
  const left = Math.max(5, Math.min(wall.length - 5 - w, (x0 + x1) / 2 - w / 2));
  const bottom = Math.max(low, Math.min(high - h, (y0 + y1) / 2 - h / 2));

  const gallery = f.params.gallery ?? nanoid(8);
  // a picture of its own for every frame, starting with any not up yet
  const up = new Set(now.map((o) => (o.params.artImageKey ? undefined : (o.params.artDesign ?? "abstract"))));
  const fresh: ArtDesign[] = [...ART_DESIGNS.map((d) => d.id).filter((d) => !up.has(d)), ...ART_DESIGNS.map((d) => d.id)];
  const out = away(f);
  const hung = layout.cells.map((c, i): FurniturePlacement => {
    const old = now[i];
    const mid = left + (c.x - l0 + c.w / 2) * k;
    const off = old ? away(old) : out;
    const base = old ?? { ...structuredClone(f), id: nanoid(), name: "Picture", locked: false, owned: undefined, productId: undefined };
    const params = { ...base.params, gallery };
    if (!old) {
      params.artDesign = fresh.shift();
      delete params.artImageKey;
      delete params.pictureLight;
    }
    return {
      ...base,
      ...(old ? {} : { light: undefined }),
      xCm: round(wall.a.x + wall.dir.x * mid + off.x),
      zCm: round(wall.a.z + wall.dir.z * mid + off.z),
      elevationCm: round(bottom + (c.y - b0) * k),
      widthCm: round(c.w * k),
      heightCm: round(c.h * k),
      params,
    };
  });
  const byId = new Map(hung.map((o) => [o.id, o]));
  const gone = new Set(now.slice(layout.cells.length).map((o) => o.id));
  const kept = room.furniture.filter((o) => !gone.has(o.id)).map((o) => byId.get(o.id) ?? o);
  return [...kept, ...hung.filter((o) => !room.furniture.some((r) => r.id === o.id))];
}

const FRAME_KEYS = ["frameDesign", "frameWidth", "frameCm", "artFrame", "artMount", "mountCm", "innerBorder", "pictureGlass", "frameJoint", "cornerCm"] as const;
/** Every picture on the gallery wall framed like this one. */
export function frameAlike(room: Room, f: FurniturePlacement): FurniturePlacement[] {
  const ids = new Set(galleryOf(room, f).map((o) => o.id));
  return room.furniture.map((o) => {
    if (o.id === f.id || !ids.has(o.id) || o.locked) return o;
    const params = { ...o.params };
    for (const k of FRAME_KEYS) delete params[k];
    for (const k of FRAME_KEYS) if (f.params[k] !== undefined) Object.assign(params, { [k]: f.params[k] });
    return { ...o, ...setFrameDepth(o, frameDepthCm(f)).extra, color: f.color, accentColor: f.accentColor, finish: f.finish, params };
  });
}

/** Your own photos put into a gallery wall's frames, each where its shape is cropped least. */
export function fillGallery(room: Room, f: FurniturePlacement, photos: Array<{ key: string; aspect: number }>): FurniturePlacement[] {
  const frames = galleryOf(room, f).filter((o) => !o.locked).slice(0, photos.length);
  const byShape = frames.sort((a, b) => a.widthCm / a.heightCm - b.widthCm / b.heightCm);
  const sorted = photos.slice(0, frames.length).sort((a, b) => a.aspect - b.aspect);
  const key = new Map(byShape.map((o, i) => [o.id, sorted[i].key]));
  return room.furniture.map((o) => (key.has(o.id) ? { ...o, params: { ...o.params, artImageKey: key.get(o.id) } } : o));
}

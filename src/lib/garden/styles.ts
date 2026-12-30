import type { Boundary, BoundaryFinish, BoundaryStyle, BedEdge, FloorMaterialId, FurniturePlacement, GardenKind, Laying, ProceduralParams, Room, SideWall } from "../types";
import { GARDEN_PRESETS, placementFromPreset } from "../furniture/catalog";
import { mulberry32 } from "../materials/patterns";
import { areaPolygonInPlan, inset, placedOutline, polygonAreaCm2, validArea } from "../geometry/areaShape";
import { footprintParts, partsOverlap } from "../geometry/furniture";
import { distToSegment, outline, pointInPolygon, wallsOf, type Pt, type Wall } from "../geometry/shape";
import { baseUnder, groundUnder, houseOutlines } from "./ground";
import { boundaryDef, boundaryIn, boundaryOf, isFenceSide } from "./boundaries";
import { gardenItemOf } from "./items";
import { surfaceKind } from "./quantities";
import { lookPatch, optionsFor } from "./options";

/**
 * Ready-made garden styles, as a starting point for a design of your own.
 * Each is a table of materials, fences, furniture and plants; the two ways to
 * use one are `restyle` (your layout, in its materials) and `layOut` (a new
 * layout worked out for the garden's own shape). What you own or have locked
 * stays exactly as it is in both. Pure: they return what the design would be.
 */

export type GardenStyleId = "modern" | "natural" | "english" | "mediterranean" | "minimalist" | "lowMaintenance" | "entertaining";

interface Surface {
  ground: FloorMaterialId;
  laying?: Laying;
}
type Plant = [kind: GardenKind, everyCm: number, accent?: string];

interface GardenStyle {
  id: GardenStyleId;
  name: string;
  words: string;
  lawn: Surface;
  paving: Surface;
  path: Surface;
  deck: Surface;
  loose: Surface;
  edging: BedEdge;
  sideWall: SideWall;
  fence: { style: BoundaryStyle; color: string; finish?: BoundaryFinish };
  /** Frames of furniture and structures, and cushions. */
  frame: { id: "timber" | "metal"; color: string };
  cushion: string;
  /** Beds along the fences: how wide, and what grows at the back and the front. */
  beds: { wideCm: number; back: Plant[]; front: Plant[]; carpet?: string };
  trees: GardenKind[];
  /** How much of the garden's depth the patio takes. */
  patio: number;
  /** What the rest of the garden is. */
  open: "lawn" | "loose" | "paving";
  /** Something further down the garden. */
  far: "deck" | "pond" | "gravelCircle" | "roundPatio" | null;
  /** What goes on the patio, and at the far end, most wanted first. */
  near: Array<GardenKind | "firePit">;
  there: Array<GardenKind | "firePit">;
  lamps: string[];
}

export const GARDEN_STYLES: GardenStyle[] = [
  {
    id: "modern", name: "Modern contemporary", words: "Pale porcelain, dark slatted fences, a deck at the end and grasses in straight beds",
    lawn: { ground: "lawn" }, paving: { ground: "porcelain-paving", laying: { color: "#b7b5b0", longCm: 90, wideCm: 60 } }, path: { ground: "porcelain-paving", laying: { color: "#55575a", longCm: 60, wideCm: 60, pattern: "straight" } }, deck: { ground: "deck-composite-dark" }, loose: { ground: "decorative-stone", laying: { color: "#93969a" } },
    edging: "steel", sideWall: "render", fence: { style: "slatted", color: "#3a3d3f", finish: "composite" }, frame: { id: "metal", color: "#2f3335" }, cushion: "#c9c4ba",
    beds: { wideCm: 90, back: [["tallGrass", 110], ["bamboo", 260]], front: [["topiaryBall", 150], ["lavender", 90]] }, trees: ["acer"],
    patio: 0.36, open: "lawn", far: "deck", near: ["gardenSofa", "gardenCoffeeTable", "diningSet"], there: ["outdoorSofa"], lamps: ["garden-light-uplight", "garden-light-bed"],
  },
  {
    id: "natural", name: "Natural landscaped", words: "Curving stone, a wildlife pond, meadow grass and birches",
    lawn: { ground: "meadow" }, paving: { ground: "sandstone-paving", laying: { color: "#c2ab87", pattern: "mixed" } }, path: { ground: "bark" }, deck: { ground: "deck-oak" }, loose: { ground: "gravel" },
    edging: "stone", sideWall: "stone", fence: { style: "lapPanel", color: "#8a6a4a" }, frame: { id: "timber", color: "#a9754a" }, cushion: "#b9b49c",
    beds: { wideCm: 140, back: [["dogwood", 210], ["buddleia", 260]], front: [["alliums", 90], ["irises", 85], ["flowers", 100, "#f5f2ea"]], carpet: "#8f76c4" }, trees: ["birch", "rowan"],
    patio: 0.3, open: "lawn", far: "pond", near: ["gardenTable", "gardenBench"], there: ["gardenBench", "birdBath"], lamps: ["garden-light-mushroom"],
  },
  {
    id: "english", name: "Traditional English", words: "York stone, brick edging, a neat lawn and deep borders of roses and peonies",
    lawn: { ground: "lawn", laying: { color: "#4f7335" } }, paving: { ground: "natural-stone-paving", laying: { color: "#ae9b79" } }, path: { ground: "brick-paving" }, deck: { ground: "deck-oak" }, loose: { ground: "gravel" },
    edging: "brick", sideWall: "brick", fence: { style: "closeboard", color: "#8a6a4a" }, frame: { id: "timber", color: "#a9754a" }, cushion: "#d9cfbe",
    beds: { wideCm: 150, back: [["hydrangea", 130], ["roseBush", 110, "#e58fa8"]], front: [["lavender", 75], ["peonies", 105], ["roseBush", 105, "#f3efe4"]], carpet: "#e6799a" }, trees: ["appleTree", "cherryBlossom"],
    patio: 0.28, open: "lawn", far: "roundPatio", near: ["diningSet", "gardenBench"], there: ["gardenBench", "birdBath"], lamps: ["garden-light-lantern"],
  },
  {
    id: "mediterranean", name: "Mediterranean", words: "Travertine and pale gravel, olive trees, cypress and lavender, with a shady pergola",
    lawn: { ground: "gravel" }, paving: { ground: "travertine-paving" }, path: { ground: "travertine-paving", laying: { pattern: "staggered" } }, deck: { ground: "deck-teak" }, loose: { ground: "gravel", laying: { color: "#dcd9d0" } },
    edging: "stone", sideWall: "render", fence: { style: "rendered", color: "#eeeae1" }, frame: { id: "timber", color: "#a9825c" }, cushion: "#ece3d0",
    beds: { wideCm: 110, back: [["italianCypress", 190], ["ceanothus", 220]], front: [["lavender", 65], ["agave", 170]] }, trees: ["oliveTree", "figTree"],
    patio: 0.4, open: "loose", far: "gravelCircle", near: ["pergola", "diningSet", "lemonTree", "lemonTree"], there: ["fountain", "gardenBench"], lamps: ["garden-light-lantern"],
  },
  {
    id: "minimalist", name: "Minimalist", words: "Large pale slabs, white walls, clipped box and one sculptural tree",
    lawn: { ground: "lawn" }, paving: { ground: "porcelain-paving", laying: { color: "#d9d2c3", longCm: 120, wideCm: 120, pattern: "straight", jointCm: 0.4 } }, path: { ground: "brushed-concrete" }, deck: { ground: "deck-cedar" }, loose: { ground: "decorative-stone", laying: { color: "#e4e2dc" } },
    edging: "steel", sideWall: "render", fence: { style: "rendered", color: "#eeeae1", finish: "flatTop" }, frame: { id: "metal", color: "#3a3d3f" }, cushion: "#e4dfd4",
    beds: { wideCm: 60, back: [], front: [["topiaryBall", 75]] }, trees: ["cloudTree"],
    patio: 0.42, open: "lawn", far: null, near: ["gardenSofa", "gardenCoffeeTable"], there: [], lamps: ["garden-light-uplight"],
  },
  {
    id: "lowMaintenance", name: "Low-maintenance", words: "Composite decking, artificial grass, gravel and evergreens that look after themselves",
    lawn: { ground: "artificial-grass" }, paving: { ground: "porcelain-paving", laying: { color: "#c7b08f" } }, path: { ground: "resin-gravel" }, deck: { ground: "deck-composite" }, loose: { ground: "decorative-stone" },
    edging: "steel", sideWall: "sleepers", fence: { style: "slatted", color: "#7d7468", finish: "composite" }, frame: { id: "metal", color: "#4a4f52" }, cushion: "#b9bcbe",
    beds: { wideCm: 70, back: [], front: [["topiaryBall", 130], ["tallGrass", 150], ["yucca", 240]] }, trees: ["cordyline"],
    patio: 0.34, open: "lawn", far: "deck", near: ["diningSet", "storageBox"], there: ["outdoorSofa"], lamps: ["garden-light-bed"],
  },
  {
    id: "entertaining", name: "Entertaining garden", words: "A big patio with a kitchen and dining, a corner sofa round the fire, and festoon lights",
    lawn: { ground: "lawn" }, paving: { ground: "porcelain-paving", laying: { color: "#c7b08f", longCm: 90, wideCm: 60 } }, path: { ground: "porcelain-paving", laying: { color: "#c7b08f" } }, deck: { ground: "deck-cedar" }, loose: { ground: "gravel", laying: { color: "#9a9b9b" } },
    edging: "steel", sideWall: "render", fence: { style: "slatted", color: "#b58a5e" }, frame: { id: "metal", color: "#2f3335" }, cushion: "#c9c4ba",
    beds: { wideCm: 80, back: [["photinia", 190]], front: [["tallGrass", 130], ["lavender", 80]] }, trees: ["acer"],
    patio: 0.5, open: "lawn", far: "deck", near: ["outdoorKitchen", "diningSet", "pizzaOven", "parasol"], there: ["outdoorSofa", "firePit"], lamps: ["garden-light-festoon", "garden-light-festoon", "garden-light-bed"],
  },
];
export const gardenStyle = (id: GardenStyleId): GardenStyle => GARDEN_STYLES.find((s) => s.id === id)!;

/** What a style changes about a design. */
export type Styled = Pick<Room, "furniture" | "floorMaterial" | "floorLaying" | "boundary" | "boundaries">;

/** Yours to keep: a style never changes it. */
const keeps = (f: FurniturePlacement) => !!f.owned || !!f.locked || f.category === "person" || f.category === "car" || !!f.productId;

/* ----------------------------------- In your layout ----------------------------------- */

const dress = (b: Boundary, s: GardenStyle): Boundary => {
  const group = boundaryDef(b.style).group;
  if (b.style === "house" || b.style === "open" || group === "Hedges") return b;
  const next = { ...boundaryIn(s.fence.style, b), color: s.fence.color, ...(s.fence.finish ? { finish: s.fence.finish } : {}) };
  // the height is about privacy, not style
  return { ...next, heightCm: b.heightCm, ...(b.endHeightCm !== undefined ? { endHeightCm: b.endHeightCm } : {}) };
};

const dressed = (room: Room, s: GardenStyle): Pick<Styled, "boundary" | "boundaries"> => ({
  boundary: dress(room.boundary ?? boundaryIn("closeboard"), s),
  ...(room.boundaries ? { boundaries: Object.fromEntries(Object.entries(room.boundaries).map(([w, b]) => [w, b && dress(b, s)])) } : {}),
});

/** The style's own version of a kind of ground, or null to leave it be. */
function surfaceFor(s: GardenStyle, ground: FloorMaterialId, narrow: boolean): Surface | null {
  const kind = surfaceKind(ground);
  if (kind === "patio" || (kind === "other" && ground !== "tarmac")) return narrow ? s.path : s.paving;
  if (kind === "decking") return s.deck;
  if (kind === "lawn") return s.lawn;
  if (kind === "loose") return s.loose;
  return null;
}
const params = (p: ProceduralParams, next: Surface): ProceduralParams => {
  const { laying: _, ...rest } = p;
  return { ...rest, ground: next.ground, ...(next.laying ? { laying: next.laying } : {}) };
};

/** A piece of furniture or a structure in the style's frame and cushions. */
function furnished(f: FurniturePlacement, s: GardenStyle): FurniturePlacement {
  const item = gardenItemOf(f);
  if (!item || item.heading || !["seating", "structures", "cooking"].includes(item.group)) return f;
  const frame = optionsFor(f).find((o) => o.id === "frame");
  const soft = ["outdoorSofa", "gardenSofa", "outdoorChair", "lounger", "swingSeat"].includes(item.kind);
  let out = f;
  if (frame?.type === "choice" && frame.choices.some(([id]) => id === s.frame.id)) out = { ...out, ...lookPatch(out, "frame", s.frame.id), color: s.frame.color };
  if (soft) out = { ...out, accentColor: s.cushion };
  return out;
}

/** The garden as it is laid out now, in a style's materials: same places, sizes, heights and plants. */
export function restyle(room: Room, id: GardenStyleId): Styled {
  const s = gardenStyle(id);
  const own = surfaceFor(s, room.floorMaterial, false);
  return {
    ...dressed(room, s),
    floorMaterial: own?.ground ?? room.floorMaterial,
    floorLaying: own ? own.laying : room.floorLaying,
    furniture: room.furniture.map((f) => {
      if (keeps(f)) return f;
      if (f.category === "gardenWall" && f.params.boundary) {
        const b = dress({ style: f.params.boundary, heightCm: f.heightCm, color: f.color }, s);
        return b.style === f.params.boundary && b.color === f.color ? f : { ...f, color: b.color, params: { ...f.params, boundary: b.style } };
      }
      if (f.category !== "gardenArea") return furnished(f, s);
      const kind = f.params.area ?? "plain";
      const edged = f.params.bedEdge && f.params.bedEdge !== "none" ? { bedEdge: s.edging, bedEdgeColor: undefined } : {};
      const held = f.params.sideWall && f.params.sideWall !== "none" ? { sideWall: s.sideWall, sideWallColor: undefined } : {};
      if (kind === "flowerBed" || kind === "pond") return Object.keys(edged).length ? { ...f, params: { ...f.params, ...edged } } : f;
      const narrow = !!f.params.outline?.pathCm || Math.min(f.widthCm, f.depthCm) <= 130;
      const next = surfaceFor(s, f.params.ground ?? "sandstone-paving", narrow && kind === "plain");
      return next ? { ...f, params: { ...params(f.params, next), ...edged, ...held } } : f;
    }),
  };
}

/* ----------------------------------- A new layout ----------------------------------- */

/** The part of a shape on one side of a line: where `n` · q is at least `d`. */
function keepSide(pts: Pt[], n: Pt, d: number): Pt[] {
  const at = (q: Pt) => q.x * n.x + q.z * n.z - d;
  const out = pts.flatMap((a, i) => {
    const b = pts[(i + 1) % pts.length];
    const [da, db] = [at(a), at(b)];
    const cross = da >= 0 !== db >= 0 ? [{ x: a.x + ((b.x - a.x) * da) / (da - db), z: a.z + ((b.z - a.z) * da) / (da - db) }] : [];
    return da >= 0 ? [a, ...cross] : cross;
  });
  return out.filter((q, i) => Math.hypot(q.x - out[(i + 1) % out.length].x, q.z - out[(i + 1) % out.length].z) > 1);
}

/** Two shapes that share a side, as one; null when they don't. */
function joined(p: Pt[], q: Pt[]): Pt[] | null {
  const same = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.z - b.z) < 2;
  for (let i = 0; i < p.length; i++)
    for (let j = 0; j < q.length; j++) {
      const [i2, j2] = [(i + 1) % p.length, (j + 1) % q.length];
      if (!same(p[i], q[j2]) || !same(p[i2], q[j])) continue;
      const rest = (pts: Pt[], from: number) => Array.from({ length: pts.length - 1 }, (_, k) => pts[(from + k) % pts.length]);
      return [...rest(p, i2), ...rest(q, j2)];
    }
  return null;
}

/** The side the house is on: its wall, or else whichever side is nearest a room. */
function houseSide(room: Room, houses: Pt[][]): Wall {
  const walls = wallsOf(room);
  const joined = walls.filter((w) => !isFenceSide(room, w.id));
  if (joined.length) return joined.reduce((m, w) => (w.length > m.length ? w : m));
  const far = (w: Wall) => Math.min(...houses.flatMap((h) => h.map((q) => distToSegment(q, w.a, w.b))), Infinity);
  const long = walls.filter((w) => w.length >= 200);
  return (houses.length ? (long.length ? long : walls).reduce((m, w) => (far(w) - w.length / 1000 < far(m) - m.length / 1000 ? w : m)) : walls[0]);
}

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const r1 = (v: number) => Math.round(v * 10) / 10;

/** A whole new garden in a style, to fit this garden's shape, clear of the house, its doors and gates, and of everything you own. */
export function layOut(room: Room, rooms: Room[], id: GardenStyleId, newId: () => string): Styled {
  const s = gardenStyle(id);
  const rand = mulberry32(GARDEN_STYLES.indexOf(s) * 97 + 5);
  const garden = outline(room);
  const houses = houseOutlines(room, rooms);
  const base = houseSide(room, houses);
  const n = base.normal;
  const deep = (q: Pt) => (q.x - base.a.x) * n.x + (q.z - base.a.z) * n.z;
  const across = (q: Pt) => (q.x - base.a.x) * base.dir.x + (q.z - base.a.z) * base.dir.z;
  const at = (u: number, v: number): Pt => ({ x: base.a.x + base.dir.x * u + n.x * v, z: base.a.z + base.dir.z * u + n.z * v });
  const D = Math.max(...garden.map(deep));
  const us = garden.map(across);
  const [u0, u1] = [Math.min(...us), Math.max(...us)];
  const facing = (d: Pt) => (Math.round((Math.atan2(-d.x, d.z) * 180) / Math.PI) + 360) % 360;
  const back = { x: -n.x, z: -n.z };

  const out: FurniturePlacement[] = room.furniture.filter(keeps);
  const preset = (pid: string) => ({ ...placementFromPreset(GARDEN_PRESETS.find((p) => p.id === pid)!, { ...room, furniture: [] }), id: newId() });
  /** Lays an area to an outline in plan, or leaves it out where that wouldn't make one worth having. */
  const lay = (pid: string, pts: Pt[], next: Surface | null, patch: Partial<FurniturePlacement> = {}, extra: ProceduralParams = {}): FurniturePlacement | null => {
    const o = { points: pts.map((q) => ({ xCm: r1(q.x), zCm: r1(q.z) })) };
    if (pts.length < 3 || polygonAreaCm2(pts) < 5000 || !validArea(o)) return null;
    const p = { ...preset(pid), rotationDeg: 0, ...patch };
    const piece = { ...p, ...placedOutline({ rotationDeg: 0, params: { ...(next ? params(p.params, next) : p.params), ...extra } }, o) };
    piece.elevationCm = baseUnder(piece, out);
    out.push(piece);
    return piece;
  };

  /* the patio, across the house side */
  const strip = keepSide(garden, n, base.a.x * n.x + base.a.z * n.z);
  const patioDeep = Math.min(D * 0.6, clamp(D * s.patio, 300, 560));
  const patio = lay("garden-area-patio", keepSide(strip, back, -(base.a.x * n.x + base.a.z * n.z + patioDeep)), s.paving);

  /* beds along the other fences, mitred where two meet */
  const gates = room.features.filter((f) => f.type === "door");
  const bedded = (w: Wall) => w.id !== base.id && isFenceSide(room, w.id) && boundaryOf(room, w.id).style !== "open" && w.length > 150 && !gates.some((g) => g.wall === w.id);
  const walls = wallsOf(room);
  const small = Math.min(D - patioDeep, u1 - u0);
  const wide = Math.min(s.beds.wideCm, small * 0.22);
  const beds: Array<{ pts: Pt[]; w: Wall }> = [];
  if (wide >= 35)
    walls.forEach((w, i) => {
      if (!bedded(w)) return;
      const off = (k: Pt, q: Pt, d = 0) => q.x * k.x + q.z * k.z + d;
      let pts = keepSide(garden, { x: -w.normal.x, z: -w.normal.z }, -off(w.normal, w.a, wide));
      pts = keepSide(pts, n, off(n, base.a, patioDeep));
      for (const [other, corner] of [[walls[(i + 1) % walls.length], w.b], [walls[(i + walls.length - 1) % walls.length], w.a]] as const) {
        // half way between the two sides, where the next one has a bed too; else square across its end
        if (!bedded(other)) continue;
        const m = { x: other.normal.x - w.normal.x, z: other.normal.z - w.normal.z };
        const len = Math.hypot(m.x, m.z);
        if (len > 0.05) pts = keepSide(pts, { x: m.x / len, z: m.z / len }, off({ x: m.x / len, z: m.z / len }, corner));
      }
      if (pts.length > 2 && polygonAreaCm2(pts) > 5000) beds.push({ pts, w });
    });
  // beds that meet at a corner are one bed
  const whole: Pt[][] = [];
  for (const { pts } of beds) {
    let bed = pts;
    for (let i = whole.length - 1; i >= 0; i--) {
      const one = joined(whole[i], bed);
      if (one) {
        bed = one;
        whole.splice(i, 1);
      }
    }
    whole.push(bed);
  }
  for (const pts of whole) lay(s.beds.carpet ? "garden-area-flower-bed" : "garden-area-lawn-area", pts, { ground: "soil", laying: { color: "#4a392c" } }, { name: "Border", heightCm: 5, ...(s.beds.carpet ? { accentColor: s.beds.carpet } : {}) }, { bedEdge: s.edging });

  /* standing things: tried where they are wanted, then a little further and further away */
  const stands = out.filter((f) => f.category !== "gardenArea");
  const inner = inset(garden, 12);
  const doorways = [...gates.map((g) => ({ g, w: walls.find((w) => w.id === g.wall) }))].flatMap(({ g, w }) => (w ? [{ x: w.a.x + w.dir.x * (g.offsetCm + g.widthCm / 2) + w.normal.x * 45, z: w.a.z + w.dir.z * (g.offsetCm + g.widthCm / 2) + w.normal.z * 45, r: g.widthCm / 2 + 35 }] : []));
  const isOver = (f: FurniturePlacement) => !!gardenItemOf(f)?.overhead;
  const grown = (f: FurniturePlacement, by: number) => footprintParts({ ...f, widthCm: f.widthCm + by * 2, depthCm: f.depthCm + by * 2 });
  const fits = (f: FurniturePlacement, zone: Pt[], gap: number): boolean => {
    const parts = footprintParts(f);
    const pts = parts.flat();
    if (!pts.every((q) => pointInPolygon(zone, q, 1) && pointInPolygon(inner.length ? inner : garden, q, 1))) return false;
    if (houses.some((h) => partsOverlap(parts, [h]))) return false;
    if (!isOver(f) && doorways.some((d) => pts.some((q) => Math.hypot(q.x - d.x, q.z - d.z) < d.r) || parts.some((p) => pointInPolygon(p, d)))) return false;
    const room = grown(f, gap);
    return stands.every((o) => (isOver(f) !== isOver(o) ? true : !partsOverlap(room, footprintParts(o))));
  };
  const stand = (f: FurniturePlacement) => {
    const placed = { ...f, elevationCm: groundUnder(f, out) };
    out.push(placed);
    stands.push(placed);
    return placed;
  };
  const place = (pid: string, u: number, v: number, zone: Pt[], face: Pt = back, gap = 35, patch: Partial<FurniturePlacement> = {}): FurniturePlacement | null => {
    const f = furnished({ ...preset(pid), rotationDeg: facing(face), ...patch }, s);
    for (let ring = 0; ring <= 8; ring++) {
      const steps = ring === 0 ? 1 : ring * 8;
      for (let k = 0; k < steps; k++) {
        const a = (k / steps) * Math.PI * 2;
        const q = at(u + Math.cos(a) * ring * 45, v + Math.sin(a) * ring * 45);
        const moved = { ...f, xCm: r1(q.x), zCm: r1(q.z) };
        if (fits(moved, zone, gap)) return stand(moved);
      }
    }
    return null;
  };

  const patioPts = patio ? areaPolygonInPlan(patio) : strip;
  const pu = patioPts.map(across);
  const [p0, p1] = [Math.max(Math.min(...pu), -200), Math.min(Math.max(...pu), base.length + 200)];
  const wideP = p1 - p0;
  // things that want a wall behind them go to the ends of the patio; tables go in the middle of what's left
  const spots: Partial<Record<string, [number, number, Pt]>> = {
    outdoorKitchen: [p0 + 60, patioDeep / 2, base.dir],
    pizzaOven: [p0 + 60, patioDeep - 70, base.dir],
    gardenSofa: [p1 - 70, patioDeep / 2, { x: -base.dir.x, z: -base.dir.z }],
    gardenCoffeeTable: [p1 - 190, patioDeep / 2, { x: -base.dir.x, z: -base.dir.z }],
    gardenBench: [p1 - 50, patioDeep / 2, { x: -base.dir.x, z: -base.dir.z }],
    storageBox: [p1 - 60, patioDeep / 2, { x: -base.dir.x, z: -base.dir.z }],
    lemonTree: [p1 - 60, patioDeep - 60, n],
  };
  for (const kind of s.near) {
    const [u, v, face] = spots[kind] ?? [p0 + wideP * (s.near.includes("gardenSofa") || s.near.includes("outdoorKitchen") ? 0.45 : 0.4), Math.max(patioDeep / 2, 200), n];
    if (kind !== "firePit") place(`garden-${kind}`, u, v, patioPts, face, kind === "gardenCoffeeTable" ? 25 : 35);
  }

  /* further down */
  const mid = (u0 + u1) / 2;
  const left = D - patioDeep - wide;
  const clear = (q: Pt, half: number) => pointInPolygon(garden, q) && garden.every((a, i) => distToSegment(q, a, garden[(i + 1) % garden.length]) > half) && houses.every((h) => !pointInPolygon(h, q) && h.every((a, i) => distToSegment(q, a, h[(i + 1) % h.length]) > half));
  /** The roomiest place at the far end for something this size. */
  const farSpot = (half: number, want: number): Pt | null => {
    for (let v = D - half - wide - 10; v > patioDeep + half + 40; v -= 40)
      for (const du of [0, 80, -80, 160, -160, 260, -260, 380, -380]) {
        const q = at(want + du, v);
        if (clear(q, half + wide * 0.98) && !stands.some((f) => Math.hypot(f.xCm - q.x, f.zCm - q.z) < half + 60)) return q;
      }
    return null;
  };
  let end: { q: Pt; half: number; pts: Pt[] } | null = null;
  const size = clamp(Math.min(left * 0.55, (u1 - u0 - 2 * wide) * 0.6), 0, s.far === "pond" ? 260 : 360);
  if (s.far && size >= 170) {
    const round = s.far !== "deck";
    const q = farSpot(size / 2, s.far === "pond" ? mid + (u1 - u0) * 0.2 : mid);
    if (q) {
      const where = { xCm: r1(q.x), zCm: r1(q.z), rotationDeg: facing(back), widthCm: r1(size), depthCm: r1(s.far === "pond" ? size * 0.75 : size) };
      const a: FurniturePlacement = s.far === "pond" ? { ...preset("garden-area-pond"), ...where } : { ...preset(round ? "garden-area-patio-round" : "garden-area-decking"), ...where };
      if (s.far !== "pond") a.params = params(a.params, s.far === "deck" ? s.deck : s.far === "gravelCircle" ? s.path : s.paving);
      a.elevationCm = baseUnder(a, out);
      out.push(a);
      end = { q, half: size / 2, pts: areaPolygonInPlan(a) };
      if (s.far === "pond") stands.push(a);
    }
  }
  if (end) {
    const [u, v] = [across(end.q), deep(end.q)];
    s.there.forEach((kind, i) => {
      if (s.far === "pond") place(`garden-${kind}`, u - end!.half - 130, v + (i ? -80 : 20), garden, { x: base.dir.x, z: base.dir.z }, 30);
      else if (kind === "firePit") place("garden-light-fire", u, v - end!.half + 60, end!.pts, back, 15);
      else if (kind === "fountain" || kind === "birdBath") place(`garden-${kind}`, u, v, end!.pts, back, 20);
      else if (kind === "gardenBench") place("garden-gardenBench", u, v + end!.half * 0.72, garden, back, 20);
      else place(`garden-${kind}`, u, v, end!.pts, back, 15);
    });
  }

  /* trees, in the lawn towards the far corners */
  const treeSpots: Array<[number, number]> = [[u0 + (u1 - u0) * 0.2, D * 0.82], [u0 + (u1 - u0) * 0.8, D * 0.7]];
  s.trees.forEach((kind, i) => {
    const item = gardenItemOf(preset(`garden-${kind}`))!;
    // a tree takes up its share of a small garden, no more
    const k = clamp((Math.min(D, u1 - u0) * 0.38) / item.widthCm, 0.45, 1);
    place(`garden-${kind}`, ...treeSpots[i % 2], garden, back, 10, { widthCm: r1(item.widthCm * k), depthCm: r1(item.depthCm * k), heightCm: r1(item.heightCm * Math.sqrt(k)) });
  });

  /* planting, in groups of a kind along each bed */
  const MOST = 90;
  const long = beds.reduce((t, b) => t + b.w.length, 0);
  const rows = (row: Plant[], from: number) => {
    if (!row.length) return;
    const usual = row.reduce((t, p) => t + p[1], 0) / row.length;
    const spread = Math.max(1, (long / usual) / (MOST / 2));
    for (const { pts, w } of beds) {
      const groupId = newId();
      let i = 0;
      for (let along = 20; along < w.length - 10; ) {
        const [kind, every, accent] = row[Math.floor(i / 3) % row.length];
        const seed = i % 4;
        const item = gardenItemOf(preset(`garden-${kind}`))!;
        const k = [1, 0.92, 1.07, 0.97][seed] * clamp((wide * 1.35) / item.widthCm, 0.5, 1);
        // no nearer the fence than its leaves allow
        const d = Math.max(from * wide + (rand() - 0.5) * wide * 0.1, (item.widthCm * k) / 2 + 2);
        const q = { x: w.a.x + w.dir.x * along + w.normal.x * d, z: w.a.z + w.dir.z * along + w.normal.z * d };
        const step = every * spread * (0.94 + rand() * 0.12);
        along += step;
        i++;
        if (!pointInPolygon(pts, q) || pts.some((a, j) => distToSegment(q, a, pts[(j + 1) % pts.length]) < 8)) continue;
        if (houses.some((h) => pointInPolygon(h, q)) || garden.some((a, j) => distToSegment(q, a, garden[(j + 1) % garden.length]) < (item.widthCm * k) / 2)) continue;
        const f = preset(`garden-${kind}`);
        const plant = { ...f, xCm: r1(q.x), zCm: r1(q.z), rotationDeg: (facing(w.normal) + 90 * Math.floor(rand() * 4)) % 360, widthCm: r1(f.widthCm * k), depthCm: r1(f.depthCm * k), heightCm: r1(f.heightCm * Math.min(1.05, Math.sqrt(k))), ...(accent ? { accentColor: accent } : {}), groupId, params: { ...f.params, seed } };
        if (stands.some((o) => !isOver(o) && partsOverlap(footprintParts(plant), footprintParts(o)))) continue;
        out.push({ ...plant, elevationCm: groundUnder(plant, out) });
      }
    }
  };
  rows(s.beds.back, 0.3);
  rows(s.beds.front, s.beds.back.length ? 0.74 : 0.5);

  /* lights: one under a tree, some along the beds, festoons over the patio, lanterns by it */
  s.lamps.forEach((pid, i) => {
    if (pid.endsWith("uplight")) {
      const t = stands.find((f) => s.trees.includes(f.params.garden as GardenKind));
      if (t) stand({ ...preset(pid), xCm: r1(t.xCm - n.x * 45), zCm: r1(t.zCm - n.z * 45), rotationDeg: facing(n) });
    } else if (pid.endsWith("festoon")) {
      const f = preset(pid);
      const v = i === 0 ? 60 : patioDeep - 30;
      place(pid, (p0 + p1) / 2, v, patioPts, n, 0, { widthCm: Math.min(600, Math.max(200, wideP - 80)), heightCm: f.heightCm });
    } else if (pid.endsWith("lantern")) for (const u of [p0 + 45, p1 - 45]) place(pid, u, patioDeep - 45, patioPts, n, 10);
    else
      for (const { pts, w } of beds.slice(0, 3)) {
        for (const t of [0.3, 0.7]) {
          const q = { x: w.a.x + (w.b.x - w.a.x) * t + w.normal.x * (wide - 14), z: w.a.z + (w.b.z - w.a.z) * t + w.normal.z * (wide - 14) };
          if (pointInPolygon(pts, q)) stand({ ...preset(pid), xCm: r1(q.x), zCm: r1(q.z) });
        }
      }
  });

  const open = s.open === "loose" ? s.loose : s.open === "paving" ? s.paving : s.lawn;
  // drawn from the bottom up, whatever order they were worked out in
  return { ...dressed(room, s), floorMaterial: open.ground, floorLaying: open.laying, furniture: [...out.filter((f) => f.category === "gardenArea"), ...out.filter((f) => f.category !== "gardenArea")] };
}

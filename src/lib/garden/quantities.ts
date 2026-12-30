import type { FloorMaterialId, FurniturePlacement, Product, Room } from "../types";
import { floorMaterial } from "../materials/floors";
import { areaOfCm2, areaPolygon, areaPolygonInPlan, cutShape, edgeOfCm, polygonAreaCm2 } from "../geometry/areaShape";
import { areaCm2, outline, perimeterCm, pointInPolygon, wallsOf, type Pt } from "../geometry/shape";
import { shoppingList } from "../shopping";
import { boundaryDef, boundaryOf, boundaryThickness, heightSteps, isFenceSide } from "./boundaries";
import { houseAlong, houseOutlines, steppingStones } from "./ground";
import { edgingDef, isDeck, layingOf, LAID } from "./laying";
import { RAISED_BED_CM, digsIn, isShaped, sideWallDef, sizeOf, stepsIn, surfaceOf } from "./terrain";

/**
 * What a garden measures, and what it takes to make it. Two kinds of number,
 * kept apart all the way to the screen: `measured` comes straight from the
 * plan; `order` is an estimate, with the allowances in ALLOW and `how` saying
 * which. Pure numbers.
 */

type Area = FurniturePlacement;
export type Unit = "m²" | "m" | "m³" | "tonnes" | "panels" | "posts" | "plants" | "steps" | "stones" | "gates" | "each";

export type QuantityGroup = "Ground" | "Fences and walls" | "Groundwork" | "Plants and furniture";

export interface QuantityLine {
  /** The same thing in another design has the same key, so a price is typed once. */
  key: string;
  group: QuantityGroup;
  name: string;
  /** Exactly what is on the plan. Missing for what the plan doesn't show, such as a sub-base. */
  measured?: { amount: number; unit: Unit };
  /** What to buy: an estimate, unless it is simply counted. */
  order: { amount: number; unit: Unit };
  /** It is counted from the design, so there is nothing estimated about it. */
  counted?: boolean;
  /** How the estimate is made. */
  how?: string;
  /** The price of one, when it is a product with a price of its own. */
  own?: { amount: number; currency: string };
}

export type SurfaceKind = "lawn" | "patio" | "decking" | "planting" | "loose" | "water" | "other";
export const SURFACE_NAMES: Record<SurfaceKind, string> = {
  lawn: "Lawn",
  patio: "Patios, paths and steps",
  decking: "Decking",
  planting: "Planting",
  loose: "Gravel and bark",
  water: "Ponds",
  other: "Other ground",
};

/** Allowances for estimates. Common UK rules of thumb. */
export const ALLOW = {
  cutting: 0.1,
  /** Herringbone, diagonal and random laying waste more. */
  hardCutting: 0.15,
  turf: 0.05,
  joistGapCm: 40,
  subBaseCm: 10,
  subBaseTonnesPerM3: 2,
  beddingCm: 4,
  beddingTonnesPerM3: 1.6,
  gravelCm: 5,
  gravelTonnesPerM3: 1.5,
  barkCm: 7.5,
  bedSoilCm: 30,
  settling: 0.2,
  panelCm: 183,
  bricksPerM2: 60,
  hedgePlantsPerM: 3,
  pondDeepCm: 60,
} as const;

const GRASS: ReadonlySet<string> = new Set(["lawn", "meadow", "artificial-grass"]);
const LOOSE: ReadonlySet<string> = new Set(["gravel", "decorative-stone", "bark"]);

const areasOf = (room: Room) => room.furniture.filter((f) => f.category === "gardenArea");
const sum = (ps: Pt[][]) => ps.reduce((n, p) => n + polygonAreaCm2(p), 0);
const topOf = (a: Area) => a.elevationCm + surfaceOf(a).top;

/** Does `o` hide what it covers of `a`? The same choice as the 3D ground makes: what's in a hollow, then the higher, then the later. */
function lies(o: Area, a: Area, order: Map<string, number>): boolean {
  if (o.id === a.id || o.params.area === "steppingStones") return false;
  if (digsIn(o) !== digsIn(a) || (digsIn(o) && digsIn(a))) {
    const [hollow, other] = digsIn(o) && (!digsIn(a) || sizeOf(o) < sizeOf(a)) ? [o, a] : [a, o];
    if (sizeOf(hollow) < sizeOf(other)) return hollow === o;
    return other === o;
  }
  const d = topOf(o) - topOf(a);
  return Math.abs(d) < 0.6 ? order.get(o.id)! > order.get(a.id)! : d > 0;
}

export function surfaceKind(ground: FloorMaterialId, area = "plain"): SurfaceKind {
  if (area === "flowerBed") return "planting";
  if (area === "pond") return "water";
  if (GRASS.has(ground)) return "lawn";
  if (ground === "soil") return "planting";
  if (LOOSE.has(ground)) return "loose";
  if (isDeck(ground)) return "decking";
  return LAID[ground] || area === "steps" ? "patio" : "other";
}

export interface GroundPart {
  /** The area it is, or null for the garden's own ground. */
  area: Area | null;
  ground: FloorMaterialId;
  kind: SurfaceKind;
  /** What can be seen of it: inside the garden, clear of the house, and not under anything laid on top. */
  cm2: number;
}

/** Every part of the garden's ground, once each: together they make up the garden. */
export function groundParts(room: Room, rooms: Room[]): GroundPart[] {
  const garden = outline(room);
  const houses = houseOutlines(room, rooms);
  const areas = areasOf(room);
  const order = new Map(areas.map((a, i) => [a.id, i]));
  const shape = new Map(areas.map((a) => [a.id, a.params.area === "steppingStones" ? [] : areaPolygonInPlan(a)]));
  const near = (a: Area, b: Area) => Math.hypot(a.xCm - b.xCm, a.zCm - b.zCm) < (Math.hypot(a.widthCm, a.depthCm) + Math.hypot(b.widthCm, b.depthCm)) / 2;
  /** The part of some shapes inside the garden: all of it, less what is left once the garden is taken out. */
  const within = (pieces: Pt[][]) => sum(pieces) - pieces.reduce((n, p) => n + sum(cutShape(p, [garden])), 0);
  const parts: GroundPart[] = areas.map((a) => {
    const ground = a.params.ground ?? "sandstone-paving";
    const kind = surfaceKind(ground, a.params.area);
    const pts = shape.get(a.id)!;
    if (!pts.length) return { area: a, ground, kind, cm2: steppingStones(a.widthCm, a.depthCm).reduce((n, s) => n + Math.PI * s.r * s.r, 0) };
    const over = areas.filter((o) => near(o, a) && lies(o, a, order)).map((o) => shape.get(o.id)!);
    const seen = within(cutShape(pts, [...over, ...houses]));
    const whole = polygonAreaCm2(pts);
    // a round one all in sight is given its true area, not that of the many-sided shape it is drawn as
    return { area: a, ground, kind, cm2: Math.max(0, seen > whole * 0.9999 ? areaOfCm2(a) : seen) };
  });
  const open = sum(cutShape(garden, [...houses, ...[...shape.values()].filter((p) => p.length)]));
  const stones = parts.filter((p) => p.area?.params.area === "steppingStones").reduce((n, p) => n + p.cm2, 0);
  return [{ area: null, ground: room.floorMaterial, kind: surfaceKind(room.floorMaterial), cm2: Math.max(0, open - stones) }, ...parts];
}

export interface GardenSizes {
  /** The whole garden, and how far it is round it. */
  areaM2: number;
  edgeM: number;
  byKind: Array<{ kind: SurfaceKind; m2: number }>;
  /** Fences, walls and hedges, without the house, open sides or gates. */
  boundaryM: number;
}

export interface GardenQuantities {
  sizes: GardenSizes;
  lines: QuantityLine[];
}

const tidy = (v: number, places = 2) => Math.round(v * 10 ** places) / 10 ** places;
const up = (v: number, step: number) => tidy(Math.ceil(v / step - 1e-6) * step);

/** Everything the garden is made of. `rooms` are the home's, for the house standing in it; `products` are your own, for their prices. */
export function gardenQuantities(room: Room, rooms: Room[], products: Product[]): GardenQuantities {
  const lines = new Map<string, QuantityLine>();
  /** Adds to a line, so the same paving in two places is ordered together. */
  const add = (l: QuantityLine) => {
    const was = lines.get(l.key);
    if (!was) lines.set(l.key, l);
    else lines.set(l.key, { ...was, measured: was.measured && l.measured ? { ...was.measured, amount: was.measured.amount + l.measured.amount } : was.measured, order: { ...was.order, amount: was.order.amount + l.order.amount } });
  };
  const parts = groundParts(room, rooms);
  let paved = 0;
  let decked = 0;

  /* ------------------------------ Ground ------------------------------ */
  const pct = (v: number) => `${Math.round(v * 100)}%`;
  for (const p of parts) {
    const m2 = p.cm2 / 10000;
    if (m2 < 0.005) continue;
    const a = p.area;
    const kind = a?.params.area ?? "plain";
    const name = floorMaterial(p.ground).name;
    if (kind === "pond") {
      const [w, d] = [a!.widthCm, a!.depthCm].map((v) => (v + 2 * ALLOW.pondDeepCm + 60) / 100);
      add({ key: "pond-liner", group: "Groundwork", name: "Pond liner", measured: { amount: m2, unit: "m²" }, order: { amount: w * d, unit: "m²" }, how: `For a pond ${ALLOW.pondDeepCm} cm deep, with 30 cm over each edge` });
      continue;
    }
    if (kind === "flowerBed" || p.ground === "soil") {
      const deep = a && a.heightCm >= RAISED_BED_CM ? a.heightCm : ALLOW.bedSoilCm;
      add({ key: "soil", group: "Ground", name: "Topsoil and compost for beds", measured: { amount: m2, unit: "m²" }, order: { amount: (m2 * deep * (1 + ALLOW.settling)) / 100, unit: "m³" }, how: `${ALLOW.bedSoilCm} cm deep, or to the top of a raised bed, and ${pct(ALLOW.settling)} for settling` });
      continue;
    }
    if (kind === "steppingStones") {
      const n = steppingStones(a!.widthCm, a!.depthCm).length;
      add({ key: `stones:${p.ground}`, group: "Ground", name: `Stepping stones, ${name.toLowerCase()}`, measured: { amount: m2, unit: "m²" }, order: { amount: n, unit: "stones" }, counted: true });
      continue;
    }
    if (kind === "steps") {
      add({ key: `steps:${p.ground}`, group: "Ground", name: `Steps, ${name.toLowerCase()}`, measured: { amount: m2, unit: "m²" }, order: { amount: stepsIn(a!), unit: "steps" }, counted: true });
      continue;
    }
    const laid = layingOf(p.ground, a ? a.params.laying : room.floorLaying);
    if (laid) {
      const size = `${tidy(laid.longCm, 1)} × ${tidy(laid.wideCm, 1)} cm`;
      const hard = laid.pattern === "herringbone" || laid.pattern === "random" || laid.turnDeg % 90 !== 0;
      const waste = hard ? ALLOW.hardCutting : ALLOW.cutting;
      if (laid.kind === "deck") {
        decked += m2;
        add({ key: `deck:${p.ground}:${laid.wideCm}`, group: "Ground", name: `${name}, boards ${tidy(laid.wideCm, 1)} cm wide`, measured: { amount: m2, unit: "m²" }, order: { amount: (m2 * (1 + waste) * 100) / (laid.wideCm + laid.jointCm), unit: "m" }, how: `Length of board, with ${pct(waste)} for cutting` });
      } else {
        paved += m2;
        const one = laid.pattern !== "mixed" && laid.pattern !== "random";
        const count = Math.ceil((m2 * (1 + waste) * 10000) / ((laid.longCm + laid.jointCm) * (laid.wideCm + laid.jointCm)));
        add({ key: `paving:${p.ground}:${one ? size : laid.pattern}:${hard}`, group: "Ground", name: `${name}, ${one ? size : "mixed sizes"}`, measured: { amount: m2, unit: "m²" }, order: { amount: m2 * (1 + waste), unit: "m²" }, how: `${pct(waste)} for cutting${one ? `, about ${count} in all` : ""}` });
      }
    } else if (GRASS.has(p.ground)) {
      const waste = p.ground === "artificial-grass" ? ALLOW.cutting : ALLOW.turf;
      add({ key: `grass:${p.ground}`, group: "Ground", name: p.ground === "lawn" ? "Lawn turf" : name, measured: { amount: m2, unit: "m²" }, order: { amount: m2 * (1 + waste), unit: "m²" }, how: `${pct(waste)} for cutting. Nothing to buy where you keep the grass you have` });
    } else if (p.ground === "bark") {
      add({ key: "loose:bark", group: "Ground", name, measured: { amount: m2, unit: "m²" }, order: { amount: (m2 * ALLOW.barkCm) / 100, unit: "m³" }, how: `${ALLOW.barkCm} cm deep` });
    } else if (LOOSE.has(p.ground)) {
      add({ key: `loose:${p.ground}`, group: "Ground", name, measured: { amount: m2, unit: "m²" }, order: { amount: (m2 * ALLOW.gravelCm * ALLOW.gravelTonnesPerM3) / 100, unit: "tonnes" }, how: `${ALLOW.gravelCm} cm deep` });
    } else {
      add({ key: `ground:${p.ground}`, group: "Ground", name, measured: { amount: m2, unit: "m²" }, order: { amount: m2, unit: "m²" }, how: "Laid by area, with nothing added" });
    }
  }
  for (const a of areasOf(room)) {
    const id = a.params.bedEdge;
    if (!id || id === "none") continue;
    const def = edgingDef(id);
    const m = edgeOfCm(a) / 100;
    add({ key: `edging:${id}`, group: "Ground", name: `${def.name} edging`, measured: { amount: m, unit: "m" }, order: { amount: m * (1 + ALLOW.cutting), unit: "m" }, how: `${pct(ALLOW.cutting)} for cutting` });
  }

  /* ------------------------------ Fences and walls ------------------------------ */
  const houses = houseOutlines(room, rooms);
  const runs: Array<{ style: Parameters<typeof boundaryDef>[0]; thick: number; m: number; faceM2: number; panels: number }> = [];
  for (const w of wallsOf(room)) {
    if (!isFenceSide(room, w.id)) continue;
    const b = boundaryOf(room, w.id);
    if (b.style === "open") continue;
    const gates = room.features.filter((f) => f.wall === w.id && f.type === "door");
    for (const g of gates) add({ key: `gate:${g.widthCm}`, group: "Fences and walls", name: `Gate, ${tidy(g.widthCm, 0)} cm wide`, order: { amount: 1, unit: "gates" }, counted: true });
    const wide = gates.reduce((n, g) => n + g.widthCm, 0) + houseAlong(w, houses).reduce((n, [f, t]) => n + t - f, 0);
    const cm = Math.max(0, w.length - wide);
    const steps = heightSteps(w.length, b.heightCm, b.endHeightCm);
    const high = steps.reduce((n, [f, t, h]) => n + (t - f) * h, 0) / w.length;
    runs.push({ style: b.style, thick: boundaryThickness(b), m: cm / 100, faceM2: (cm * high) / 10000, panels: Math.ceil(cm / ALLOW.panelCm - 0.05) });
  }
  const boundaryM = runs.reduce((n, r) => n + r.m, 0);
  for (const f of room.furniture) {
    if (f.category !== "gardenWall" || !f.params.boundary) continue;
    runs.push({ style: f.params.boundary, thick: f.depthCm, m: f.widthCm / 100, faceM2: (f.widthCm * f.heightCm) / 10000, panels: Math.ceil(f.widthCm / ALLOW.panelCm - 0.05) });
  }
  for (const r of runs) {
    if (r.m < 0.01) continue;
    const def = boundaryDef(r.style);
    const measured = { amount: r.m, unit: "m" as const };
    const base = { group: "Fences and walls" as const, name: def.name, measured };
    if (def.group === "Hedges") add({ ...base, key: "hedge", name: "Hedge plants", order: { amount: Math.ceil(r.m * ALLOW.hedgePlantsPerM), unit: "plants" }, how: `${ALLOW.hedgePlantsPerM} to the metre` });
    else if (r.style === "brick") {
      const deep = r.thick >= 18 ? 2 : 1;
      add({ ...base, key: `wall:brick:${deep}`, name: `Brick wall, ${deep === 2 ? "about 22" : "about 11"} cm thick`, order: { amount: r.faceM2 * (1 + ALLOW.cutting), unit: "m²" }, how: `One face, with ${pct(ALLOW.cutting)} for breakages: ${ALLOW.bricksPerM2 * deep} bricks to the square metre` });
    } else if (def.group === "Walls") add({ ...base, key: `wall:${r.style}`, order: { amount: r.faceM2, unit: "m²" }, how: "One face of the wall" });
    else if (r.style === "postRail" || r.style === "railings") add({ ...base, key: `fence:${r.style}`, order: { amount: r.m, unit: "m" }, how: "The length of it, with nothing added" });
    else {
      add({ ...base, key: `fence:${r.style}`, order: { amount: r.panels, unit: "panels" }, how: `Panels or bays ${ALLOW.panelCm / 100} m wide, a part one counted as one` });
      add({ key: "fence-posts", group: "Fences and walls", name: "Fence posts", order: { amount: r.panels + 1, unit: "posts" }, how: "One at each end of every panel. Sides that share a corner post need one fewer" });
    }
  }

  /* ------------------------------ Groundwork ------------------------------ */
  let dug = 0;
  let built = 0;
  for (const a of areasOf(room)) {
    if ((a.params.area ?? "plain") !== "plain") continue;
    const s = surfaceOf(a);
    const raised = !isDeck(a.params.ground ?? "sandstone-paving") && s.top > 12;
    if (!raised && !isShaped(a)) continue;
    // average rise and fall over a grid of points: exact on the flat, close on slopes
    const poly = areaPolygon(a);
    const [xs, zs] = [poly.map((q) => q.x), poly.map((q) => q.z)];
    const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
    let n = 0;
    let more = 0;
    let less = 0;
    const N = 24;
    for (let i = 0; i < N; i++)
      for (let k = 0; k < N; k++) {
        const q = { x: x0 + ((i + 0.5) * (x1 - x0)) / N, z: z0 + ((k + 0.5) * (z1 - z0)) / N };
        if (!pointInPolygon(poly, q)) continue;
        const h = s.at(q);
        n++;
        more += Math.max(0, h);
        less += Math.max(0, -h);
      }
    const m2 = areaOfCm2(a) / 10000;
    if (n) {
      if (more / n > 5) built += (m2 * more) / n / 100;
      dug += (m2 * less) / n / 100;
    }
    const wall = sideWallDef(a.params.sideWall);
    if (wall.widthCm) {
      const m = edgeOfCm(a) / 100;
      const high = poly.reduce((t, q, i) => {
        const e = poly[(i + 1) % poly.length];
        return t + Math.hypot(e.x - q.x, e.z - q.z) * Math.abs(s.at({ x: (q.x + e.x) / 2, z: (q.z + e.z) / 2 }));
      }, 0);
      add({ key: `retaining:${wall.id}`, group: "Groundwork", name: `Retaining wall, ${wall.name.toLowerCase()}`, measured: { amount: m, unit: "m" }, order: { amount: high / 10000, unit: "m²" }, how: "The face you see. Footings, and openings for steps, are left out" });
    }
  }
  for (const p of areasOf(room)) if (p.params.area === "pond") dug += (areaOfCm2(p) / 10000) * (ALLOW.pondDeepCm / 100) * 0.7;
  if (paved > 0.05) {
    add({ key: "sub-base", group: "Groundwork", name: "Hardcore under paving", order: { amount: (paved * ALLOW.subBaseCm * ALLOW.subBaseTonnesPerM3) / 100, unit: "tonnes" }, how: `${ALLOW.subBaseCm} cm deep, packed down. A drive needs more` });
    add({ key: "bedding", group: "Groundwork", name: "Sand for the bed under paving", order: { amount: (paved * ALLOW.beddingCm * ALLOW.beddingTonnesPerM3) / 100, unit: "tonnes" }, how: `${ALLOW.beddingCm} cm deep` });
  }
  if (decked > 0.05) add({ key: "joists", group: "Groundwork", name: "Joists under decking", order: { amount: ((decked * 100) / ALLOW.joistGapCm) * (1 + ALLOW.cutting), unit: "m" }, how: `One every ${ALLOW.joistGapCm} cm, with ${pct(ALLOW.cutting)} for cutting` });
  if (built > 0.05) add({ key: "fill", group: "Groundwork", name: "Soil or hardcore to build up", order: { amount: built, unit: "m³" }, how: "To the height of the raised areas" });
  if (dug > 0.05) add({ key: "dig", group: "Groundwork", name: "Soil to dig out", order: { amount: dug, unit: "m³" }, how: "In the ground. It takes up about a third more once dug" });

  /* ------------------------------ Plants and furniture ------------------------------ */
  for (const l of shoppingList(room, room.activeDesignId, products)) {
    if (l.category === "gardenArea" || l.category === "gardenWall") continue;
    add({ key: `piece:${l.product ? l.product.id : l.name}`, group: "Plants and furniture", name: l.name, order: { amount: l.ids.length, unit: "each" }, counted: true, own: l.product?.price ? { amount: l.product.price.amount, currency: l.product.price.currency } : undefined });
  }

  const kinds = new Map<SurfaceKind, number>();
  for (const p of parts) kinds.set(p.kind, (kinds.get(p.kind) ?? 0) + p.cm2 / 10000);
  return {
    sizes: { areaM2: areaCm2(room) / 10000, edgeM: perimeterCm(room) / 100, boundaryM, byKind: (Object.keys(SURFACE_NAMES) as SurfaceKind[]).flatMap((kind) => ((kinds.get(kind) ?? 0) >= 0.005 ? [{ kind, m2: kinds.get(kind)! }] : [])) },
    lines: [...lines.values()].map((l) => ({ ...l, order: { ...l.order, amount: l.counted ? l.order.amount : rounded(l.order.amount, l.order.unit) } })),
  };
}

/** Estimates are rounded up to what can be bought, so they don't look more certain than they are. */
function rounded(v: number, unit: Unit): number {
  if (unit === "m" || unit === "m²") return up(v, v < 10 ? 0.5 : 1);
  if (unit === "m³" || unit === "tonnes") return up(v, 0.1);
  return Math.ceil(v - 1e-6);
}

/* ----------------------------------- Prices ----------------------------------- */

/** Your own prices, for one of whatever a line is ordered in, in pounds. */
export type GardenPrices = Record<string, number>;

/** What a line comes to, or null when it has no price. */
export function lineCost(l: QuantityLine, prices: GardenPrices | undefined): { amount: number; currency: string } | null {
  if (l.own) return { amount: l.own.amount * l.order.amount, currency: l.own.currency };
  const each = prices?.[l.key];
  return each === undefined ? null : { amount: each * l.order.amount, currency: "GBP" };
}

/** What the priced lines come to, one total per currency, and how many still have no price. */
export function gardenCost(lines: QuantityLine[], prices: GardenPrices | undefined) {
  const totals = new Map<string, number>();
  let unpriced = 0;
  for (const l of lines) {
    const c = lineCost(l, prices);
    if (!c) unpriced++;
    else totals.set(c.currency, (totals.get(c.currency) ?? 0) + c.amount);
  }
  return { totals: [...totals].map(([currency, amount]) => ({ currency, amount })), unpriced };
}

/** A price typed, changed, or taken away again (null). */
export function withPrice(prices: GardenPrices | undefined, key: string, each: number | null): GardenPrices | undefined {
  const next = { ...prices };
  if (each === null) delete next[key];
  else next[key] = each;
  return Object.keys(next).length ? next : undefined;
}


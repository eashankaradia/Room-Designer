import type { ApplianceKind, FurniturePlacement, KitchenDesign, ProceduralParams, TapStyle } from "../types";

/**
 * Kitchen appliances in particular designs: cookers, hobs, cooker hoods, sinks, fridges, kettles,
 * toasters and coffee makers. Each is an "appliance" placement with params.appliance saying which
 * machine it is and params.kitchenDesign which design (left out, the plain one of its kind).
 * Models: viewport/furniture/kitchen/buildKitchen.ts.
 */
export interface KitchenDesignDef {
  design: KitchenDesign;
  appliance: ApplianceKind;
  name: string;
  /** In the Design list, where the kind is already said. */
  label: string;
  size: [w: number, d: number, h: number];
  color: string;
  accentColor: string;
  /** What it is, and which colour is which part. */
  note: string;
  /** How high it goes: 91 cm is the top of a worktop on base units. */
  atCm?: number;
  wall?: boolean;
  /** Reaches the ceiling, whatever the room's height. */
  toCeiling?: boolean;
  tap?: TapStyle;
  bowls?: 1 | 2;
  finish?: FurniturePlacement["finish"];
}

/** The top of a 4 cm worktop on 87 cm base units. */
const TOP = 91;
/** Clearance over a hob: hoods hang 65 cm above the worktop. */
const HOOD = 156;
const STEEL = "#c9ccce";
const BLACK = "#26272a";
const CHROME = "#d9dcde";
const BRASS = "#b8934f";
const CREAM = "#ece3cf";

/** To add a design: its id in KitchenDesign (types.ts), a line here, and its recipe in buildKitchen.ts. */
export const KITCHEN_DESIGNS: KitchenDesignDef[] = [
  { design: "rangeClassic", appliance: "cooker", name: "Traditional range cooker (110 cm)", label: "Traditional range, 110 cm", size: [110, 62, 92], color: "#2f4238", accentColor: BRASS, note: "Two ovens, a grill and a drawer under six gas burners. Main colour is the enamel, accent the rail, handles and knobs." },
  { design: "rangeSteel", appliance: "cooker", name: "Steel range cooker (90 cm)", label: "Steel range, 90 cm", size: [90, 60, 92], color: STEEL, accentColor: BLACK, note: "One wide oven under five gas burners. Main colour is the body, accent the knobs and handle." },
  { design: "heatStore", appliance: "cooker", name: "Country stove with lidded hotplates", label: "Country stove", size: [99, 68, 92], color: CREAM, accentColor: CHROME, note: "Cast iron, with a domed lid over each hotplate. Main colour is the enamel, accent the lids and rail." },
  { design: "cookerSlim", appliance: "cooker", name: "Freestanding cooker (60 cm)", label: "Freestanding, 60 cm", size: [60, 60, 91], color: "#f2f2f0", accentColor: BLACK, note: "Grill, main oven and a ceramic hob. Main colour is the body, accent the knobs and handles." },

  { design: "gasHob", appliance: "hob", name: "Gas hob, four burners (60 cm)", label: "Gas, four burners", size: [59, 51, 6], atCm: TOP, color: STEEL, accentColor: BLACK, note: "Main colour is the hob plate, accent the knobs." },
  { design: "gasWide", appliance: "hob", name: "Gas hob with wok burner (75 cm)", label: "Gas, five burners", size: [75, 51, 6], atCm: TOP, color: "#1c1d1f", accentColor: STEEL, note: "Five burners on black glass, the big one in the middle for a wok. Main colour is the glass, accent the knobs." },
  { design: "ventedHob", appliance: "hob", name: "Induction hob with built-in extractor (80 cm)", label: "Induction with extractor", size: [80, 52, 1.2], atCm: TOP, color: "#151617", accentColor: "#7c8084", note: "Draws steam down through the middle, so it needs no hood. Main colour is the glass, accent the markings." },
  { design: "dominoHob", appliance: "hob", name: "Two-ring hob (30 cm)", label: "Two rings, 30 cm", size: [30, 52, 1.2], atCm: TOP, color: "#151617", accentColor: "#7c8084", note: "For a small kitchen, or beside another hob. Main colour is the glass, accent the markings." },

  { design: "mantelHood", appliance: "extractor", name: "Painted mantel cooker hood (110 cm)", label: "Painted mantel", size: [110, 52, 84], atCm: HOOD, wall: true, toCeiling: true, color: "#e6e1d5", accentColor: "#b58d62", note: "A chimney breast over a range cooker, up to the ceiling. Main colour is the paint, accent the shelf." },
  { design: "angledHood", appliance: "extractor", name: "Angled glass cooker hood (80 cm)", label: "Angled glass", size: [80, 40, 84], atCm: HOOD, wall: true, toCeiling: true, color: "#1b1c1f", accentColor: STEEL, note: "Leans back out of the way of your head. Main colour is the glass, accent the chimney." },
  { design: "curvedHood", appliance: "extractor", name: "Curved glass cooker hood (90 cm)", label: "Curved glass", size: [90, 48, 84], atCm: HOOD, wall: true, toCeiling: true, color: STEEL, accentColor: BLACK, note: "Main colour is the steel, accent the buttons and filter." },
  { design: "slimHood", appliance: "extractor", name: "Slim cooker hood for under a cupboard (60 cm)", label: "Slim, under a cupboard", size: [60, 48, 14], atCm: 145, wall: true, color: STEEL, accentColor: BLACK, note: "Fits under a wall unit. Main colour is the hood, accent the filter." },
  { design: "islandHood", appliance: "extractor", name: "Island cooker hood (90 cm)", label: "Island, hung from the ceiling", size: [90, 60, 84], atCm: HOOD, toCeiling: true, color: STEEL, accentColor: BLACK, note: "Hangs from the ceiling over an island. Main colour is the steel, accent the filter." },
  { design: "tubeHood", appliance: "extractor", name: "Round island cooker hood", label: "Round island", size: [40, 40, 84], atCm: HOOD, toCeiling: true, color: BLACK, accentColor: STEEL, note: "A plain tube from the ceiling over an island. Main colour is the tube, accent the filter." },

  { design: "belfastSink", appliance: "sink", name: "Belfast sink", label: "Belfast", size: [60, 64, 34], atCm: TOP, tap: "bridge", color: "#fbfaf6", accentColor: BRASS, note: "Its front shows in place of the cupboard door, so stand it at the front edge of the worktop. Main colour is the ceramic, accent the tap." },
  { design: "belfastDouble", appliance: "sink", name: "Double Belfast sink", label: "Double Belfast", size: [90, 64, 34], atCm: TOP, tap: "bridge", bowls: 2, color: "#fbfaf6", accentColor: CHROME, note: "Its front shows in place of the cupboard doors, so stand it at the front edge of the worktop. Main colour is the ceramic, accent the tap." },
  { design: "drainerSink", appliance: "sink", name: "Steel sink with drainer", label: "With a drainer", size: [96, 50, 32], atCm: TOP, tap: "swan", color: STEEL, accentColor: CHROME, note: "Main colour is the sink, accent the tap." },
  { design: "graniteSink", appliance: "sink", name: "Black granite sink with drainer", label: "Granite, one and a half bowls", size: [100, 50, 36], atCm: TOP, tap: "pullOut", bowls: 2, color: "#2c2d30", accentColor: "#2c2d30", note: "Main colour is the sink, accent the tap." },
  { design: "undermountSink", appliance: "sink", name: "Undermounted sink", label: "Undermounted", size: [58, 50, 36], atCm: TOP, tap: "square", color: STEEL, accentColor: CHROME, note: "Hangs under the worktop, with no rim to catch crumbs. Main colour is the bowl, accent the tap." },
  { design: "roundSink", appliance: "sink", name: "Round sink", label: "Round", size: [46, 52, 32], atCm: TOP, tap: "swan", color: STEEL, accentColor: CHROME, note: "Main colour is the sink, accent the tap." },

  { design: "americanFridge", appliance: "fridgeFreezer", name: "American fridge freezer", label: "American, side by side", size: [91, 73, 178], color: "#c4c8ca", accentColor: "#8d9094", note: "Fridge and freezer side by side, with ice and water in the door. Main colour is the doors, accent the handles." },
  { design: "frenchFridge", appliance: "fridgeFreezer", name: "French door fridge freezer", label: "French doors and drawers", size: [83, 72, 183], color: "#3a3c3f", accentColor: "#8d9094", note: "Two fridge doors over two freezer drawers. Main colour is the doors, accent the handles." },
  { design: "retroFridge", appliance: "fridgeFreezer", name: "Retro fridge freezer", label: "Retro", size: [60, 72, 192], color: "#a9c4bf", accentColor: CHROME, note: "Rounded, with chrome handles. Main colour is the enamel, accent the chrome." },
  { design: "retroSmall", appliance: "fridgeFreezer", name: "Small retro fridge", label: "Small retro", size: [56, 62, 96], color: "#c4574c", accentColor: CHROME, note: "Main colour is the enamel, accent the chrome." },
  { design: "wineCooler", appliance: "wineCooler", name: "Wine cooler (60 cm)", label: "Under the worktop", size: [60, 57, 82], color: BLACK, accentColor: STEEL, note: "Main colour is the body, accent the door frame." },
  { design: "wineTower", appliance: "wineCooler", name: "Tall wine cooler", label: "Tall", size: [60, 62, 178], color: BLACK, accentColor: STEEL, note: "Main colour is the body, accent the door frame." },

  { design: "retroMicrowave", appliance: "microwave", name: "Retro microwave", label: "Retro", size: [46, 36, 28], color: CREAM, accentColor: CHROME, note: "Main colour is the body, accent the chrome." },
  { design: "whistlingKettle", appliance: "kettle", name: "Whistling stovetop kettle", label: "Stovetop", size: [24, 21, 24], color: "#b8473f", accentColor: BLACK, note: "Main colour is the enamel, accent the handle." },
  { design: "gooseneckKettle", appliance: "kettle", name: "Gooseneck kettle", label: "Gooseneck", size: [29, 17, 22], color: "#2b2b2d", accentColor: "#8a6a4c", note: "For pour-over coffee. Main colour is the kettle, accent the handle." },
  { design: "glassKettle", appliance: "kettle", name: "Glass kettle", label: "Glass", size: [23, 17, 25], color: "#cfd3d5", accentColor: BLACK, note: "Main colour is the steel, accent the handle and lid." },
  { design: "domeKettle", appliance: "kettle", name: "Traditional dome kettle", label: "Traditional dome", size: [25, 21, 27], color: "#8fa39a", accentColor: CHROME, note: "Main colour is the body, accent the chrome." },
  { design: "fourSliceToaster", appliance: "toaster", name: "Four-slice toaster", label: "Four slices", size: [31, 28, 20], color: STEEL, accentColor: BLACK, note: "Main colour is the body, accent the ends." },
  { design: "retroToaster", appliance: "toaster", name: "Retro toaster", label: "Retro", size: [33, 19, 20], color: "#a9c4bf", accentColor: CHROME, note: "Main colour is the body, accent the chrome." },
  { design: "espressoMachine", appliance: "coffeeMachine", name: "Espresso coffee machine", label: "Espresso", size: [33, 38, 38], color: STEEL, accentColor: BLACK, note: "With a steam wand and cups warming on top. Main colour is the body, accent the handle and trims." },
  { design: "podMachine", appliance: "coffeeMachine", name: "Coffee pod machine", label: "Pods", size: [16, 35, 26], color: "#b8473f", accentColor: BLACK, note: "Main colour is the body, accent the water tank lid and tray." },
  { design: "filterMachine", appliance: "coffeeMachine", name: "Filter coffee maker", label: "Filter, with a jug", size: [22, 25, 34], color: BLACK, accentColor: STEEL, note: "Main colour is the body, accent the trims." },
  { design: "mokaPot", appliance: "coffeeMachine", name: "Moka coffee pot", label: "Moka pot", size: [17, 11, 20], color: STEEL, accentColor: BLACK, note: "Main colour is the pot, accent the handle." },
];

export const KITCHEN_DESIGN_BY_ID = Object.fromEntries(KITCHEN_DESIGNS.map((d) => [d.design, d])) as Record<KitchenDesign, KitchenDesignDef>;

export const TAP_STYLES: Record<TapStyle, string> = { swan: "Swan neck", bridge: "Bridge, two handles", pullOut: "Spring with pull-out spray", square: "Square" };

type Piece = Pick<FurniturePlacement, "category" | "params">;
export const kitchenDesign = (p: Piece): KitchenDesignDef | null => (p.category === "appliance" && p.params.kitchenDesign ? KITCHEN_DESIGN_BY_ID[p.params.kitchenDesign] ?? null : null);

export const designParams = (d: KitchenDesignDef): ProceduralParams => ({ appliance: d.appliance, kitchenDesign: d.design, ...(d.wall ? { mount: "wall" as const } : {}), ...(d.tap ? { tap: d.tap, bowls: d.bowls ?? 1 } : {}) });

export const kitchenwarePresets = () =>
  KITCHEN_DESIGNS.map((d) => ({
    id: `appliance-${d.design}`,
    name: d.name,
    category: "appliance" as const,
    widthCm: d.size[0],
    depthCm: d.size[1],
    heightCm: d.size[2],
    elevationCm: d.atCm ?? 0,
    color: d.color,
    accentColor: d.accentColor,
    params: designParams(d),
    ...(d.finish ? { finish: d.finish } : {}),
  }));

/** Hoods that go up to the ceiling are as tall as the room leaves them. */
export const hoodHeight = (atCm: number, ceilingCm: number) => Math.max(30, Math.round((ceilingCm - atCm) * 10) / 10);

/* -------------------------------- The Add menu ------------------------------ */

const APPLIANCE_GROUPS: Array<{ title: string; kinds: ApplianceKind[] }> = [
  { title: "Cookers and hobs", kinds: ["cooker", "hob"] },
  { title: "Cooker hoods", kinds: ["extractor"] },
  { title: "Sinks and taps", kinds: ["sink"] },
  { title: "Fridges and wine coolers", kinds: ["fridgeFreezer", "wineCooler"] },
  { title: "Coffee machines", kinds: ["coffeeMachine"] },
  { title: "Kettles, toasters and microwaves", kinds: ["kettle", "toaster", "microwave"] },
  { title: "Washing machines and dishwashers", kinds: ["washer", "dryer", "dishwasher"] },
];

export const applianceGroups = <T extends Piece>(presets: T[]): Array<{ title: string; items: T[] }> =>
  APPLIANCE_GROUPS.map((g) => ({ title: g.title, items: presets.filter((p) => p.category === "appliance" && g.kinds.includes(p.params.appliance ?? "washer")) }));

/* ----------------------------- Sinks set into worktops ---------------------- */

export interface Cut {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

/** How far back from a sink's back edge its bowl starts: the tap stands behind it. */
export const TAP_DECK = 12;

/** Things that stand on the worktop: their models are stretched the last little way to fill their size. */
export const isWorktopThing = (k: ApplianceKind) => k === "kettle" || k === "toaster" || k === "coffeeMachine" || k === "microwave";

/** The hole a sink's bowl or a freestanding cooker needs, in its own frame (cm); null for everything else. */
export function cutFor(p: Pick<FurniturePlacement, "category" | "params" | "widthCm" | "depthCm">): Cut | null {
  const d = kitchenDesign(p);
  if (!d) return null;
  const w = p.widthCm / 2;
  const z = p.depthCm / 2;
  if (d.appliance === "cooker") return { x0: -w, x1: w, z0: -z, z1: z };
  if (d.appliance !== "sink") return null;
  // a Belfast sink runs out through the worktop's front edge; the others stay a rim's width inside
  if (isBelfast(p)) return { x0: -w, x1: w, z0: -z + TAP_DECK, z1: z };
  return { x0: -w + 1.5, x1: w - 1.5, z0: -z + (d.design === "undermountSink" ? TAP_DECK : 1.5), z1: z - 1.5 };
}

export const isBelfast = (p: Pick<FurniturePlacement, "params">) => p.params.kitchenDesign === "belfastSink" || p.params.kitchenDesign === "belfastDouble";

type Placed = Pick<FurniturePlacement, "id" | "category" | "params" | "widthCm" | "depthCm" | "heightCm" | "elevationCm" | "xCm" | "zCm" | "rotationDeg">;

/** Worktops, and islands with one, open up for what is set into them. */
const hasWorktop = (t: Pick<FurniturePlacement, "category" | "params">) => t.category === "worktop" || (t.category === "household" && !!t.params.household && ISLANDS.has(t.params.household));
export const ISLANDS: ReadonlySet<string> = new Set(["islandShaker", "islandWaterfall", "islandFarmhouse"]);

const right = (deg: number) => Math.abs(deg / 90 - Math.round(deg / 90)) < 0.02;

/** The hole `p` makes in the worktop `t`, in the worktop's frame, cut off at its edges; null when it makes none. */
function cutIn(t: Placed, p: Placed): Cut | null {
  if (t.id === p.id || !hasWorktop(t)) return null;
  const c = cutFor(p);
  if (!c || !right(p.rotationDeg - t.rotationDeg)) return null;
  const top = t.elevationCm + t.heightCm;
  if (p.params.appliance === "sink" ? Math.abs(p.elevationCm - top) > 1.5 : p.elevationCm >= top || p.elevationCm + p.heightCm < top - 4) return null;
  const turn = (Math.round((p.rotationDeg - t.rotationDeg) / 90) * Math.PI) / 2;
  const r = (-t.rotationDeg * Math.PI) / 180;
  const dx = p.xCm - t.xCm;
  const dz = p.zCm - t.zCm;
  const ox = dx * Math.cos(r) - dz * Math.sin(r);
  const oz = dx * Math.sin(r) + dz * Math.cos(r);
  const at = (x: number, z: number) => [ox + x * Math.cos(turn) - z * Math.sin(turn), oz + x * Math.sin(turn) + z * Math.cos(turn)];
  const [a, b] = [at(c.x0, c.z0), at(c.x1, c.z1)];
  const w = t.widthCm / 2;
  const d = t.depthCm / 2;
  const n = (v: number) => Math.round(v * 100) / 100;
  const out = { x0: n(Math.max(-w, Math.min(a[0], b[0]))), x1: n(Math.min(w, Math.max(a[0], b[0]))), z0: n(Math.max(-d, Math.min(a[1], b[1]))), z1: n(Math.min(d, Math.max(a[1], b[1]))) };
  return out.x1 - out.x0 > 0.5 && out.z1 - out.z0 > 0.5 ? out : null;
}

/**
 * What a piece's model needs to know about sinks and worktops, as text so it only changes when it
 * matters: a worktop's holes, and for a sink "in" when it is set into one ("" when it stands on something else).
 */
export function kitchenFit(p: Placed, all: Placed[]): string {
  if (hasWorktop(p)) {
    const cuts = all.flatMap((o) => cutIn(p, o) ?? []);
    return cuts.length ? JSON.stringify(cuts) : "";
  }
  return p.category === "appliance" && p.params.appliance === "sink" && all.some((t) => cutIn(t, p)) ? "in" : "";
}

export const readCuts = (fit: string): Cut[] => (fit.startsWith("[") ? (JSON.parse(fit) as Cut[]) : []);

/** A top `w` x `d` with holes in it, as rectangles that fill what is left. */
export function topPieces(area: Cut, cuts: Cut[]): Cut[] {
  if (!cuts.length) return [area];
  const inside = (v: number, a: number, b: number) => v > a + 0.01 && v < b - 0.01;
  const edges = (a: number, b: number, vs: number[]) => [...new Set([a, ...vs.filter((v) => inside(v, a, b)), b])].sort((x, y) => x - y);
  const xs = edges(area.x0, area.x1, cuts.flatMap((c) => [c.x0, c.x1]));
  const zs = edges(area.z0, area.z1, cuts.flatMap((c) => [c.z0, c.z1]));
  const out: Cut[] = [];
  for (let i = 0; i < xs.length - 1; i++)
    for (let j = 0; j < zs.length - 1; j++) {
      const x = (xs[i] + xs[i + 1]) / 2;
      const z = (zs[j] + zs[j + 1]) / 2;
      if (!cuts.some((c) => inside(x, c.x0, c.x1) && inside(z, c.z0, c.z1))) out.push({ x0: xs[i], x1: xs[i + 1], z0: zs[j], z1: zs[j + 1] });
    }
  return out;
}

/* ------------------------------- Imported things ---------------------------- */

const NAME_HINTS: Array<[RegExp, ApplianceKind, KitchenDesign?]> = [
  [/wine (cooler|fridge|cabinet)/i, "wineCooler", "wineCooler"],
  [/range cooker/i, "cooker", "rangeClassic"],
  [/(electric|gas|dual fuel|freestanding|ceramic) cooker\b/i, "cooker", "cookerSlim"],
  [/(island).*hood|ceiling hood/i, "extractor", "islandHood"],
  [/(angled|vertical).*hood/i, "extractor", "angledHood"],
  [/curved.*hood/i, "extractor", "curvedHood"],
  [/(visor|integrated|canopy|under.?cupboard).*hood/i, "extractor", "slimHood"],
  [/hood\b/i, "extractor"],
  [/vent(ed|ing).*hob|hob.*extractor/i, "hob", "ventedHob"],
  [/domino/i, "hob", "dominoHob"],
  [/gas.*hob/i, "hob", "gasHob"],
  [/\bhob\b/i, "hob"],
  [/(belfast|butler) sink/i, "sink", "belfastSink"],
  [/(granite|composite).*sink/i, "sink", "graniteSink"],
  [/undermount(ed)?.*sink/i, "sink", "undermountSink"],
  [/round.*sink/i, "sink", "roundSink"],
  [/sink/i, "sink", "drainerSink"],
  [/american/i, "fridgeFreezer", "americanFridge"],
  [/french door/i, "fridgeFreezer", "frenchFridge"],
  [/(retro|smeg|50.?s).*fridge/i, "fridgeFreezer", "retroFridge"],
  [/fridge/i, "fridgeFreezer"],
  [/(retro|smeg).*microwave/i, "microwave", "retroMicrowave"],
  [/microwave/i, "microwave"],
  [/gooseneck|pour.?over/i, "kettle", "gooseneckKettle"],
  [/(stove ?top|whistling|hob) kettle/i, "kettle", "whistlingKettle"],
  [/glass.*kettle/i, "kettle", "glassKettle"],
  [/(dome|traditional).*kettle/i, "kettle", "domeKettle"],
  [/kettle/i, "kettle"],
  [/(four|4).?slice/i, "toaster", "fourSliceToaster"],
  [/retro.*toaster|smeg.*toaster/i, "toaster", "retroToaster"],
  [/toaster/i, "toaster"],
  [/moka/i, "coffeeMachine", "mokaPot"],
  [/\bpods?\b|capsule|nespresso|dolce gusto|tassimo/i, "coffeeMachine", "podMachine"],
  [/filter coffee/i, "coffeeMachine", "filterMachine"],
  [/espresso/i, "coffeeMachine", "espressoMachine"],
  [/coffee|bean to cup/i, "coffeeMachine"],
  [/dishwasher/i, "dishwasher"],
  [/tumble dryer/i, "dryer"],
  [/wash(ing machine|er)/i, "washer"],
];

/** Best guess at which appliance an imported product is, from its name. */
export function guessAppliance(name: string): ProceduralParams | undefined {
  const hit = NAME_HINTS.find(([re]) => re.test(name));
  if (!hit) return undefined;
  return hit[2] ? designParams(KITCHEN_DESIGN_BY_ID[hit[2]]) : { appliance: hit[1] };
}

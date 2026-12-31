import type { DecorKind, DressingKind, FurniturePlacement, ProceduralParams } from "../types";
import type { Board, ShelvingLayout, ShelfSpace } from "./shelving";

/**
 * Dressing room pieces (category "dressingRoom", params.dressing): walk-in
 * units that stand side by side, an island, rails, shoe racks, seats, and the
 * things a dressing room needs (a valet stand, a steamer, a laundry basket).
 * Small accessories (shoes, bags, perfume) are home items: see decor.ts.
 * Models: viewport/furniture/dressing. Same local frame as every piece: cm,
 * front facing +Z, Y up from the base.
 */

export interface DressingDef {
  kind: DressingKind;
  name: string;
  group: "walkIn" | "storage" | "seating" | "valet" | "care";
  size: [w: number, d: number, h: number];
  color: string;
  accentColor: string;
  /** What the piece is, and which colour is which part. */
  note: string;
  finish?: FurniturePlacement["finish"];
  /** Hangs on the wall, with its base this high. */
  wallAtCm?: number;
  round?: boolean;
  /** Big enough to need walking space in front of it. */
  big?: boolean;
  /** Drawn with clothes, shoes or bags in it, which can be turned off. */
  fills?: boolean;
  /** Height of the seat, for a seat with a back. */
  seatCm?: number;
  /** Where things stand on it, as a share of its height, for a top with a rim round it or something rising behind. */
  topShare?: number;
  /** Nothing can stand on it. */
  noTop?: boolean;
}

const OAK = "#b58d62";
const WALNUT = "#6b4a33";
const BLACK = "#2d2a27";
const WHITE = "#efece6";
const BRASS = "#b8934f";
const BLUSH = "#d3aca2";
const SAGE = "#8f9a83";

const TRAY_TOP = "The top is a leather-lined tray for your watch, keys and little boxes.";
const UNIT = "Main colour is the unit, accent the rails and handles. Stand units side by side to fit out a wall.";

/** To add a piece: its id in DressingKind (types.ts), a line here, and its recipe in viewport/furniture/dressing/buildDressing.ts. */
export const DRESSING: DressingDef[] = [
  { kind: "unitLong", name: "Walk-in unit, long hanging", group: "walkIn", size: [75, 50, 220], color: WHITE, accentColor: BRASS, big: true, fills: true, note: `For dresses and coats, with shoes underneath. ${UNIT}` },
  { kind: "unitDouble", name: "Walk-in unit, two rails", group: "walkIn", size: [100, 50, 220], color: WHITE, accentColor: BRASS, big: true, fills: true, note: `Shirts above, trousers and skirts below. ${UNIT}` },
  { kind: "unitShelves", name: "Walk-in unit, shelves", group: "walkIn", size: [50, 50, 220], color: WHITE, accentColor: BRASS, big: true, fills: true, note: `For folded clothes and bags. ${UNIT}` },
  { kind: "unitDrawers", name: "Walk-in unit, drawers and shelves", group: "walkIn", size: [75, 50, 220], color: WHITE, accentColor: BRASS, big: true, fills: true, note: `Four drawers with shelves above. ${UNIT}` },
  { kind: "unitShoes", name: "Walk-in unit, shoe shelves", group: "walkIn", size: [75, 35, 220], color: WHITE, accentColor: BRASS, big: true, fills: true, note: `Eight shelves for shoes. ${UNIT}` },

  { kind: "island", name: "Dressing island with drawers", group: "storage", size: [120, 70, 92], color: SAGE, accentColor: BRASS, big: true, note: "Drawers on both sides and jewellery under a glass top. Leave about 75 cm to walk all round it. Main colour is the island, accent the handles." },
  { kind: "wallRail", name: "Wall-mounted clothes rail", group: "storage", size: [110, 46, 110], color: OAK, accentColor: BLACK, wallAtCm: 85, fills: true, note: "Main colour is the shelf over the rail, accent the rail." },
  { kind: "pegRail", name: "Peg rail for bags and hats", group: "storage", size: [90, 16, 58], color: OAK, accentColor: BRASS, wallAtCm: 115, fills: true, note: "Main colour is the rail, accent the pegs." },
  { kind: "shoeRack", name: "Shoe rack, three tiers", group: "storage", size: [80, 30, 62], color: OAK, accentColor: BLACK, fills: true, note: "Main colour is the shelves, accent the frame." },
  { kind: "jewelleryCabinet", name: "Standing jewellery cabinet with mirror", group: "storage", size: [40, 37, 155], color: WHITE, accentColor: BRASS, note: "A mirror door with jewellery storage behind it. Main colour is the cabinet, accent the legs and handle." },
  { kind: "coatStand", name: "Coat and hat stand", group: "storage", size: [48, 48, 180], color: WALNUT, accentColor: BRASS, round: true, fills: true, noTop: true, note: "Main colour is the stand, accent the hooks." },

  { kind: "chaise", name: "Chaise longue", group: "seating", size: [165, 72, 82], color: BLUSH, accentColor: WALNUT, finish: { main: "velvet" }, big: true, seatCm: 43, note: "Main colour is the fabric, accent the legs." },
  { kind: "ottoman", name: "Buttoned ottoman bench", group: "seating", size: [110, 48, 46], color: "#6f7f78", accentColor: BRASS, finish: { main: "velvet" }, note: "Main colour is the fabric, accent the legs." },
  { kind: "vanityChair", name: "Shell-back dressing chair", group: "seating", size: [56, 56, 78], color: BLUSH, accentColor: BRASS, finish: { main: "velvet" }, seatCm: 45, note: "Main colour is the fabric, accent the legs." },

  { kind: "valetTable", name: "Valet table with a drawer", group: "valet", size: [46, 36, 66], color: WALNUT, accentColor: BRASS, finish: { main: "walnut" }, fills: true, topShare: 0.97, note: `${TRAY_TOP} A drawer below, and a shelf for shoes. Main colour is the table, accent the knob.` },
  { kind: "valetTableHanger", name: "Valet table with a jacket hanger", group: "valet", size: [50, 46, 116], color: WALNUT, accentColor: BRASS, finish: { main: "walnut" }, fills: true, topShare: 0.58, note: `${TRAY_TOP} A hanger and trouser bar rise behind it, with rails for shoes. Main colour is the table, accent the rails and knob.` },
  { kind: "valetTableRound", name: "Round valet table", group: "valet", size: [42, 42, 60], color: OAK, accentColor: BRASS, finish: { main: "oak" }, round: true, topShare: 0.965, note: `${TRAY_TOP} A smaller tray underneath. Main colour is the trays, accent the stem.` },
  { kind: "valetChest", name: "Valet table with four drawers", group: "valet", size: [44, 38, 96], color: WALNUT, accentColor: BRASS, finish: { main: "walnut" }, fills: true, topShare: 0.98, note: `${TRAY_TOP} Four drawers for watches, ties and cufflinks, over a shelf for shoes. Main colour is the chest, accent the knobs and feet.` },
  { kind: "valetStand", name: "Valet stand", group: "valet", size: [46, 32, 112], color: WALNUT, accentColor: BRASS, fills: true, noTop: true, note: "Holds tomorrow's outfit. Main colour is the stand, accent the fittings." },
  { kind: "dressForm", name: "Tailor's dummy", group: "care", size: [40, 38, 160], color: "#ded3c0", accentColor: BLACK, finish: { main: "linen" }, round: true, noTop: true, note: "Main colour is the body, accent the stand." },
  { kind: "laundryBasket", name: "Laundry basket, two sections", group: "care", size: [62, 38, 60], color: "#c2a06c", accentColor: "#efe9dc", finish: { main: "rattan" }, note: "Main colour is the basket, accent the lids." },
  { kind: "steamer", name: "Clothes steamer", group: "care", size: [34, 36, 158], color: "#efeeea", accentColor: "#8d9094", fills: true, noTop: true, note: "Main colour is the steamer, accent the pole." },
  { kind: "ironingBoard", name: "Ironing board", group: "care", size: [128, 38, 92], color: "#8fa3b0", accentColor: "#d4d6d7", note: "Main colour is the cover, accent the legs." },
];

export const DRESSING_BY_KIND = Object.fromEntries(DRESSING.map((d) => [d.kind, d])) as Record<DressingKind, DressingDef>;

export const dressingPresets = () =>
  DRESSING.map((d) => {
    const params: ProceduralParams = { dressing: d.kind, ...(d.wallAtCm ? { mount: "wall" as const } : {}), ...(d.round ? { shape: "round" as const } : {}) };
    return {
      id: `dressing-${d.kind}`,
      name: d.name,
      category: "dressingRoom" as const,
      widthCm: d.size[0],
      depthCm: d.size[1],
      heightCm: d.size[2],
      elevationCm: d.wallAtCm ?? 0,
      color: d.color,
      accentColor: d.accentColor,
      params,
      ...(d.finish ? { finish: d.finish } : {}),
    };
  });

export const VALET_KINDS = ["valetTable", "valetTableHanger", "valetTableRound", "valetChest"] as const satisfies readonly DressingKind[];
export type ValetKind = (typeof VALET_KINDS)[number];
export const isValet = (kind: DressingKind | undefined): kind is ValetKind => VALET_KINDS.some((k) => k === kind);
/** Where things stand on a piece, as a share of its height. */
export const topShareOf = (kind: DressingKind) => DRESSING_BY_KIND[kind].topShare ?? 1;

type Piece = Pick<FurniturePlacement, "category" | "params">;

/** What a dressing room piece is; null for everything else. */
export const dressingDef = (p: Piece): DressingDef | null => (p.category === "dressingRoom" ? DRESSING_BY_KIND[p.params.dressing ?? "shoeRack"] ?? null : null);

export const WALK_IN_UNITS = DRESSING.filter((d) => d.group === "walkIn");

/* ---------------------------------- Shelves --------------------------------- */

const SHELVED = new Set<DressingKind>([...WALK_IN_UNITS.map((d) => d.kind), "shoeRack"]);

/** Does it have shelves that things can stand on, not just a top? */
export const hasDressingShelves = (p: Piece): boolean => {
  const d = dressingDef(p);
  return !!d && SHELVED.has(d.kind);
};

/** Drawn at its size to the centimetre, so never stretched to fit: shelves (things stand on them) and wall rails (which are short when nothing hangs on them). */
export const isDrawnExact = (p: Piece): boolean => hasDressingShelves(p) || !!dressingDef(p)?.wallAtCm;

export interface DressingLayout extends ShelvingLayout {
  /** Clothes rails: height of the rail, and of the board the clothes hang down towards. */
  rails: Array<{ y: number; floor: number }>;
  /** Drawer fronts, bottom to top. */
  drawers: Array<{ y0: number; y1: number }>;
  /** Side and shelf thickness. */
  t: number;
}

/** Room left for shoes under the clothes in a long hanging unit. */
export const CLEAR_UNDER_COATS = 22;

/** Walk-in units and the shoe rack: where the boards are, for the model, the plan and standing things on them. */
export function dressingShelving(p: Pick<FurniturePlacement, "category" | "params" | "widthCm" | "depthCm" | "heightCm">): DressingLayout {
  const kind = dressingDef(p)?.kind ?? "shoeRack";
  const w = p.widthCm;
  const d = p.depthCm;
  const h = p.heightCm;
  const full = { x0: -w / 2, x1: w / 2, z0: -d / 2, z1: d / 2 };
  const boards: Board[] = [];
  const panels: Board[] = [];
  const spaces: ShelfSpace[] = [];
  const rails: DressingLayout["rails"] = [];
  const drawers: DressingLayout["drawers"] = [];
  const t = Math.min(2, w * 0.06, h * 0.03);
  if (kind === "shoeRack") {
    const n = Math.max(2, Math.min(6, Math.round(h / 21)));
    for (let i = 0; i < n; i++) {
      const y1 = 9 + (i * (h - 9)) / (n - 1);
      boards.push({ ...full, x0: full.x0 + 2, x1: full.x1 - 2, y0: y1 - t, y1 });
    }
    boards.forEach((b, i) => spaces.push({ x0: b.x0, x1: b.x1, z0: b.z0, z1: b.z1, row: i, y: b.y1, clear: boards[i + 1] ? boards[i + 1].y0 - b.y1 : Infinity }));
    return { boards, panels, spaces, rows: n, cupboardH: 0, rails, drawers, t };
  }
  const plinth = Math.min(7, h * 0.05);
  const back = 0.8;
  const inner = { x0: -w / 2 + t, x1: w / 2 - t, z0: -d / 2 + back, z1: d / 2 - 1 };
  panels.push(
    { ...full, x1: -w / 2 + t, y0: 0, y1: h },
    { ...full, x0: w / 2 - t, y0: 0, y1: h },
    { ...full, x0: inner.x0, x1: inner.x1, z1: -d / 2 + back, y0: 0, y1: h },
    { ...inner, z0: d / 2 - 4, z1: d / 2 - 3, y0: 0, y1: plinth },
  );
  /** Tops of the boards inside, lowest first; the lid of the unit comes last. */
  let tops: number[];
  const from = plinth + t;
  const even = (y0: number, n: number) => Array.from({ length: n }, (_, i) => y0 + (i * (h - y0)) / n);
  if (kind === "unitLong" || kind === "unitDouble") {
    const hat = h - Math.min(34, h * 0.16);
    tops = [from, hat];
    if (kind === "unitLong") rails.push({ y: hat - t - 5, floor: from });
    else {
      const mid = from + (hat - from) / 2;
      rails.push({ y: hat - t - 5, floor: mid }, { y: mid - 5, floor: from });
    }
  } else if (kind === "unitDrawers") {
    const n = 4;
    const top = Math.min(96, h * 0.44);
    for (let i = 0; i < n; i++) drawers.push({ y0: plinth + (i * (top - plinth)) / n, y1: plinth + ((i + 1) * (top - plinth)) / n });
    tops = even(top + t, 3);
  } else {
    tops = even(from, Math.max(3, Math.round((h - from) / (kind === "unitShoes" ? 26 : 40))));
  }
  for (const y1 of [...tops, h]) boards.push({ ...inner, y0: y1 - t, y1 });
  tops.forEach((y, row) => spaces.push({ ...inner, row, y, clear: (tops[row + 1] ?? h) - t - y }));
  // under a full rail there is only the room the clothes leave
  if (p.params.filled !== false) rails.forEach((r) => spaces.forEach((s) => { if (s.y === r.floor) s.clear = Math.min(s.clear, kind === "unitLong" ? CLEAR_UNDER_COATS : 6); }));
  spaces.push({ ...full, row: tops.length, y: h, clear: Infinity });
  return { boards, panels, spaces, rows: tops.length + 1, cupboardH: 0, rails, drawers, t };
}

/* -------------------------------- Accessories ------------------------------- */

/** Home items that belong in the dressing room list rather than the home items one. */
export const DRESSING_DECOR = ["heels", "trainers", "ankleBoots", "handbag", "hat", "hatBoxes", "shoeBoxes", "suitcases", "foldedClothes", "jewelleryBox", "necklaceStand", "watchBox", "perfume", "makeupBrushes", "makeupOrganiser", "vanityMirror", "hairDryer"] as const satisfies readonly DecorKind[];
export type DressingDecor = (typeof DRESSING_DECOR)[number];

/* -------------------------------- The Add menu ------------------------------ */

/** Pieces already in the app that a dressing room wants too, offered in its list as well as in their own. */
const ALSO = {
  walkIn: ["wardrobe-rail"],
  mirrors: ["dressing-table", "dressing-table-lights", "dressing-table-plain", ...(["hollywood", "french", "deco", "curved", "scandi", "floating", "liftUp", "kidney", "shelves", "steel"] as const).map((d) => `dressing-table-${d}` as const), "dressing-stool", "mirror-leaning", "mirror-arch-leaning"],
} as const;

/** The Dressing room list in the Add menu, under headings. */
export function dressingGroups<T extends { id: string; category: string; params: ProceduralParams }>(presets: T[]): Array<{ label: string; items: T[] }> {
  const of = (g: DressingDef["group"]) => presets.filter((p) => p.category === "dressingRoom" && DRESSING_BY_KIND[p.params.dressing!]?.group === g);
  const ids = (list: readonly string[]) => list.flatMap((id) => presets.find((p) => p.id === id) ?? []);
  const decor = (list: readonly DressingDecor[]) => list.flatMap((k) => presets.find((p) => p.category === "decoration" && p.params.decor === k) ?? []);
  return [
    { label: "Walk-in units", items: [...of("walkIn"), ...ids(ALSO.walkIn)] },
    { label: "Islands, racks and rails", items: of("storage") },
    { label: "Dressing tables and mirrors", items: ids(ALSO.mirrors) },
    { label: "Seats", items: of("seating") },
    { label: "Valet tables and stands", items: of("valet") },
    { label: "Clothes care", items: of("care") },
    { label: "Shoes, bags and clothes", items: decor(DRESSING_DECOR.slice(0, 9)) },
    { label: "Jewellery and make-up", items: decor(DRESSING_DECOR.slice(9)) },
  ].filter((g) => g.items.length > 0);
}

const NAME_HINTS: Array<[RegExp, DressingKind]> = [
  [/dressing (room )?island|wardrobe island|closet island/i, "island"],
  [/shoe rack|shoe stand/i, "shoeRack"],
  [/peg rail|coat rack|hook rail/i, "pegRail"],
  [/wall.?mounted (clothes|hanging|garment) rail/i, "wallRail"],
  [/jewell?e?ry (cabinet|armoire)/i, "jewelleryCabinet"],
  [/(coat|hat) stand/i, "coatStand"],
  [/valet.*(hanger|jacket)/i, "valetTableHanger"],
  [/round valet/i, "valetTableRound"],
  [/valet (chest|drawers)|valet.*(four|4) drawers/i, "valetChest"],
  [/valet.*table/i, "valetTable"],
  [/valet/i, "valetStand"],
  [/dress form|tailor.?s dummy|mannequin/i, "dressForm"],
  [/laundry|linen basket/i, "laundryBasket"],
  [/steamer/i, "steamer"],
  [/ironing board/i, "ironingBoard"],
];

/** Best guess at which dressing room piece an imported product is, from its name. */
export const guessDressing = (name: string): DressingKind | undefined => NAME_HINTS.find(([re]) => re.test(name))?.[1];

import { mediaWallLayout, mediaWallShelving } from "./mediaWall";
import type { DecorKind, FurniturePlacement, SpaceContents, StoredThing } from "../types";
import { cabinetLayout, archRise } from "./cabinets";
import { dressingDef, dressingShelving, hasDressingShelves } from "./dressing";
import { KEEPING_BOXES } from "./littleBoxes";
import { openTableSpaces, tableDef } from "./dressingTable";
import { garageLayout, isGarage } from "./garage";
import { householdDef } from "./household";
import { bookcaseKind, isShelving, rowNames, shelvingLayout, type ShelfSpace } from "./shelving";
import { STUFF_BY_KIND, type StuffPlace } from "./stuff";
import { BOARD, drawerIsOpen, isHollow, isKitchenUnit, isUnit, shelvesIn, unitLayout } from "./units";
import { WARDROBE_T, seesThrough, bayInside, drawerColumns, openRail, runToPiece, wardrobeLayout } from "./wardrobe";

/**
 * What is kept in storage furniture. Every shelf, rail and drawer of a piece is
 * a StorageSpace with a key; params.contents holds a label and things for each.
 * The 3D model draws the things (viewport/furniture/storage), and a person's
 * own pieces can stand on the shelves behind the doors (geometry/shelves.ts).
 */
export interface StorageSpace {
  key: string;
  /** "Left · Rail", "Top drawer". */
  name: string;
  kind: StuffPlace;
  /** Where things go, in the frame of the run it is in (or the piece). A rail's y is what the clothes hang down to. */
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  y: number;
  /** Room above y; for a rail, up to the rail. */
  clear: number;
  /** Corner wardrobes: the arm it is in. */
  run?: { cx: number; cz: number; yaw: number };
  /** Things in it are drawn (a drawer that never opens in 3D only has its label). */
  drawn: boolean;
  /** What it holds can be seen as the piece is now. */
  visible: boolean;
}

type Piece = Pick<FurniturePlacement, "category" | "params" | "widthCm" | "depthCm" | "heightCm"> & Partial<Pick<FurniturePlacement, "modelKind">>;

/** The key for a label on the whole piece. */
export const WHOLE = "all";

const across = (i: number, n: number) => (n === 1 ? "" : n === 2 ? ["Left", "Right"][i] : n === 3 ? ["Left", "Middle", "Right"][i] : `Section ${i + 1}`);
const upwards = (i: number, n: number, what: string) => (n === 1 ? what[0].toUpperCase() + what.slice(1) : i === 0 ? `Bottom ${what}` : i === n - 1 ? `Top ${what}` : n === 3 ? `Middle ${what}` : `${what[0].toUpperCase() + what.slice(1)} ${i + 1} from the bottom`);
const join = (...parts: string[]) => {
  const said = parts.filter(Boolean);
  return said.map((s, i) => (i ? s[0].toLowerCase() + s.slice(1) : s)).join(", ");
};

function wardrobeSpaces(p: Piece): StorageSpace[] {
  const lay = wardrobeLayout(p);
  const out: StorageSpace[] = [];
  if (lay.doors === "open") {
    const r = openRail(p);
    const at = { x0: r.x0, x1: r.x1, z0: r.z0, z1: r.z1, drawn: true, visible: true };
    return [
      { ...at, key: "rail", name: "Rail", kind: "rail", y: r.y0 + 6, clear: r.rail - r.y0 - 6 },
      { ...at, key: "floor", name: "Shelf under the rail", kind: "shelf", y: r.y0, clear: 34, z0: r.z0 + 2, z1: r.z1 - 2 },
    ];
  }
  const t = WARDROBE_T;
  const drawers = lay.runs.flatMap((run, r) => drawerColumns(run).flatMap((_, c) => Array.from({ length: lay.drawerCount }, (_, i) => `r${r}d${i}c${c}`)));
  lay.runs.forEach((run, r) => {
    const frame = { cx: run.cx, cz: run.cz, yaw: run.yaw };
    const arm = lay.runs.length > 1 ? ["Back", "Side"][r] : "";
    const zB = -run.depth / 2;
    const zF = zB + run.carcassDepth;
    const seen = run.doors.some((d) => d.open || seesThrough(d.style));
    run.bays.forEach((b, i) => {
      const where = join(arm, across(i, run.bays.length));
      const base = { run: frame, x0: b.x0 + (i === 0 ? t : t / 2), x1: b.x1 - (i === run.bays.length - 1 ? t : t / 2), z0: zB + t, z1: zF - 1, drawn: true, visible: seen };
      if (base.x1 - base.x0 < 8) return;
      const y0 = lay.doorY0 + t;
      const key = `r${r}b${i}`;
      const inside = bayInside(y0, lay.doorY1 - t, b.fill, p.params.noShelves?.includes(key));
      const shelves = inside.shelves.map((s, j): StorageSpace => ({ ...base, key: s.name === "shelf" ? `${key}s${j}` : key + s.name, name: join(where, s.name === "floor" ? "Under the rail" : s.name === "top" ? "Top shelf" : upwards(j, inside.shelves.length, "shelf")), kind: "shelf", y: s.y, clear: s.clear })).reverse();
      out.push(...shelves.filter((s) => s.y > y0));
      if (inside.rail !== null) out.push({ ...base, key: `${key}rail`, name: join(where, "Rail"), kind: "rail", y: y0 + 6, clear: inside.rail - y0 - 6 });
      out.push(...shelves.filter((s) => s.y <= y0));
    });
    const cols = drawerColumns(run);
    for (let i = lay.drawerCount - 1; i >= 0; i--)
      cols.forEach((c, k) => {
        const key = `r${r}d${i}c${k}`;
        out.push({ key, name: join(arm, across(k, cols.length), upwards(i, lay.drawerCount, "drawer")), kind: "drawer", run: frame, x0: c.x0 + 3, x1: c.x1 - 3, z0: zB + 3, z1: zF - 1, y: lay.baseH + i * lay.drawerH + 3, clear: lay.drawerH - 5, drawn: true, visible: drawerIsOpen(p, key, drawers, true) });
      });
  });
  return out;
}

/** Half the thickness of a steel frame where its tubes meet, as CabinetModel draws it. */
export const STEEL_JOINT = 1.35;

function cabinetSpaces(p: Piece): StorageSpace[] {
  const lay = cabinetLayout(p);
  const w = p.widthCm;
  const zB = -p.depthCm / 2;
  const out: StorageSpace[] = [];
  // a steel frame: the top row is open, the fronts below it don't open in 3D
  if (lay.grid) {
    const { cols, rows } = lay.grid;
    const y0 = Math.max(STEEL_JOINT, lay.baseH);
    const step = (p.heightCm - STEEL_JOINT - y0) / rows;
    const cell = (i: number) => ({ col: i % cols, y: y0 + Math.floor(i / cols) * step + 0.5, clear: step - 2 });
    const of = (c: { x0: number; x1: number }) => ({ x0: c.x0 + 2.5, x1: c.x1 - 2.5, z0: zB + 2.5, z1: p.depthCm / 2 - 4 });
    const n = lay.drawers.length;
    lay.bays.forEach((b, i) => {
      const { col, y, clear } = cell(n + i);
      out.push({ ...of(b), key: `b${i}`, name: join(across(col, cols), "Open shelf"), kind: "shelf", y, clear, drawn: true, visible: true });
    });
    for (let r = n / cols - 1; r >= 0; r--)
      for (let c = 0; c < cols; c++) {
        const { col, y, clear } = cell(r * cols + c);
        out.push({ ...of(lay.drawers[c]), key: `d${r * cols + c}`, name: join(across(col, cols), upwards(r, n / cols, "drawer")), kind: "drawer", y, clear, drawn: false, visible: false });
      }
    return out;
  }
  const top = lay.kind === "arched" ? p.heightCm - archRise(p) : lay.curve ? lay.doorY1 : lay.doorY1 - 1.8;
  const n = lay.shelves.length;
  // an open middle has shelves of its own, on show whether or not the doors are open
  const [bay] = lay.bays;
  const parts = bay
    ? [
        { at: "s", name: "Left", x0: -w / 2 + 2, x1: bay.x0 - 0.5, visible: lay.showInside },
        { at: "m", name: "Open middle", x0: bay.x0 + 2, x1: bay.x1 - 2, visible: true },
        { at: "r", name: "Right", x0: bay.x1 + 0.5, x1: w / 2 - 2, visible: lay.showInside },
      ]
    : [{ at: "s", name: "", x0: -w / 2 + lay.curve + 2, x1: w / 2 - lay.curve - 2, visible: lay.showInside }];
  for (const part of parts)
    for (let i = n - 1; i >= 0; i--) {
      const y = lay.shelves[i];
      // the space under an arch is as wide as the arch half way up what stands there
      const arch = lay.kind === "arched" && i === n - 1 && y > top - 1;
      const next = lay.shelves[i + 1];
      const clear = arch ? Math.max(6, archRise(p) * 0.6) : (next !== undefined ? next - 1.4 : top) - y;
      const x = arch ? { x0: -w * 0.32, x1: w * 0.32 } : { x0: part.x0, x1: part.x1 };
      out.push({ ...x, key: `${part.at}${i}`, name: join(part.name, upwards(i, n, "shelf")), kind: "shelf", z0: zB + 1.8, z1: lay.zF - 1.5, y, clear, drawn: true, visible: part.visible });
    }
  const rows = [...new Set(lay.drawers.map((d) => d.y0))];
  const cols = rows.length ? lay.drawers.length / rows.length : 0;
  const keys = lay.drawers.map((_, i) => `d${i}`);
  const what = lay.kind === "shoe" ? "flap" : "drawer";
  for (let r = rows.length - 1; r >= 0; r--)
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      const d = lay.drawers[i];
      out.push({ key: keys[i], name: join(across(c, cols), upwards(r, rows.length, what)), kind: lay.kind === "shoe" ? "shelf" : "drawer", x0: d.x0 + 3, x1: d.x1 - 3, z0: zB + 3, z1: lay.zF - 1, y: d.y0 + 3, clear: d.y1 - d.y0 - 5, drawn: true, visible: drawerIsOpen(p, keys[i], keys, lay.doors.length > 0) });
    }
  return out;
}

function unitSpaces(p: Piece): StorageSpace[] {
  const lay = unitLayout(p);
  const out: StorageSpace[] = [];
  const rowsOf = (col: number) => [...new Set(lay.cells.filter((c) => c.col === col && c.kind !== "solid").map((c) => c.row))].sort((a, b) => a - b);
  for (const c of [...lay.cells].sort((a, b) => a.col - b.col || b.row - a.row)) {
    if (c.kind === "solid") continue;
    // one wide part (a drawer over two doors) has no left or right
    const wide = c.x1 - c.x0 > p.widthCm - 3;
    const cols = isKitchenUnit(p) ? lay.cells.filter((o) => o.row === c.row && o.kind === c.kind).length : lay.columns;
    const where = wide ? "" : across(c.col, cols);
    const visible = isHollow(p, c, lay);
    const base = { x0: c.x0 + BOARD, x1: c.x1 - BOARD, z0: lay.zB + BOARD + 0.4, z1: lay.zF - 1.5, drawn: true, visible };
    if (c.kind === "drawer") {
      const rows = lay.cells.filter((o) => o.col === c.col && o.kind === "drawer").map((o) => o.row).sort((a, b) => a - b);
      out.push({ ...base, x0: base.x0 + 1.6, x1: base.x1 - 1.6, z0: lay.zB + 3.5, key: c.key, name: join(where, upwards(rows.indexOf(c.row), rows.length, "drawer")), kind: "drawer", y: c.y0 + BOARD + 1.3, clear: c.y1 - c.y0 - 2 * BOARD - 2 });
      continue;
    }
    const n = shelvesIn(p, c);
    const step = (c.y1 - c.y0) / n;
    // tall units and fridges have one cupboard over another
    const doors = rowsOf(c.col).filter((r) => lay.cells.some((o) => o.col === c.col && o.row === r && o.kind === "door"));
    const part = c.appliance === "fridge" ? "Fridge" : c.appliance === "freezer" ? "Freezer" : doors.length > 1 ? (doors.indexOf(c.row) === 0 ? "Lower cupboard" : "Upper cupboard") : "";
    for (let i = n - 1; i >= 0; i--) out.push({ ...base, key: `${c.key}s${i}`, name: join(part, where, upwards(i, n, "shelf")), kind: "shelf", y: c.y0 + i * step + BOARD / 2 + (i ? 0 : BOARD / 2), clear: step - BOARD * 1.5 });
  }
  return out;
}

/** The side shelves of a media wall. The alcove isn't storage: it is for the TV, or things of your own. */
function mediaWallSpaces(p: Piece): StorageSpace[] {
  const { spaces, names, keys, columns } = mediaWallShelving(p);
  const column = (s: (typeof spaces)[number]) => (columns.get(s)!.cols > 1 ? across(columns.get(s)!.col, columns.get(s)!.cols) : "");
  const open = spaces
    .filter((s) => keys.get(s) !== "alcove")
    .sort((a, b) => b.row - a.row || a.x0 - b.x0)
    .map((s) => ({ key: keys.get(s)!, name: join(s.x0 < 0 ? "Left" : "Right", names[s.row], column(s)), kind: "shelf", x0: s.x0 + 1, x1: s.x1 - 1, z0: s.z0, z1: s.z1, y: s.y, clear: s.clear, drawn: true, visible: true }) satisfies StorageSpace);
  // its cupboards and drawers stay shut in 3D
  const { fronts } = mediaWallLayout(p);
  const inPart = (part: string) => fronts.filter((f) => f.key.startsWith(part));
  const shut = [["left", "Left"], ["right", "Right"], ["low", ""]].flatMap(([part, name]) =>
    inPart(part).map((f, i, all): StorageSpace => ({ key: f.key, name: join(name || "Along the bottom", all.length > 1 ? across(i, all.length) : "", f.kind === "drawer" ? "drawer" : "cupboard"), kind: f.kind === "drawer" ? "drawer" : "shelf", x0: f.x0, x1: f.x1, z0: -p.depthCm / 2, z1: p.depthCm / 2, y: f.y0, clear: f.y1 - f.y0, drawn: false, visible: false })),
  );
  return [...open, ...shut];
}

const FRONT_NAMES = { door: "cupboard", glass: "glass cupboard", drawer: "drawer", drawers: "drawers", basket: "basket" };

function shelvingSpaces(p: Piece): StorageSpace[] {
  const lay = shelvingLayout(p);
  const names = rowNames(p);
  const out: StorageSpace[] = [];
  const inRow = (row: number) => lay.spaces.filter((s) => s.row === row);
  for (const s of [...lay.spaces].sort((a, b) => b.row - a.row || a.x0 - b.x0)) {
    const row = inRow(s.row);
    const col = row.indexOf(s);
    // doors, drawers and baskets stay shut in 3D; glass shows what is behind it
    const shut = !!s.front && s.front !== "glass";
    out.push({ key: `s${s.row}c${col}`, name: join(row.length > 1 ? across(col, row.length) : "", names[s.row], s.front ? FRONT_NAMES[s.front] : ""), kind: s.front === "drawer" || s.front === "drawers" ? "drawer" : "shelf", x0: s.x0 + 1, x1: s.x1 - 1, z0: s.z0, z1: s.z1 - (s.front ? 3 : 0), y: s.y, clear: Math.min(s.clear, 45), drawn: !shut, visible: !shut });
  }
  const rest = { x0: -p.widthCm / 2 + 2, x1: p.widthCm / 2 - 2, z0: -p.depthCm / 2, z1: p.depthCm / 2, drawn: false, visible: false };
  if (hasDressingShelves(p)) {
    const d = dressingShelving(p);
    const rails = d.rails.map((r, i): StorageSpace => ({ ...rest, x0: rest.x0 + 2, x1: rest.x1 - 2, drawn: true, visible: true, key: `rail${i}`, name: d.rails.length > 1 ? ["Top rail", "Lower rail"][i] : "Rail", kind: "rail", y: r.floor + 6, clear: r.y - r.floor - 6 }));
    const drawers = d.drawers.map((r, i): StorageSpace => ({ ...rest, key: `d${i}`, name: upwards(i, d.drawers.length, "drawer"), kind: "drawer", y: r.y0, clear: r.y1 - r.y0 })).reverse();
    return [...rails, ...out, ...drawers];
  }
  if (p.category === "bookcase" && bookcaseKind(p) === "cupboard") out.push({ ...rest, key: "cupboard", name: "Cupboard at the bottom", kind: "shelf", y: 4, clear: lay.cupboardH - 6 - (lay.baseH ?? 0) });
  return out;
}

/** Garage storage: open shelves and worktops, cupboards, lockers and drawers, and boxes that can only be labelled. */
function garageSpaces(p: Piece): StorageSpace[] {
  const lay = garageLayout(p);
  const keys = lay.fronts.filter((f) => f.kind === "drawer").map((f) => f.key);
  const doors = lay.fronts.some((f) => f.kind === "door");
  const seen = !!p.params.doorsOpen || seesThrough(p.params.doorStyle);
  return lay.spaces.map(({ behind, shut, clear, ...s }) => ({
    ...s,
    // a bike rack's or a chest's top has no shelf above it
    clear: Math.min(clear, s.kind === "rail" ? 180 : clear === Infinity ? 40 : 60),
    drawn: !shut,
    visible: shut ? false : s.kind === "drawer" ? drawerIsOpen(p, s.key, keys, doors) : !behind || seen,
  }));
}

/** Storage that stays shut in 3D: its parts can be labelled and listed. */
function closedSpaces(p: Piece): StorageSpace[] {
  const w = p.widthCm;
  const d = p.depthCm;
  const h = p.heightCm;
  const part = (key: string, name: string, kind: StuffPlace = "shelf", y = 0, top = h, x0 = -w / 2, x1 = w / 2): StorageSpace => ({ key, name, kind, x0, x1, z0: -d / 2, z1: d / 2, y, clear: top - y, drawn: false, visible: false });
  const stack = (n: number, y0: number, y1: number, x0?: number, x1?: number) => Array.from({ length: n }, (_, i) => part(`d${i}`, upwards(i, n, "drawer"), "drawer", y0 + ((y1 - y0) * i) / n, y0 + ((y1 - y0) * (i + 1)) / n, x0, x1)).reverse();
  switch (p.category) {
    case "desk": {
      const pedW = Math.min(42, w * 0.35);
      const side = p.params.pedestal ?? "none";
      return side === "none" ? [] : stack(3, 0, h - 4, side === "left" ? -w / 2 : w / 2 - pedW, side === "left" ? -w / 2 + pedW : w / 2);
    }
    case "dressingTable":
      return [...openTableSpaces(p).map((s): StorageSpace => ({ ...s, kind: "shelf", drawn: true, visible: true })), ...(tableDef(p).holds ?? [["left", "Left drawer", "drawer"], ["right", "Right drawer", "drawer"]]).map(([key, name, kind]) => part(key, name, kind, h * 0.4, h * 0.6, key === "right" ? 0 : -w / 2, key === "left" ? 0 : w / 2))];
    case "bed":
      return (p.params.bedBase ?? "frame") === "drawers"
        ? (["left", "right"] as const).flatMap((s) => (["head", "foot"] as const).map((e) => part(`${s}-${e}`, `${s === "left" ? "Left" : "Right"} drawer, ${e} end`, "drawer", 5, 30, s === "left" ? -w / 2 : 0, s === "left" ? 0 : w / 2)))
        : [part("under", "Under the bed", "shelf", 0, 20)];
    case "mirrorCabinet":
      return [part("inside", "Behind the mirror")];
    case "bathroomSink":
      return p.params.basin === "vanity" || p.params.basin === "wallVanity" ? [part("inside", "Cupboard under the basin")] : [];
    case "appliance":
      if (p.params.appliance === "wineCooler") return [part("inside", "Bottles")];
      if (p.params.kitchenDesign === "retroSmall") return [part("fridge", "Fridge")];
      return p.params.appliance === "fridgeFreezer" ? [part("fridge", "Fridge", "shelf", h * 0.6, h), part("freezer", "Freezer", "shelf", 0, h * 0.6)] : [];
    case "staircase":
      return p.params.understairs === "cupboard" ? [part("inside", "Cupboard under the stairs", "shelf", 0, h * 0.35)] : [];
    case "dressingRoom": {
      const kind = dressingDef(p)?.kind;
      if (kind === "island") return [part("tray", "Tray under the glass", "drawer", h * 0.86, h), ...stack(3, 7, h * 0.86)];
      if (kind === "jewelleryCabinet" || kind === "ottoman") return [part("inside", "Inside")];
      if (kind === "valetTable") return [part("d0", "Drawer", "drawer", h * 0.8, h * 0.95)];
      if (kind === "valetTableHanger") return [part("d0", "Drawer", "drawer", h * 0.46, h * 0.57)];
      if (kind === "valetChest") return stack(4, h * 0.26, h * 0.96);
      if (kind === "laundryBasket") return [part("left", "Left side", "shelf", 0, h, -w / 2, 0), part("right", "Right side", "shelf", 0, h, 0, w / 2)];
      return [];
    }
    case "household":
      switch (householdDef(p)?.kind) {
        case "filingCabinet":
          return stack(Math.max(2, Math.round(h / 34)), 3, h - 2);
        case "changingUnit":
          return [...stack(3, 7, h - 12)].flatMap((s) => [
            { ...s, key: `${s.key}l`, name: `Left, ${s.name.toLowerCase()}`, x1: 0 },
            { ...s, key: `${s.key}r`, name: `Right, ${s.name.toLowerCase()}`, x0: 0 },
          ]);
        case "toyStorage": {
          const rows = Math.max(2, Math.round(h / 31));
          return Array.from({ length: rows }, (_, r) => rows - 1 - r).flatMap((r) => [0, 1, 2].map((c) => part(`b${r}c${c}`, join(across(c, 3), upwards(r, rows, "box")), "drawer", 4 + ((h - 4) * r) / rows, 4 + ((h - 4) * (r + 1)) / rows, -w / 2 + (w * c) / 3, -w / 2 + (w * (c + 1)) / 3)));
        }
        case "kitchenTrolley":
        case "drinksTrolley":
          return [part("top", "Top", "shelf", h * 0.6, h), part("bottom", "Bottom shelf", "shelf", 0, h * 0.5)];
        case "islandShaker":
        case "islandWaterfall":
        case "islandFarmhouse":
        case "islandCurved":
          return [part("left", "Left cupboards", "shelf", 0, h - 4, -w / 2, 0), part("right", "Right cupboards", "shelf", 0, h - 4, 0, w / 2)];
        case "butcherBlock":
          return [part("inside", "Shelf underneath")];
        case "wineRack":
          return [part("inside", "Bottles")];
        default:
          return [];
      }
    case "decoration":
      return p.params.decor && KEEPS_THINGS.includes(p.params.decor) ? [part("inside", "Inside")] : [];
    default:
      return [];
  }
}

/** Home items that things are kept in: they get a label. */
const KEEPS_THINGS: DecorKind[] = ["basket", "hatBoxes", "shoeBoxes", "jewelleryBox", "watchBox", ...KEEPING_BOXES];

/** Every part of a piece that something can be kept in, top left first. Empty for things that aren't storage. */
export function storageSpaces(p: Piece): StorageSpace[] {
  const inside = partsInside(p);
  return inside.length ? [...onTopSpaces(p), ...inside] : inside;
}

/** The start of the key of a piece's own top. (Shelving has its top among its shelves.) */
const ON_TOP = "ontop";
export const isOnTop = (key: string) => key.startsWith(ON_TOP);

/** Closed storage with a flat top at its full height. */
const FLAT_TOPS: string[] = ["filingCabinet", "toyStorage", "islandShaker", "islandWaterfall", "islandFarmhouse", "islandCurved"];

/** The top of a piece that is closed below it. A kitchen base unit has a worktop over it, and that is a piece of its own. */
function onTopSpaces(p: Piece): StorageSpace[] {
  const top = (key: string, name: string, x0 = -p.widthCm / 2, x1 = p.widthCm / 2, depth = p.depthCm, run?: StorageSpace["run"]): StorageSpace => ({ key, name, kind: "shelf", x0: x0 + 1, x1: x1 - 1, z0: -depth / 2 + 1, z1: depth / 2 - 2, y: p.heightCm, clear: 45, run, drawn: true, visible: true });
  const whole = [top(ON_TOP, "On top")];
  if (p.category === "wardrobe") {
    if (p.params.wardrobeDoors === "open") return [];
    if (p.modelKind === "manufacturer") return whole;
    const { runs } = wardrobeLayout(p);
    return runs.map((r, i) => top(i ? `${ON_TOP}${i}` : ON_TOP, join(runs.length > 1 ? ["Back", "Side"][i] : "", "On top"), Math.min(...r.bays.map((b) => b.x0)), Math.max(...r.bays.map((b) => b.x1)), r.depth, { cx: r.cx, cz: r.cz, yaw: r.yaw }));
  }
  if (p.category === "cabinet") {
    if (p.params.cabinet === "arched") return [];
    const { curve } = cabinetLayout(p);
    return [top(ON_TOP, "On top", -p.widthCm / 2 + curve * 0.5, p.widthCm / 2 - curve * 0.5)];
  }
  if (isUnit(p)) return p.category === "kitchenBase" ? [] : whole;
  if (p.category === "appliance") return p.params.appliance === "fridgeFreezer" || p.params.appliance === "wineCooler" ? whole : [];
  if (p.category === "dressingRoom") return dressingDef(p)?.kind === "island" ? whole : [];
  if (p.category === "household") return FLAT_TOPS.includes(householdDef(p)?.kind ?? "") ? whole : [];
  return [];
}

function partsInside(p: Piece): StorageSpace[] {
  // a shop's own 3D file has no doors we can open: one place to say what is in it
  if (p.modelKind === "manufacturer") {
    const holds = p.category === "wardrobe" || p.category === "cabinet" || isUnit(p) || isShelving(p) || isGarage(p) || closedSpaces(p).length > 0;
    return holds ? [{ key: "inside", name: "Inside", kind: "shelf", x0: -p.widthCm / 2, x1: p.widthCm / 2, z0: -p.depthCm / 2, z1: p.depthCm / 2, y: 0, clear: p.heightCm, drawn: false, visible: false }] : [];
  }
  if (p.category === "wardrobe") return wardrobeSpaces(p);
  if (p.category === "cabinet") return cabinetSpaces(p);
  if (isUnit(p)) return unitSpaces(p);
  if (isGarage(p)) return garageSpaces(p);
  if (p.category === "mediaWall") return mediaWallSpaces(p);
  if (isShelving(p)) return shelvingSpaces(p);
  return closedSpaces(p);
}

/** Do its doors or drawers open in 3D? */
export function canOpen(p: Piece): boolean {
  if (p.modelKind === "manufacturer") return false;
  if (p.category === "wardrobe") return p.params.wardrobeDoors !== "open";
  if (p.category === "cabinet") return p.params.cabinet !== "modular";
  if (isGarage(p)) return garageLayout(p).fronts.length > 0;
  return isUnit(p) && unitLayout(p).cells.some((c) => c.kind === "door" || c.kind === "drawer");
}

/** Shelves behind doors (or in an open space of a unit) where a person's own things can stand, in the piece's frame, lowest first. */
export function insideShelves(p: Piece): Array<ShelfSpace & { key: string; name: string }> {
  if (isShelving(p) || p.modelKind === "manufacturer" || !(p.category === "wardrobe" || p.category === "cabinet" || isUnit(p)) || (p.category === "cabinet" && p.params.cabinet === "shoe")) return [];
  return storageSpaces(p)
    .filter((s) => s.kind === "shelf" && !isOnTop(s.key))
    .sort((a, b) => a.y - b.y || a.x0 - b.x0)
    .map((s, row) => {
      const a = s.run ? runToPiece(s.run, s.x0, s.z0) : { x: s.x0, z: s.z0 };
      const b = s.run ? runToPiece(s.run, s.x1, s.z1) : { x: s.x1, z: s.z1 };
      return { key: s.key, name: s.name, row, y: s.y, clear: s.clear, x0: Math.min(a.x, b.x), x1: Math.max(a.x, b.x), z0: Math.min(a.z, b.z), z1: Math.max(a.z, b.z) };
    });
}

/* --------------------------------- Contents --------------------------------- */

export const contentsOf = (p: Pick<Piece, "params">, key: string): SpaceContents => p.params.contents?.[key] ?? {};

export const thingsIn = (p: Pick<Piece, "params">, key: string): StoredThing[] => (contentsOf(p, key).things ?? []).filter((t) => STUFF_BY_KIND[t.kind]);

/** Only holds what "Fill it for me" put there, and nobody has labelled it: nothing worth a tag. */
export const filledForThem = (p: Pick<Piece, "params">, key: string): boolean => !contentsOf(p, key).label?.trim() && thingsIn(p, key).length > 0 && thingsIn(p, key).every((t) => t.auto);

/** Has the person said what goes in any part of it? Then the ready-made clothes and crockery make way. What is on top doesn't count. */
export const hasThings = (p: Pick<Piece, "params">): boolean => Object.entries(p.params.contents ?? {}).some(([key, c]) => !isOnTop(key) && !!c.things?.length);

/** What a part holds, in words: its label, or else the things in it. */
export function labelFor(p: Pick<Piece, "params">, key: string): string {
  const label = contentsOf(p, key).label?.trim();
  if (label) return label;
  const names = [...new Set(thingsIn(p, key).map((t) => STUFF_BY_KIND[t.kind].label))];
  return names.map((n, i) => (i ? n[0].toLowerCase() + n.slice(1) : n)).join(", ");
}

/** Change what one part holds; a part left empty is dropped, and so is the list when nothing is left in it. */
export function withContents(p: Pick<Piece, "params">, key: string, patch: Partial<SpaceContents>): FurniturePlacement["params"] {
  const next: SpaceContents = { ...contentsOf(p, key), ...patch };
  const contents = { ...(p.params.contents ?? {}) };
  if (!next.label?.trim()) delete next.label;
  if (!next.things?.length) delete next.things;
  if (Object.keys(next).length) contents[key] = next;
  else delete contents[key];
  const { contents: _old, ...params } = p.params;
  void _old;
  return Object.keys(contents).length ? { ...params, contents } : params;
}

/** Labels and things in parts the piece no longer has (its drawers were taken away), so they aren't lost without a word. */
export const strays = (p: Piece): string[] => {
  const keys = new Set([WHOLE, ...storageSpaces(p).map((s) => s.key)]);
  return Object.keys(p.params.contents ?? {}).filter((k) => !keys.has(k) && labelFor(p, k) && !filledForThem(p, k));
};

/** What the button that opens it says it opens. */
export const opens = (p: Piece): "doors" | "drawers" | "flaps" => {
  if (p.category === "cabinet") return p.params.cabinet === "shoe" ? "flaps" : cabinetLayout(p).doors.length ? "doors" : "drawers";
  if (isGarage(p)) return garageLayout(p).fronts.some((f) => f.kind === "door") ? "doors" : "drawers";
  return isUnit(p) && !unitLayout(p).cells.some((c) => c.kind === "door") ? "drawers" : "doors";
};

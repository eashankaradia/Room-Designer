import type { FurnitureCategory, FurniturePlacement, PanelStyle, ProceduralParams, Room, SurfaceFinishId } from "../types";
import type { ShapeRoom } from "../geometry/shape";
import { CATEGORY_META } from "./catalog";
import { alongWallOf, onWallPos, wallFacedBy } from "../geometry/wallPlace";

/**
 * TV panels: a decorative backboard on the wall that a TV hangs on.
 *
 * A panel takes up a few centimetres in front of the wall, so whatever is
 * backed against the wall where the panel is (the TV, a picture, a sideboard
 * below) goes in front of it instead of being buried in it, and goes back to
 * the wall when the panel is taken away. Moving a panel takes what hangs on it
 * along. `settlePanels` keeps all of that true after any change.
 */

type Pose = Pick<FurniturePlacement, "xCm" | "zCm" | "rotationDeg" | "widthCm" | "depthCm" | "heightCm" | "elevationCm">;
export type Piece = Pose & Pick<FurniturePlacement, "id" | "category" | "params">;

const r1 = (v: number) => Math.round(v * 10) / 10;

export const isTvPanel = (p: Pick<FurniturePlacement, "category">) => p.category === "tvPanel";

/* ---------------------------------- design ---------------------------------- */

export const PANEL_STYLES: Array<{ id: PanelStyle; label: string; hint: string }> = [
  { id: "slats", label: "Slats", hint: "Raised strips with gaps between them" },
  { id: "fluted", label: "Fluted", hint: "Rounded ribs side by side" },
  { id: "slabs", label: "Slabs", hint: "Large sheets with thin joints, good for stone" },
  { id: "shaker", label: "Panelled", hint: "Framed panels" },
  { id: "padded", label: "Padded", hint: "Soft upholstered channels" },
  { id: "plain", label: "Plain", hint: "One smooth board" },
];

/** One-tap materials: colour and finish together. Everything stays editable under Colours & finishes. */
export interface PanelLook {
  id: string;
  label: string;
  color: string;
  accentColor: string;
  main: SurfaceFinishId;
}
export const PANEL_LOOKS: PanelLook[] = [
  { id: "oak", label: "Oak", color: "#c19a6b", accentColor: "#25211e", main: "oak" },
  { id: "walnut", label: "Walnut", color: "#6b4630", accentColor: "#1f1b19", main: "walnut" },
  { id: "smokedOak", label: "Smoked oak", color: "#4a3527", accentColor: "#191614", main: "darkOak" },
  { id: "black", label: "Black", color: "#2a2827", accentColor: "#141313", main: "ash" },
  { id: "marble", label: "White marble", color: "#efebe5", accentColor: "#b8934f", main: "marble" },
  { id: "darkMarble", label: "Dark marble", color: "#4b4a4c", accentColor: "#b8934f", main: "marble" },
  { id: "travertine", label: "Travertine", color: "#d8c7a8", accentColor: "#b7a27f", main: "travertine" },
  { id: "white", label: "White paint", color: "#f1eee8", accentColor: "#b5b0a6", main: "plain" },
  { id: "sage", label: "Sage paint", color: "#9aa38a", accentColor: "#5f6853", main: "plain" },
  { id: "navy", label: "Navy paint", color: "#2f3d52", accentColor: "#18202c", main: "plain" },
  { id: "boucle", label: "Cream bouclé", color: "#e6dccb", accentColor: "#8d7f6b", main: "boucle" },
  { id: "velvet", label: "Green velvet", color: "#47604f", accentColor: "#2c3a31", main: "velvet" },
];

/** Width of one strip, rib, slab or channel (cm), before it is stretched to fill the panel exactly. */
const PITCH: Record<PanelStyle, { fine: number; wide: number }> = {
  slats: { fine: 4, wide: 9 },
  fluted: { fine: 4, wide: 9 },
  slabs: { fine: 60, wide: 120 },
  shaker: { fine: 50, wide: 90 },
  padded: { fine: 14, wide: 28 },
  plain: { fine: 0, wide: 0 },
};

/** How many strips fit across `span`, and how wide each is with its gap, so the pattern always starts and ends on a full one. */
export function panelStrips(style: PanelStyle, wide: boolean, span: number): { count: number; pitch: number } {
  const want = PITCH[style][wide ? "wide" : "fine"];
  if (!want) return { count: 1, pitch: span };
  const count = Math.max(1, Math.min(400, Math.round(span / want)));
  return { count, pitch: span / count };
}

/* -------------------------------- in front of ------------------------------- */

/** Things that never go in front of a panel by themselves. */
const LEFT_ALONE = new Set<FurnitureCategory>(["tvPanel", "curtains", "person", "rug", "doormat", "staircase", "garden", "gardenArea", "gardenWall"]);
export const goesInFront = (p: Pick<FurniturePlacement, "category" | "params">) =>
  !LEFT_ALONE.has(p.category) && !p.params.hanging && !["pendant", "ceiling", "spot"].includes(p.params.lamp ?? "");

export const sameWay = (a: number, b: number) => Math.abs(((((a - b) % 360) + 540) % 360) - 180) < 1;

/** Unit vectors of a piece: along its width, and out of its front, in plan. */
export function frame(deg: number) {
  const r = (deg * Math.PI) / 180;
  return { ax: Math.cos(r), az: Math.sin(r), nx: -Math.sin(r), nz: Math.cos(r) };
}

/** Where `p` is on `panel`: across from its centre, and how far p's back is in front of the panel's back. Null when it faces another way or isn't over the panel. */
export function against(panel: Pose, p: Pose): { across: number; back: number } | null {
  if (!sameWay(panel.rotationDeg, p.rotationDeg)) return null;
  const f = frame(panel.rotationDeg);
  const dx = p.xCm - panel.xCm;
  const dz = p.zCm - panel.zCm;
  const across = dx * f.ax + dz * f.az;
  if (Math.abs(across) >= (panel.widthCm + p.widthCm) / 2 - 0.5) return null;
  if (p.elevationCm >= panel.elevationCm + panel.heightCm - 0.5 || panel.elevationCm >= p.elevationCm + p.heightCm - 0.5) return null;
  return { across, back: dx * f.nx + dz * f.nz - p.depthCm / 2 + panel.depthCm / 2 };
}

/** The panel a piece has its back against, if any. */
export function panelBehind<T extends Piece>(p: Piece, furniture: T[]): T | null {
  if (!goesInFront(p)) return null;
  let best: T | null = null;
  for (const o of furniture) {
    if (o.id === p.id || !isTvPanel(o)) continue;
    const a = against(o, p);
    if (a && Math.abs(a.back - o.depthCm) < 0.3 && (!best || o.depthCm > best.depthCm)) best = o;
  }
  return best;
}

/** How far a piece stands off the wall because of the panel behind it. */
export const panelDepthBehind = (p: Piece, furniture: Piece[]) => panelBehind(p, furniture)?.depthCm ?? 0;

/** Things hanging on a panel: over its middle, not standing on the floor. */
const hangsOn = (p: Piece, panel: Piece, furniture: Piece[]) => {
  const a = against(panel, p);
  const mid = p.elevationCm + p.heightCm / 2;
  return !!a && panelBehind(p, furniture)?.id === panel.id && p.elevationCm > 1 && Math.abs(a.across) <= panel.widthCm / 2 && mid >= panel.elevationCm && mid <= panel.elevationCm + panel.heightCm && isHung(p);
};
export const isHung = (p: Pick<FurniturePlacement, "category" | "params">) =>
  p.params.mount === "wall" || (p.category === "tv" ? p.params.tvMount === "wall" : p.category === "lighting" ? !["table", "floor"].includes(p.params.lamp ?? "") : !!CATEGORY_META[p.category].wallMounted && p.params.mount !== "leaning");

/** The TV hanging on a panel. */
export function tvOnPanel(panel: FurniturePlacement, furniture: FurniturePlacement[]) {
  return furniture.find((o) => o.category === "tv" && hangsOn(o, panel, furniture)) ?? null;
}

/** Where a piece goes so that no panel is buried in it: brought forward to the panel's front when its back is behind it. */
export function inFrontOfPanels<T extends { xCm: number; zCm: number }>(p: Piece, at: T, furniture: Piece[]): T {
  if (!goesInFront(p)) return at;
  let out = at;
  for (const o of furniture) {
    if (o.id === p.id || !isTvPanel(o)) continue;
    const a = against(o, { ...p, ...out });
    if (!a || a.back < -1.5 || a.back >= o.depthCm - 0.05) continue;
    out = moved(out, o.rotationDeg, o.depthCm - a.back);
  }
  return out;
}

const moved = <T extends { xCm: number; zCm: number }>(at: T, deg: number, by: number): T => {
  const f = frame(deg);
  return { ...at, xCm: r1(at.xCm + f.nx * by), zCm: r1(at.zCm + f.nz * by) };
};

export type Move = (all: FurniturePlacement[], id: string, to: Partial<FurniturePlacement>) => FurniturePlacement[];

/** Pieces hanging on a panel, moved the way the panel was moved (a shelf takes what is on it). Locked ones stay. */
function carryHung(before: FurniturePlacement[], after: FurniturePlacement[], id: string, move: Move): FurniturePlacement[] {
  const old = before.find((f) => f.id === id);
  const now = after.find((f) => f.id === id);
  if (!old || !now || !isTvPanel(old) || !isTvPanel(now)) return after;
  if (old.xCm === now.xCm && old.zCm === now.zCm && old.rotationDeg === now.rotationDeg && old.elevationCm === now.elevationCm) return after;
  const riders = new Set(before.filter((p) => p.id !== id && !p.locked && hangsOn(p, old, before)).map((p) => p.id));
  if (!riders.size) return after;
  const from = frame(old.rotationDeg);
  const to = frame(now.rotationDeg);
  return [...riders].reduce((all, rid) => {
    const p = all.find((f) => f.id === rid);
    if (!p) return all;
    const dx = p.xCm - old.xCm;
    const dz = p.zCm - old.zCm;
    const u = dx * from.ax + dz * from.az;
    const n = dx * from.nx + dz * from.nz;
    return move(all, rid, {
      xCm: r1(now.xCm + to.ax * u + to.nx * n),
      zCm: r1(now.zCm + to.az * u + to.nz * n),
      rotationDeg: r1((((p.rotationDeg + now.rotationDeg - old.rotationDeg) % 360) + 360) % 360),
      elevationCm: r1(Math.max(0, p.elevationCm + now.elevationCm - old.elevationCm)),
    });
  }, after);
}

/**
 * After a change to the furniture: things on a moved panel go with it
 * (`carryId`), what is now over a panel comes in front of it, and what was in
 * front of one that has gone, or was slid off it, goes back to the wall.
 * `move` applies a move, so things standing on a sideboard go with it.
 */
export function settlePanels(
  before: FurniturePlacement[],
  after: FurniturePlacement[],
  carryId?: string,
  move: Move = (all, id, to) => all.map((f) => (f.id === id ? { ...f, ...to } : f)),
): FurniturePlacement[] {
  if (before === after || !(before.some(isTvPanel) || after.some(isTvPanel))) return after;
  let out = carryId ? carryHung(before, after, carryId, move) : after;
  const was = new Map(before.map((f) => [f.id, f]));
  // from the floor up, so what stands on a sideboard has moved with it before its own turn comes
  for (const { id } of [...out].sort((a, b) => a.elevationCm - b.elevationCm)) {
    const cur = out.find((f) => f.id === id)!;
    if (!goesInFront(cur)) continue;
    let to = { xCm: cur.xCm, zCm: cur.zCm };
    const prev = was.get(id);
    const old = prev && panelBehind(prev, before);
    if (old && sameWay(cur.rotationDeg, old.rotationDeg)) {
      const f = frame(old.rotationDeg);
      const back = (cur.xCm - old.xCm) * f.nx + (cur.zCm - old.zCm) * f.nz - cur.depthCm / 2 + old.depthCm / 2;
      if (Math.abs(back - old.depthCm) < 0.3) to = moved(to, old.rotationDeg, -old.depthCm);
    }
    to = inFrontOfPanels(cur, to, out);
    if (Math.abs(to.xCm - cur.xCm) > 0.05 || Math.abs(to.zCm - cur.zCm) > 0.05) out = move(out, id, to);
  }
  return out;
}

/* ----------------------------------- sizes ---------------------------------- */

type RoomLike = ShapeRoom & Pick<Room, "ceilingHeightCm" | "furniture">;
export type PanelFit = "tv" | "unit" | "full" | "wall";

/** How far a panel reaches past the TV on each side when fitted to it. */
const AROUND_TV_CM = 30;
const UNITS = new Set<FurnitureCategory>(["tvUnit", "sideboard"]);

/** The TV unit or sideboard standing against the same wall, closest along it. */
export function unitOnWall(p: Pose, room: RoomLike): FurniturePlacement | null {
  const wall = wallFacedBy(room, p);
  const at = alongWallOf(wall, p);
  const units = room.furniture.filter((o) => UNITS.has(o.category) && wallFacedBy(room, o).id === wall.id && sameWay(o.rotationDeg, p.rotationDeg) && Math.abs(alongWallOf(wall, o) - at) < (o.widthCm + p.widthCm) / 2);
  return units.sort((a, b) => Math.abs(alongWallOf(wall, a) - at) - Math.abs(alongWallOf(wall, b) - at))[0] ?? null;
}

/**
 * Size and place a panel in one step: just round the TV, from the top of the TV
 * unit up to the ceiling, floor to ceiling at its own width, or the whole wall.
 * Null when there is nothing to fit it to.
 */
export function fitPanel(panel: Pose & Pick<FurniturePlacement, "id">, room: RoomLike, fit: PanelFit, tv?: FurniturePlacement | null): Partial<FurniturePlacement> | null {
  const anchor = tv ?? panel;
  const wall = wallFacedBy(room, anchor);
  const ceiling = room.ceilingHeightCm;
  let width = Math.min(panel.widthCm, wall.length);
  let along = alongWallOf(wall, anchor);
  let bottom = 0;
  let top = ceiling;
  if (fit === "tv") {
    if (!tv) return null;
    width = tv.widthCm + 2 * AROUND_TV_CM;
    bottom = Math.max(0, tv.elevationCm - AROUND_TV_CM);
    top = Math.min(ceiling, tv.elevationCm + tv.heightCm + AROUND_TV_CM);
    // stop at the top of the unit rather than going down behind it
    const unit = unitOnWall(tv, room);
    const unitTop = unit ? unit.elevationCm + unit.heightCm : 0;
    if (unit && unitTop <= tv.elevationCm) bottom = Math.max(bottom, unitTop);
  } else if (fit === "unit") {
    const unit = unitOnWall(anchor, room);
    if (!unit) return null;
    width = unit.widthCm;
    along = alongWallOf(wall, unit);
    bottom = unit.elevationCm + unit.heightCm;
  } else if (fit === "wall") {
    width = wall.length;
    along = wall.length / 2;
  }
  width = r1(Math.min(width, wall.length));
  const pos = onWallPos(wall, along, width, panel.depthCm);
  return { xCm: r1(pos.xCm), zCm: r1(pos.zCm), rotationDeg: pos.rotationDeg, widthCm: width, elevationCm: r1(bottom), heightCm: r1(top - bottom) };
}

/** Where a new panel goes: behind the wall TV if there is one, otherwise above the TV unit, otherwise as it is. */
export function placeNewPanel(panel: FurniturePlacement, room: RoomLike, tvId?: string): FurniturePlacement {
  const bare = (o: FurniturePlacement) => o.category === "tv" && o.params.tvMount === "wall" && !panelBehind(o, room.furniture);
  const tv = room.furniture.find((o) => o.id === tvId && bare(o)) ?? room.furniture.find(bare);
  if (tv) return { ...panel, ...fitPanel(panel, room, "tv", tv) };
  const unit = room.furniture.find((o) => UNITS.has(o.category) && !panelOver(o, room));
  if (unit) return { ...panel, ...fitPanel({ ...panel, xCm: unit.xCm, zCm: unit.zCm, rotationDeg: unit.rotationDeg }, room, "unit") };
  const top = Math.min(room.ceilingHeightCm, panel.elevationCm + panel.heightCm);
  return { ...panel, heightCm: r1(top - panel.elevationCm) };
}

const panelOver = (unit: FurniturePlacement, room: RoomLike) => room.furniture.some((o) => isTvPanel(o) && unitOnWall(o, room)?.id === unit.id);

/** The nearest panel with no other TV on it. */
export function freePanel(tv: Pick<FurniturePlacement, "id" | "xCm" | "zCm">, furniture: FurniturePlacement[]): FurniturePlacement | null {
  return (
    furniture
      .filter((o) => isTvPanel(o) && (tvOnPanel(o, furniture)?.id ?? tv.id) === tv.id)
      .sort((a, b) => Math.hypot(a.xCm - tv.xCm, a.zCm - tv.zCm) - Math.hypot(b.xCm - tv.xCm, b.zCm - tv.zCm))[0] ?? null
  );
}

export const panelStyleOf = (params: ProceduralParams): PanelStyle => params.panelStyle ?? "slats";

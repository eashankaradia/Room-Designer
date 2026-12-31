import { nanoid } from "nanoid";
import { isViewOnly } from "./share/viewOnly";
import { householdDef } from "./furniture/household";
import type { DesignContent, FurniturePlacement, HousePlacement, Mockup, PieceOption, Room, RoomDesign } from "./types";
import { currentUserId } from "./cloud/me";

/**
 * Room designs and piece options. Pure functions over a Room, so the store,
 * migrations and tests share one implementation. Nothing here ever changes a
 * room's dimensions or architecture.
 */

const stamp = () => new Date().toISOString();

export function contentOf(room: Pick<Room, keyof DesignContent>): DesignContent {
  return structuredClone({
    furniture: room.furniture,
    floorMaterial: room.floorMaterial,
    floorLaying: room.floorLaying,
    wallFinish: room.wallFinish,
    wallFinishes: room.wallFinishes,
    ceilingColor: room.ceilingColor,
    skirtingColor: room.skirtingColor,
    skirtingProfile: room.skirtingProfile,
    lighting: room.lighting,
    ...(room.boundary ? { boundary: room.boundary } : {}),
    ...(room.boundaries ? { boundaries: room.boundaries } : {}),
  });
}

function withContent(room: Room, c: DesignContent): Room {
  const x = structuredClone(c);
  return {
    ...room,
    furniture: x.furniture,
    floorMaterial: x.floorMaterial,
    floorLaying: x.floorLaying,
    wallFinish: x.wallFinish,
    wallFinishes: x.wallFinishes,
    ceilingColor: x.ceilingColor,
    skirtingColor: x.skirtingColor,
    skirtingProfile: x.skirtingProfile,
    lighting: x.lighting,
    ...(room.boundary || x.boundary ? { boundary: x.boundary } : {}),
    ...(room.boundaries || x.boundaries ? { boundaries: x.boundaries } : {}),
  };
}

/** The room's designs with the active one refreshed from what is on screen. */
export function syncedDesigns(room: Room): RoomDesign[] {
  return room.designs.map((d) => (d.id === room.activeDesignId ? { ...d, ...contentOf(room), updatedAt: stamp() } : d));
}

export const activeDesign = (room: Pick<Room, "designs" | "activeDesignId">) => room.designs.find((d) => d.id === room.activeDesignId) ?? room.designs[0];
export const baseDesign = (room: Pick<Room, "designs">) => room.designs.find((d) => d.isBase) ?? room.designs[0];

/** A design's content, current if it is the one on screen. */
export function designContent(room: Room, id: string): DesignContent | null {
  if (id === room.activeDesignId) return contentOf(room);
  const d = room.designs.find((x) => x.id === id);
  return d ? contentOf(d) : null;
}

/** The design after (or before) the one on screen, going round at the ends. */
export function neighbourDesign(room: Pick<Room, "designs" | "activeDesignId">, step: 1 | -1): RoomDesign | undefined {
  const i = room.designs.findIndex((d) => d.id === room.activeDesignId);
  const n = room.designs.length;
  return room.designs[(Math.max(i, 0) + step + n) % n];
}

export function switchDesign(room: Room, id: string): Room {
  if (id === room.activeDesignId) return room;
  const target = room.designs.find((d) => d.id === id);
  if (!target) return room;
  return { ...withContent(room, target), designs: syncedDesigns(room), activeDesignId: id };
}

/** Who is making a design, when signed in, so a household can tell each person's designs apart. */
function madeBy(): { createdBy?: string } {
  const id = currentUserId();
  return id ? { createdBy: id } : {};
}

export type DesignSource = "starter" | "current";

/**
 * Start a new design and switch to it. From the starter room it gets the
 * starter's finishes and the pieces you own; from the current design, a copy
 * of everything.
 */
export function addDesign(room: Room, name: string, from: DesignSource): { room: Room; id: string } {
  const designs = syncedDesigns(room);
  const source = from === "current" ? contentOf(room) : contentOf(designs.find((d) => d.isBase) ?? designs[0]);
  if (from === "starter") source.furniture = source.furniture.filter((f) => f.owned);
  const t = stamp();
  const design: RoomDesign = { id: nanoid(), name: name.trim() || `Design ${designs.length + 1}`, ...source, ...madeBy(), createdAt: t, updatedAt: t };
  return { room: { ...withContent(room, design), designs: [...designs, design], activeDesignId: design.id }, id: design.id };
}

export function renameDesign(room: Room, id: string, name: string): Room {
  return { ...room, designs: room.designs.map((d) => (d.id === id ? { ...d, name: name.trim() || d.name } : d)) };
}

/** Make a design the starter room (the one new designs start from). */
export function setStarter(room: Room, id: string): Room {
  return { ...room, designs: room.designs.map((d) => ({ ...d, isBase: d.id === id })) };
}

/** Delete a design. The starter and the last design can't be deleted. */
export function deleteDesign(room: Room, id: string): Room {
  const d = room.designs.find((x) => x.id === id);
  if (!d || d.isBase || room.designs.length < 2) return room;
  const next = id === room.activeDesignId ? switchDesign(room, (room.designs.find((x) => x.isBase) ?? room.designs.find((x) => x.id !== id))!.id) : room;
  return { ...next, designs: next.designs.filter((x) => x.id !== id) };
}

/**
 * Copy the pieces you own from the starter into the design on screen, in the
 * starter's positions, without touching the rest. Pieces already there (same
 * id) are left where you put them.
 */
export function addOwnedFromStarter(room: Room): Room {
  const base = baseDesign(room);
  if (!base || base.id === room.activeDesignId) return room;
  const have = new Set(room.furniture.map((f) => f.id));
  const extra = base.furniture.filter((f) => f.owned && !have.has(f.id));
  return extra.length ? { ...room, furniture: [...room.furniture, ...structuredClone(extra)] } : room;
}

/* ------------------------- Starter room = owned only ------------------------ */

/** People are figures, not furniture, so they never count as bought or not. */
const isItem = (f: FurniturePlacement) => f.category !== "person";

export const onStarter = (room: Pick<Room, "designs" | "activeDesignId">) => baseDesign(room)?.id === room.activeDesignId;

/** A piece added to the starter room is something you own. */
export function asAdded(room: Pick<Room, "designs" | "activeDesignId">, item: FurniturePlacement): FurniturePlacement {
  return onStarter(room) && isItem(item) ? { ...item, owned: true } : item;
}

/** Pieces in the starter room not marked as owned (rooms from before the rule, or a design made the starter). */
export function unownedInStarter(room: Room): FurniturePlacement[] {
  const furniture = onStarter(room) ? room.furniture : baseDesign(room)?.furniture ?? [];
  return furniture.filter((f) => isItem(f) && !f.owned);
}

function editStarter(room: Room, fn: (furniture: FurniturePlacement[]) => FurniturePlacement[]): Room {
  if (onStarter(room)) return { ...room, furniture: fn(room.furniture) };
  return { ...room, designs: room.designs.map((d) => (d.isBase ? { ...d, furniture: fn(d.furniture), updatedAt: stamp() } : d)) };
}

/** Say you own everything in the starter room. */
export function markStarterOwned(room: Room): Room {
  return editStarter(room, (fs) => fs.map((f) => (isItem(f) && !f.owned ? { ...f, owned: true } : f)));
}

/**
 * Keep the starter room to what you own: copy the whole starter, as it is,
 * into a new design (so nothing is lost), then take the pieces you don't own
 * out of the starter. Opens the new design.
 */
export function moveUnownedToNewDesign(room: Room, name: string): { room: Room; id: string } {
  const base = baseDesign(room);
  const synced = { ...room, designs: syncedDesigns(room) };
  const t = stamp();
  const design: RoomDesign = { id: nanoid(), name: name.trim() || `${base.name} ideas`, ...contentOf(synced.designs.find((d) => d.id === base.id)!), ...madeBy(), createdAt: t, updatedAt: t };
  const designs = synced.designs.map((d) => (d.id === base.id ? { ...d, furniture: d.furniture.filter((f) => !isItem(f) || f.owned) } : d));
  const next = { ...withContent(synced, design), designs: [...designs, design], activeDesignId: design.id };
  return { room: next, id: design.id };
}

/**
 * Mark a piece as owned or not. Owning a piece in another design also puts a
 * copy in the starter room (same place), since the starter is what you own.
 */
export function setOwned(room: Room, id: string, owned: boolean): Room {
  const piece = room.furniture.find((f) => f.id === id);
  if (!piece) return room;
  const next = { ...room, furniture: room.furniture.map((f) => (f.id === id ? { ...f, owned } : f)) };
  if (!owned || onStarter(room)) return next;
  return editStarter(next, (fs) => (fs.some((f) => f.id === id) ? fs.map((f) => (f.id === id ? { ...f, owned: true } : f)) : [...fs, { ...structuredClone(piece), owned: true, options: undefined, optionIndex: undefined }]));
}

/**
 * Mark every placement of a library product as owned (or not), in every design
 * of the room. Owned pieces placed in other designs get a copy in the starter.
 */
export function setProductOwned(room: Room, productId: string, owned: boolean): Room {
  let next = room;
  for (const f of room.furniture) if (f.productId === productId) next = setOwned(next, f.id, owned);
  const flag = (fs: FurniturePlacement[]) => fs.map((f) => (f.productId === productId ? { ...f, owned } : f));
  const elsewhere = next.designs.filter((d) => d.id !== next.activeDesignId && !d.isBase).flatMap((d) => d.furniture.filter((f) => f.productId === productId));
  next = { ...next, designs: next.designs.map((d) => (d.id === next.activeDesignId ? d : { ...d, furniture: flag(d.furniture) })) };
  if (owned) {
    for (const piece of elsewhere)
      next = editStarter(next, (fs) => (fs.some((f) => f.id === piece.id) ? fs : [...fs, { ...structuredClone(piece), owned: true, options: undefined, optionIndex: undefined }]));
  }
  return next;
}

/** Is a product in the room's starter (what you own)? */
export function inStarter(room: Room, productId: string): boolean {
  const furniture = onStarter(room) ? room.furniture : baseDesign(room)?.furniture ?? [];
  return furniture.some((f) => f.productId === productId);
}

/** Put a piece you own straight into the starter room, whichever design is open. */
/** Staircases and loft ladders run floor to ceiling, and what is fixed to the ceiling goes up and down with it, in every design. */
export function fitStairsToCeiling(room: Room): Room {
  const fitted = (f: FurniturePlacement): FurniturePlacement => {
    const def = householdDef(f);
    const tall = f.category === "staircase" || def?.toCeiling;
    if (tall) return f.heightCm === room.ceilingHeightCm ? f : { ...f, heightCm: room.ceilingHeightCm };
    if (!def?.onCeiling) return f;
    const up = Math.max(0, room.ceilingHeightCm - f.heightCm);
    return f.elevationCm === up ? f : { ...f, elevationCm: up };
  };
  const fit = (fs: FurniturePlacement[]) => {
    const next = fs.map(fitted);
    return next.some((f, i) => f !== fs[i]) ? next : fs;
  };
  return { ...room, furniture: fit(room.furniture), designs: room.designs.map((d) => ({ ...d, furniture: fit(d.furniture) })) };
}

/** Architecture placed as a piece (a staircase): goes into every design of the room, not just the open one. */
export function addToEveryDesign(room: Room, item: FurniturePlacement): Room {
  return {
    ...room,
    furniture: [...room.furniture, item],
    designs: room.designs.map((d) => (d.id === room.activeDesignId ? d : { ...d, furniture: [...d.furniture, { ...item }] })),
  };
}

export function addToStarter(room: Room, item: FurniturePlacement): Room {
  return editStarter(room, (fs) => [...fs, { ...item, owned: true }]);
}

export function describeDesign(room: Room, id: string, description: string): Room {
  return { ...room, designs: room.designs.map((d) => (d.id === id ? { ...d, description: description.trim() || undefined } : d)) };
}

/** Say whose design it is: any number of people in the household. */
export function setDesignOwners(room: Room, id: string, owners: string[]): Room {
  return { ...room, designs: room.designs.map((d) => (d.id === id ? { ...d, owners: [...new Set(owners)] } : d)) };
}

/** The room as it looks in one of its designs, whichever is open. */
export function roomInDesign(room: Room, id: string): Room {
  const c = designContent(room, id);
  return c && id !== room.activeDesignId ? { ...withContent(room, c), activeDesignId: id } : room;
}

export function addMockup(room: Room, designId: string, m: Mockup): Room {
  return { ...room, designs: room.designs.map((d) => (d.id === designId ? { ...d, mockups: [m, ...(d.mockups ?? [])] } : d)) };
}

export function removeMockup(room: Room, designId: string, mockupId: string): Room {
  return { ...room, designs: room.designs.map((d) => (d.id === designId ? { ...d, mockups: (d.mockups ?? []).filter((m) => m.id !== mockupId) } : d)) };
}

/* ----------------------------- Piece options ------------------------------ */

export function optionOf(p: FurniturePlacement): PieceOption {
  return structuredClone({
    id: nanoid(),
    name: p.name,
    category: p.category,
    modelKind: p.modelKind,
    productId: p.productId,
    widthCm: p.widthCm,
    depthCm: p.depthCm,
    heightCm: p.heightCm,
    color: p.color,
    accentColor: p.accentColor,
    params: p.params,
    finish: p.finish,
  });
}

/**
 * Put an option in the piece's place. The back edge stays where it was (so a
 * unit against a wall stays against it) and the centre stays on the same line.
 */
function applyOption(p: FurniturePlacement, o: PieceOption): FurniturePlacement {
  const shift = (o.depthCm - p.depthCm) / 2;
  const a = (p.rotationDeg * Math.PI) / 180;
  // the piece's front points along (-sin, cos) in plan coordinates
  return {
    ...p,
    name: o.name,
    category: o.category,
    modelKind: o.modelKind,
    productId: o.productId,
    widthCm: o.widthCm,
    depthCm: o.depthCm,
    heightCm: o.heightCm,
    color: o.color,
    accentColor: o.accentColor,
    params: structuredClone(o.params),
    finish: o.finish ? { ...o.finish } : undefined,
    xCm: Math.round((p.xCm - Math.sin(a) * shift) * 10) / 10,
    zCm: Math.round((p.zCm + Math.cos(a) * shift) * 10) / 10,
  };
}

/** Options list with the one on screen refreshed, so edits to it are kept when cycling. */
function currentOptions(p: FurniturePlacement): PieceOption[] {
  const opts = p.options?.length ? p.options : [optionOf(p)];
  const i = Math.min(p.optionIndex ?? 0, opts.length - 1);
  return opts.map((o, k) => (k === i ? { ...optionOf(p), id: o.id } : o));
}

/** Add an alternative for this spot and show it. */
export function addOption(p: FurniturePlacement, o: Omit<PieceOption, "id">): FurniturePlacement {
  const opts = [...currentOptions(p), { ...structuredClone(o), id: nanoid() }];
  return { ...applyOption(p, opts[opts.length - 1]), options: opts, optionIndex: opts.length - 1 };
}

/** Show the next (+1) or previous (-1) option, or a given index. */
export function showOption(p: FurniturePlacement, to: number | "next" | "prev"): FurniturePlacement {
  const opts = currentOptions(p);
  if (opts.length < 2) return p;
  const i = p.optionIndex ?? 0;
  const n = to === "next" ? (i + 1) % opts.length : to === "prev" ? (i - 1 + opts.length) % opts.length : Math.max(0, Math.min(opts.length - 1, to));
  if (n === i) return { ...p, options: opts };
  return { ...applyOption(p, opts[n]), options: opts, optionIndex: n };
}

/** Remove one option. Removing the one on screen shows its neighbour. With one left, the piece is plain again. */
export function removeOption(p: FurniturePlacement, index: number): FurniturePlacement {
  const opts = currentOptions(p);
  if (opts.length < 2 || index < 0 || index >= opts.length) return p;
  const i = p.optionIndex ?? 0;
  const rest = opts.filter((_, k) => k !== index);
  const nextIndex = index < i ? i - 1 : index === i ? Math.min(i, rest.length - 1) : i;
  const shown = index === i ? applyOption(p, rest[nextIndex]) : p;
  if (rest.length === 1) return { ...shown, options: undefined, optionIndex: undefined };
  return { ...shown, options: rest, optionIndex: nextIndex };
}

/** Keep the option on screen and drop the others. */
export function keepOption(p: FurniturePlacement): FurniturePlacement {
  return { ...p, options: undefined, optionIndex: undefined };
}

/* --------------------------------- House ---------------------------------- */

/** Rooms without a place in the house are laid out in a row, a wall apart. */
export function defaultHousePlacements(rooms: Pick<Room, "id" | "lengthCm" | "wallThicknessCm">[]): Map<string, HousePlacement> {
  const out = new Map<string, HousePlacement>();
  let x = 0;
  for (const r of rooms) {
    out.set(r.id, { xCm: x, zCm: 0, rotationDeg: 0, level: 0 });
    x += r.lengthCm + r.wallThicknessCm + 100;
  }
  return out;
}

/** Make sure a room has designs and a house position (migration v5 and imports). */
export function migrateRoomV5(r: Room, place?: HousePlacement): Room {
  const t = r.createdAt ?? stamp();
  let next = r;
  if (!r.designs?.length) {
    const id = nanoid();
    next = { ...next, designs: [{ id, name: "Starter room", isBase: true, ...contentOf(r), createdAt: t, updatedAt: t }], activeDesignId: id };
  } else if (!r.designs.some((d) => d.id === r.activeDesignId)) {
    next = { ...next, activeDesignId: r.designs[0].id };
  }
  if (!r.house) next = { ...next, house: place ?? { xCm: 0, zCm: 0, rotationDeg: 0, level: 0 } };
  return next;
}

/* ------------------------------ Locked designs ----------------------------- */

/** Locked by someone else (or by anyone, when signed out): look and copy, but no changes. */
export const lockedForMe = (d: Pick<RoomDesign, "lockedBy"> | undefined, me: string | null): boolean => !!d?.lockedBy && d.lockedBy !== me;

/** The design on screen is locked by someone else. */
export const activeLockedForMe = (room: Pick<Room, "designs" | "activeDesignId">, me: string | null = currentUserId()): boolean => isViewOnly() || lockedForMe(activeDesign(room), me);

/** Lock a design so only you can change it, or unlock one you locked. Needs an account; someone else's lock stays. */
export function setDesignLock(room: Room, id: string, locked: boolean, me: string | null = currentUserId()): Room {
  const d = room.designs.find((x) => x.id === id);
  if (!d || !me || lockedForMe(d, me) || !!d.lockedBy === locked) return room;
  // store what's on screen in the design entry too, so the locked copy is exactly what was locked
  const designs = id === room.activeDesignId ? syncedDesigns(room) : room.designs;
  return { ...room, designs: designs.map((x) => (x.id === id ? { ...x, lockedBy: locked ? me : undefined } : x)) };
}

const DESIGN_FIELDS = ["name", "description", "mockups", "isBase", "lockedBy", "createdBy", "owners"] as const;
const CONTENT_FIELDS: Array<keyof DesignContent> = ["furniture", "floorMaterial", "floorLaying", "wallFinish", "wallFinishes", "ceilingColor", "skirtingColor", "skirtingProfile", "lighting", "boundary", "boundaries"];
const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/** A design's content as it stands in a room: the room's own when it's on screen. */
const liveContent = (room: Room, d: RoomDesign): DesignContent => (d.id === room.activeDesignId ? room : d);

/**
 * Keep designs locked by someone else as they were. Any change that would
 * alter one (its furniture, finishes, lighting, name, description, mock-ups,
 * starter flag or lock) or delete it is refused, and the room is kept as it
 * was. Switching to it, away from it and copying it are fine.
 */
export function keepLockedDesigns(prev: Room, next: Room, me: string | null): Room {
  if (prev === next) return next;
  for (const d of prev.designs) {
    if (!lockedForMe(d, me)) continue;
    const after = next.designs.find((x) => x.id === d.id);
    if (!after) return prev;
    if (DESIGN_FIELDS.some((k) => !same(d[k], after[k]))) return prev;
    const a = liveContent(prev, d);
    const b = liveContent(next, after);
    if (CONTENT_FIELDS.some((k) => !same(a[k], b[k]))) return prev;
  }
  return next;
}

/**
 * keepLockedDesigns over every room that was there before. `roomKept` says a
 * deletion would have taken someone else's locked design with it: refuse the
 * whole change then.
 */
export function keepLockedRooms(prev: Room[], next: Room[], me: string | null): { rooms: Room[]; refused: boolean; roomKept: boolean } {
  if (prev === next || !prev.some((r) => r.designs.some((d) => lockedForMe(d, me)))) return { rooms: next, refused: false, roomKept: false };
  const before = new Map(prev.map((r) => [r.id, r]));
  let refused = false;
  const rooms = next.map((r) => {
    const p = before.get(r.id);
    if (!p) return r;
    const kept = keepLockedDesigns(p, r, me);
    if (kept !== r) refused = true;
    return kept;
  });
  // a room (or home) holding someone else's locked design can't be deleted
  const roomKept = prev.some((p) => !next.some((r) => r.id === p.id) && p.designs.some((d) => lockedForMe(d, me)));
  return { rooms, refused: refused || roomKept, roomKept };
}

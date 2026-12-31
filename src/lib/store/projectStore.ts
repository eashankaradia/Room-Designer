"use client";

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import { pageStorage } from "./deviceStorage";
import { turnSitters } from "../furniture/swivel";
import { combinedRooms } from "../garden/combine";
import { isViewOnly, viewerMay, viewerPass } from "../share/viewOnly";
import { temporal } from "zundo";
import { changeRoom, type RoomChange } from "../roomControls";
import { connected, withRisenStairs } from "../stairwells";
import * as D from "../designs";
import { markBought, unmarkBought, type BeforeBought } from "../shopping";
import type { DesignSource } from "../designs";
import { gardenStyle, layOut, restyle, type GardenStyleId } from "../garden/styles";
import { followed } from "../furniture/groups";
import { nanoid } from "nanoid";
import { isGarden } from "../garden/boundaries";
import * as SE from "../geometry/shapeEdit";
import type { LightSettings, RoomShape } from "../types";
import { isOutside, placeOnLevel } from "../house";
import { createGarage, createGarden, driveToMeet, type GarageInput, type GardenInput } from "../garden/garden";
import { featureFootprint } from "../geometry/room";
import { BESIDE_CM, clearSpot, evenSpacing, windowsOn } from "../geometry/wallSpace";
import type { ArchitecturalFeature, Boundary, ExteriorDesign, ExteriorScheme, OpeningLook, InspirationPin, FloorPlanReference, FurniturePlacement, GlassLines, HousePlacement, MaterialScheme, Mockup, ProceduralParams, Product, Project, ReferencePhoto, Room, RoomLighting, SavedView, WallFinish, WallId, WindowFeature } from "../types";
import { defaultRoomLighting, switchLights, isLight, lightOf } from "../lighting";
import { createProject, createRoom, DEFAULT_PROJECT_NAME, type RoomInput } from "../defaults";
import { snapFloor, type FloorSnap } from "../snapFloor";
import { reconcileSharedDoors, withoutShare, type ReconcileOptions } from "../sharedDoors";
import { currentUserId } from "../cloud/me";
import { useUIStore } from "./uiStore";
import { withLines } from "../glassLines";
import { settleTvWalls } from "../furniture/mediaWallTv";
import { settleTvShelves } from "../furniture/tvPlaces";
import { followSill, onSills } from "../windowAlcove";
import { addResting, moveResting, removeResting } from "../geometry/rest";
import { activeExterior, openingLooks, withOpeningLooks } from "../exterior/design";
import { outsideFinish } from "../garden/outside";

/** Settings > Furniture > Let things float: off means moved pieces always come to rest on something. */
const floating = () => useUIStore.getState().settings.floating;
const picked = () => useUIStore.getState().picked;

/**
 * Persistent design data (projects, rooms, architecture).
 *
 * Phase 1 persists to localStorage so work survives reloads. Phase 5 swaps the
 * storage layer for Supabase; the action surface here stays the same.
 * Undo/redo history is provided by zundo over this store only (UI state such as
 * camera mode or selection is not part of the history).
 */
export interface ProjectState {
  projects: Project[];
  rooms: Room[];
  /** Product library, shared by every project and room. */
  products: Product[];
  /** Saved finish combinations, usable in any room. */
  schemes: MaterialScheme[];
  /** Saved inspiration posts, for every home. */
  inspiration: InspirationPin[];
  activeProjectId: string | null;
  activeRoomId: string | null;

  ensureProject: () => string;
  addProject: (name: string) => string;
  renameProject: (id: string, name: string) => void;
  deleteProject: (id: string) => void;
  setActiveProject: (id: string) => void;
  /** Lock or unlock where the home's rooms sit in the house view. */
  setHouseLocked: (projectId: string, locked: boolean) => void;

  /** Change how the home looks from outside, in the scheme that is in use (its first is made if there is none). */
  setExterior: (projectId: string, change: (design: ExteriorDesign) => ExteriorDesign) => void;
  /** Start a new scheme and use it: from a design, or a copy of the one in use. Windows and doors take `openings`. */
  addExterior: (projectId: string, name: string, from?: { design: ExteriorDesign; openings?: Record<string, OpeningLook> }) => string;
  /** Use another scheme. The one put away keeps its windows and doors. */
  switchExterior: (projectId: string, id: string) => void;
  /** Give every window of the home the same look, in one step. */
  setOpenings: (projectId: string, look: Pick<WindowFeature, "frameColor" | "finish" | "metal" | "frame">) => void;
  /** The same lines on the glass of every window. Doors keep theirs. */
  setLines: (projectId: string, lines: GlassLines | undefined) => void;
  renameExterior: (projectId: string, id: string, name: string) => void;
  deleteExterior: (projectId: string, id: string) => void;

  addRoom: (input: RoomInput) => string;
  /** Add a room drawn on the house plan, already in its place, with its doors joined to the rooms next to it. */
  /** `changed`: rooms cut back to make space for it, in the same undo step. */
  addDrawnRoom: (room: Room, changed?: Room[]) => void;
  /** Keep a room as it was changed on the house plan (see lib/reshapeRoom.ts). */
  saveReshaped: (room: Room, changed?: Room[]) => void;
  /** Add a garden beside the house, with its fences and its door to the house joined up. */
  addGarden: (input: GardenInput) => string;
  /** A garage beside the house, with its door onto the driveway if there is one. */
  addGarage: (input: GarageInput) => string;
  /** What stands along the sides of a garden: one side, or every side but the house's (wall = null). */
  setBoundary: (roomId: string, wall: WallId | null, boundary: Boundary) => void;
  updateRoom: (id: string, patch: Partial<Omit<Room, "id" | "projectId" | "features">>) => void;
  duplicateRoom: (id: string) => string | null;
  /** Make a front garden and a driveway one place, the driveway being one already there or one just drawn. False when they don't meet. */
  combineOutside: (gardenId: string, drive: Room) => boolean;
  deleteRoom: (id: string) => void;
  setActiveRoom: (id: string | null) => void;
  /** Set the default finish (wall = null) or one wall's override (finish = null removes the override). */
  setWallFinish: (roomId: string, wall: WallId | null, finish: WallFinish | null) => void;
  setLighting: (roomId: string, lighting: RoomLighting) => void;
  /* drawn rooms */
  setRoomShape: (roomId: string, shape: RoomShape | null) => void;
  splitWall: (roomId: string, wall: WallId, atCm: number) => WallId | null;
  removeCorner: (roomId: string, index: number) => void;
  setWallLength: (roomId: string, wall: WallId, lengthCm: number) => void;
  moveCorner: (roomId: string, index: number, to: { xCm: number; zCm: number }) => void;
  setWallName: (roomId: string, wall: WallId, name: string) => void;
  pushWall: (roomId: string, wall: WallId, deltaCm: number) => void;
  redrawRoom: (roomId: string, corners: Array<{ xCm: number; zCm: number }>) => void;
  /** Switch a light (or every light, id null) on or off; switching on makes sure it shines. */
  switchLights: (roomId: string, id: string | null, on: boolean, alone?: boolean) => void;
  /** Open or close several doors, curtains and blinds, and switch several screens, in one undo step. */
  controlRoom: (roomId: string, change: RoomChange) => void;
  addView: (roomId: string, view: Omit<SavedView, "id" | "createdAt">) => string;
  updateView: (roomId: string, id: string, patch: Partial<SavedView>) => void;
  deleteView: (roomId: string, id: string) => void;
  saveScheme: (roomId: string, name: string) => string | null;
  applyScheme: (roomId: string, schemeId: string) => void;
  renameScheme: (id: string, name: string) => void;
  deleteScheme: (id: string) => void;

  /** Designs: furniture, finishes and lighting vary; architecture is shared. */
  addDesign: (roomId: string, name: string, from: DesignSource) => string | null;
  /** A new design of a garden in a ready-made style: the layout on screen in its materials, or one laid out afresh. */
  addStyledDesign: (roomId: string, style: GardenStyleId, layout: "mine" | "new") => string | null;
  switchDesign: (roomId: string, designId: string) => void;
  renameDesign: (roomId: string, designId: string, name: string) => void;
  deleteDesign: (roomId: string, designId: string) => void;
  setStarterDesign: (roomId: string, designId: string) => void;
  addOwnedFromStarter: (roomId: string) => void;
  describeDesign: (roomId: string, designId: string, description: string) => void;
  /** Say whose design it is, by account. */
  setDesignOwners: (roomId: string, designId: string, owners: string[]) => void;
  /** Lock a design so only you can change it (needs an account), or unlock your own. */
  setDesignLock: (roomId: string, designId: string, locked: boolean) => void;
  addMockup: (roomId: string, designId: string, mockup: Mockup) => void;
  removeMockup: (roomId: string, designId: string, mockupId: string) => void;
  markStarterOwned: (roomId: string) => void;
  setOwned: (roomId: string, furnitureId: string, owned: boolean) => void;
  /** Tick pieces off a design's shopping list (they join the starter room), or take a tick back. */
  markBought: (roomId: string, designId: string, ids: string[]) => void;
  unmarkBought: (roomId: string, designId: string, before: BeforeBought) => void;
  /** Say you own a library product (or not): every placement of it follows, in every room and design. */
  setProductOwned: (productId: string, owned: boolean) => void;
  /** Put a piece straight into a room's starter (owned), whichever design is open. */
  addToStarter: (roomId: string, item: FurniturePlacement) => void;
  moveUnownedToNewDesign: (roomId: string, name: string) => string | null;
  /** Move or turn a room in the house plan. */
  setHousePlacement: (roomId: string, patch: Partial<HousePlacement>) => void;
  /** Move a room to another floor of the house. Gardens stay on the ground, and nothing moves while the house is locked. */
  moveRoomToFloor: (roomId: string, level: number) => void;
  /** Close the gaps between the rooms of this one's floor and join their doors (see lib/snapFloor.ts), as one step to undo. Null when there was nothing to do. */
  snapFloor: (roomId: string) => FloorSnap | null;

  addFeature: (roomId: string, feature: ArchitecturalFeature) => void;
  updateFeature: (roomId: string, featureId: string, patch: Partial<ArchitecturalFeature>) => void;
  duplicateFeature: (roomId: string, featureId: string) => string | null;
  /** Move the windows on a wall so the gaps between them are the same. */
  spaceWindows: (roomId: string, wall: WallId) => void;
  deleteFeature: (roomId: string, featureId: string) => void;

  addFurniture: (roomId: string, item: FurniturePlacement, also?: Also) => void;
  /** Architecture placed as a piece (staircases): added to every design of the room. */
  addArchitecturePiece: (roomId: string, item: FurniturePlacement) => void;
  /** Several pieces in one step (one undo puts them all back). */
  addFurnitureMany: (roomId: string, items: FurniturePlacement[]) => void;
  updateFurniture: (roomId: string, id: string, patch: Partial<FurniturePlacement>, also?: Also) => void;
  /** Change how several pieces look in one undo step, by piece id. For looks only: nothing is moved or settled. */
  /** Move a piece, and whatever stands on it, into another room, to this place in that room's plan. False if it can't go there. */
  moveToRoom: (fromId: string, id: string, toId: string, at: Partial<FurniturePlacement> & Pick<FurniturePlacement, "xCm" | "zCm" | "rotationDeg">) => boolean;
  updateFurnitureMany: (roomId: string, patches: Record<string, Partial<FurniturePlacement>>) => void;
  /** Pictures arranged as a gallery wall: the room's furniture as it should be, in one undo step. */
  arrangeFurniture: (roomId: string, arrange: (room: Room) => FurniturePlacement[]) => void;
  /** Give every light in a garden this timer, or none. One undo step. */
  timeLights: (roomId: string, timer: LightSettings["timer"]) => void;
  /** Lock (or unlock) every piece in the room at once, as one undo step. */
  setAllFurnitureLocked: (roomId: string, locked: boolean) => void;
  duplicateFurniture: (roomId: string, id: string) => string | null;
  deleteFurniture: (roomId: string, id: string) => void;
  /** Copy several pieces at once, as a group of their own. Returns the copies' ids. One undo step. */
  duplicateMany: (roomId: string, ids: string[]) => string[];
  /** Delete several at once; what is locked stays. One undo step. */
  deleteMany: (roomId: string, ids: string[]) => void;
  /** Keep pieces together from now on, or stop doing so. */
  groupFurniture: (roomId: string, ids: string[], grouped: boolean) => void;

  addProduct: (product: Product) => void;
  updateProduct: (id: string, patch: Partial<Product>) => void;
  deleteProduct: (id: string) => void;

  addPin: (pin: Omit<InspirationPin, "id" | "createdAt">) => string;
  updatePin: (id: string, patch: Partial<Omit<InspirationPin, "id" | "createdAt">>) => void;
  deletePin: (id: string) => void;

  addPhoto: (roomId: string, photo: Omit<ReferencePhoto, "id">) => void;
  removePhoto: (roomId: string, photoId: string) => void;
  setFloorPlan: (roomId: string, plan: FloorPlanReference | undefined) => void;
  updateFloorPlan: (roomId: string, patch: Partial<FloorPlanReference>) => void;
}

const stamp = () => new Date().toISOString();

/** Furniture after a change, with everything in front of the TV panels, not buried in them, and TVs in their media walls (see lib/furniture/tvPanel.ts and mediaWallTv.ts). A cupboard gets back the shelves that made way for a TV that has gone. */
const settled = (room: Room, after: FurniturePlacement[], carryId?: string) =>
  settleTvShelves(settleTvWalls(room.furniture, after, carryId, floating() ? undefined : (all, id, to) => onSills(room, all, (x) => moveResting(x, id, to))));

/** Another piece changed in the same step: a cupboard opened, its shelves out, for what goes in it. */
type Also = { id: string; patch: Partial<FurniturePlacement> } | null;
const withAlso = (furniture: FurniturePlacement[], also?: Also) => (also ? furniture.map((f) => (f.id === also.id ? { ...f, ...also.patch } : f)) : furniture);

/** A room with one of its features changed or taken away, and whatever stood on that window's sill kept on it (in every design you can change). */
const withFeatures = (r: Room, featureId: string, features: ArchitecturalFeature[]): Room => {
  const next = { ...r, features };
  const move = (furniture: FurniturePlacement[]) => followSill(r, next, featureId, furniture);
  const designs = r.designs.map((d) => {
    const furniture = d.lockedBy ? d.furniture : move(d.furniture);
    return furniture === d.furniture ? d : { ...d, furniture };
  });
  return { ...next, furniture: move(r.furniture), designs: designs.some((d, i) => d !== r.designs[i]) ? designs : r.designs };
};

/** Features moved along their walls, one at a time so what stands on each windowsill goes with it. */
const moveAlong = (room: Room, to: Map<string, number>): Room =>
  [...to].reduce((r, [id, offsetCm]) => withFeatures(r, id, r.features.map((f) => (f.id === id ? { ...f, offsetCm } : f))), room);

/** Further than any room is long. */
const FAR_CM = 1e6;
/** Stairs belong to their room, and so does what is locked in place. */
export const canChangeRoom = (f: FurniturePlacement) => !f.locked && f.category !== "staircase";

const mapRoom = (rooms: Room[], id: string, fn: (r: Room) => Room) =>
  rooms.map((r) => (r.id === id ? { ...fn(r), updatedAt: stamp() } : r));

/** The rooms with these ones as they are now. */
const withChanged = (rooms: Room[], changed: Room[]) => changed.reduce((all, c) => mapRoom(all, c.id, () => c), rooms);

/** Keep doors between rooms in step after a change to `roomId` (see lib/sharedDoors.ts). */
const shareDoors = (rooms: Room[], roomId: string, opts: ReconcileOptions = {}) => {
  const projectId = rooms.find((r) => r.id === roomId)?.projectId;
  return projectId ? reconcileSharedDoors(rooms, projectId, opts, stamp()) : rooms;
};
/** A room moved, turned or reshaped: shared doors keep their place in the room next door. */
const moved = (rooms: Room[], roomId: string) => shareDoors(rooms, roomId, { movedRoomId: roomId });

/** Told when a change was refused because it would alter someone else's locked design. */
let onLockRefused: (() => void) | null = null;
export const whenLockRefused = (fn: (() => void) | null) => {
  onLockRefused = fn;
};

/** A home's schemes for the outside, with the one in use holding its windows and doors as they are now. */
const exteriorsOf = (s: ProjectState, projectId: string): { list: ExteriorScheme[]; active: ExteriorScheme } => {
  const project = s.projects.find((p) => p.id === projectId);
  const home = s.rooms.filter((r) => r.projectId === projectId);
  const now = activeExterior(project) ?? { id: nanoid(), name: "As it is", design: { wall: outsideFinish(home.filter((r) => r.kind === "garden")) }, createdAt: stamp() };
  const active = { ...now, openings: openingLooks(home) };
  const list = project?.exteriors ?? [];
  return { list: list.some((x) => x.id === active.id) ? list.map((x) => (x.id === active.id ? active : x)) : [...list, active], active };
};
const withExteriors = (s: ProjectState, projectId: string, exteriors: ExteriorScheme[], activeExteriorId: string): Pick<ProjectState, "projects"> => ({
  projects: s.projects.map((p) => (p.id === projectId ? { ...p, exteriors, activeExteriorId, updatedAt: stamp() } : p)),
});
/** The home's windows and doors as another scheme has them. */
const reopened = (s: ProjectState, projectId: string, openings: ExteriorScheme["openings"]) => {
  const home = withOpeningLooks(s.rooms.filter((r) => r.projectId === projectId), openings);
  const now = new Map(home.map((r) => [r.id, r]));
  return s.rooms.map((r) => {
    const next = now.get(r.id);
    return next && next !== r ? { ...next, updatedAt: stamp() } : r;
  });
};

type Setter = (partial: Partial<ProjectState> | ((s: ProjectState) => Partial<ProjectState>)) => void;

/**
 * Every edit made through the store's actions goes through here: a change
 * that would alter a design someone else locked is refused. Cloud sync writes
 * with setState directly, so the locker's own changes still arrive.
 */
const lockGuard = (set: Setter, get: () => ProjectState): Setter => (partial) => {
  const prev = get();
  let patch = typeof partial === "function" ? partial(prev) : partial;
  // a read-only link: only which room is open can change, unless the visitor's action is allowed
  if (isViewOnly() && !viewerPass()) {
    patch = Object.fromEntries(Object.entries(patch).filter(([k]) => k === "activeRoomId" || k === "activeProjectId"));
    if (!Object.keys(patch).length) return;
    return set(patch);
  }
  // what a visitor may do stays on their screen, so the owner's design lock has nothing to protect
  if (isViewOnly()) return set(patch);
  if (!patch.rooms || patch.rooms === prev.rooms) return set(patch);
  const kept = D.keepLockedRooms(prev.rooms, patch.rooms, currentUserId());
  if (kept.refused) onLockRefused?.();
  if (kept.roomKept) return;
  set({ ...patch, rooms: kept.rooms });
};

/**
 * On a view-only link, a visitor may still switch lights, the TV and the sun, and open or
 * close curtains, to see the room as they'd like. Those changes stay on their screen.
 */
const viewerMayIf = (allowed: boolean, set: Setter, fn: (s: ProjectState) => Partial<ProjectState>) => (allowed ? viewerMay(() => set(fn)) : set(fn));
const onlyTvSwitch = (rooms: Room[], roomId: string, id: string, patch: Partial<FurniturePlacement>) => {
  const f = rooms.find((r) => r.id === roomId)?.furniture.find((x) => x.id === id);
  if (!f || Object.keys(patch).some((k) => k !== "params" && k !== "light")) return false;
  // a light's brightness and colour are part of lighting the room
  if (!patch.params) return !!patch.light;
  // switching a TV (or anything else) on or off, pulling it out on its bracket, drawing a pair of curtains, or opening a wardrobe's doors
  const rest = ({ tvOn: _a, on: _b, doorsOpen: _c, tvPulled: _d, drawn: _e, ...params }: ProceduralParams) => JSON.stringify(params);
  return rest(patch.params) === rest(f.params);
};

export const useProjectStore = create<ProjectState>()(
  persist(
    temporal(
      (rawSet, get) => {
        const set = lockGuard(rawSet as Setter, get);
        return {
        projects: [],
        rooms: [],
        products: [],
        schemes: [],
        inspiration: [],
        activeProjectId: null,
        activeRoomId: null,

        ensureProject: () => {
          const { projects, activeProjectId } = get();
          if (activeProjectId && projects.some((p) => p.id === activeProjectId)) return activeProjectId;
          if (projects.length > 0) {
            set({ activeProjectId: projects[0].id });
            return projects[0].id;
          }
          const project = createProject(DEFAULT_PROJECT_NAME);
          set({ projects: [project], activeProjectId: project.id });
          return project.id;
        },

        addProject: (name) => {
          const project = createProject(name.trim() || "Untitled project");
          set((s) => ({ projects: [...s.projects, project], activeProjectId: project.id, activeRoomId: null }));
          return project.id;
        },
        renameProject: (id, name) =>
          set((s) => ({ projects: s.projects.map((p) => (p.id === id ? { ...p, name, updatedAt: stamp() } : p)) })),
        deleteProject: (id) =>
          set((s) => {
            const projects = s.projects.filter((p) => p.id !== id);
            const rooms = s.rooms.filter((r) => r.projectId !== id);
            const activeProjectId = s.activeProjectId === id ? projects[0]?.id ?? null : s.activeProjectId;
            const activeRoomId = rooms.some((r) => r.id === s.activeRoomId)
              ? s.activeRoomId
              : rooms.find((r) => r.projectId === activeProjectId)?.id ?? null;
            const inspiration = s.inspiration.filter((p) => p.projectId !== id);
            return { projects, rooms, inspiration, activeProjectId, activeRoomId };
          }),
        setHouseLocked: (id, houseLocked) =>
          set((s) => ({ projects: s.projects.map((p) => (p.id === id ? { ...p, houseLocked, updatedAt: stamp() } : p)) })),
        setExterior: (projectId, change) =>
          set((s) => {
            const { list, active } = exteriorsOf(s, projectId);
            return withExteriors(s, projectId, list.map((x) => (x.id === active.id ? { ...x, design: change(x.design) } : x)), active.id);
          }),
        addExterior: (projectId, name, from) => {
          const id = nanoid();
          set((s) => {
            const { list, active } = exteriorsOf(s, projectId);
            const scheme: ExteriorScheme = { id, name: name.trim() || "Untitled scheme", design: structuredClone(from?.design ?? active.design), openings: from?.openings ?? active.openings, createdAt: stamp() };
            return { ...withExteriors(s, projectId, [...list, scheme], id), ...(from?.openings && { rooms: reopened(s, projectId, from.openings) }) };
          });
          return id;
        },
        switchExterior: (projectId, id) =>
          set((s) => {
            const { list, active } = exteriorsOf(s, projectId);
            const to = list.find((x) => x.id === id);
            if (!to || to.id === active.id) return {};
            return { ...withExteriors(s, projectId, list, id), rooms: reopened(s, projectId, to.openings) };
          }),
        setOpenings: (projectId, look) =>
          set((s) => ({
            rooms: s.rooms.map((r) =>
              r.projectId === projectId && r.features.some((f) => f.type === "window" || f.type === "bayWindow")
                ? { ...r, features: r.features.map((f) => (f.type === "window" || f.type === "bayWindow" ? { ...f, ...look } : f)), updatedAt: stamp() }
                : r,
            ),
          })),
        setLines: (projectId, lines) =>
          set((s) => ({
            rooms: s.rooms.map((r) =>
              r.projectId === projectId && r.features.some((f) => (f.type === "window" || f.type === "bayWindow") && !f.locked)
                ? { ...r, features: r.features.map((f) => ((f.type === "window" || f.type === "bayWindow") && !f.locked ? ({ ...f, ...withLines(f, lines) } as typeof f) : f)), updatedAt: stamp() }
                : r,
            ),
          })),
        renameExterior: (projectId, id, name) =>
          set((s) => {
            const { list, active } = exteriorsOf(s, projectId);
            return withExteriors(s, projectId, list.map((x) => (x.id === id ? { ...x, name: name.trim() || x.name } : x)), active.id);
          }),
        deleteExterior: (projectId, id) =>
          set((s) => {
            const { list, active } = exteriorsOf(s, projectId);
            const left = list.filter((x) => x.id !== id);
            if (!left.length || left.length === list.length) return {};
            if (active.id !== id) return withExteriors(s, projectId, left, active.id);
            return { ...withExteriors(s, projectId, left, left[0].id), rooms: reopened(s, projectId, left[0].openings) };
          }),
        setActiveProject: (id) =>
          set((s) => ({
            activeProjectId: id,
            activeRoomId: s.rooms.find((r) => r.projectId === id)?.id ?? null,
          })),

        addRoom: (input) => {
          const projectId = get().ensureProject();
          const room = createRoom(projectId, input);
          // new rooms start to the east of the house's other rooms on the ground floor
          const others = get().rooms.filter((r) => r.projectId === projectId && r.house.level === 0);
          const east = others.reduce((m, r) => Math.max(m, r.house.xCm + (r.house.rotationDeg % 180 ? r.widthCm : r.lengthCm) + r.wallThicknessCm), -100);
          room.house = { xCm: others.length ? east + 100 : 0, zCm: 0, rotationDeg: 0, level: 0 };
          set((s) => ({ rooms: [...s.rooms, room], activeRoomId: room.id }));
          return room.id;
        },
        addDrawnRoom: (room, changed = []) => set((s) => ({ rooms: shareDoors([...withChanged(s.rooms, changed), room], room.id), activeRoomId: room.id })),
        saveReshaped: (room, changed = []) => set((s) => ({ rooms: moved(withChanged(s.rooms, [room, ...changed]), room.id) })),
        addGarden: (input) => {
          const projectId = get().ensureProject();
          const home = get().rooms.filter((r) => r.projectId === projectId);
          const room = createGarden(projectId, input, home);
          // patio doors on that side of the house get their other side straight away
          set((s) => ({ rooms: reconcileSharedDoors([...s.rooms, room], projectId), activeRoomId: room.id }));
          return room.id;
        },
        addGarage: (input) => {
          const projectId = get().ensureProject();
          const { rooms, projects } = get();
          const home = rooms.filter((r) => r.projectId === projectId);
          const room = createGarage(projectId, input, home);
          const meet = projects.find((p) => p.id === projectId)?.houseLocked ? null : driveToMeet(room, input.side, home);
          const met = meet ? mapRoom(rooms, meet.id, (r) => ({ ...r, house: { ...r.house, xCm: meet.xCm, zCm: meet.zCm } })) : rooms;
          set({ rooms: reconcileSharedDoors([...met, room], projectId, { movedRoomId: meet?.id }), activeRoomId: room.id });
          return room.id;
        },
        setBoundary: (roomId, wall, boundary) =>
          set((s) => ({
            rooms: mapRoom(s.rooms, roomId, (r) => {
              if (wall) return { ...r, boundaries: { ...(r.boundaries ?? {}), [wall]: boundary } };
              // every side at once: only the house wall stays as it is
              const kept = Object.fromEntries(Object.entries(r.boundaries ?? {}).filter(([, b]) => b?.style === "house"));
              return { ...r, boundary, boundaries: kept };
            }),
          })),
        setRoomShape: (roomId, shape) =>
          set((s) => ({ rooms: moved(mapRoom(s.rooms, roomId, (r) => (shape ? SE.withShape(r, shape) : { ...r, shape: undefined })), roomId) })),
        splitWall: (roomId, wall, atCm) => {
          const room = get().rooms.find((r) => r.id === roomId);
          if (!room) return null;
          const { room: next, newId } = SE.splitWall(room, wall, atCm);
          set((s) => ({ rooms: moved(mapRoom(s.rooms, roomId, () => next), roomId) }));
          return newId;
        },
        removeCorner: (roomId, index) => set((s) => ({ rooms: moved(mapRoom(s.rooms, roomId, (r) => SE.removeCorner(r, index)), roomId) })),
        setWallLength: (roomId, wall, lengthCm) => set((s) => ({ rooms: moved(mapRoom(s.rooms, roomId, (r) => SE.setWallLength(r, wall, lengthCm)), roomId) })),
        moveCorner: (roomId, index, to) => set((s) => ({ rooms: moved(mapRoom(s.rooms, roomId, (r) => SE.moveCornerTo(r, index, to)), roomId) })),
        pushWall: (roomId, wall, deltaCm) => set((s) => ({ rooms: moved(mapRoom(s.rooms, roomId, (r) => SE.pushWall(r, wall, deltaCm)), roomId) })),
        redrawRoom: (roomId, corners) => set((s) => ({ rooms: moved(mapRoom(s.rooms, roomId, (r) => SE.redrawRoom(r, corners)), roomId) })),
        setWallName: (roomId, wall, name) =>
          set((s) => ({
            rooms: mapRoom(s.rooms, roomId, (r) => {
              const wallNames = { ...(r.wallNames ?? {}) };
              if (name.trim()) wallNames[wall] = name.trim();
              else delete wallNames[wall];
              return { ...r, wallNames };
            }),
          })),
        updateRoom: (id, patch) =>
          set((s) => ({ rooms: moved(mapRoom(s.rooms, id, (r) => (patch.ceilingHeightCm !== undefined ? D.fitStairsToCeiling({ ...r, ...patch } as Room) : isGarden(r) && !r.shape && (patch.lengthCm !== undefined || patch.widthCm !== undefined) ? SE.resizeGarden({ ...r, ...patch, lengthCm: r.lengthCm, widthCm: r.widthCm } as Room, patch) : { ...r, ...patch })), id) })),
        duplicateRoom: (id) => {
          const source = get().rooms.find((r) => r.id === id);
          if (!source) return null;
          const ids = new Map<string, string>();
          const newId = (id: string) => ids.get(id) ?? (ids.set(id, nanoid()), ids.get(id)!);
          const clone = structuredClone(source);
          const copy: Room = {
            ...clone,
            id: nanoid(),
            name: `${source.name} (copy)`,
            features: clone.features.map((f) => ({ ...withoutShare(f), id: nanoid() })),
            furniture: clone.furniture.map((f) => ({ ...f, id: newId(f.id) })),
            designs: clone.designs.map((d) => ({ ...d, furniture: d.furniture.map((f) => ({ ...f, id: newId(f.id) })) })),
            house: { ...clone.house, xCm: clone.house.xCm + 50, zCm: clone.house.zCm + 50 },
            createdAt: stamp(),
            updatedAt: stamp(),
          };
          set((s) => ({ rooms: [...s.rooms, copy], activeRoomId: copy.id }));
          return copy.id;
        },
        combineOutside: (gardenId, drive) => {
          const { rooms } = get();
          const there = rooms.some((r) => r.id === drive.id);
          const next = combinedRooms(there ? rooms : [...rooms, drive], gardenId, drive.id, !there);
          if (!next) return false;
          set((s) => ({ rooms: next, activeRoomId: gardenId, inspiration: s.inspiration.map((p) => (p.roomId === drive.id ? { ...p, roomId: gardenId } : p)) }));
          return true;
        },
        deleteRoom: (id) =>
          set((s) => {
            const rooms = s.rooms.filter((r) => r.id !== id);
            const activeRoomId =
              s.activeRoomId === id ? rooms.find((r) => r.projectId === s.activeProjectId)?.id ?? null : s.activeRoomId;
            // Pins saved for this room stay on the home's board.
            const inspiration = s.inspiration.map((p) => (p.roomId === id ? { ...p, roomId: null } : p));
            // doors it shared with rooms next door stay there as plain doors
            const projectId = s.rooms.find((r) => r.id === id)?.projectId;
            return { rooms: projectId ? reconcileSharedDoors(rooms, projectId, {}, stamp()) : rooms, activeRoomId, inspiration };
          }),
        setActiveRoom: (id) => set({ activeRoomId: id }),
        setWallFinish: (roomId, wall, finish) =>
          set((s) => ({
            rooms: mapRoom(s.rooms, roomId, (r) => {
              if (wall === null) return finish ? { ...r, wallFinish: finish } : r;
              const wallFinishes = { ...r.wallFinishes };
              if (finish) wallFinishes[wall] = finish;
              else delete wallFinishes[wall];
              return { ...r, wallFinishes };
            }),
          })),
        setLighting: (roomId, lighting) => viewerMayIf(true, set, (s) => ({ rooms: mapRoom(s.rooms, roomId, (r) => ({ ...r, lighting })) })),
        switchLights: (roomId, id, on, alone) =>
          viewerMayIf(true, set, (s) => ({ rooms: mapRoom(s.rooms, roomId, (r) => ({ ...r, ...switchLights(r.furniture, r.lighting, id, on, alone) })) })),
        controlRoom: (roomId, change) =>
          viewerMayIf(true, set, (s) => {
            const was = s.rooms.find((r) => r.id === roomId);
            if (!was) return {};
            const now = changeRoom(was, change);
            // each door that moved takes its other side in the next room with it
            return {
              rooms: now.features
                .filter((f, i) => f !== was.features[i] && f.sharedId)
                .reduce((rooms, f) => shareDoors(rooms, roomId, { edited: { roomId, featureId: f.id } }), mapRoom(s.rooms, roomId, () => now)),
            };
          }),
        addView: (roomId, view) => {
          const id = nanoid();
          set((s) => ({ rooms: mapRoom(s.rooms, roomId, (r) => ({ ...r, views: [...r.views, { ...view, id, createdAt: stamp() }] })) }));
          return id;
        },
        updateView: (roomId, id, patch) =>
          set((s) => ({ rooms: mapRoom(s.rooms, roomId, (r) => ({ ...r, views: r.views.map((v) => (v.id === id ? { ...v, ...patch } : v)) })) })),
        deleteView: (roomId, id) =>
          set((s) => ({ rooms: mapRoom(s.rooms, roomId, (r) => ({ ...r, views: r.views.filter((v) => v.id !== id) })) })),
        saveScheme: (roomId, name) => {
          const r = get().rooms.find((x) => x.id === roomId);
          if (!r) return null;
          const scheme: MaterialScheme = {
            id: nanoid(),
            name: name.trim() || "Untitled scheme",
            floorMaterial: r.floorMaterial,
            wallFinish: structuredClone(r.wallFinish),
            wallFinishes: structuredClone(r.wallFinishes),
            ceilingColor: r.ceilingColor,
            skirtingColor: r.skirtingColor,
            skirtingProfile: r.skirtingProfile,
            createdAt: stamp(),
          };
          set((s) => ({ schemes: [scheme, ...s.schemes] }));
          return scheme.id;
        },
        // Finishes only: dimensions, architecture and furniture are never touched.
        applyScheme: (roomId, schemeId) => {
          const sc = get().schemes.find((x) => x.id === schemeId);
          if (!sc) return;
          set((s) => ({
            rooms: mapRoom(s.rooms, roomId, (r) => ({
              ...r,
              floorMaterial: sc.floorMaterial,
              wallFinish: structuredClone(sc.wallFinish),
              wallFinishes: structuredClone(sc.wallFinishes),
              ceilingColor: sc.ceilingColor,
              skirtingColor: sc.skirtingColor,
              skirtingProfile: sc.skirtingProfile,
            })),
          }));
        },
        renameScheme: (id, name) => set((s) => ({ schemes: s.schemes.map((x) => (x.id === id ? { ...x, name: name.trim() || x.name } : x)) })),
        deleteScheme: (id) => set((s) => ({ schemes: s.schemes.filter((x) => x.id !== id) })),

        addDesign: (roomId, name, from) => {
          const r = get().rooms.find((x) => x.id === roomId);
          if (!r) return null;
          const res = D.addDesign(r, name, from);
          set((s) => ({ rooms: mapRoom(s.rooms, roomId, () => res.room) }));
          return res.id;
        },
        addStyledDesign: (roomId, style, layout) => {
          const r = get().rooms.find((x) => x.id === roomId);
          if (!r || !isGarden(r)) return null;
          const res = D.addDesign(r, gardenStyle(style).name, "current");
          const look = layout === "mine" ? restyle(res.room, style) : layOut(res.room, get().rooms.filter((x) => x.projectId === r.projectId), style, nanoid);
          set((s) => ({ rooms: mapRoom(s.rooms, roomId, () => ({ ...res.room, ...look })) }));
          return res.id;
        },
        switchDesign: (roomId, designId) => set((s) => ({ rooms: mapRoom(s.rooms, roomId, (r) => D.switchDesign(r, designId)) })),
        renameDesign: (roomId, designId, name) => set((s) => ({ rooms: mapRoom(s.rooms, roomId, (r) => D.renameDesign(r, designId, name)) })),
        deleteDesign: (roomId, designId) => set((s) => ({ rooms: mapRoom(s.rooms, roomId, (r) => D.deleteDesign(r, designId)) })),
        setStarterDesign: (roomId, designId) => set((s) => ({ rooms: mapRoom(s.rooms, roomId, (r) => D.setStarter(r, designId)) })),
        addOwnedFromStarter: (roomId) => set((s) => ({ rooms: mapRoom(s.rooms, roomId, (r) => D.addOwnedFromStarter(r)) })),
        describeDesign: (roomId, designId, description) => set((s) => ({ rooms: mapRoom(s.rooms, roomId, (r) => D.describeDesign(r, designId, description)) })),
        setDesignOwners: (roomId, designId, owners) => set((s) => ({ rooms: mapRoom(s.rooms, roomId, (r) => D.setDesignOwners(r, designId, owners)) })),
        addMockup: (roomId, designId, mockup) => set((s) => ({ rooms: mapRoom(s.rooms, roomId, (r) => D.addMockup(r, designId, mockup)) })),
        removeMockup: (roomId, designId, mockupId) => set((s) => ({ rooms: mapRoom(s.rooms, roomId, (r) => D.removeMockup(r, designId, mockupId)) })),
        setOwned: (roomId, furnitureId, owned) => set((s) => ({ rooms: mapRoom(s.rooms, roomId, (r) => D.setOwned(r, furnitureId, owned)) })),
        markBought: (roomId, designId, ids) => set((s) => ({ rooms: mapRoom(s.rooms, roomId, (r) => markBought(r, designId, ids)) })),
        unmarkBought: (roomId, designId, before) => set((s) => ({ rooms: mapRoom(s.rooms, roomId, (r) => unmarkBought(r, designId, before)) })),
        setProductOwned: (productId, owned) =>
          set((s) => ({
            products: s.products.map((p) => (p.id === productId ? { ...p, owned, updatedAt: stamp() } : p)),
            rooms: s.rooms.map((r) => D.setProductOwned(r, productId, owned)),
          })),
        addToStarter: (roomId, item) => set((s) => ({ rooms: mapRoom(s.rooms, roomId, (r) => D.addToStarter(r, item)) })),
        markStarterOwned: (roomId) => set((s) => ({ rooms: mapRoom(s.rooms, roomId, (r) => D.markStarterOwned(r)) })),
        moveUnownedToNewDesign: (roomId, name) => {
          const room = get().rooms.find((r) => r.id === roomId);
          if (!room) return null;
          const { room: next, id } = D.moveUnownedToNewDesign(room, name);
          set((s) => ({ rooms: mapRoom(s.rooms, roomId, () => next) }));
          return id;
        },
        setHousePlacement: (roomId, patch) => set((s) => ({ rooms: moved(mapRoom(s.rooms, roomId, (r) => ({ ...r, house: { ...r.house, ...patch } })), roomId) })),
        moveRoomToFloor: (roomId, level) => {
          const { rooms, projects } = get();
          const room = rooms.find((r) => r.id === roomId);
          if (!room || isOutside(room) || room.house.level === level || projects.find((p) => p.id === room.projectId)?.houseLocked) return;
          get().setHousePlacement(roomId, placeOnLevel(room, level, rooms.filter((r) => r.id !== roomId && r.projectId === room.projectId)));
        },
        snapFloor: (roomId) => {
          const { rooms, projects } = get();
          const room = rooms.find((r) => r.id === roomId);
          if (!room || isViewOnly() || projects.find((p) => p.id === room.projectId)?.houseLocked) return null;
          const done = snapFloor(room, rooms);
          if (done.rooms === rooms) return null;
          set({ rooms: done.rooms.map((r, i) => (r === rooms[i] ? r : { ...r, updatedAt: stamp() })) });
          return done;
        },

        addFeature: (roomId, feature) =>
          set((s) => ({
            rooms: shareDoors(mapRoom(s.rooms, roomId, (r) => ({ ...r, features: [...r.features, feature] })), roomId, { edited: { roomId, featureId: feature.id } }),
          })),
        updateFeature: (roomId, featureId, patch) =>
          viewerMayIf(Object.keys(patch).every((k) => k === "dressing" || k === "openAngleDeg"), set, (s) => ({
            rooms: shareDoors(
              mapRoom(s.rooms, roomId, (r) => withFeatures(r, featureId, r.features.map((f) => (f.id === featureId ? ({ ...f, ...patch } as ArchitecturalFeature) : f)))),
              roomId,
              { edited: { roomId, featureId } },
            ),
          })),
        duplicateFeature: (roomId, featureId) => {
          const room = get().rooms.find((r) => r.id === roomId);
          const source = room?.features.find((f) => f.id === featureId);
          if (!room || !source) return null;
          // Beside it on the right if that's clear. A window otherwise goes wherever there is room; anything else is left for the user to move.
          const beside = { offsetCm: source.offsetCm + source.widthCm + BESIDE_CM, widthCm: source.widthCm };
          const { y0, y1 } = featureFootprint(source);
          const windows = windowsOn(room, source.wall);
          const spot = (windows.some((f) => f.id === featureId) && clearSpot(room, source.wall, beside, { y0, y1 })) || beside;
          const copy = { ...withoutShare(source), id: nanoid(), label: `${source.label} (copy)`, ...spot, locked: false } as ArchitecturalFeature;
          if (spot.widthCm < source.widthCm) {
            // no gap is wide enough, but there may be room for one the same size if the windows move up
            const same = { ...copy, widthCm: source.widthCm, offsetCm: source.offsetCm + 0.5 } as ArchitecturalFeature;
            const to = evenSpacing({ ...room, features: [...room.features, same] }, source.wall);
            if (to && Math.min(...to.values()) >= BESIDE_CM) {
              set((s) => ({ rooms: mapRoom(s.rooms, roomId, (r) => moveAlong({ ...r, features: [...r.features, same] }, to)) }));
              return copy.id;
            }
          }
          get().addFeature(roomId, copy);
          return copy.id;
        },
        spaceWindows: (roomId, wall) => {
          const room = get().rooms.find((r) => r.id === roomId);
          const to = room && evenSpacing(room, wall);
          if (!to) return;
          set((s) => ({ rooms: mapRoom(s.rooms, roomId, (r) => moveAlong(r, to)) }));
        },
        deleteFeature: (roomId, featureId) =>
          set((s) => {
            const room = s.rooms.find((r) => r.id === roomId);
            const sharedId = room?.features.find((f) => f.id === featureId)?.sharedId;
            // a door between two rooms goes from both sides
            const rooms = s.rooms.map((r) => {
              if (r.id === roomId) return { ...withFeatures(r, featureId, r.features.filter((f) => f.id !== featureId)), updatedAt: stamp() };
              if (sharedId && r.projectId === room?.projectId && r.features.some((f) => f.sharedId === sharedId))
                return { ...r, features: r.features.filter((f) => f.sharedId !== sharedId), updatedAt: stamp() };
              return r;
            });
            return { rooms };
          }),

        // The starter room only holds what you own, so anything added to it is marked owned.
        addFurniture: (roomId, item, also) =>
          set((s) => ({ rooms: mapRoom(s.rooms, roomId, (r) => ({ ...r, furniture: settled(r, floating() ? [...withAlso(r.furniture, also), D.asAdded(r, item)] : addResting(withAlso(r.furniture, also), D.asAdded(r, item))) })) })),
        addArchitecturePiece: (roomId, item) => set((s) => ({ rooms: mapRoom(s.rooms, roomId, (r) => D.addToEveryDesign(r, item)) })),
        addFurnitureMany: (roomId, items) =>
          set((s) => ({ rooms: mapRoom(s.rooms, roomId, (r) => ({ ...r, furniture: [...r.furniture, ...items.map((i) => D.asAdded(r, i))] })) })),
        updateFurniture: (roomId, id, patch, also) =>
          viewerMayIf(!also && onlyTvSwitch(get().rooms, roomId, id, patch), set, (s) => ({
            rooms: mapRoom(s.rooms, roomId, (saved) => {
              // things on the stairs stand on the steps as they are drawn
              const was = withRisenStairs(saved, s.rooms);
              const r = also ? { ...was, furniture: withAlso(was.furniture, also) } : was;
              const moves = "xCm" in patch || "zCm" in patch || "rotationDeg" in patch;
              const group = (after: FurniturePlacement[]) => (moves ? followed(r.furniture, after, id, picked(), floating()) : after);
              return {
              ...r,
              // moving a TV panel takes the TV along; resizing or refitting it leaves the TV where it is
              furniture: group(settled(r, turnSitters(r.furniture, floating() ? r.furniture.map((f) => (f.id === id ? { ...f, ...patch } : f)) : onSills(r, r.furniture, (all) => moveResting(all, id, patch)), id), "widthCm" in patch || "heightCm" in patch ? undefined : id)),
              };
            }),
          })),
        moveToRoom: (fromId, id, toId, at) => {
          const { rooms } = get();
          const from = rooms.find((r) => r.id === fromId);
          const to = rooms.find((r) => r.id === toId);
          const piece = from?.furniture.find((f) => f.id === id);
          if (!from || !to || from === to || !piece || !canChangeRoom(piece) || D.activeLockedForMe(from) || D.activeLockedForMe(to)) return false;
          // taken far away, what goes along with it goes too, and what it held up comes down
          const far = { xCm: piece.xCm + FAR_CM, zCm: piece.zCm, rotationDeg: at.rotationDeg };
          const after = settled(from, floating() ? from.furniture.map((f) => (f.id === id ? { ...f, ...far } : f)) : onSills(from, from.furniture, (all) => moveResting(all, id, far)), id);
          const gone = (f: FurniturePlacement) => f.id === id || f.xCm > FAR_CM / 2;
          const lead = after.find((f) => f.id === id)!;
          const put = { ...lead, ...at };
          const arrived = after.filter(gone).map((f): FurniturePlacement => ({
            ...(f.id === id ? put : { ...f, xCm: f.xCm - lead.xCm + put.xCm, zCm: f.zCm - lead.zCm + put.zCm, elevationCm: Math.max(0, f.elevationCm - lead.elevationCm + put.elevationCm) }),
            groupId: undefined,
          }));
          set((s) => ({
            rooms: mapRoom(
              mapRoom(s.rooms, fromId, (r) => ({ ...r, furniture: after.filter((f) => !gone(f)) })),
              toId,
              (r) => ({ ...r, furniture: settled(r, [...r.furniture, ...arrived.map((f) => D.asAdded(r, f))]) }),
            ),
          }));
          return true;
        },
        updateFurnitureMany: (roomId, patches) =>
          set((s) => ({
            rooms: mapRoom(s.rooms, roomId, (r) => ({ ...r, furniture: r.furniture.map((f) => (patches[f.id] ? { ...f, ...patches[f.id] } : f)) })),
          })),
        arrangeFurniture: (roomId, arrange) =>
          set((s) => ({
            rooms: mapRoom(s.rooms, roomId, (r) => {
              const had = new Set(r.furniture.map((f) => f.id));
              return { ...r, furniture: arrange(r).map((f) => (had.has(f.id) ? f : D.asAdded(r, f))) };
            }),
          })),
        timeLights: (roomId, timer) =>
          set((s) => ({ rooms: mapRoom(s.rooms, roomId, (r) => ({ ...r, furniture: r.furniture.map((f) => (isLight(f) ? { ...f, light: { ...lightOf(f), timer } } : f)) })) })),
        setAllFurnitureLocked: (roomId, locked) =>
          set((s) => ({
            rooms: mapRoom(s.rooms, roomId, (r) => ({ ...r, furniture: r.furniture.map((f) => (!!f.locked === locked ? f : { ...f, locked })) })),
          })),
        duplicateFurniture: (roomId, id) => {
          const room = get().rooms.find((r) => r.id === roomId);
          const source = room?.furniture.find((f) => f.id === id);
          if (!room || !source) return null;
          // offset the copy diagonally so it is visible; nothing is auto-fitted
          const copy: FurniturePlacement = { ...structuredClone(source), id: nanoid(), groupId: undefined, name: `${source.name} (copy)`, xCm: source.xCm + 20, zCm: source.zCm + 20, locked: false };
          get().addFurniture(roomId, copy);
          return copy.id;
        },
        duplicateMany: (roomId, ids) => {
          const room = get().rooms.find((r) => r.id === roomId);
          const from = room?.furniture.filter((f) => ids.includes(f.id)) ?? [];
          if (!from.length) return [];
          const groupId = from.length > 1 ? nanoid() : undefined;
          const copies = from.map((f): FurniturePlacement => ({ ...structuredClone(f), id: nanoid(), groupId, xCm: f.xCm + 20, zCm: f.zCm + 20, locked: false }));
          get().addFurnitureMany(roomId, copies);
          return copies.map((f) => f.id);
        },
        deleteMany: (roomId, ids) =>
          set((s) => ({
            rooms: mapRoom(s.rooms, roomId, (r) => ({
              ...r,
              furniture: settled(r, ids.reduce((all, id) => (all.find((f) => f.id === id)?.locked ? all : floating() ? all.filter((f) => f.id !== id) : onSills(r, all, (x) => removeResting(x, id))), r.furniture)),
            })),
          })),
        groupFurniture: (roomId, ids, grouped) => {
          const groupId = grouped ? nanoid() : undefined;
          get().updateFurnitureMany(roomId, Object.fromEntries(ids.map((id) => [id, { groupId }])));
        },
        deleteFurniture: (roomId, id) =>
          set((s) => ({ rooms: mapRoom(s.rooms, roomId, (r) => ({ ...r, furniture: settled(r, floating() ? r.furniture.filter((f) => f.id !== id) : onSills(r, r.furniture, (all) => removeResting(all, id))) })) })),

        addProduct: (product) => set((s) => ({ products: [product, ...s.products] })),
        updateProduct: (id, patch) =>
          set((s) => ({ products: s.products.map((p) => (p.id === id ? { ...p, ...patch, updatedAt: stamp() } : p)) })),
        // Placements keep their own copy of size and colours, so removing a product never changes a room.
        deleteProduct: (id) => set((s) => ({ products: s.products.filter((p) => p.id !== id) })),

        addPin: (pin) => {
          const id = nanoid();
          set((s) => ({ inspiration: [{ ...pin, id, createdAt: stamp() }, ...s.inspiration] }));
          return id;
        },
        updatePin: (id, patch) => set((s) => ({ inspiration: s.inspiration.map((p) => (p.id === id ? { ...p, ...patch } : p)) })),
        deletePin: (id) => set((s) => ({ inspiration: s.inspiration.filter((p) => p.id !== id) })),

        addPhoto: (roomId, photo) =>
          set((s) => ({ rooms: mapRoom(s.rooms, roomId, (r) => ({ ...r, photos: [...r.photos, { ...photo, id: nanoid() }] })) })),
        removePhoto: (roomId, photoId) =>
          set((s) => ({ rooms: mapRoom(s.rooms, roomId, (r) => ({ ...r, photos: r.photos.filter((p) => p.id !== photoId) })) })),
        setFloorPlan: (roomId, plan) =>
          set((s) => ({ rooms: mapRoom(s.rooms, roomId, (r) => ({ ...r, floorPlan: plan })) })),
        updateFloorPlan: (roomId, patch) =>
          set((s) => ({
            rooms: mapRoom(s.rooms, roomId, (r) => (r.floorPlan ? { ...r, floorPlan: { ...r.floorPlan, ...patch } } : r)),
          })),
        setDesignLock: (roomId, designId, locked) => set((s) => ({ rooms: mapRoom(s.rooms, roomId, (r) => D.setDesignLock(r, designId, locked)) })),
        };
      },
      {
        limit: 200,
        // Only document data participates in undo history.
        partialize: (s) => ({ projects: s.projects, rooms: s.rooms, products: s.products, schemes: s.schemes, inspiration: s.inspiration }),
        equality: (a, b) =>
          a.rooms === b.rooms && a.projects === b.projects && a.products === b.products && a.schemes === b.schemes && a.inspiration === b.inspiration,
      },
    ),
    {
      name: "room-designer:v1",
      version: 7,
      migrate: (persisted, version) => {
        const state = persisted as { rooms?: Room[]; products?: Product[]; schemes?: MaterialScheme[]; inspiration?: InspirationPin[] };
        // v2 adds furniture to rooms
        if (version < 2 && state.rooms) state.rooms = state.rooms.map((r) => ({ ...r, furniture: r.furniture ?? [] }));
        // v3 adds the product library
        if (version < 3) state.products = state.products ?? [];
        // v4: wall finishes, skirting profile, lighting, saved views and material schemes
        if (version < 4) {
          state.schemes = state.schemes ?? [];
          if (state.rooms) state.rooms = state.rooms.map(migrateRoomV4);
        }
        // v5: room designs (starter room + alternatives) and a place in the house plan
        if (version < 5 && state.rooms) {
          const byProject = new Map<string, Room[]>();
          for (const r of state.rooms) byProject.set(r.projectId, [...(byProject.get(r.projectId) ?? []), r]);
          const places = new Map<string, HousePlacement>();
          for (const rs of byProject.values()) for (const [id, p] of D.defaultHousePlacements(rs)) places.set(id, p);
          state.rooms = state.rooms.map((r) => D.migrateRoomV5(r, places.get(r.id)));
        }
        // v6: inspiration board
        if (version < 6) state.inspiration = state.inspiration ?? [];
        // v7: doors between rooms are shared by both rooms
        if (version < 7 && state.rooms) for (const projectId of new Set(state.rooms.map((r) => r.projectId))) state.rooms = reconcileSharedDoors(state.rooms, projectId);
        return state as ProjectState;
      },
      storage: createJSONStorage(() => pageStorage()),
      partialize: (s) => ({
        projects: s.projects,
        rooms: s.rooms,
        products: s.products,
        schemes: s.schemes,
        inspiration: s.inspiration,
        activeProjectId: s.activeProjectId,
        activeRoomId: s.activeRoomId,
      }),
    },
  ),
);

/** Phase 4 room shape from a Phase 1-3 room: paint colours become paint finishes. Exported for tests and imports. */
export function migrateRoomV4(r: Room): Room {
  const old = r as Room & { wallColor?: string; wallFinishes: Partial<Record<WallId, { color: string }>> };
  const wallFinishes: Room["wallFinishes"] = {};
  for (const [side, f] of Object.entries(old.wallFinishes ?? {})) if (f) wallFinishes[side as WallId] = { kind: "paint", sheen: "matt", ...f };
  const { wallColor, ...rest } = old;
  return {
    ...rest,
    wallFinish: old.wallFinish ?? { kind: "paint", color: wallColor ?? "#ece6dc", sheen: "matt" },
    wallFinishes,
    skirtingProfile: old.skirtingProfile ?? "square",
    lighting: old.lighting ?? defaultRoomLighting(),
    views: old.views ?? [],
  };
}

/** The room that is open, with its stairs joined to the floors above and below. */
export const useActiveRoom = () =>
  useProjectStore((s) => connected(s.rooms).find((r) => r.id === s.activeRoomId) ?? null);

/**
 * Live edits (dragging, gizmo transforms) update the 3D objects directly and are
 * committed once at the end, so each drag is a single undo step.
 */
export const undo = () => historyStep("undo");
export const redo = () => historyStep("redo");

/** Undo and redo can't take back someone else's lock or change their locked design either. */
function historyStep(which: "undo" | "redo") {
  if (isViewOnly()) return;
  const before = useProjectStore.getState().rooms;
  const t = useProjectStore.temporal.getState();
  t[which]();
  const after = useProjectStore.getState().rooms;
  const kept = D.keepLockedRooms(before, after, currentUserId());
  if (!kept.refused) return;
  onLockRefused?.();
  t.pause();
  useProjectStore.setState({ rooms: kept.roomKept ? before : kept.rooms });
  t.resume();
}

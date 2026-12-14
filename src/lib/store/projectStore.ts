"use client";

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import { temporal } from "zundo";
import { nanoid } from "nanoid";
import type { ArchitecturalFeature, FloorPlanReference, FurniturePlacement, MaterialScheme, Product, Project, ReferencePhoto, Room, RoomLighting, SavedView, WallFinish, WallSide } from "../types";
import { defaultRoomLighting } from "../lighting";
import { createProject, createRoom, DEFAULT_PROJECT_NAME, type RoomInput } from "../defaults";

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
  activeProjectId: string | null;
  activeRoomId: string | null;

  ensureProject: () => string;
  addProject: (name: string) => string;
  renameProject: (id: string, name: string) => void;
  deleteProject: (id: string) => void;
  setActiveProject: (id: string) => void;

  addRoom: (input: RoomInput) => string;
  updateRoom: (id: string, patch: Partial<Omit<Room, "id" | "projectId" | "features">>) => void;
  duplicateRoom: (id: string) => string | null;
  deleteRoom: (id: string) => void;
  setActiveRoom: (id: string | null) => void;
  /** Set the default finish (wall = null) or one wall's override (finish = null removes the override). */
  setWallFinish: (roomId: string, wall: WallSide | null, finish: WallFinish | null) => void;
  setLighting: (roomId: string, lighting: RoomLighting) => void;
  addView: (roomId: string, view: Omit<SavedView, "id" | "createdAt">) => string;
  updateView: (roomId: string, id: string, patch: Partial<SavedView>) => void;
  deleteView: (roomId: string, id: string) => void;
  saveScheme: (roomId: string, name: string) => string | null;
  applyScheme: (roomId: string, schemeId: string) => void;
  renameScheme: (id: string, name: string) => void;
  deleteScheme: (id: string) => void;

  addFeature: (roomId: string, feature: ArchitecturalFeature) => void;
  updateFeature: (roomId: string, featureId: string, patch: Partial<ArchitecturalFeature>) => void;
  duplicateFeature: (roomId: string, featureId: string) => string | null;
  deleteFeature: (roomId: string, featureId: string) => void;

  addFurniture: (roomId: string, item: FurniturePlacement) => void;
  updateFurniture: (roomId: string, id: string, patch: Partial<FurniturePlacement>) => void;
  duplicateFurniture: (roomId: string, id: string) => string | null;
  deleteFurniture: (roomId: string, id: string) => void;

  addProduct: (product: Product) => void;
  updateProduct: (id: string, patch: Partial<Product>) => void;
  deleteProduct: (id: string) => void;

  addPhoto: (roomId: string, photo: Omit<ReferencePhoto, "id">) => void;
  removePhoto: (roomId: string, photoId: string) => void;
  setFloorPlan: (roomId: string, plan: FloorPlanReference | undefined) => void;
  updateFloorPlan: (roomId: string, patch: Partial<FloorPlanReference>) => void;
}

const stamp = () => new Date().toISOString();

const mapRoom = (rooms: Room[], id: string, fn: (r: Room) => Room) =>
  rooms.map((r) => (r.id === id ? { ...fn(r), updatedAt: stamp() } : r));

export const useProjectStore = create<ProjectState>()(
  persist(
    temporal(
      (set, get) => ({
        projects: [],
        rooms: [],
        products: [],
        schemes: [],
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
            return { projects, rooms, activeProjectId, activeRoomId };
          }),
        setActiveProject: (id) =>
          set((s) => ({
            activeProjectId: id,
            activeRoomId: s.rooms.find((r) => r.projectId === id)?.id ?? null,
          })),

        addRoom: (input) => {
          const projectId = get().ensureProject();
          const room = createRoom(projectId, input);
          set((s) => ({ rooms: [...s.rooms, room], activeRoomId: room.id }));
          return room.id;
        },
        updateRoom: (id, patch) => set((s) => ({ rooms: mapRoom(s.rooms, id, (r) => ({ ...r, ...patch })) })),
        duplicateRoom: (id) => {
          const source = get().rooms.find((r) => r.id === id);
          if (!source) return null;
          const copy: Room = {
            ...structuredClone(source),
            id: nanoid(),
            name: `${source.name} (copy)`,
            features: source.features.map((f) => ({ ...f, id: nanoid() })),
            furniture: source.furniture.map((f) => ({ ...f, id: nanoid() })),
            createdAt: stamp(),
            updatedAt: stamp(),
          };
          set((s) => ({ rooms: [...s.rooms, copy], activeRoomId: copy.id }));
          return copy.id;
        },
        deleteRoom: (id) =>
          set((s) => {
            const rooms = s.rooms.filter((r) => r.id !== id);
            const activeRoomId =
              s.activeRoomId === id ? rooms.find((r) => r.projectId === s.activeProjectId)?.id ?? null : s.activeRoomId;
            return { rooms, activeRoomId };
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
        setLighting: (roomId, lighting) => set((s) => ({ rooms: mapRoom(s.rooms, roomId, (r) => ({ ...r, lighting })) })),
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

        addFeature: (roomId, feature) =>
          set((s) => ({ rooms: mapRoom(s.rooms, roomId, (r) => ({ ...r, features: [...r.features, feature] })) })),
        updateFeature: (roomId, featureId, patch) =>
          set((s) => ({
            rooms: mapRoom(s.rooms, roomId, (r) => ({
              ...r,
              features: r.features.map((f) => (f.id === featureId ? ({ ...f, ...patch } as ArchitecturalFeature) : f)),
            })),
          })),
        duplicateFeature: (roomId, featureId) => {
          const room = get().rooms.find((r) => r.id === roomId);
          const source = room?.features.find((f) => f.id === featureId);
          if (!room || !source) return null;
          // Place the copy immediately to the right; the user can adjust. Nothing is auto-fitted.
          const copy = { ...source, id: nanoid(), label: `${source.label} (copy)`, offsetCm: source.offsetCm + source.widthCm + 10, locked: false };
          get().addFeature(roomId, copy as ArchitecturalFeature);
          return copy.id;
        },
        deleteFeature: (roomId, featureId) =>
          set((s) => ({
            rooms: mapRoom(s.rooms, roomId, (r) => ({ ...r, features: r.features.filter((f) => f.id !== featureId) })),
          })),

        addFurniture: (roomId, item) =>
          set((s) => ({ rooms: mapRoom(s.rooms, roomId, (r) => ({ ...r, furniture: [...r.furniture, item] })) })),
        updateFurniture: (roomId, id, patch) =>
          set((s) => ({
            rooms: mapRoom(s.rooms, roomId, (r) => ({
              ...r,
              furniture: r.furniture.map((f) => (f.id === id ? { ...f, ...patch } : f)),
            })),
          })),
        duplicateFurniture: (roomId, id) => {
          const room = get().rooms.find((r) => r.id === roomId);
          const source = room?.furniture.find((f) => f.id === id);
          if (!room || !source) return null;
          // offset the copy diagonally so it is visible; nothing is auto-fitted
          const copy: FurniturePlacement = { ...structuredClone(source), id: nanoid(), name: `${source.name} (copy)`, xCm: source.xCm + 20, zCm: source.zCm + 20, locked: false };
          get().addFurniture(roomId, copy);
          return copy.id;
        },
        deleteFurniture: (roomId, id) =>
          set((s) => ({ rooms: mapRoom(s.rooms, roomId, (r) => ({ ...r, furniture: r.furniture.filter((f) => f.id !== id) })) })),

        addProduct: (product) => set((s) => ({ products: [product, ...s.products] })),
        updateProduct: (id, patch) =>
          set((s) => ({ products: s.products.map((p) => (p.id === id ? { ...p, ...patch, updatedAt: stamp() } : p)) })),
        // Placements keep their own copy of size and colours, so removing a product never changes a room.
        deleteProduct: (id) => set((s) => ({ products: s.products.filter((p) => p.id !== id) })),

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
      }),
      {
        limit: 200,
        // Only document data participates in undo history.
        partialize: (s) => ({ projects: s.projects, rooms: s.rooms, products: s.products, schemes: s.schemes }),
        equality: (a, b) => a.rooms === b.rooms && a.projects === b.projects && a.products === b.products && a.schemes === b.schemes,
      },
    ),
    {
      name: "room-designer:v1",
      version: 4,
      migrate: (persisted, version) => {
        const state = persisted as { rooms?: Room[]; products?: Product[]; schemes?: MaterialScheme[] };
        // v2 adds furniture to rooms
        if (version < 2 && state.rooms) state.rooms = state.rooms.map((r) => ({ ...r, furniture: r.furniture ?? [] }));
        // v3 adds the product library
        if (version < 3) state.products = state.products ?? [];
        // v4: wall finishes, skirting profile, lighting, saved views and material schemes
        if (version < 4) {
          state.schemes = state.schemes ?? [];
          if (state.rooms) state.rooms = state.rooms.map(migrateRoomV4);
        }
        return state as ProjectState;
      },
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({
        projects: s.projects,
        rooms: s.rooms,
        products: s.products,
        schemes: s.schemes,
        activeProjectId: s.activeProjectId,
        activeRoomId: s.activeRoomId,
      }),
    },
  ),
);

/** Phase 4 room shape from a Phase 1-3 room: paint colours become paint finishes. Exported for tests and imports. */
export function migrateRoomV4(r: Room): Room {
  const old = r as Room & { wallColor?: string; wallFinishes: Partial<Record<WallSide, { color: string }>> };
  const wallFinishes: Room["wallFinishes"] = {};
  for (const [side, f] of Object.entries(old.wallFinishes ?? {})) if (f) wallFinishes[side as WallSide] = { kind: "paint", sheen: "matt", ...f };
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

export const useActiveRoom = () =>
  useProjectStore((s) => s.rooms.find((r) => r.id === s.activeRoomId) ?? null);

/**
 * Live edits (dragging, gizmo transforms) update the 3D objects directly and are
 * committed once at the end, so each drag is a single undo step.
 */
export const undo = () => useProjectStore.temporal.getState().undo();
export const redo = () => useProjectStore.temporal.getState().redo();

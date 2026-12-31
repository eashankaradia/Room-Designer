"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { pageStorage } from "./deviceStorage";
import type { PresentMoment } from "../garden/present";
import type { ExteriorPick } from "../exterior/pick";
import type { WallReach } from "../exterior/design";
import type { ProceduralParams, SavedView, WallId } from "../types";

export type ViewMode = "orbit" | "dollhouse" | "top" | "walk" | "plan" | "house";
export type Projection = "perspective" | "orthographic";
export type SidebarSection =
  | "projects"
  | "rooms"
  | "designs"
  | "furniture"
  | "products"
  | "materials"
  | "lighting"
  | "references"
  | "inspiration"
  | "settings";

export type Selection =
  | { kind: "room" }
  | { kind: "wall"; wall: WallId }
  | { kind: "feature"; id: string }
  | { kind: "furniture"; id: string }
  | null;

export interface Settings {
  eyeHeightCm: number;
  /** Mirrors show a real reflection of the room (one extra render per mirror). */
  mirrorReflections: boolean;
  walkSpeedCmPerSec: number;
  /** How fast the arrows turn your head on a walk; dragging and the mouse go along with it. */
  walkTurnDegPerSec: number;
  /** The walk's arrows on screen. Off, for walking by keyboard and mouse. */
  walkPads: boolean;
  shadows: boolean;
  showGrid: boolean;
  showDimensions: boolean;
  /** Say in the 3D view what is kept in every cupboard, wardrobe and chest. Off: nothing is written over the room. */
  storageLabelsOn: boolean;
  quality: "balanced" | "high";
  snapping: boolean;
  /** Pieces stay wherever they are let go, in mid-air too. Off: moved pieces always rest on the floor, furniture or the stairs. */
  floating: boolean;
  /**
   * Realistic lighting: no fill light, so the room is only as bright as the
   * daylight through its glass and the lights that are on make it.
   */
  realisticLighting: boolean;
  /** Realistic lighting: a sunny day or a grey one. */
  sky: "sunny" | "overcast";
}

export type Page = "home" | "editor" | "products" | "designs";

export type PlanTool = "select" | "shape" | "draw";

/** The garden area whose shape is being drawn or changed on the plan: one already there, or a new one made from a library piece. */
export interface AreaEdit {
  id?: string;
  presetId?: string;
  /** Drawing the middle of a path this wide, rather than an edge. */
  pathCm?: number;
}
export type SetupStep = "walls" | "openings";

export type GizmoMode = "move" | "rotate" | "resize";

/** The full page of pieces to add: a section's pieces, a search, and the piece looked at closely. All empty: every section. */
export interface Browsing {
  section: string | null;
  query: string;
  piece: string | null;
}

/** The day is playing or the garden is being shown off: nothing can be selected or changed. */
export const onlyLooking = (s: Pick<UIState, "live" | "presenting">) => s.live || !!s.presenting;

interface UIState {
  viewMode: ViewMode;
  /** The view to go back to at the end of a walk. */
  beforeWalk: ViewMode;
  projection: Projection;
  /** Automatically hide walls between the camera and the room (dollhouse cut-away). */
  cutaway: boolean;
  hiddenWalls: WallId[];
  showFurniture: boolean;
  /** Dummy people: shown, and walking ones walk. */
  showPeople: boolean;
  /** In a household: show everyone's homes, designs and products, or only your own. */
  whose: "everyone" | "mine";
  /** Hide the buttons over the view, so only the room shows. */
  controlsHidden: boolean;
  /** The day is playing (see lib/live): only for looking at, so nothing can be selected. */
  live: boolean;
  /** The garden is being shown off at this time of day (see lib/garden/present): only for looking at too. */
  presenting: PresentMoment | null;
  /** With `presenting`: it is the whole house from outside, not one garden. */
  presentingHouse: boolean;
  /** Asked for from a menu: a driveway or garage to draw on the house plan, until the plan takes it up. */
  drawOutside: "driveway" | "garage" | null;
  askToDraw: (kind: "driveway" | "garage" | null) => void;
  /** The help line at the bottom was closed; it comes back when the buttons are shown again. */
  hintDismissed: boolean;
  /** The extra view tools behind the toolbar's arrow are showing. */
  moreTools: boolean;
  /** The profile window (your account and household), opened from the picture at the top right. */
  profileOpen: boolean;
  /** Bumped when a change is refused because the design is locked by someone else, to make the notice shake. */
  lockNudge: number;
  /** The light map: lux from the room's lights on the floor (0) or at table height. */
  /** minimised: the legend is folded to a small chip so the room shows; switching the map on opens it again. */
  lightMap: { show: boolean; heightCm: 0 | 75; minimised?: boolean };
  gizmo: GizmoMode;
  /** What a tap on the plan does: select things, reshape the walls, or draw a new outline. */
  planTool: PlanTool;
  /** The "Fit a kitchen" dialog. */
  kitchenDialog: boolean;
  /** Corners placed so far while drawing a room outline (plan cm). */
  drawPoints: Array<{ xCm: number; zCm: number }>;
  /** The full page of pieces to add, over the room; null when closed. */
  browse: Browsing | null;
  /** Setting up a new room's structure (walls, then doors and windows) before furnishing it. */
  setup: { roomId: string; step: SetupStep } | null;
  /** The corner picked while reshaping, by index round the outline. */
  shapeCorner: number | null;
  /** The side picked while reshaping, by the corner it starts from. */
  shapeSide: number | null;
  /** Shaping an area in the garden instead of the garden itself. */
  areaEdit: AreaEdit | null;
  /** Snap guides to draw while dragging (plan coordinates, cm). */
  guides: Array<{ a: { x: number; z: number }; b: { x: number; z: number } }>;
  /** Live transform of the piece being dragged, committed to the document on release. */
  preview: { id: string; xCm: number; zCm: number; elevationCm: number; rotationDeg: number; params?: ProceduralParams } | null;
  /** 3D files that failed to load, by placement id, so the inspector can say why the generated model is shown. */
  modelErrors: Record<string, string>;
  showCeiling: boolean;
  /** The Add Product dialog: adding a new product, or editing one from the library. */
  productDialog: { mode: "new"; placeAfter?: boolean } | { mode: "edit"; id: string } | null;
  /** The design whose shopping list is open. */
  shoppingList: { roomId: string; designId: string } | null;
  selection: Selection;
  /** In the 3D view of an outdoor place: the house and every other place outside are there too, all to be changed. Off: just the one place. */
  wholeOutside: boolean;
  setWholeOutside: (v: boolean) => void;
  /** In the 3D and overhead views of a room: every other room of its floor is there too, all to be changed. Off: just the one room. */
  wholeFloor: boolean;
  /** Floors whose rooms were put back after being closed up (see lib/snapFloor): left alone until one of them moves. */
  floorsLeftOpen: string[];
  setWholeFloor: (v: boolean) => void;
  leaveFloorOpen: (key: string) => void;
  /** What of the house was tapped from outdoors, instead of anything in `selection`, and how far a change to a wall reaches. */
  outsidePick: ExteriorPick | null;
  setOutsidePick: (p: ExteriorPick) => void;
  outsideReach: WallReach;
  setOutsideReach: (r: WallReach) => void;
  /** Several pieces chosen together (the selected one among them), and whether tapping adds more. */
  picked: string[];
  picking: boolean;
  sidebarSection: SidebarSection;
  /** The piece panel's "Position and more" fold is open. */
  pieceDetails: boolean;
  /** The "What's inside" panel is showing, for the selected storage piece. */
  storageOpen: boolean;
  /** The part of the selected piece (a shelf, a drawer) being filled or labelled, marked in 3D. */
  storageSpace: string | null;
  setStorageOpen: (v: boolean) => void;
  setStorageSpace: (key: string | null) => void;
  setPieceDetails: (v: boolean) => void;
  /** The menu drawer on a phone or narrow screen (the sidebar is always shown on a wide screen). */
  sidebarOpen: boolean;
  /** The home page (summaries and links) or the editor. */
  page: Page;
  /** The designs page: the room whose designs show (null: every room), and the page to go back to. */
  designsRoom: string | null;
  designsBack: Page;
  /** Show only this person's designs (their account), or everyone's. */
  designOwner: string | null;
  activePhotoId: string | null;
  photoOverlay: { mode: "panel" | "overlay"; opacity: number };
  settings: Settings;
  /** Increments to ask the camera rig to re-frame the room. */
  frameRequest: number;
  /** A saved view to move the camera to on the next framing. */
  pendingView: SavedView | null;
  /** Looking straight at one wall, flat (orthographic), to arrange the things on it; `back` is the view to return to. */
  wallFlat: { wall: WallId; back: SavedView | null } | null;
  /** A wall just clicked in 3D: offer to look at it flat, rather than going there on a stray click. */
  askWall: WallId | null;
  /** The photo page is open: true-to-life pictures of the room. */
  photoOpen: boolean;
  /** High-quality still render: `scale` multiplies the on-screen resolution. */
  render: { status: "idle" | "rendering" | "done"; scale: number; url?: string; width?: number; height?: number };

  setViewMode: (m: ViewMode) => void;
  setPlanTool: (t: PlanTool) => void;
  setKitchenDialog: (open: boolean) => void;
  setBrowse: (b: Partial<Browsing> | null) => void;
  setDrawPoints: (p: Array<{ xCm: number; zCm: number }>) => void;
  /** Move the new-room setup to a step, or finish it (null: on to furniture). */
  setSetup: (roomId: string, step: SetupStep | null, draw?: boolean) => void;
  setShapeCorner: (i: number | null) => void;
  setShapeSide: (i: number | null) => void;
  /** Draw or reshape a garden area on the plan. */
  editArea: (a: AreaEdit, tool: "shape" | "draw") => void;
  setProjection: (p: Projection) => void;
  setCutaway: (v: boolean) => void;
  toggleWall: (w: WallId) => void;
  setShowFurniture: (v: boolean) => void;
  setShowPeople: (v: boolean) => void;
  setWhose: (v: "everyone" | "mine") => void;
  setControlsHidden: (v: boolean) => void;
  setHintDismissed: (v: boolean) => void;
  setMoreTools: (v: boolean) => void;
  setProfileOpen: (v: boolean) => void;
  nudgeLock: () => void;
  setLightMap: (p: Partial<UIState["lightMap"]>) => void;
  /** Start showing the garden off (from eye level), change the time of day, or stop. */
  present: (m: PresentMoment | null, house?: boolean) => void;
  setGizmo: (g: GizmoMode) => void;
  setGuides: (g: UIState["guides"]) => void;
  setPreview: (p: UIState["preview"]) => void;
  setModelError: (id: string, message: string | null) => void;
  showAllWalls: () => void;
  setShowCeiling: (v: boolean) => void;
  setProductDialog: (d: UIState["productDialog"]) => void;
  setShoppingList: (l: UIState["shoppingList"]) => void;
  select: (s: Selection) => void;
  /** Start or stop choosing several pieces. */
  setPicking: (on: boolean) => void;
  /** Add a piece to the ones chosen together, or leave it out again. */
  pick: (id: string) => void;
  setPicked: (ids: string[]) => void;
  /** Select a clicked wall and offer the flat view of it. */
  offerWallView: (wall: WallId) => void;
  dismissWallOffer: () => void;
  setSidebarSection: (s: SidebarSection) => void;
  setSidebarOpen: (v: boolean) => void;
  /** Show a sidebar panel from a button elsewhere (opens the drawer on a phone). */
  openSection: (s: SidebarSection) => void;
  setPage: (page: Page) => void;
  /** All the designs of a room (or of the whole home) together, as pictures. */
  openDesigns: (roomId: string | null) => void;
  setDesignsRoom: (roomId: string | null) => void;
  setDesignOwner: (userId: string | null) => void;
  setActivePhoto: (id: string | null) => void;
  setPhotoOverlay: (p: Partial<UIState["photoOverlay"]>) => void;
  updateSettings: (s: Partial<Settings>) => void;
  requestFrame: () => void;
  goToView: (v: SavedView) => void;
  clearPendingView: () => void;
  setPhotoOpen: (v: boolean) => void;
  startRender: (scale: number) => void;
  finishRender: (url: string, width: number, height: number) => void;
  closeRender: () => void;
  /** Look at a wall flat, straight on (`view` from flatWallView); `back` is where to return to (kept if already flat). */
  openWallView: (wall: WallId, view: SavedView, back: SavedView | null) => void;
  /** Leave the flat wall view, back to where the camera was. */
  closeWallView: () => void;
}

export const useUIStore = create<UIState>()(
  persist(
    (set) => ({
      viewMode: "dollhouse",
      beforeWalk: "dollhouse",
      projection: "perspective",
      cutaway: true,
      hiddenWalls: [],
      showFurniture: true,
      showPeople: true,
      whose: "everyone",
      controlsHidden: false,
      live: false,
      presenting: null,
      presentingHouse: false,
      drawOutside: null,
      hintDismissed: false,
      moreTools: false,
      profileOpen: false,
      lockNudge: 0,
      lightMap: { show: false, heightCm: 0 },
      gizmo: "move",
      planTool: "select",
      kitchenDialog: false,
      browse: null,
      drawPoints: [],
      shapeCorner: null,
      shapeSide: null,
      areaEdit: null,
      setup: null,
      guides: [],
      preview: null,
      modelErrors: {},
      showCeiling: false,
      productDialog: null,
      shoppingList: null,
      selection: null,
      wholeOutside: true,
      setWholeOutside: (wholeOutside) => set((s) => ({ wholeOutside, outsidePick: null, frameRequest: s.frameRequest + 1 })),
      wholeFloor: false,
      floorsLeftOpen: [],
      setWholeFloor: (wholeFloor) => set((s) => ({ wholeFloor, askWall: null, frameRequest: s.frameRequest + 1 })),
      leaveFloorOpen: (key) => set((s) => ({ floorsLeftOpen: [...s.floorsLeftOpen.slice(-19), key] })),
      outsidePick: null,
      setOutsidePick: (outsidePick) => set((s) => (onlyLooking(s) ? s : { outsidePick, selection: null, askWall: null, picked: [], picking: false, storageSpace: null })),
      outsideReach: "side",
      setOutsideReach: (outsideReach) => set({ outsideReach }),
      picked: [],
      picking: false,
      sidebarSection: "rooms",
      sidebarOpen: false,
      pieceDetails: false,
      storageOpen: false,
      storageSpace: null,
      setStorageOpen: (storageOpen) => set({ storageOpen }),
      setStorageSpace: (storageSpace) => set({ storageSpace }),
      setPieceDetails: (pieceDetails) => set({ pieceDetails }),
      page: "home",
      designsRoom: null,
      designsBack: "home",
      designOwner: null,
      activePhotoId: null,
      photoOverlay: { mode: "panel", opacity: 0.5 },
      settings: {
        eyeHeightCm: 160,
        mirrorReflections: true,
        walkSpeedCmPerSec: 140,
        walkTurnDegPerSec: 80,
        walkPads: true,
        shadows: true,
        showGrid: true,
        showDimensions: true,
        storageLabelsOn: false,
        quality: "balanced",
        snapping: true,
        floating: false,
        realisticLighting: false,
        sky: "sunny",
      },
      frameRequest: 0,
      pendingView: null,
      wallFlat: null,
      askWall: null,
      photoOpen: false,
      render: { status: "idle", scale: 2 },

      setViewMode: (viewMode) =>
        set((s) => ({ viewMode, outsidePick: null, beforeWalk: s.viewMode === "walk" ? s.beforeWalk : s.viewMode, wallFlat: null, askWall: null, frameRequest: s.frameRequest + 1, showCeiling: viewMode === "walk" ? true : s.showCeiling, ...(viewMode === "plan" ? {} : { planTool: "select", areaEdit: null }) })),
      setDrawPoints: (drawPoints) => set({ drawPoints }),
      setKitchenDialog: (kitchenDialog) => set({ kitchenDialog }),
      setBrowse: (b) => set((s) => ({ browse: b && { section: null, query: "", piece: null, ...s.browse, ...b } })),
      setSetup: (roomId, step, draw) =>
        set((s) =>
          step === null
            ? { setup: null, planTool: "select", drawPoints: [], viewMode: "orbit", frameRequest: s.frameRequest + 1, sidebarSection: "rooms", page: "editor" }
            : {
                setup: { roomId, step },
                viewMode: "plan",
                planTool: step === "walls" ? (draw ? "draw" : "shape") : "select",
                drawPoints: [],
                shapeCorner: null,
                shapeSide: null,
                areaEdit: null,
                selection: step === "openings" ? { kind: "room" } : null,
                frameRequest: s.frameRequest + 1,
                page: "editor",
              },
        ),
      setShapeCorner: (shapeCorner) => set({ shapeCorner, shapeSide: null }),
      setShapeSide: (shapeSide) => set({ shapeSide, shapeCorner: null }),
      editArea: (areaEdit, planTool) => set((s) => ({ areaEdit, planTool, drawPoints: [], shapeCorner: null, shapeSide: null, selection: null, viewMode: "plan", frameRequest: s.viewMode === "plan" ? s.frameRequest : s.frameRequest + 1 })),
      setPlanTool: (planTool) =>
        set((s) => ({ planTool, areaEdit: null, drawPoints: [], shapeCorner: null, shapeSide: null, viewMode: planTool === "select" ? s.viewMode : "plan", selection: planTool === "select" ? s.selection : null, frameRequest: planTool === "select" ? s.frameRequest : s.frameRequest + 1 })),
      setProjection: (projection) => set((s) => ({ projection, frameRequest: s.frameRequest + 1 })),
      setCutaway: (cutaway) => set({ cutaway }),
      toggleWall: (w) =>
        set((s) => ({ hiddenWalls: s.hiddenWalls.includes(w) ? s.hiddenWalls.filter((x) => x !== w) : [...s.hiddenWalls, w] })),
      showAllWalls: () => set({ hiddenWalls: [] }),
      setShowFurniture: (showFurniture) => set({ showFurniture }),
      setShowPeople: (showPeople) => set({ showPeople }),
      setWhose: (whose) => set({ whose }),
      // showing the buttons again brings the help line back, ready to be closed again
      setControlsHidden: (controlsHidden) => set((s) => ({ controlsHidden, hintDismissed: controlsHidden ? s.hintDismissed : false })),
      setHintDismissed: (hintDismissed) => set({ hintDismissed }),
      setMoreTools: (moreTools) => set({ moreTools }),
      setProfileOpen: (profileOpen) => set({ profileOpen }),
      nudgeLock: () => set((s) => ({ lockNudge: s.lockNudge + 1 })),
      setLightMap: (p) => set((s) => ({ lightMap: { ...s.lightMap, ...(p.show ? { minimised: false } : {}), ...p } })),
      present: (presenting, house) =>
        set((s) => (presenting && !s.presenting ? { presenting, presentingHouse: !!house, ...(house ? { viewMode: "house" as const } : { viewMode: "walk" as const, beforeWalk: s.viewMode === "walk" ? s.beforeWalk : s.viewMode }), wallFlat: null, selection: null, outsidePick: null, askWall: null, picked: [], picking: false, storageSpace: null, moreTools: false } : { presenting })),
      askToDraw: (drawOutside) => set(drawOutside ? { drawOutside, page: "editor", viewMode: "house", wallFlat: null, outsidePick: null, askWall: null, planTool: "select", areaEdit: null, sidebarOpen: false } : { drawOutside }),
      setGizmo: (gizmo) => set({ gizmo }),
      setGuides: (guides) => set({ guides }),
      setPreview: (preview) => set({ preview }),
      setModelError: (id, message) =>
        set((s) => {
          if ((s.modelErrors[id] ?? null) === message) return s;
          const modelErrors = { ...s.modelErrors };
          if (message) modelErrors[id] = message;
          else delete modelErrors[id];
          return { modelErrors };
        }),
      setShowCeiling: (showCeiling) => set({ showCeiling }),
      setProductDialog: (productDialog) => set({ productDialog }),
      setShoppingList: (shoppingList) => set({ shoppingList }),
      select: (selection) =>
        set((s) => {
          if (onlyLooking(s) && selection) return s;
          const piece = selection?.kind === "furniture" ? selection.id : null;
          // choosing several: another piece joins them; anything else ends it
          const picked = piece && s.picking ? [...new Set([...s.picked, piece])] : piece && s.picked.includes(piece) ? s.picked : [];
          return { selection, outsidePick: null, askWall: null, storageSpace: null, ...(picked.length || s.picked.length ? { picked } : {}), ...(s.picking && !piece ? { picking: false } : {}) };
        }),
      setPicking: (picking) => set((s) => ({ picking, picked: picking && s.selection?.kind === "furniture" ? [...new Set([...s.picked, s.selection.id])] : s.picked })),
      pick: (id) =>
        set((s) => {
          const now = s.picked.length ? s.picked : s.selection?.kind === "furniture" ? [s.selection.id] : [];
          const picked = now.includes(id) ? now.filter((x) => x !== id) : [...now, id];
          const at = picked.includes(id) ? id : picked[picked.length - 1];
          return { picked, selection: at ? { kind: "furniture", id: at } : s.selection, askWall: null, storageSpace: null };
        }),
      setPicked: (picked) => set({ picked }),
      offerWallView: (wall) => set((s) => (onlyLooking(s) ? s : { selection: { kind: "wall", wall }, outsidePick: null, askWall: wall })),
      dismissWallOffer: () => set({ askWall: null }),
      setSidebarSection: (sidebarSection) => set({ sidebarSection }),
      setSidebarOpen: (sidebarOpen) => set({ sidebarOpen }),
      // the drawer only exists below the lg breakpoint; a wide screen always shows the sidebar
      openSection: (sidebarSection) => set({ sidebarSection, page: "editor", sidebarOpen: typeof window !== "undefined" && window.innerWidth < 1024 }),
      setPage: (page) => set({ page }),
      openDesigns: (designsRoom) => set((s) => ({ page: "designs", designsRoom, designsBack: s.page === "designs" ? s.designsBack : s.page, sidebarOpen: false })),
      setDesignsRoom: (designsRoom) => set({ designsRoom }),
      setDesignOwner: (designOwner) => set({ designOwner }),
      setActivePhoto: (activePhotoId) => set({ activePhotoId }),
      setPhotoOverlay: (p) => set((s) => ({ photoOverlay: { ...s.photoOverlay, ...p } })),
      updateSettings: (p) => set((s) => ({ settings: { ...s.settings, ...p } })),
      requestFrame: () => set((s) => ({ frameRequest: s.frameRequest + 1 })),
      goToView: (v) =>
        set((s) => ({
          wallFlat: null,
          askWall: null,
          pendingView: v,
          beforeWalk: s.viewMode === "walk" ? s.beforeWalk : s.viewMode,
          viewMode: v.mode,
          projection: v.projection,
          showCeiling: v.mode === "walk" ? true : s.showCeiling,
          frameRequest: s.frameRequest + 1,
        })),
      clearPendingView: () => set({ pendingView: null }),
      openWallView: (wall, view, back) =>
        set((s) => {
          return {
            askWall: null,
            wallFlat: { wall, back: s.wallFlat ? s.wallFlat.back : back },
            selection: s.selection?.kind === "furniture" ? s.selection : { kind: "wall", wall },
            pendingView: view,
            viewMode: "orbit",
            projection: "orthographic",
            frameRequest: s.frameRequest + 1,
          };
        }),
      closeWallView: () =>
        set((s) => {
          if (!s.wallFlat) return s;
          const back = s.wallFlat.back;
          return back
            ? { wallFlat: null, pendingView: back, viewMode: back.mode, projection: back.projection, frameRequest: s.frameRequest + 1 }
            : { wallFlat: null, viewMode: "dollhouse", projection: "perspective", frameRequest: s.frameRequest + 1 };
        }),
      setPhotoOpen: (photoOpen) => set({ photoOpen }),
      startRender: (scale) => set({ render: { status: "rendering", scale } }),
      finishRender: (url, width, height) => set((s) => ({ render: { ...s.render, status: "done", url, width, height } })),
      closeRender: () => set((s) => ({ render: { status: "idle", scale: s.render.scale } })),
    }),
    {
      name: "room-designer:ui",
      storage: createJSONStorage(() => pageStorage()),
      // merge so settings added in later versions get their defaults
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<UIState>;
        return { ...current, ...p, settings: { ...current.settings, ...(p.settings ?? {}) } };
      },
      partialize: (s) => ({
        viewMode: s.viewMode === "walk" ? "dollhouse" : s.viewMode,
        projection: s.projection,
        cutaway: s.cutaway,
        wholeOutside: s.wholeOutside,
        wholeFloor: s.wholeFloor,
        floorsLeftOpen: s.floorsLeftOpen,
        settings: s.settings,
        showFurniture: s.showFurniture,
        showPeople: s.showPeople,
        whose: s.whose,
        hintDismissed: s.hintDismissed,
        lightMap: s.lightMap,
        sidebarSection: s.sidebarSection,
        pieceDetails: s.pieceDetails,
        page: s.page,
        photoOverlay: s.photoOverlay,
      }),
    },
  ),
);

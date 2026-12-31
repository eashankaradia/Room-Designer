"use client";

import { wallBackAt } from "@/lib/windowAlcove";
import { planUpBearing } from "@/lib/daylight";
import { cornerPostQuads, areaCm2, outerCorners, outline, wallsOf } from "@/lib/geometry/shape";
import * as React from "react";
import * as THREE from "three";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useContextRecovery, ViewStopped } from "@/components/ui/SafeBoundary";
import { OrbitControls } from "@react-three/drei";
import { Clapperboard, DoorOpen, Lock, Maximize, PencilRuler, PenLine, Plus, RotateCw, Ruler as RulerIcon, SquareDashed, Unlock, ZoomIn, ZoomOut } from "lucide-react";
import { isViewOnly } from "@/lib/share/viewOnly";
import { Badge, Button, cx, IconButton, MinimiseButton, MinimisedChip, NumberField, Segmented } from "@/components/ui";
import { useProjectStore } from "@/lib/store/projectStore";
import { useUIStore } from "@/lib/store/uiStore";
import { floorsInUse, houseBounds, houseRect, houseSize, isOutside, levelName, overlappingRooms, storeyHeights, storeyName, storeyOf, type Storey, svgTransform, turnRoom } from "@/lib/house";
import { footprintParts, sitsOnAPiece } from "@/lib/geometry/furniture";
import { wallFrame, wallToPlan } from "@/lib/geometry/room";
import { CATEGORY_META, OUTDOOR_CATEGORIES } from "@/lib/furniture/catalog";
import { PlanGaps, PlanWells } from "../plan/PlanWells";
import { PlanRail } from "../plan/PlanRail";
import { openCorner } from "@/lib/wallRail";
import { GardenSymbol } from "../plan/GardenSymbol";
import { defaultRoomLighting } from "@/lib/lighting";
import { activeDesign } from "@/lib/designs";
import { CM_PER_UNIT } from "@/lib/units";
import { outdoorColours } from "../viewport/Viewport3D";
import type { FurniturePlacement, HousePlacement, Room } from "@/lib/types";
import { CombineButton } from "../garden/CombineOutside";
import { PlayButton } from "../live/LiveBar";
import { HouseClock, HouseLamps, houseLights } from "../live/HouseLife";
import { useShownRooms } from "@/lib/live/liveStore";
import { EaseLights } from "../viewport/EaseLights";
import { DesignCycler } from "../designs/DesignCycler";
import { FloorSelect } from "./FloorPicker";
import { PlanRuler } from "./PlanRuler";
import { ConnectionMarks, ConnectionsButton, ConnectionsPanel, useConnections } from "./Connections";
import { ExteriorView, FOV, useOutsideRooms, type ExteriorPick, type ExteriorShot, type Shutter } from "../exterior/ExteriorView";
import { ExteriorPresentBar } from "../exterior/ExteriorPresentBar";
import { ExteriorPanel } from "../exterior/ExteriorPanel";
import { openPlace } from "../viewport/openPlace";
import { pointFromHouse } from "@/lib/garden/wholeOutside";
import { entranceOf, frontOf, HOUSE_SIDES, reachFor, SIDE_NAMES, stretchesWithin, type WallReach } from "@/lib/exterior/design";
import { useExterior } from "../viewport/garden/useExterior";
import { boundsOf } from "@/lib/drawShapes";
import { DrawnLength, DrawnRoom, DrawPanel, useRoomDrawing, type RoomDrawing } from "./RoomDrawing";
import type { FloorConnections } from "@/lib/connections";
import { usePlanCamera } from "./usePlanCamera";
import { planPoint } from "@/lib/planView";
import { moveRuler, newRuler, rulerEdges, type Ruler, type RulerPart } from "@/lib/ruler";
import { alignFloors, snapOnPlan } from "@/lib/alignFloors";
import { outsideWallsOf } from "@/lib/outsideWalls";
import { RoomScene } from "../viewport/RoomScene";
import { drawFrames, SmoothRender, SteadyCoast, touchShadows } from "../viewport/redraw";
import { putAway } from "../viewport/cutaway";
import { visiblePointerEvents } from "../viewport/pickVisible";
import { OutdoorLighting } from "../viewport/garden/OutdoorLight";
import { LightingContext } from "../viewport/lightingContext";
import { HouseRoomContext } from "../viewport/houseContext";
import { useViewProgress } from "../viewport/progress";
import { LoadingSign } from "../viewport/LoadingSign";
import { CreateRoomDialog } from "../room/RoomForm";
import { AddOutside } from "../garden/AddOutside";
import { PLAN_BEYOND_CM, streetCorners, streetLeaders } from "@/lib/garden/street";
import type { OutsideKind } from "@/lib/garden/drawOutside";
import { StreetPlan } from "../plan/StreetPlan";
import { floorMaterial } from "@/lib/materials/floors";
import { boundaryThickness, boundaryOf, isGarden } from "@/lib/garden/boundaries";

/** The whole home: every room laid out on a plan, or all of them together in 3D. */
export function HouseView({ switcher }: { switcher?: React.ReactNode }) {
  const projectId = useProjectStore((s) => s.activeProjectId);
  const allRooms = useShownRooms();
  const rooms = React.useMemo(() => allRooms.filter((r) => r.projectId === projectId), [allRooms, projectId]);
  const project = useProjectStore((s) => s.projects.find((p) => p.id === s.activeProjectId));
  const live = useUIStore((s) => s.live);
  const [picked, setMode] = React.useState<"plan" | "3d" | "outside">("plan");
  // the day plays in 3D
  const mode = live ? "3d" : picked;
  const levels = React.useMemo(() => [...new Set([0, ...rooms.filter((r) => !isOutside(r)).map((r) => r.house.level)])].sort((a, b) => a - b), [rooms]);
  const activeRoomId = useProjectStore((s) => s.activeRoomId);
  // open on the floor of the room you came from
  const [measuring, setMeasuring] = React.useState(false);
  const [level, setLevel] = React.useState<Storey>(() => {
    const from = rooms.find((r) => r.id === activeRoomId);
    return from ? storeyOf(from) : 0;
  });
  const { floors, floor, setFloor } = useShownFloor(rooms);
  const [creating, setCreating] = React.useState(false);
  const setActiveRoom = useProjectStore((s) => s.setActiveRoom);
  const setViewMode = useUIStore((s) => s.setViewMode);
  const select = useUIStore((s) => s.select);
  const open = (id: string) => {
    setActiveRoom(id);
    select({ kind: "room" });
    setViewMode("dollhouse");
  };
  /** Something out in a garden or on the drive was tapped: carry on from the same spot in its own 3D view, where everything outside can be changed. */
  const openOutside: React.ComponentProps<typeof ExteriorView>["onOpenPlace"] = (place, what, { position, target }) => {
    const [from, to] = [pointFromHouse(place, position.toArray()), pointFromHouse(place, target.toArray())];
    const half = (deg: number) => Math.tan(THREE.MathUtils.degToRad(deg / 2));
    // the lens there is wider, so a little nearer looks the same
    const near = half(FOV) / half(45);
    const tall = 2 * position.distanceTo(target) * half(FOV);
    useUIStore.getState().setWholeOutside(true);
    openPlace(place, what, [0, 1, 2].map((i) => to[i] + (from[i] - to[i]) * near) as [number, number, number], to, window.innerHeight / tall);
  };
  /** Every room of a floor together, all to be changed, from overhead. */
  const openFloor = (l: number) => {
    const there = rooms.filter((r) => storeyOf(r) === l);
    useUIStore.getState().setWholeFloor(true);
    open((there.find((r) => r.id === activeRoomId) ?? there[0]).id);
  };
  const overlaps = overlappingRooms(rooms);
  const viewOnly = isViewOnly();
  const locked = viewOnly || !!project?.houseLocked;
  const onShow = mode === "3d" ? floor : null;
  const plan = mode === "plan";
  const floorShown = level === "outside" ? 0 : level;
  const [wantsToDraw, setDrawing] = React.useState(false);
  const drawing = plan && wantsToDraw && !viewOnly;
  const drawn = useRoomDrawing(rooms, level, locked);
  const [checking, setChecking] = React.useState(false);
  // asked for from the Outside menu: straight to drawing it, wherever you were
  const asked = useUIStore((s) => s.drawOutside);
  const start = React.useEffectEvent((kind: OutsideKind) => {
    useUIStore.getState().askToDraw(null);
    drawn.clear();
    drawn.setKind(kind);
    setMode("plan");
    setLevel("outside");
    setChecking(false);
    setDrawing(true);
  });
  React.useEffect(() => {
    if (asked) start(asked);
  }, [asked]);
  const connections = useConnections(rooms, floorShown);
  const canCheck = plan && !viewOnly && level !== "outside" && !measuring && !drawing && rooms.some((r) => storeyOf(r) === level);
  // the floor on show, when it has rooms enough to be worth opening together
  const floorOnShow = plan ? (level === "outside" ? null : level) : mode === "3d" ? (floors.length === 1 ? floors[0] : floor) : null;
  const editFloor = !viewOnly && !live && !drawing && !measuring && floorOnShow !== null && rooms.filter((r) => storeyOf(r) === floorOnShow).length > 1 ? floorOnShow : null;
  const showLevel = (l: Storey) => {
    drawn.clear();
    setLevel(l);
  };
  const outdoors = useOutdoors(rooms, projectId);
  const presenting = useUIStore((s) => (s.presentingHouse ? s.presenting : null));
  const present = useUIStore((s) => s.present);
  const [turning, setTurning] = React.useState(false);
  const shutter = React.useRef<Shutter | null>(null);
  const onCamera = React.useCallback((take: Shutter | null) => void (shutter.current = take), []);
  const { setShot } = outdoors;
  const wasPresenting = React.useRef(false);
  React.useEffect(() => {
    // back from being shown off: to where the walls are chosen from
    if (wasPresenting.current && !presenting) {
      setShot({ from: "corner" });
      setTurning(false);
    }
    wasPresenting.current = !!presenting;
  }, [presenting, setShot]);
  const designing = mode === "outside" && !viewOnly && !presenting;
  const shownCount = onShow === null ? rooms.length : rooms.filter((r) => r.house.level === onShow).length;

  return (
    <div className={cx("absolute inset-0 bg-[#f2eee7]", drawing && "flex flex-col sm:flex-row-reverse", designing && "flex flex-col sm:flex-row")}>
      <div className={drawing || designing ? "relative min-h-0 min-w-0 flex-1" : "absolute inset-0"}>
      {mode === "plan" ? (
        <HousePlan rooms={rooms} level={level} locked={locked} activeRoomId={activeRoomId} onPick={(id) => { setActiveRoom(id); select({ kind: "room" }); }} onOpen={open} onMeasuring={setMeasuring} drawing={drawing ? drawn : undefined} connections={drawing || (canCheck && checking) ? connections : undefined} />
      ) : mode === "outside" ? (
        <ExteriorView rooms={rooms} {...outdoors.view} picked={presenting ? null : outdoors.view.picked} presenting={presenting} turning={!!presenting && turning} onCamera={onCamera} onOpenPlace={viewOnly ? undefined : openOutside} />
      ) : (
        <House3D rooms={rooms} floor={floor} onOpen={open} />
      )}
      {presenting && <ExteriorPresentBar moment={presenting} name={project?.name ?? "House"} hasDoor={outdoors.hasDoor} turning={turning} onTurn={setTurning} onShot={outdoors.setShot} onSave={() => shutter.current?.() ?? Promise.resolve(null)} />}
      <div className={cx("@container pointer-events-none absolute inset-x-3 top-3", presenting && "hidden")}>
        <div className="flex flex-wrap items-start gap-2">
          {!drawing && switcher}
          {!live && !drawing && <div className="pointer-events-auto rounded-xl border border-line bg-surface/92 p-1 shadow-soft backdrop-blur">
            <Segmented<"plan" | "3d" | "outside"> ariaLabel="House view" value={mode} onChange={setMode} options={[{ value: "plan", label: "House plan" }, { value: "3d", label: "All rooms in 3D" }, { value: "outside", label: "Exterior" }]} />
          </div>}
          {mode === "plan" && (
            <div className="pointer-events-auto rounded-xl border border-line bg-surface/92 p-1 shadow-soft backdrop-blur">
              <Segmented<string>
                ariaLabel="Storey"
                value={String(level)}
                onChange={(v) => showLevel(v === "outside" ? v : Number(v))}
                options={[
                  { value: "outside", label: storeyName("outside") },
                  ...[...new Set([...levels, Math.max(...levels) + 1])].map((l) => ({ value: String(l), label: l === Math.max(...levels) + 1 ? "+ Floor" : levelName(l) })),
                ]}
              />
            </div>
          )}
          {mode === "outside" && <ShotButtons onShot={outdoors.setShot} />}
          {mode === "outside" && !live && (
            <Button className="pointer-events-auto" onClick={() => (outdoors.setShot({ from: "approach" }), present("midday", true))}>
              <Clapperboard className="h-4 w-4" /> Present
            </Button>
          )}
          {mode === "3d" && floors.length > 1 && (
            <div className="pointer-events-auto max-w-full overflow-x-auto rounded-xl border border-line bg-surface/92 p-1 shadow-soft backdrop-blur [&_button]:whitespace-nowrap">
              <Segmented<string>
                ariaLabel="Floor shown"
                value={floor === null ? "all" : String(floor)}
                onChange={(v) => setFloor(v === "all" ? null : Number(v))}
                options={[{ value: "all", label: "All floors" }, ...floors.map((l) => ({ value: String(l), label: levelName(l) }))]}
              />
            </div>
          )}
          {editFloor !== null && (
            <Button className="pointer-events-auto" onClick={() => openFloor(editFloor)} data-testid="edit-floor">
              <PencilRuler className="h-4 w-4" /> Edit this floor
            </Button>
          )}
          {!live && !drawing && mode !== "outside" && <div className="pointer-events-auto ml-auto flex flex-wrap items-center justify-end gap-2">
            {rooms.length > 0 && <PlayButton />}
            {!viewOnly && project && <HouseLockButton projectId={project.id} locked={locked} />}
            {!viewOnly && <AddOutside />}
            {!viewOnly && plan && !measuring && (
              <Button onClick={() => (drawn.clear(), setChecking(false), setDrawing(true))}>
                <PenLine className="h-4 w-4" /> {level === "outside" ? "Draw outside" : "Draw rooms"}
              </Button>
            )}
            {canCheck && <ConnectionsButton connections={connections} open={checking} onClick={() => setChecking(!checking)} />}
            {!viewOnly && (
              <Button onClick={() => setCreating(true)}>
                <Plus className="h-4 w-4" /> Add room
              </Button>
            )}
          </div>}
        </div>
      </div>
      {!live && !drawing && !presenting && <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-wrap items-end justify-between gap-2 p-3">
        <div className={cx("pointer-events-auto rounded-xl border border-line bg-surface/92 px-3 py-2 text-[12px] text-ink-soft shadow-soft backdrop-blur", canCheck && checking && "max-sm:hidden", designing && "hidden")}>
          <strong className="font-medium text-ink">{project?.name ?? "Home"}</strong> · {onShow === null ? "" : `${levelName(onShow)} · `}{shownCount} {shownCount === 1 ? "room" : "rooms"}
          {mode === "plan" ? (measuring ? " · drag the ruler or either end; the ends catch on walls and furniture" : locked ? " · double-tap a room to open it" : " · drag rooms to arrange them; they snap to share a wall · double-tap a room to open it") : mode === "outside" ? (viewOnly ? " · drag to look round it" : " · tap a wall, window or door to change it") : " · click a room to open it"}
        </div>
        {mode === "plan" && overlaps.length > 0 && (
          <div className="pointer-events-auto rounded-xl border border-warn/40 bg-surface/95 px-3 py-2 text-[12px] text-ink-soft shadow-soft">
            {overlaps.map(([a, b]) => `${a.name} overlaps ${b.name}`).join(" · ")}
          </div>
        )}
      </div>}
      {canCheck && checking && <ConnectionsPanel rooms={rooms} level={floorShown} connections={connections} locked={locked} onClose={() => setChecking(false)} />}
      {mode === "plan" && !measuring && !drawing && !(canCheck && checking) && <RoomCard rooms={rooms} level={level} locked={locked} onOpen={open} onLevel={setLevel} />}
      </div>
      {designing && projectId && <ExteriorPanel projectId={projectId} rooms={rooms} {...outdoors.panel} />}
      {drawing && <DrawPanel drawing={drawn} rooms={rooms} onDone={() => (drawn.clear(), setDrawing(false), setChecking(level !== "outside"))} />}
      {!viewOnly && <CreateRoomDialog open={creating} onOpenChange={setCreating} />}
    </div>
  );
}

/* --------------------------------- Outside --------------------------------- */

/** What is picked on the outside of the house, how far a change to it reaches, and where it's seen from. */
function useOutdoors(rooms: Room[], projectId: string | null) {
  const outside = useOutsideRooms(rooms);
  const design = useExterior(projectId);
  const [picked, onPick] = React.useState<ExteriorPick | null>(null);
  const [reach, onReach] = React.useState<WallReach>("side");
  const [shot, setShot] = React.useState<ExteriorShot>({ from: "corner" });
  const lit = React.useMemo(() => (picked?.kind === "wall" ? stretchesWithin(outside, design, picked, reachFor(design, reach), frontOf(rooms, design.front)) : []), [picked, reach, outside, rooms, design]);
  const hasDoor = !!entranceOf(outside, frontOf(rooms, design.front));
  return { setShot, hasDoor, view: { picked, lit, onPick, shot }, panel: { outside, picked, reach, onReach } };
}

/** Stand in front of each side of the house, at its corner, or back far enough for everything round it. */
function ShotButtons({ onShot }: { onShot: (s: ExteriorShot) => void }) {
  return (
    <div className="pointer-events-auto flex max-w-full overflow-x-auto rounded-xl border border-line bg-surface/92 p-1 shadow-soft backdrop-blur" role="group" aria-label="Look from">
      {([["corner", "Corner"], ...HOUSE_SIDES.map((s) => [s, SIDE_NAMES[s].replace(" side", "")]), ["property", "Everything"]] as [ExteriorShot["from"], string][]).map(([from, name]) => (
        <button key={from} type="button" onClick={() => onShot({ from })} className="h-7 whitespace-nowrap rounded-md px-2 text-[12.5px] font-medium text-ink-soft hover:bg-panel hover:text-ink">
          {name}
        </button>
      ))}
    </div>
  );
}

/* -------------------------------- House plan -------------------------------- */

/** Lock or unlock where the rooms sit, so they can't be dragged by accident. */
export function HouseLockButton({ projectId, locked }: { projectId: string; locked: boolean }) {
  const setHouseLocked = useProjectStore((s) => s.setHouseLocked);
  return (
    <div className="rounded-xl border border-line bg-surface/92 p-1 shadow-soft backdrop-blur">
      <IconButton
        label={locked ? "Rooms are locked in place. Unlock to move them" : "Lock the rooms in place"}
        active={locked}
        onClick={() => setHouseLocked(projectId, !locked)}
        data-testid="house-lock"
      >
        {locked ? <Lock className="h-4 w-4" /> : <Unlock className="h-4 w-4" />}
      </IconButton>
    </div>
  );
}

/** What the fingers or mouse on the plan are doing. */
type PlanGesture =
  | { kind: "press"; roomId?: string; x: number; y: number; moves: "room" | "plan" | "nothing" }
  | { kind: "room" }
  | { kind: "ruler"; part: RulerPart; start: Ruler; from: { x: number; z: number } }
  | { kind: "draw"; x: number; y: number; from: { x: number; z: number }; moved: boolean; /** What of the drawn room it took hold of. */ part?: string }
  | { kind: "pan"; point: { x: number; z: number } }
  | { kind: "pinch"; point: { x: number; z: number }; apart: number; scale: number };

/** How far (px) a finger or mouse may slip and still count as a tap. */
const TAP_SLIP = 6;

/**
 * The rooms of one storey from above. Pinch, scroll or use the buttons to zoom,
 * drag to look around, and lay a ruler on top to measure. `inPage` is for a plan
 * within a scrolling page.
 */
export function HousePlan({ rooms, level, activeRoomId, onPick, onOpen, locked, padding = 0.12, inPage = false, onMeasuring, drawing, connections }: { rooms: Room[]; level: Storey; activeRoomId: string | null; onPick: (id: string) => void; onOpen: (id: string) => void; locked?: boolean; padding?: number; inPage?: boolean; onMeasuring?: (on: boolean) => void; /** A room being drawn: the pointer draws instead of moving rooms. */ drawing?: RoomDrawing; /** Mark how the rooms join up. */ connections?: FloorConnections }) {
  const setHousePlacement = useProjectStore((s) => s.setHousePlacement);
  const outside = level === "outside";
  const onLevel = rooms.filter((r) => storeyOf(r) === level);
  const below = outside ? [] : rooms.filter((r) => storeyOf(r) === level - 1);
  // outside, the house itself is drawn plainly so you can see what's round it
  const house = outside ? rooms.filter((r) => storeyOf(r) === 0) : [];
  const streets = outside ? streetLeaders(rooms) : [];
  const [drag, setDrag] = React.useState<{ id: string; dx: number; dz: number; x: number; z: number; guides: { x?: number; z?: number }[]; moved: boolean } | null>(null);
  const svgRef = React.useRef<SVGSVGElement>(null);
  // outside, the walls of the house count too: they're what a drive or a garden is measured from
  const edges = React.useMemo(() => rulerEdges(rooms.filter((r) => storeyOf(r) === level || (level === "outside" && storeyOf(r) === 0))), [rooms, level]);
  const lastTap = React.useRef<{ id: string; t: number } | null>(null);

  // frame the whole home (all storeys) so the view doesn't jump when switching floors
  // (the garden and road would make the rooms small, so outside has a frame of its own)
  const framed = outside ? rooms.filter((r) => r.house.level === 0) : rooms.filter((r) => !isOutside(r));
  const b = houseBounds(framed.length ? framed : rooms);
  for (const p of streets.flatMap((r) => streetCorners(r, rooms, PLAN_BEYOND_CM))) {
    b.x0 = Math.min(b.x0, p.x);
    b.z0 = Math.min(b.z0, p.z);
    b.x1 = Math.max(b.x1, p.x);
    b.z1 = Math.max(b.z1, p.z);
  }
  // a finished outline is all in view, with its handles; it stays put while a part of it is pulled
  if (drawing?.kept) {
    const d = boundsOf(drawing.kept);
    b.x0 = Math.min(b.x0, d.x0);
    b.z0 = Math.min(b.z0, d.z0);
    b.x1 = Math.max(b.x1, d.x1);
    b.z1 = Math.max(b.z1, d.z1);
  }
  // clear ground all round to draw on
  const pad = drawing ? (drawing.kept ? 150 : outside ? 600 : 300) : Math.max(padding > 0.05 ? 150 : 40, Math.max(b.x1 - b.x0, b.z1 - b.z0) * padding);
  const view = { x: b.x0 - pad, z: b.z0 - pad, w: b.x1 - b.x0 + 2 * pad, h: b.z1 - b.z0 + 2 * pad };

  const { camera, size, shown, zoomedIn, hold, zoomBy, fit } = usePlanCamera(svgRef, view, inPage);
  const [ruler, setRuler] = React.useState<Ruler | null>(null);
  const gesture = React.useRef<PlanGesture | null>(null);
  /** Every finger on the plan, where it is on screen. */
  const fingers = React.useRef(new Map<number, { x: number; y: number }>());

  /** Where a pointer is, from the plan's top left in px. */
  const onScreen = (e: React.PointerEvent) => {
    const box = svgRef.current!.getBoundingClientRect();
    return { x: e.clientX - box.left, y: e.clientY - box.top };
  };
  const toHouse = (at: { x: number; y: number }) => planPoint(camera!, size!, at);
  const twoFingers = () => {
    const [a, b] = [...fingers.current.values()];
    return { mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, apart: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)) };
  };
  const drawAt = (e: React.PointerEvent) => {
    const p = toHouse(onScreen(e));
    return { at: { xCm: p.x, zCm: p.z }, pxPerCm: camera!.scale, free: e.altKey };
  };
  const pressed = (e: React.PointerEvent, attribute: string) => (e.target as Element).closest(`[${attribute}]`)?.getAttribute(attribute) ?? undefined;

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0 || !camera) return;
    const at = onScreen(e);
    svgRef.current!.setPointerCapture?.(e.pointerId);
    fingers.current.set(e.pointerId, at);
    if (fingers.current.size === 2) {
      // a second finger means zooming: a room picked up by the first goes back
      setDrag(null);
      drawing?.letGo();
      const { mid, apart } = twoFingers();
      gesture.current = { kind: "pinch", point: toHouse(mid), apart, scale: camera.scale };
      return;
    }
    if (fingers.current.size > 2) return;
    if (drawing) {
      if (drawing.typing) {
        // tapping away from a length being typed keeps it, and does nothing else
        gesture.current = null;
        (document.activeElement as HTMLElement | null)?.blur();
        return;
      }
      const part = pressed(e, "data-draw-part");
      // beside a finished room there's nothing to draw, so look around instead
      gesture.current = drawing.corners && !part ? { kind: "press", ...at, moves: "plan" } : { kind: "draw", ...at, from: toHouse(at), moved: false, part };
      return;
    }
    const part = pressed(e, "data-ruler") as RulerPart | undefined;
    if (ruler && part) {
      gesture.current = { kind: "ruler", part, start: ruler, from: toHouse(at) };
      return;
    }
    const roomId = ruler ? undefined : pressed(e, "data-room-id");
    // zoomed in, a room can fill a phone's screen, so a finger looks around rather than moving it
    const movesRoom = roomId && !locked && !(zoomedIn && e.pointerType === "touch");
    gesture.current = { kind: "press", roomId, ...at, moves: movesRoom ? "room" : inPage && !zoomedIn ? "nothing" : "plan" };
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (!camera) return;
    if (!fingers.current.has(e.pointerId)) {
      if (drawing && e.pointerType === "mouse") drawing.hover(drawAt(e));
      return;
    }
    const at = onScreen(e);
    fingers.current.set(e.pointerId, at);
    let g = gesture.current;
    if (g?.kind === "press" && Math.hypot(at.x - g.x, at.y - g.y) > TAP_SLIP) {
      const point = toHouse(g);
      const { roomId, moves } = g;
      const r = moves === "room" ? rooms.find((x) => x.id === roomId) : undefined;
      if (r) {
        onPick(r.id);
        setDrag({ id: r.id, dx: r.house.xCm - point.x, dz: r.house.zCm - point.z, x: r.house.xCm, z: r.house.zCm, guides: [], moved: false });
      }
      g = gesture.current = r ? { kind: "room" } : moves === "plan" ? { kind: "pan", point } : null;
    }
    if (!g) return;
    if (g.kind === "draw") {
      if (!g.moved && Math.hypot(at.x - g.x, at.y - g.y) <= TAP_SLIP) return;
      g.moved = true;
      drawing?.drag({ xCm: g.from.x, zCm: g.from.z }, drawAt(e), g.part?.replace("add:", "side:"));
    } else if (g.kind === "pinch") {
      const { mid, apart } = twoFingers();
      hold(g.point, mid, (g.scale * apart) / g.apart);
    } else if (g.kind === "pan") {
      hold(g.point, at, camera.scale);
    } else if (g.kind === "ruler") {
      const p = toHouse(at);
      setRuler(moveRuler(g.start, g.part, { x: p.x - g.from.x, z: p.z - g.from.z }, edges, e.altKey ? 0 : 10 / camera.scale));
    } else if (g.kind === "room" && drag) {
      const p = toHouse(at);
      const r = rooms.find((x) => x.id === drag.id)!;
      const tolerance = Math.max(10, 14 / camera.scale);
      const snap = e.altKey ? { xCm: Math.round(p.x + drag.dx), zCm: Math.round(p.z + drag.dz), guides: [] } : snapOnPlan(r, p.x + drag.dx, p.z + drag.dz, rooms.filter((o) => o.id !== r.id), tolerance);
      setDrag({ ...drag, x: snap.xCm, z: snap.zCm, guides: snap.guides, moved: true });
    }
  };

  /** A finger lifted, or taken over by the browser (to scroll the page). */
  const onPointerEnd = (e: React.PointerEvent) => {
    if (!fingers.current.delete(e.pointerId)) return;
    const g = gesture.current;
    if (g?.kind === "pinch" && fingers.current.size > 0) {
      // carry on looking around with the finger that's left
      if (fingers.current.size === 1) gesture.current = { kind: "pan", point: toHouse([...fingers.current.values()][0]) };
      return;
    }
    if (fingers.current.size > 0) return;
    gesture.current = null;
    if (g?.kind === "draw") {
      if (e.type !== "pointerup") drawing?.letGo();
      else if (g.moved) drawing?.drop({ xCm: g.from.x, zCm: g.from.z }, drawAt(e));
      else drawing?.tap(drawAt(e), g.part);
      return;
    }
    if (e.type === "pointerup" && drag?.moved) setHousePlacement(drag.id, { xCm: drag.x, zCm: drag.z });
    setDrag(null);
    if (e.type !== "pointerup" || g?.kind !== "press" || !g.roomId) return;
    const now = performance.now();
    const twice = lastTap.current?.id === g.roomId && now - lastTap.current.t < 450;
    lastTap.current = twice ? null : { id: g.roomId, t: now };
    if (twice) onOpen(g.roomId);
    else onPick(g.roomId);
  };

  const measure = (on: boolean) => {
    setRuler(on && camera ? newRuler({ x: camera.x, z: camera.z }, shown.w) : null);
    onMeasuring?.(on);
  };

  // a room being changed is drawn as it will be, with everything in it
  const placed = (r: Room): Room => drawing?.draft?.cut.find((g) => g.id === r.id) ?? (drawing?.target?.id === r.id && drawing.draft ? { ...drawing.draft.room, name: r.name } : drag?.id === r.id ? { ...r, house: { ...r.house, xCm: drag.x, zCm: drag.z } } : r);

  return (
    <div className="relative h-full w-full">
      <svg
        ref={svgRef}
        data-testid="house-plan"
        viewBox={`${shown.x} ${shown.z} ${shown.w} ${shown.h}`}
        className={cx("h-full w-full select-none", drawing && !drawing.corners && "cursor-crosshair", inPage && !zoomedIn && !ruler ? "touch-pan-y" : "touch-none")}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
      >
        <defs>
          <pattern id="house-grid" width="100" height="100" patternUnits="userSpaceOnUse">
            <path d="M 100 0 L 0 0 0 100" fill="none" stroke="#e2dbcf" strokeWidth="2" />
          </pattern>
        </defs>
        <rect x={shown.x} y={shown.z} width={shown.w} height={shown.h} fill="url(#house-grid)" />
        {/* the floor below, faintly, to line stairs and walls up */}
        {below.map((r) => {
          return <polygon key={`below-${r.id}`} transform={svgTransform(r)} points={outline(r).map((p) => `${p.x},${p.z}`).join(" ")} fill="none" stroke="#bfb3a3" strokeWidth={3} strokeDasharray="12 8" />;
        })}
        {streets.map((r) => (
          <g key={`street-${r.id}`} transform={svgTransform(placed(r))} pointerEvents="none">
            <StreetPlan room={placed(r)} rooms={rooms.map(placed)} beyond={PLAN_BEYOND_CM} />
          </g>
        ))}
        {house.map((r) => (
          <g key={`house-${r.id}`} pointerEvents="none" data-testid="house-footprint">
            <polygon transform={svgTransform(r)} points={outerCorners(r, r.wallThicknessCm).map((p) => `${p.x},${p.z}`).join(" ")} fill="#e2d9cb" stroke="#b3a693" strokeWidth={4} />
            <text x={(houseRect(r).x0 + houseRect(r).x1) / 2} y={(houseRect(r).z0 + houseRect(r).z1) / 2} textAnchor="middle" dominantBaseline="middle" fontSize={24} fill="#8a7d6d">
              {r.name}
            </text>
          </g>
        ))}
        {onLevel.map((r0) => {
          const r = placed(r0);
          const active = r.id === activeRoomId;
          return (
            <g
              key={r.id}
              data-room={r.name}
              data-room-id={r.id}
              className={drawing ? undefined : locked ? "cursor-pointer" : "cursor-move"}
            >
              <RoomOnPlan room={r} active={active && !drawing} />
            </g>
          );
        })}
        {drag?.guides.map((g, i) =>
          g.x !== undefined ? (
            <line key={i} x1={g.x} x2={g.x} y1={shown.z} y2={shown.z + shown.h} stroke="#b07a3e" strokeWidth={3} strokeDasharray="10 8" />
          ) : (
            <line key={i} y1={g.z} y2={g.z} x1={shown.x} x2={shown.x + shown.w} stroke="#b07a3e" strokeWidth={3} strokeDasharray="10 8" />
          ),
        )}
        {connections && camera && !drawing?.target && <ConnectionMarks connections={connections} pxPerCm={camera.scale} />}
        {drawing && camera && <DrawnRoom drawing={drawing} pxPerCm={camera.scale} shown={shown} />}
        {ruler && camera && <PlanRuler ruler={ruler} pxPerCm={camera.scale} shown={shown} onNudge={(part, by) => setRuler(moveRuler(ruler, part, by, [], 0))} />}
      </svg>
      {drawing && camera && <DrawnLength drawing={drawing} pxPerCm={camera.scale} shown={shown} />}
      <div className={cx("absolute flex flex-col rounded-xl border border-line bg-surface/92 p-1 shadow-soft backdrop-blur", inPage ? "bottom-2 right-2" : drawing ? "bottom-3 right-3" : "bottom-20 right-3")}>
        {!drawing && (
          <IconButton label={ruler ? "Put the ruler away" : "Measure with a ruler"} active={!!ruler} onClick={() => measure(!ruler)} className="h-9 w-9">
            <RulerIcon className="h-4 w-4" />
          </IconButton>
        )}
        <IconButton label="Zoom in" onClick={() => zoomBy(1.5)} className="h-9 w-9">
          <ZoomIn className="h-4 w-4" />
        </IconButton>
        <IconButton label="Zoom out" disabled={!zoomedIn} onClick={() => zoomBy(1 / 1.5)} className="h-9 w-9">
          <ZoomOut className="h-4 w-4" />
        </IconButton>
        <IconButton label="Show the whole plan" disabled={!zoomedIn} onClick={fit} className="h-9 w-9">
          <Maximize className="h-4 w-4" />
        </IconButton>
      </div>
    </div>
  );
}

/** One room drawn in its own plan coordinates, turned into place: walls, openings, furniture and a label. */
function RoomOnPlan({ room, active }: { room: Room; active: boolean }) {
  const t = room.wallThicknessCm;
  const { w, d } = houseSize(room);
  const rect = houseRect(room);
  const design = activeDesign(room);
  const label = Math.max(16, Math.min(34, Math.min(w, d) / 9));
  return (
    <>
      <g transform={svgTransform(room)}>
        <RoomPlanShapes room={room} active={active} />
      </g>
      {active && <rect x={rect.x0 - t - 6} y={rect.z0 - t - 6} width={w + 2 * t + 12} height={d + 2 * t + 12} fill="none" stroke="#b07a3e" strokeWidth={5} rx={6} />}
      <g pointerEvents="none">
        <text x={(rect.x0 + rect.x1) / 2} y={(rect.z0 + rect.z1) / 2 - label * 0.2} textAnchor="middle" fontSize={label} fontWeight={600} fill="#2a2724" stroke="#f4efe6" strokeWidth={label / 5} paintOrder="stroke">
          {room.name}
        </text>
        <text x={(rect.x0 + rect.x1) / 2} y={(rect.z0 + rect.z1) / 2 + label * 0.95} textAnchor="middle" fontSize={label * 0.7} fill="#6b6259" stroke="#f4efe6" strokeWidth={label / 6} paintOrder="stroke">
          {room.shape ? `${Math.round(areaCm2(room) / 1000) / 10} m²` : `${room.lengthCm} × ${room.widthCm} cm`}{room.designs.length > 1 ? ` · ${design?.name}` : ""}
        </text>
      </g>
    </>
  );
}

/** What the house plan is drawn on. */
const PAPER = "#f2eee7";

/** A room's walls, doors, windows and furniture in its own plan coordinates (cm). */
export function RoomPlanShapes({ room, active }: { room: Room; active?: boolean }) {
  const t = room.wallThicknessCm;
  const items = room.furniture.filter((f) => !sitsOnAPiece(f)).sort((a, b) => Number(!CATEGORY_META[a.category].underlay) - Number(!CATEGORY_META[b.category].underlay) || a.elevationCm - b.elevationCm);
  return (
    <>
      {!isGarden(room) && <polygon points={outerCorners(room, t).map((p) => `${p.x},${p.z}`).join(" ")} fill={active ? "#3d342c" : "#5b524a"} />}
      <polygon points={outline(room).map((p) => `${p.x},${p.z}`).join(" ")} fill={isGarden(room) ? floorMaterial(room.floorMaterial).swatch : active ? "#f4ead9" : "#efe8dc"} fillOpacity={isGarden(room) ? 0.5 : 1} />
      {isGarden(room) &&
        wallsOf(room).map((w) => {
          const b = boundaryOf(room, w.id);
          if (b.style === "open") return null;
          const thick = b.style === "house" ? t : Math.max(6, boundaryThickness(b));
          const at = (p: { x: number; z: number }) => ({ x: p.x - (w.normal.x * thick) / 2, z: p.z - (w.normal.z * thick) / 2 });
          return <line key={w.id} x1={at(w.a).x} y1={at(w.a).z} x2={at(w.b).x} y2={at(w.b).z} stroke={b.style === "house" ? "#5b524a" : b.color} strokeWidth={thick} strokeLinecap="square" />;
        })}
      {/* nothing stands in a corner between two handrails */}
      {room.features.some((f) => f.type === "railing") && cornerPostQuads(room, t).filter(({ walls: [a, b] }) => openCorner(room, a, b)).map(({ quad }, i) => <polygon key={`open${i}`} points={quad.map((p) => `${p.x},${p.z}`).join(" ")} fill={PAPER} />)}
      {!!room.wells && <PlanWells room={room} line={1.2} />}
      {!!room.wells && <PlanGaps room={room} />}
      {room.features
        .filter((f) => f.type === "door" || f.type === "window" || f.type === "bayWindow")
        .map((f) => {
          const fr = wallFrame(room, f.wall);
          // a window in an alcove is drawn as far back as the alcove goes
          const back = wallBackAt(f, t);
          const a = wallToPlan(fr, f.offsetCm, -back / 2);
          const b2 = wallToPlan(fr, f.offsetCm + f.widthCm, -back / 2);
          return <line key={f.id} x1={a.x} y1={a.z} x2={b2.x} y2={b2.z} stroke={f.type === "door" ? "#efe8dc" : "#bcd3e0"} strokeWidth={back * 0.8} />;
        })}
      {room.features.map((f) => (f.type === "railing" || f.type === "balcony") && <PlanRail key={f.id} room={room} f={f} stroke="#5b524a" line={1.2} paper={PAPER} />)}
      {items.map((f) => OUTDOOR_CATEGORIES.has(f.category) ? (
          <g key={f.id} transform={`translate(${f.xCm} ${f.zCm}) rotate(${f.rotationDeg})`}>
            <GardenSymbol p={f} stroke="#6f6152" sw={1.5} thin={1} />
          </g>
        ) : footprintParts(f).map((poly, i) => (
          <polygon key={`${f.id}-${i}`} points={poly.map((p) => `${p.x},${p.z}`).join(" ")} fill={f.color} fillOpacity={CATEGORY_META[f.category].underlay ? 0.4 : 0.85} stroke="#6f6152" strokeWidth={1.5} />
        )),
      )}
    </>
  );
}

/**
 * A room's floor plan drawn to fit whatever box it's put in, so every room
 * shows at the same size whatever its real size. `marked`: a piece to pick out, whether or not it is in the room yet.
 */
export function RoomPlanFit({ room, className, marked }: { room: Room; className?: string; marked?: FurniturePlacement }) {
  const corners = outerCorners(room, room.wallThicknessCm);
  const xs = corners.map((p) => p.x);
  const zs = corners.map((p) => p.z);
  const x0 = Math.min(...xs);
  const z0 = Math.min(...zs);
  const w = Math.max(...xs) - x0;
  const h = Math.max(...zs) - z0;
  const pad = Math.max(w, h) * 0.04;
  return (
    <svg viewBox={`${x0 - pad} ${z0 - pad} ${w + 2 * pad} ${h + 2 * pad}`} preserveAspectRatio="xMidYMid meet" className={className} role="img" aria-label={`Floor plan of ${room.name}`} data-testid="room-plan-fit">
      <RoomPlanShapes room={room} />
      {marked && footprintParts(marked).map((poly, i) => <polygon key={i} points={poly.map((p) => `${p.x},${p.z}`).join(" ")} fill="#9c7653" fillOpacity={0.8} stroke="#6d4b2d" strokeWidth={Math.max(w, h) * 0.008} data-testid="marked-piece" />)}
    </svg>
  );
}

/** Position, turn and storey of the selected room, with a way in. */
function RoomCard({ rooms, level, onOpen, onLevel, locked }: { rooms: Room[]; level: Storey; onOpen: (id: string) => void; onLevel: (l: number) => void; locked: boolean }) {
  const activeRoomId = useProjectStore((s) => s.activeRoomId);
  const setHousePlacement = useProjectStore((s) => s.setHousePlacement);
  const [minimised, setMinimised] = React.useState(false);
  const r = rooms.find((x) => x.id === activeRoomId && storeyOf(x) === level);
  if (!r) return null;
  const set = (patch: Partial<HousePlacement>) => setHousePlacement(r.id, patch);
  if (minimised)
    return (
      <div className="absolute bottom-16 left-3">
        <MinimisedChip title={r.name} icon={<SquareDashed className="h-3.5 w-3.5 text-muted" />} onExpand={() => setMinimised(false)} testId="house-room-card-minimised" />
      </div>
    );
  return (
    <div className="absolute bottom-16 left-3 w-[260px] max-w-[calc(100vw-1.5rem)] rounded-xl border border-line bg-surface/95 p-3 shadow-soft backdrop-blur" data-testid="house-room-card">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="truncate text-[13.5px] font-semibold text-ink">{r.name}</span>
        <div className="flex shrink-0 items-center gap-1">
          {isOutside(r) && <Badge>Outside</Badge>}
          <MinimiseButton label="Minimise" onClick={() => setMinimised(true)} />
        </div>
      </div>
      <DesignCycler room={r} className="mb-2" />
      <CombineButton room={r} className="mb-2 w-full" />
      <div className="grid grid-cols-2 gap-2">
        <NumberField label="From west" hint="cm" value={r.house.xCm} disabled={locked} min={-100000} max={100000} onCommit={(xCm) => set({ xCm })} />
        <NumberField label="From north" hint="cm" value={r.house.zCm} disabled={locked} min={-100000} max={100000} onCommit={(zCm) => set({ zCm })} />
      </div>
      {!isOutside(r) && (
        <div className="mt-2">
          <FloorSelect room={r} onMoved={onLevel} />
        </div>
      )}
      <div className="mt-2 flex flex-wrap items-center gap-1">
        <Button size="sm" disabled={locked} onClick={() => set(turnRoom(r))}>
          <RotateCw className="h-3.5 w-3.5" /> Turn 90°
        </Button>
        <Button size="sm" variant="primary" className="ml-auto" onClick={() => onOpen(r.id)}>
          <DoorOpen className="h-3.5 w-3.5" /> Open
        </Button>
      </div>
      <p className="mt-2 text-[11px] text-muted">{locked ? (isViewOnly() ? "View only." : "Rooms are locked in place. Unlock them with the padlock at the top.") : "Turning or moving a room only changes where it sits in the house, never its size."}</p>
    </div>
  );
}

/* --------------------------------- House 3D --------------------------------- */

/**
 * The house is a still picture until someone turns it (the controls ask for
 * those frames themselves), so it is drawn while it settles after opening or a
 * change, then only now and then in case a picture or model has just loaded.
 */
function DrawWhenNeeded() {
  const invalidate = useThree((s) => s.invalidate);
  React.useEffect(() => {
    let left = 24;
    const wake = () => void (left = Math.max(left, 8));
    const offs = [useProjectStore.subscribe(wake), useUIStore.subscribe(wake)];
    let n = 0;
    const id = setInterval(() => {
      n += 1;
      if (left > 0 || n % 15 === 0) invalidate();
      if (left > 0) left -= 1;
    }, 130);
    return () => {
      clearInterval(id);
      offs.forEach((off) => off());
    };
  }, [invalidate]);
  return null;
}

/** Which floor the 3D house shows on its own; null is all of them. Back to all if that floor's last room goes. */
export function useShownFloor(rooms: Room[]) {
  const [picked, setFloor] = React.useState<number | null>(null);
  const floors = React.useMemo(() => floorsInUse(rooms), [rooms]);
  const floor = picked !== null && floors.length > 1 && floors.includes(picked) ? picked : null;
  return { floors, floor, setFloor };
}

/** A room in its place in the house, out of sight while another floor is being looked at. */
function HouseSpot({ away, children, ...at }: { away: boolean; children: React.ReactNode; position: [number, number, number]; rotation: [number, number, number] }) {
  const ref = React.useRef<THREE.Group>(null);
  const get = useThree((s) => s.get);
  React.useLayoutEffect(() => {
    if (!away && ref.current) putAway(ref.current, false);
    touchShadows();
    drawFrames(get(), 6);
  }, [away, get]);
  useFrame(() => {
    if (away && ref.current) putAway(ref.current, true);
  });
  return (
    <group ref={ref} {...at}>
      {children}
    </group>
  );
}

/** While its day plays, the house is never darker outside than under a full moon, or there would be nothing to see. */
const MOONLIT = 0.0008;
const NO_LAMPS: Room["furniture"] = [];

/** Every room together, or with `floor` only that storey, stood on the ground. */
export function House3D({ rooms, floor = null, onOpen }: { rooms: Room[]; floor?: number | null; onOpen: (id: string) => void }) {
  // the house stands in the garden's light, so its time of day shows here too
  const live = useUIStore((s) => s.live);
  const gardenLight = (rooms.find((r) => isGarden(r)) ?? (live ? rooms[0] : undefined))?.lighting;
  const daylight = React.useMemo(() => gardenLight ?? defaultRoomLighting(), [gardenLight]);
  const sky = useUIStore((s) => s.settings.sky);
  const b = houseBounds(rooms);
  const storeys = storeyHeights(rooms);
  // the floors are drawn lined up with each other; the rooms themselves keep their size and place
  const aligned = React.useMemo(() => alignFloors(rooms), [rooms]);
  const backs = React.useMemo(() => outsideWallsOf(rooms), [rooms]);
  const placed = React.useMemo(() => rooms.map((r) => ({ ...r, house: aligned.get(r.id)!.house })), [rooms, aligned]);
  const cx = (b.x0 + b.x1) / 2 / CM_PER_UNIT;
  const cz = (b.z0 + b.z1) / 2 / CM_PER_UNIT;
  const span = Math.max(b.x1 - b.x0, b.z1 - b.z0) / CM_PER_UNIT;
  // a stand-in "room" the size of the house so the sun's shadow box covers every room
  // The house plan's north comes from any room with a compass set, allowing for how that room is turned in the house.
  const oriented = rooms.find((r) => r.compass);
  const houseUp = oriented ? planUpBearing(oriented.compass, oriented) - oriented.house.rotationDeg : null;
  // the eye adjusts to the lamps that are on, when it is dark out
  const lamps = React.useMemo(() => (live ? houseLights(rooms.filter((r) => floor === null || r.house.level === floor)) : NO_LAMPS), [live, rooms, floor]);
  const sunRoom = React.useMemo(
    () => ({ lengthCm: b.x1 - b.x0, widthCm: b.z1 - b.z0, lighting: live ? { ...daylight, daylight: Math.max(MOONLIT, daylight.daylight), fixtures: 1, overhead: true } : daylight, features: [], furniture: lamps, compass: houseUp === null ? undefined : { wall: "north", bearingDeg: houseUp } }) as unknown as Room,
    [b.x1, b.x0, b.z1, b.z0, daylight, houseUp, lamps, live],
  );
  const shadows = useUIStore((s) => s.settings.shadows);
  const { canvasKey, watch, lighter, stopped, retry } = useContextRecovery();
  // which canvas has shown its first picture: a rebuilt one starts again
  const [drawn, setDrawn] = React.useState(-1);
  if (stopped) return <ViewStopped onRetry={retry} />;
  return (
    <>
    <Canvas frameloop="demand" key={canvasKey} onCreated={({ gl }) => watch(gl.domElement)} data-testid="house-canvas" events={visiblePointerEvents} shadows={shadows && !lighter ? "percentage" : false} dpr={lighter ? 1 : [1, 1.5]} gl={{ antialias: true }} camera={{ position: [cx + span * 0.75, span * 0.9 + 4, cz + span * 0.9 + 4], fov: 45, near: 0.05, far: 600 }}>
      <color attach="background" args={[outdoorColours(daylight.daylight).background]} />
      <DrawWhenNeeded />
      <SmoothRender onDrawn={() => drawn !== canvasKey && setDrawn(canvasKey)} />
      <SteadyCoast />
      {live && <EaseLights />}
      {live && <HouseClock />}
      <HouseLamps rooms={placed} storeys={storeys} floor={floor} />
      <OrbitControls makeDefault target={[cx, 0, cz]} maxPolarAngle={Math.PI / 2.05} enableDamping />
      {/* the whole house stands in the sun, with nothing round it but what's been designed */}
      <group position={[cx, 0, cz]}>
        <OutdoorLighting room={sunRoom} sky={sky} open={false} spanM={Math.hypot(b.x1 - b.x0, b.z1 - b.z0) / 200 + 1} />
      </group>
      {rooms.map((r) => {
        const { house, walls, riseCm } = aligned.get(r.id)!;
        const rect = houseRect({ ...r, house });
        const away = floor !== null && r.house.level !== floor;
        const y = floor === r.house.level ? 0 : (storeys.get(r.house.level) ?? 0) / CM_PER_UNIT;
        return (
          <HouseSpot key={r.id} away={away} position={[(rect.x0 + rect.x1) / 2 / CM_PER_UNIT, y, (rect.z0 + rect.z1) / 2 / CM_PER_UNIT]} rotation={[0, -THREE.MathUtils.degToRad(r.house.rotationDeg), 0]}>
            <HouseRoomContext.Provider value={{ onOpen: () => onOpen(r.id), away, walls, riseCm: floor === null ? riseCm : 0, stairs: floor === null ? "whole" : "alone", sun: sunRoom, sharedLight: true, backs: backs.get(r.id) }}>
              <LightingContext.Provider value={{ room: r.lighting, shadowIds: new Set() }}>
                <RoomScene room={r} />
              </LightingContext.Provider>
            </HouseRoomContext.Provider>
          </HouseSpot>
        );
      })}
    </Canvas>
    <HouseProgress first={drawn !== canvasKey} />
    </>
  );
}

/** How far the whole house has got, while there is nothing to look at yet or a change is being worked out. */
function HouseProgress({ first }: { first: boolean }) {
  const shaders = useViewProgress((s) => s.shaders);
  return <LoadingSign centred pct={Math.min(99, Math.round(first ? 5 + 90 * (shaders ?? 0) : 100 * (shaders ?? 0)))} label={first ? "Loading the house" : "Rendering"} visible={first || shaders !== null} />;
}


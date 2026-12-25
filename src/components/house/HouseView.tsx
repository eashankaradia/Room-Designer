"use client";

import { planUpBearing } from "@/lib/daylight";
import { areaCm2, outerCorners, outline, wallsOf } from "@/lib/geometry/shape";
import * as React from "react";
import * as THREE from "three";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useContextRecovery } from "@/components/ui/SafeBoundary";
import { OrbitControls } from "@react-three/drei";
import { DoorOpen, Lock, Plus, RotateCw, SquareDashed, Unlock } from "lucide-react";
import { isViewOnly } from "@/lib/share/viewOnly";
import { Badge, Button, IconButton, MinimiseButton, MinimisedChip, NumberField, Segmented } from "@/components/ui";
import { useProjectStore } from "@/lib/store/projectStore";
import { useUIStore } from "@/lib/store/uiStore";
import { floorsInUse, houseBounds, houseRect, houseSize, levelName, overlappingRooms, snapRoom, storeyHeights, svgTransform, turnRoom } from "@/lib/house";
import { footprintParts, sitsOnAPiece } from "@/lib/geometry/furniture";
import { wallFrame, wallToPlan } from "@/lib/geometry/room";
import { CATEGORY_META, OUTDOOR_CATEGORIES } from "@/lib/furniture/catalog";
import { GardenSymbol } from "../plan/GardenSymbol";
import { defaultRoomLighting } from "@/lib/lighting";
import { activeDesign } from "@/lib/designs";
import { CM_PER_UNIT } from "@/lib/units";
import type { HousePlacement, Room } from "@/lib/types";
import { DesignCycler } from "../designs/DesignCycler";
import { FloorSelect } from "./FloorPicker";
import { RoomScene } from "../viewport/RoomScene";
import { drawFrames, SmoothRender, SteadyCoast, touchShadows } from "../viewport/redraw";
import { putAway } from "../viewport/cutaway";
import { visiblePointerEvents } from "../viewport/pickVisible";
import { OutdoorLighting } from "../viewport/garden/OutdoorLight";
import { LightingContext } from "../viewport/lightingContext";
import { HouseRoomContext } from "../viewport/houseContext";
import { CreateRoomDialog } from "../room/RoomForm";
import { CreateGardenDialog } from "../garden/GardenForm";
import { Trees } from "lucide-react";
import { floorMaterial } from "@/lib/materials/floors";
import { boundaryDef, boundaryOf, isGarden } from "@/lib/garden/boundaries";

/** The whole home: every room laid out on a plan, or all of them together in 3D. */
export function HouseView({ switcher }: { switcher?: React.ReactNode }) {
  const projectId = useProjectStore((s) => s.activeProjectId);
  const allRooms = useProjectStore((s) => s.rooms);
  const rooms = React.useMemo(() => allRooms.filter((r) => r.projectId === projectId), [allRooms, projectId]);
  const project = useProjectStore((s) => s.projects.find((p) => p.id === s.activeProjectId));
  const [mode, setMode] = React.useState<"plan" | "3d">("plan");
  const levels = React.useMemo(() => [...new Set([0, ...rooms.map((r) => r.house.level)])].sort((a, b) => a - b), [rooms]);
  const activeRoomId = useProjectStore((s) => s.activeRoomId);
  // open on the floor of the room you came from
  const [level, setLevel] = React.useState(() => rooms.find((r) => r.id === activeRoomId)?.house.level ?? 0);
  const { floors, floor, setFloor } = useShownFloor(rooms);
  const [creating, setCreating] = React.useState(false);
  const [creatingGarden, setCreatingGarden] = React.useState(false);
  const setActiveRoom = useProjectStore((s) => s.setActiveRoom);
  const setViewMode = useUIStore((s) => s.setViewMode);
  const select = useUIStore((s) => s.select);
  const open = (id: string) => {
    setActiveRoom(id);
    select({ kind: "room" });
    setViewMode("dollhouse");
  };
  const overlaps = overlappingRooms(rooms);
  const viewOnly = isViewOnly();
  const locked = viewOnly || !!project?.houseLocked;
  const onShow = mode === "3d" ? floor : null;
  const shownCount = onShow === null ? rooms.length : rooms.filter((r) => r.house.level === onShow).length;

  return (
    <div className="absolute inset-0 bg-[#f2eee7]">
      {mode === "plan" ? (
        <HousePlan rooms={rooms} level={level} locked={locked} activeRoomId={activeRoomId} onPick={(id) => { setActiveRoom(id); select({ kind: "room" }); }} onOpen={open} />
      ) : (
        <House3D rooms={rooms} floor={floor} onOpen={open} />
      )}
      <div className="@container pointer-events-none absolute inset-x-3 top-3">
        <div className="flex flex-wrap items-start gap-2">
          {switcher}
          <div className="pointer-events-auto rounded-xl border border-line bg-surface/92 p-1 shadow-soft backdrop-blur">
            <Segmented<"plan" | "3d"> ariaLabel="House view" value={mode} onChange={setMode} options={[{ value: "plan", label: "House plan" }, { value: "3d", label: "All rooms in 3D" }]} />
          </div>
          {mode === "plan" && (
            <div className="pointer-events-auto rounded-xl border border-line bg-surface/92 p-1 shadow-soft backdrop-blur">
              <Segmented<string>
                ariaLabel="Storey"
                value={String(level)}
                onChange={(v) => setLevel(Number(v))}
                options={[...new Set([...levels, Math.max(...levels) + 1])].map((l) => ({ value: String(l), label: l === Math.max(...levels) + 1 ? "+ Floor" : levelName(l) }))}
              />
            </div>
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
          <div className="pointer-events-auto ml-auto flex items-center gap-2">
            {!viewOnly && project && <HouseLockButton projectId={project.id} locked={locked} />}
            {!viewOnly && (
              <Button onClick={() => setCreatingGarden(true)}>
                <Trees className="h-4 w-4" /> Garden
              </Button>
            )}
            {!viewOnly && (
              <Button onClick={() => setCreating(true)}>
                <Plus className="h-4 w-4" /> Add room
              </Button>
            )}
          </div>
        </div>
      </div>
      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-wrap items-end justify-between gap-2 p-3">
        <div className="pointer-events-auto rounded-xl border border-line bg-surface/92 px-3 py-2 text-[12px] text-ink-soft shadow-soft backdrop-blur">
          <strong className="font-medium text-ink">{project?.name ?? "Home"}</strong> · {onShow === null ? "" : `${levelName(onShow)} · `}{shownCount} {shownCount === 1 ? "room" : "rooms"}
          {mode === "plan" ? (locked ? " · double-tap a room to open it" : " · drag rooms to arrange them; they snap to share a wall · double-tap a room to open it") : " · click a room to open it"}
        </div>
        {mode === "plan" && overlaps.length > 0 && (
          <div className="pointer-events-auto rounded-xl border border-warn/40 bg-surface/95 px-3 py-2 text-[12px] text-ink-soft shadow-soft">
            {overlaps.map(([a, b]) => `${a.name} overlaps ${b.name}`).join(" · ")}
          </div>
        )}
      </div>
      {mode === "plan" && <RoomCard rooms={rooms} level={level} locked={locked} onOpen={open} onLevel={setLevel} />}
      {!viewOnly && <CreateGardenDialog open={creatingGarden} onOpenChange={setCreatingGarden} />}
      {!viewOnly && <CreateRoomDialog open={creating} onOpenChange={setCreating} />}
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

export function HousePlan({ rooms, level, activeRoomId, onPick, onOpen, locked, padding = 0.12 }: { rooms: Room[]; level: number; activeRoomId: string | null; onPick: (id: string) => void; onOpen: (id: string) => void; locked?: boolean; padding?: number }) {
  const setHousePlacement = useProjectStore((s) => s.setHousePlacement);
  const onLevel = rooms.filter((r) => r.house.level === level);
  const below = rooms.filter((r) => r.house.level === level - 1);
  const [drag, setDrag] = React.useState<{ id: string; dx: number; dz: number; x: number; z: number; guides: { x?: number; z?: number }[]; moved: boolean } | null>(null);
  const svgRef = React.useRef<SVGSVGElement>(null);
  const lastTap = React.useRef<{ id: string; t: number } | null>(null);

  // frame the whole home (all storeys) so the view doesn't jump when switching floors
  const b = houseBounds(rooms.length ? rooms : []);
  const pad = Math.max(padding > 0.05 ? 150 : 40, Math.max(b.x1 - b.x0, b.z1 - b.z0) * padding);
  const view = { x: b.x0 - pad, z: b.z0 - pad, w: b.x1 - b.x0 + 2 * pad, h: b.z1 - b.z0 + 2 * pad };

  const toHouse = (e: React.PointerEvent) => {
    const svg = svgRef.current!;
    const pt = svg.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const p = pt.matrixTransform(svg.getScreenCTM()!.inverse());
    return { x: p.x, z: p.y };
  };

  const placed = (r: Room): Room => (drag?.id === r.id ? { ...r, house: { ...r.house, xCm: drag.x, zCm: drag.z } } : r);

  return (
    <svg
      ref={svgRef}
      data-testid="house-plan"
      viewBox={`${view.x} ${view.z} ${view.w} ${view.h}`}
      className="h-full w-full touch-none select-none"
      onPointerMove={(e) => {
        if (!drag) return;
        const p = toHouse(e);
        const r = rooms.find((x) => x.id === drag.id)!;
        const scale = svgRef.current?.getScreenCTM()?.a ?? 1;
        const tolerance = Math.max(10, 14 / scale);
        const snap = e.altKey ? { xCm: Math.round(p.x + drag.dx), zCm: Math.round(p.z + drag.dz), guides: [] } : snapRoom(r, p.x + drag.dx, p.z + drag.dz, rooms.filter((o) => o.id !== r.id), tolerance);
        setDrag({ ...drag, x: snap.xCm, z: snap.zCm, guides: snap.guides, moved: true });
      }}
      onPointerUp={() => {
        if (drag?.moved) setHousePlacement(drag.id, { xCm: drag.x, zCm: drag.z });
        setDrag(null);
      }}
      onPointerLeave={() => {
        if (drag?.moved) setHousePlacement(drag.id, { xCm: drag.x, zCm: drag.z });
        setDrag(null);
      }}
    >
      <defs>
        <pattern id="house-grid" width="100" height="100" patternUnits="userSpaceOnUse">
          <path d="M 100 0 L 0 0 0 100" fill="none" stroke="#e2dbcf" strokeWidth="2" />
        </pattern>
      </defs>
      <rect x={view.x} y={view.z} width={view.w} height={view.h} fill="url(#house-grid)" />
      {/* the floor below, faintly, to line stairs and walls up */}
      {below.map((r) => {
        const rr = houseRect(r);
        return <rect key={`below-${r.id}`} x={rr.x0} y={rr.z0} width={rr.x1 - rr.x0} height={rr.z1 - rr.z0} fill="none" stroke="#bfb3a3" strokeWidth={3} strokeDasharray="12 8" />;
      })}
      {onLevel.map((r0) => {
        const r = placed(r0);
        const active = r.id === activeRoomId;
        return (
          <g
            key={r.id}
            data-room={r.name}
            className={locked ? "cursor-pointer" : "cursor-move"}
            onPointerDown={(e) => {
              if (e.button !== 0) return;
              (e.currentTarget.ownerSVGElement as SVGSVGElement).setPointerCapture?.(e.pointerId);
              const p = toHouse(e);
              const now = performance.now();
              if (lastTap.current?.id === r.id && now - lastTap.current.t < 400) {
                lastTap.current = null;
                onOpen(r.id);
                return;
              }
              lastTap.current = { id: r.id, t: now };
              onPick(r.id);
              if (locked) return;
              setDrag({ id: r.id, dx: r.house.xCm - p.x, dz: r.house.zCm - p.z, x: r.house.xCm, z: r.house.zCm, guides: [], moved: false });
            }}
          >
            <RoomOnPlan room={r} active={active} />
          </g>
        );
      })}
      {drag?.guides.map((g, i) =>
        g.x !== undefined ? (
          <line key={i} x1={g.x} x2={g.x} y1={view.z} y2={view.z + view.h} stroke="#b07a3e" strokeWidth={3} strokeDasharray="10 8" />
        ) : (
          <line key={i} y1={g.z} y2={g.z} x1={view.x} x2={view.x + view.w} stroke="#b07a3e" strokeWidth={3} strokeDasharray="10 8" />
        ),
      )}
    </svg>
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
          const thick = b.style === "house" ? t : Math.max(6, boundaryDef(b.style).thicknessCm);
          const at = (p: { x: number; z: number }) => ({ x: p.x - (w.normal.x * thick) / 2, z: p.z - (w.normal.z * thick) / 2 });
          return <line key={w.id} x1={at(w.a).x} y1={at(w.a).z} x2={at(w.b).x} y2={at(w.b).z} stroke={b.style === "house" ? "#5b524a" : b.color} strokeWidth={thick} strokeLinecap="square" />;
        })}
      {room.features
        .filter((f) => f.type === "door" || f.type === "window" || f.type === "bayWindow")
        .map((f) => {
          const fr = wallFrame(room, f.wall);
          const a = wallToPlan(fr, f.offsetCm, -t / 2);
          const b2 = wallToPlan(fr, f.offsetCm + f.widthCm, -t / 2);
          return <line key={f.id} x1={a.x} y1={a.z} x2={b2.x} y2={b2.z} stroke={f.type === "door" ? "#efe8dc" : "#bcd3e0"} strokeWidth={t * 0.8} />;
        })}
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
 * shows at the same size whatever its real size.
 */
export function RoomPlanFit({ room, className }: { room: Room; className?: string }) {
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
    </svg>
  );
}

/** Position, turn and storey of the selected room, with a way in. */
function RoomCard({ rooms, level, onOpen, onLevel, locked }: { rooms: Room[]; level: number; onOpen: (id: string) => void; onLevel: (l: number) => void; locked: boolean }) {
  const activeRoomId = useProjectStore((s) => s.activeRoomId);
  const setHousePlacement = useProjectStore((s) => s.setHousePlacement);
  const [minimised, setMinimised] = React.useState(false);
  const r = rooms.find((x) => x.id === activeRoomId && x.house.level === level);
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
          {isGarden(r) && <Badge>{levelName(r.house.level)}</Badge>}
          <MinimiseButton label="Minimise" onClick={() => setMinimised(true)} />
        </div>
      </div>
      <DesignCycler room={r} className="mb-2" />
      <div className="grid grid-cols-2 gap-2">
        <NumberField label="From west" hint="cm" value={r.house.xCm} disabled={locked} min={-100000} max={100000} onCommit={(xCm) => set({ xCm })} />
        <NumberField label="From north" hint="cm" value={r.house.zCm} disabled={locked} min={-100000} max={100000} onCommit={(zCm) => set({ zCm })} />
      </div>
      {!isGarden(r) && (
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

/** Every room together, or with `floor` only that storey, stood on the ground. */
export function House3D({ rooms, floor = null, onOpen }: { rooms: Room[]; floor?: number | null; onOpen: (id: string) => void }) {
  // the house stands in the garden's light, so its time of day shows here too
  const gardenLight = rooms.find((r) => isGarden(r))?.lighting;
  const daylight = React.useMemo(() => gardenLight ?? defaultRoomLighting(), [gardenLight]);
  const sky = useUIStore((s) => s.settings.sky);
  const b = houseBounds(rooms);
  const storeys = storeyHeights(rooms);
  const cx = (b.x0 + b.x1) / 2 / CM_PER_UNIT;
  const cz = (b.z0 + b.z1) / 2 / CM_PER_UNIT;
  const span = Math.max(b.x1 - b.x0, b.z1 - b.z0) / CM_PER_UNIT;
  // a stand-in "room" the size of the house so the sun's shadow box covers every room
  // The house plan's north comes from any room with a compass set, allowing for how that room is turned in the house.
  const oriented = rooms.find((r) => r.compass);
  const houseUp = oriented ? planUpBearing(oriented.compass, oriented) - oriented.house.rotationDeg : null;
  const sunRoom = React.useMemo(
    () => ({ lengthCm: b.x1 - b.x0, widthCm: b.z1 - b.z0, lighting: daylight, features: [], furniture: [], compass: houseUp === null ? undefined : { wall: "north", bearingDeg: houseUp } }) as unknown as Room,
    [b.x1, b.x0, b.z1, b.z0, daylight, houseUp],
  );
  const shadows = useUIStore((s) => s.settings.shadows);
  const { canvasKey, watch } = useContextRecovery();
  return (
    <Canvas frameloop="demand" key={canvasKey} onCreated={({ gl }) => watch(gl.domElement)} data-testid="house-canvas" events={visiblePointerEvents} shadows={shadows ? "percentage" : false} dpr={[1, 1.5]} gl={{ antialias: true }} camera={{ position: [cx + span * 0.75, span * 0.9 + 4, cz + span * 0.9 + 4], fov: 45, near: 0.05, far: 600 }}>
      <color attach="background" args={["#cfdbe4"]} />
      <DrawWhenNeeded />
      <SmoothRender />
      <SteadyCoast />
      <OrbitControls makeDefault target={[cx, 0, cz]} maxPolarAngle={Math.PI / 2.05} enableDamping />
      {/* the whole house stands outside, in the sun and under the sky */}
      <group position={[cx, 0, cz]}>
        <OutdoorLighting room={sunRoom} sky={sky} spanM={Math.hypot(b.x1 - b.x0, b.z1 - b.z0) / 200 + 1} />
      </group>
      {rooms.map((r) => {
        const rect = houseRect(r);
        const away = floor !== null && r.house.level !== floor;
        const y = floor === r.house.level ? 0 : (storeys.get(r.house.level) ?? 0) / CM_PER_UNIT;
        return (
          <HouseSpot key={r.id} away={away} position={[(rect.x0 + rect.x1) / 2 / CM_PER_UNIT, y, (rect.z0 + rect.z1) / 2 / CM_PER_UNIT]} rotation={[0, -THREE.MathUtils.degToRad(r.house.rotationDeg), 0]}>
            <HouseRoomContext.Provider value={{ onOpen: () => onOpen(r.id), away }}>
              <LightingContext.Provider value={{ room: r.lighting, shadowIds: new Set() }}>
                <RoomScene room={r} />
              </LightingContext.Provider>
            </HouseRoomContext.Provider>
          </HouseSpot>
        );
      })}
    </Canvas>
  );
}


"use client";

import { isFenceSide, isGarden, placeName, placeNoun } from "@/lib/garden/boundaries";
import { GardenInspector, GardenSideInspector } from "../garden/GardenPanel";
import { OutsidePanel } from "../exterior/OutsidePanel";
import { openWallFlat } from "../viewport/openWallFlat";
import * as React from "react";
import { AlertTriangle, ChevronRight, Copy, Eye, EyeOff, Lock, PenLine, Plus, ScanEye, Trash2, Unlock, X } from "lucide-react";
import {
  Badge,
  Button,
  ColorField,
  FieldLabel,
  IconButton,
  NumberField,
  Section,
  Subsection,
  Segmented,
  Select,
  Slider,
  Switch,
  TextInput,
  cx,
} from "@/components/ui";
import { sharedWith } from "@/lib/sharedDoors";
import { useActiveRoom, useProjectStore } from "@/lib/store/projectStore";
import { useUIStore } from "@/lib/store/uiStore";
import { FEATURE_META, GLAZING_META, defaultRadiatorCover } from "@/lib/defaults";
import { DOOR_DESIGNS } from "@/lib/joineryChoices";
import { isGlazed, linesOf } from "@/lib/glassLines";
import { FittingsField, FrameWidthField, GlassField, LinesField, MaterialField, WindowStyleField } from "../joinery/JoineryFields";
import { surfaceFinish } from "@/lib/materials/surfaces";
import { wallLength } from "@/lib/geometry/room";
import type { FeatureWarning } from "@/lib/geometry/validation";
import { WallRailSection } from "../room/WallRailSection";
import { type ArchitecturalFeature, type DoorDesign, type DoorHandleKind, type FeatureType, type BayWindowFeature, type DoorFeature, type FloorMaterialId, type GlazingStyle, type Room, type SillFinish, type WallId, type WindowFeature, type WindowOpening } from "@/lib/types";
import { defaultWallNames, wallIds, wallName } from "@/lib/geometry/shape";
import { viewAspect, wallView } from "@/lib/views";

const round1 = (n: number) => Math.round(n * 10) / 10;
import { floorOptions } from "../room/RoomForm";
import { ConfirmDialog } from "./LeftSidebar";
import { FeatureIcon } from "../room/FeatureIcon";
import { useAddFeature } from "./Workspace";
import { evenSpacing, windowsOn } from "@/lib/geometry/wallSpace";
import { wallColor } from "../viewport/materials";
import { finishLabel } from "@/lib/materials/walls";
import { WallFinishEditor } from "../room/WallFinishEditor";
import { ALCOVE_MAX_CM, ALCOVE_START_CM, alcoveOf, wallBackAt } from "@/lib/windowAlcove";
import { WindowDressingEditor } from "../room/WindowDressingEditor";
import { FurnitureInspector } from "../furniture/FurnitureInspector";
import { GarageDoorFields } from "../garden/GarageDoorFields";
import { isOutside } from "@/lib/house";
import { DesignCycler } from "../designs/DesignCycler";
import { useDesignLock } from "../household/Whose";
import { FloorSelect } from "../house/FloorPicker";
import { FurnitureIcon } from "../furniture/FurnitureIcon";
import { activeIssues, activeWarnings, roomNotices, withRestored, type Notice } from "@/lib/geometry/notices";
import { DismissAll, NoticeList } from "./Notices";

export function RightPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const room = useActiveRoom();
  const selection = useUIStore((s) => s.selection);
  const warnings = React.useMemo(() => (room ? activeWarnings(room) : []), [room]);

  const garden = isGarden(room);
  const onHouse = useUIStore((s) => !!s.outsidePick);
  let content: React.ReactNode = null;
  if (room) {
    const feature = selection?.kind === "feature" ? room.features.find((f) => f.id === selection.id) : undefined;
    const item = selection?.kind === "furniture" ? room.furniture.find((p) => p.id === selection.id) : undefined;
    if (garden && onHouse) content = <OutsidePanel place={room} />;
    else if (item) content = <FurnitureInspector room={room} item={item} />;
    else if (feature) content = <FeatureInspector room={room} feature={feature} warnings={warnings.filter((w) => w.featureId === feature.id)} />;
    else if (garden && selection?.kind === "wall") content = <GardenSideInspector room={room} wall={selection.wall} warn={severities(warnings)} />;
    else if (garden) content = <GardenInspector room={room} warn={severities(warnings)} />;
    else if (selection?.kind === "wall") content = <WallInspector room={room} wall={selection.wall} warnings={warnings} />;
    else content = <RoomInspector room={room} warnings={warnings} />;
  }

  return (
    <>
      {open && <div className="fixed inset-0 z-30 bg-ink/20 lg:hidden" onClick={onClose} />}
      <aside
        aria-label="Properties"
        className={cx(
          "z-40 flex w-[320px] shrink-0 flex-col border-l border-line bg-surface",
          "fixed inset-y-0 right-0 transition-transform lg:static lg:translate-x-0",
          open ? "translate-x-0 shadow-float" : "translate-x-full",
        )}
      >
        <div className="flex items-center justify-between px-4 pt-3 lg:hidden">
          <span className="label-caps">Properties</span>
          <IconButton label="Close properties" size="sm" onClick={onClose}>
            <X className="h-4 w-4" />
          </IconButton>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          {content ?? <p className="p-5 text-[12.5px] text-muted">Create a room to see its properties here.</p>}
        </div>
      </aside>
    </>
  );
}

export function PanelHeader({ eyebrow, title, onBack, backLabel = "Room", children, below }: { eyebrow: string; title: React.ReactNode; onBack?: () => void; backLabel?: string; children?: React.ReactNode; below?: React.ReactNode }) {
  return (
    <div className="border-b border-line px-4 pb-4 pt-4">
      <div className="flex items-center gap-1 text-[11.5px] text-muted">
        {onBack && (
          <>
            <button onClick={onBack} className="hover:text-ink">
              {backLabel}
            </button>
            <ChevronRight className="h-3 w-3" />
          </>
        )}
        <span>{eyebrow}</span>
      </div>
      <div className="mt-1 flex items-center justify-between gap-2">
        <h2 className="min-w-0 truncate font-display text-[20px] font-medium text-ink">{title}</h2>
        {children}
      </div>
      {below}
    </div>
  );
}

function Warnings({ warnings }: { warnings: FeatureWarning[] }) {
  if (warnings.length === 0) return null;
  const unique = Array.from(new Map(warnings.map((w) => [w.message, w])).values());
  return (
    <div className="space-y-1.5 px-4 pt-4">
      {unique.map((w, i) => (
        <div key={i} className={cx("flex gap-2 rounded-lg px-3 py-2 text-[12px]", w.severity === "error" ? "bg-danger/8 text-danger" : "bg-warn/10 text-[#8a6223]")}>
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{w.message}</span>
        </div>
      ))}
    </div>
  );
}

/* ----------------------------------- Room ---------------------------------- */

function RoomInspector({ room, warnings }: { room: Room; warnings: FeatureWarning[] }) {
  const updateRoom = useProjectStore((s) => s.updateRoom);
  const select = useUIStore((s) => s.select);
  const setSidebarSection = useUIStore((s) => s.openSection);
  const setPlanTool = useUIStore((s) => s.setPlanTool);
  const set = (patch: Partial<Room>) => updateRoom(room.id, patch);
  const featureWarn = severities(warnings);

  return (
    <div>
      <PanelHeader eyebrow={placeName(room)} title={room.name} below={<DesignCycler room={room} className="mt-3" />} />
      <Section title="Details">
        <FieldLabel htmlFor="room-name-edit">Name</FieldLabel>
        <NameInput id="room-name-edit" value={room.name} onCommit={(name) => set({ name })} />
        <div className="mt-3">
          <FloorSelect room={room} explainLock />
        </div>
      </Section>
      <Section title="Dimensions">
        <div className="grid grid-cols-2 gap-3">
          {room.shape ? (
            <p className="col-span-2 rounded-lg bg-panel px-3 py-2 text-[12.5px] text-ink-soft" data-testid="room-shape-summary">
              {wallIds(room).length} walls, {round1(room.lengthCm)} × {round1(room.widthCm)} cm overall. Tap a wall to set its length.
            </p>
          ) : (
            <>
              <NumberField label="Length" hint="W–E" value={room.lengthCm} min={50} max={5000} onCommit={(v) => set({ lengthCm: v })} />
              <NumberField label="Width" hint="N–S" value={room.widthCm} min={50} max={5000} onCommit={(v) => set({ widthCm: v })} />
            </>
          )}
          <Button size="sm" className="col-span-2" onClick={() => setPlanTool("shape")}>
            <PenLine className="h-3.5 w-3.5" /> {room.shape ? "Change the shape" : "Change the shape (L-shape, bay, any walls)"}
          </Button>
          <NumberField label="Ceiling height" value={room.ceilingHeightCm} min={150} max={1000} onCommit={(v) => set({ ceilingHeightCm: v })} validate={(v) => (v <= room.skirtingHeightCm ? "Must be above the skirting" : null)} />
          <NumberField label="Wall thickness" value={room.wallThicknessCm} min={5} max={100} onCommit={(v) => set({ wallThicknessCm: v })} />
          <NumberField label="Skirting height" value={room.skirtingHeightCm} min={0} max={50} onCommit={(v) => set({ skirtingHeightCm: v })} validate={(v) => (v >= room.ceilingHeightCm ? "Must be below the ceiling" : null)} />
        </div>
      </Section>
      <Section title="Finishes">
        <div className="space-y-4">
          <Select<FloorMaterialId> label="Floor" value={room.floorMaterial} onChange={(v) => set({ floorMaterial: v })} options={floorOptions} />
          <ColorField label="Wall colour" value={room.wallFinish.color} onChange={(c) => set({ wallFinish: { ...room.wallFinish, color: c } })} />
          <p className="text-[11.5px] text-muted">
            {finishLabel(room.wallFinish, room.ceilingHeightCm)}. Wallpaper, panelling, plaster and per-wall finishes are under{" "}
            <button className="font-medium text-ink underline-offset-2 hover:underline" onClick={() => setSidebarSection("materials")}>
              More finishes
            </button>
            .
          </p>
        </div>
      </Section>
      <Section title="Architecture" action={<Badge>{room.features.length}</Badge>}>
        {room.features.length === 0 ? (
          <p className="text-[12px] text-muted">
            No features yet. Use <b className="font-medium text-ink">Add architecture</b> above the viewport, or select a wall.
          </p>
        ) : (
          <div className="space-y-3">
            {wallIds(room).map((w) => {
              const list = room.features.filter((f) => f.wall === w).sort((a, b) => a.offsetCm - b.offsetCm);
              if (!list.length) return null;
              return (
                <Subsection key={w} fold={`architecture:${w}`} title={wallName(room, w)} onTitle={() => select({ kind: "wall", wall: w })}>
                  <FeatureList features={list} warn={featureWarn} />
                </Subsection>
              );
            })}
          </div>
        )}
      </Section>
      <FurnitureSummary room={room} />
      <Section title="Walls">
        <div className="grid grid-cols-2 gap-1.5">
          {wallIds(room).map((w) => (
            <button key={w} onClick={() => select({ kind: "wall", wall: w })} className="flex min-w-0 items-center gap-2 rounded-lg border border-line px-2.5 py-2 text-left hover:border-line-strong">
              <span className="h-3.5 w-3.5 shrink-0 rounded-sm border border-black/10" style={{ background: wallColor(room, w) }} />
              <span className="min-w-0 flex-1 truncate text-[12.5px]">{wallName(room, w)}</span>
              <span className="text-[11px] tabular-nums text-muted">{round1(wallLength(room, w))}</span>
            </button>
          ))}
        </div>
      </Section>
      <DismissedChecks room={room} />
      <DeleteRoom room={room} />
    </div>
  );
}

/** The worst warning for each door, window or gate. */
function severities(warnings: FeatureWarning[]) {
  const out = new Map<string, FeatureWarning["severity"]>();
  for (const w of warnings) if (out.get(w.featureId) !== "error") out.set(w.featureId, w.severity);
  return out;
}

export function DeleteRoom({ room }: { room: Room }) {
  const select = useUIStore((s) => s.select);
  const [confirmDelete, setConfirmDelete] = React.useState(false);
  const what = placeNoun(room);
  return (
    <>
      <Section>
        <Button variant="danger" size="sm" className="w-full" onClick={() => setConfirmDelete(true)}>
          <Trash2 className="h-3.5 w-3.5" /> Delete this {what}
        </Button>
      </Section>
      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={`Delete ${room.name}?`}
        body={`This removes the ${what}, its designs and its architecture. You can undo straight after with Ctrl+Z.`}
        confirmLabel={`Delete ${what}`}
        onConfirm={() => {
          setConfirmDelete(false);
          select(null);
          useProjectStore.getState().deleteRoom(room.id);
        }}
      />
    </>
  );
}

/** Suggestions you've dismissed, folded away at the bottom of the room's details, each one restorable. */
export function DismissedChecks({ room }: { room: Room }) {
  const [open, setOpen] = React.useState(false);
  const { dismissed } = React.useMemo(() => roomNotices(room), [room]);
  if (!dismissed.length) return null;
  const restore = (n: Notice | null) => useProjectStore.getState().updateRoom(room.id, { dismissedChecks: n ? withRestored(room, n) : [] });
  return (
    <Section>
      <button onClick={() => setOpen(!open)} aria-expanded={open} className="flex w-full items-center gap-1.5 text-left text-[12px] font-medium text-ink-soft hover:text-ink">
        <ChevronRight className={cx("h-3.5 w-3.5 transition-transform", open && "rotate-90")} /> Dismissed suggestions ({dismissed.length})
      </button>
      {open && (
        <ul className="mt-2 space-y-1">
          {dismissed.map((i) => (
            <li key={i.key} className="flex items-start gap-2 rounded-lg bg-panel/60 px-3 py-2 text-[12px] text-ink-soft">
              <span className="min-w-0 flex-1">{i.message}</span>
              <button onClick={() => restore(i)} className="shrink-0 text-[11.5px] text-accent hover:underline">
                Show again
              </button>
            </li>
          ))}
          {dismissed.length > 1 && (
            <li>
              <button onClick={() => restore(null)} className="px-1 text-[11.5px] text-accent hover:underline">
                Show them all again
              </button>
            </li>
          )}
        </ul>
      )}
    </Section>
  );
}

export function FurnitureSummary({ room }: { room: Room }) {
  const select = useUIStore((s) => s.select);
  const { showing } = React.useMemo(() => roomNotices(room), [room]);
  const issues = React.useMemo(() => activeIssues(room), [room]);
  const sev = new Map<string, Notice["severity"]>();
  const rank = { error: 3, warning: 2, info: 1 } as const;
  for (const i of issues) for (const id of i.ids) if (!sev.has(id) || rank[sev.get(id)!] < rank[i.severity]) sev.set(id, i.severity);
  const readOnly = useDesignLock(room).locked;
  const allLocked = room.furniture.length > 0 && room.furniture.every((f) => f.locked);
  return (
    <>
      <Section
        title={isOutside(room) ? `In the ${placeNoun(room)}` : "Furniture"}
        action={
          <span className="flex items-center gap-1.5">
            {room.furniture.length > 0 && !readOnly && (
              <button
                className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11.5px] font-medium text-ink-soft hover:bg-panel hover:text-ink"
                onClick={() => useProjectStore.getState().setAllFurnitureLocked(room.id, !allLocked)}
                title={allLocked ? "Unlock every item in the room" : "Lock every item in the room so nothing moves by accident"}
              >
                {allLocked ? <Unlock className="h-3 w-3" /> : <Lock className="h-3 w-3" />} {allLocked ? "Unlock all" : "Lock all"}
              </button>
            )}
            <Badge>{room.furniture.length}</Badge>
          </span>
        }
      >
        {room.furniture.length === 0 ? (
          <p className="text-[12px] text-muted">
            {isOutside(room) ? "Nothing here yet" : "No furniture yet"}. Use <b className="font-medium text-ink">Add</b> above the {placeNoun(room)}.
          </p>
        ) : (
          <ul className="space-y-1">
            {room.furniture.map((f) => (
              <li key={f.id} className="flex items-center gap-0.5">
                <button onClick={() => select({ kind: "furniture", id: f.id })} className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg px-2 py-1.5 text-left hover:bg-panel">
                  <span className="flex h-6 w-6 items-center justify-center rounded-md bg-panel text-ink-soft">
                    <FurnitureIcon category={f.category} params={f.params} className="h-3.5 w-3.5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[12.5px] text-ink">{f.name}</span>
                    <span className="block text-[11px] tabular-nums text-muted">
                      {f.widthCm} × {f.depthCm} × {f.heightCm} cm
                    </span>
                  </span>
                  {readOnly && f.locked && <Lock className="h-3 w-3 text-muted" />}
                  {sev.get(f.id) && sev.get(f.id) !== "info" && <AlertTriangle className={cx("h-3.5 w-3.5", sev.get(f.id) === "error" ? "text-danger" : "text-warn")} />}
                </button>
                {!readOnly && (
                  <IconButton
                    label={f.locked ? `Unlock ${f.name}` : `Lock ${f.name} in place`}
                    aria-pressed={!!f.locked}
                    onClick={() => useProjectStore.getState().updateFurniture(room.id, f.id, { locked: !f.locked })}
                    className={cx("shrink-0", f.locked ? "bg-accent-soft text-ink" : "text-muted")}
                  >
                    {f.locked ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
                  </IconButton>
                )}
              </li>
            ))}
          </ul>
        )}
      </Section>
      {showing.length > 0 && (
        <Section
          title="Things to look at"
          action={
            <span className="flex items-center gap-1.5">
              <DismissAll room={room} notices={showing} />
              <Badge>{showing.length}</Badge>
            </span>
          }
        >
          <NoticeList room={room} notices={showing} />
          <p className="mt-2 text-[11px] text-muted">Suggestions only. You can keep any layout; nothing is moved automatically. Dismissed ones are kept at the bottom of this panel.</p>
        </Section>
      )}
    </>
  );
}

export function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-[10.5px] text-muted">{label}</dt>
      <dd className="text-[12.5px] font-semibold tabular-nums text-ink">{value}</dd>
    </div>
  );
}

export function NameInput({ id, value, onCommit, disabled, placeholder, ariaLabel }: { id?: string; value: string; onCommit: (v: string) => void; disabled?: boolean; placeholder?: string; ariaLabel?: string }) {
  const [draft, setDraft] = React.useState(value);
  React.useEffect(() => setDraft(value), [value]);
  // with a placeholder an empty name is allowed (it falls back to the placeholder)
  const allowEmpty = placeholder !== undefined;
  return (
    <TextInput
      id={id}
      value={draft}
      disabled={disabled}
      placeholder={placeholder}
      aria-label={ariaLabel}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => (draft.trim() || allowEmpty ? draft.trim() !== value && onCommit(draft.trim()) : setDraft(value))}
      onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
    />
  );
}

export function FeatureList({ features, warn }: { features: ArchitecturalFeature[]; warn: Map<string, FeatureWarning["severity"]> }) {
  const select = useUIStore((s) => s.select);
  return (
    <ul className="space-y-1">
      {features.map((f) => (
        <li key={f.id}>
          <button onClick={() => select({ kind: "feature", id: f.id })} className="flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left hover:bg-panel">
            <span className="flex h-6 w-6 items-center justify-center rounded-md bg-panel text-ink-soft">
              <FeatureIcon type={f.type} className="h-3.5 w-3.5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[12.5px] text-ink">{f.label}</span>
              <span className="block text-[11px] tabular-nums text-muted">
                {f.widthCm} × {f.heightCm} cm · {f.offsetCm} cm from left
              </span>
            </span>
            {f.locked && <Lock className="h-3 w-3 text-muted" />}
            {warn.get(f.id) && <AlertTriangle className={cx("h-3.5 w-3.5", warn.get(f.id) === "error" ? "text-danger" : "text-warn")} />}
          </button>
        </li>
      ))}
    </ul>
  );
}

/* ----------------------------------- Wall ---------------------------------- */

function WallInspector({ room, wall, warnings }: { room: Room; wall: WallId; warnings: FeatureWarning[] }) {
  const store = useProjectStore.getState();
  const setWallFinish = useProjectStore((s) => s.setWallFinish);
  const hidden = useUIStore((s) => s.hiddenWalls.includes(wall));
  const toggleWall = useUIStore((s) => s.toggleWall);
  const select = useUIStore((s) => s.select);
  const { add } = useAddFeature();
  const features = room.features.filter((f) => f.wall === wall).sort((a, b) => a.offsetCm - b.offsetCm);
  const rails = features.filter((f) => f.type === "railing");
  const warn = new Map<string, FeatureWarning["severity"]>();
  for (const w of warnings) if (features.some((f) => f.id === w.featureId) && warn.get(w.featureId) !== "error") warn.set(w.featureId, w.severity);
  const len = wallLength(room, wall);
  const quick: FeatureType[] = ["door", "window", "bayWindow", "radiator", "socket", "cupboard", "chimneyBreast", "alcove", "structural", "balcony"];

  return (
    <div>
      <PanelHeader eyebrow="Wall" title={wallName(room, wall)} onBack={() => select({ kind: "room" })}>
        <IconButton
          label="Look at this wall from across the room"
          onClick={() => {
            const v = wallView(room, wall, viewAspect());
            if (v) {
              useUIStore.getState().setCutaway(true);
              useUIStore.getState().goToView(v);
            }
          }}
        >
          <ScanEye className="h-4 w-4" />
        </IconButton>
        <IconButton label={hidden ? "Show wall in 3D" : "Hide wall in 3D"} onClick={() => toggleWall(wall)} active={hidden}>
          {hidden ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </IconButton>
      </PanelHeader>
      <div className="px-4 pt-3">
        <Button size="sm" variant="secondary" className="w-full" onClick={() => void openWallFlat(room, wall)}>
          See this wall flat and arrange it
        </Button>
      </div>
      {!isGarden(room) && (
        <Section title="Handrail instead of wall">
          <p className="mb-2 text-[11.5px] text-muted">
            {rails.length ? "Part or all of this wall is open, with a handrail." : "Take the wall away and leave a handrail, as on a landing over the stairs. You can do part of the wall too."}
          </p>
          <div className="flex flex-wrap gap-1.5">
            {rails.length ? (
              <>
                <Button size="sm" onClick={() => select({ kind: "feature", id: rails[0].id })}>Change the handrail</Button>
                <Button size="sm" disabled={rails.some((f) => f.locked)} onClick={() => rails.forEach((f) => store.deleteFeature(room.id, f.id))}>Put the wall back</Button>
              </>
            ) : (
              <Button size="sm" onClick={() => add("railing", wall)}>Swap for a handrail</Button>
            )}
          </div>
        </Section>
      )}
      <Section title="Name">
        <NameInput key={wall} value={room.wallNames?.[wall] ?? ""} placeholder={defaultWallNames(room)[wall]} onCommit={(name) => store.setWallName(room.id, wall, name)} ariaLabel="Wall name" />
        <p className="mt-1.5 text-[11px] text-muted">Leave empty to name it by the way it faces.</p>
      </Section>
      <Section title="Measurements">
        {room.shape ? (
          <div className="grid grid-cols-2 gap-3">
            <NumberField label="Length" value={round1(len)} min={10} max={5000} onCommit={(v) => store.setWallLength(room.id, wall, v)} />
            <div className="text-[11.5px] text-muted">
              Height {room.ceilingHeightCm} cm
              <br />
              Thickness {room.wallThicknessCm} cm
            </div>
          </div>
        ) : (
          <dl className="grid grid-cols-3 gap-2 rounded-lg bg-panel px-3 py-2.5 text-center">
            <Stat label="Length" value={`${len} cm`} />
            <Stat label="Height" value={`${room.ceilingHeightCm} cm`} />
            <Stat label="Thickness" value={`${room.wallThicknessCm} cm`} />
          </dl>
        )}
        <p className="mt-2 text-[11.5px] text-muted">
          {room.shape
            ? "Changing the length moves the corner at this wall's right-hand end (as you face it from inside), and the walls after it move with it. "
            : `Wall length follows the room's ${wall === "north" || wall === "south" ? "length" : "width"}. `}
          Feature positions are measured from this wall&apos;s left corner as you face it from inside the room.
        </p>
      </Section>
      <Section title="Shape">
        <p className="mb-2 text-[11.5px] text-muted">Add a corner to make this wall two walls, then drag the new corner in the plan to step the wall in or out.</p>
        <div className="flex flex-wrap gap-1.5">
          <Button size="sm" onClick={() => { const at = wallIds(room).indexOf(wall); const id = store.splitWall(room.id, wall, Math.round(len / 2)); if (id) { const ui = useUIStore.getState(); ui.setPlanTool("shape"); ui.setShapeCorner(at + 1); } }}>
            Add a corner half way
          </Button>
          {wallIds(room).length > 3 && room.shape && (
            <Button size="sm" onClick={() => { store.removeCorner(room.id, wallIds(room).indexOf(wall)); select({ kind: "room" }); }} title="Join this wall onto the wall before it">
              Remove its left corner
            </Button>
          )}
        </div>
      </Section>
      <Section title="Finish">
        <Switch
          label="Own finish for this wall"
          description={room.wallFinishes[wall] ? finishLabel(room.wallFinishes[wall]!, room.ceilingHeightCm, len) : `Using the room's ${finishLabel(room.wallFinish, room.ceilingHeightCm, len).toLowerCase()}`}
          checked={!!room.wallFinishes[wall]}
          onChange={(on) => setWallFinish(room.id, wall, on ? structuredClone(room.wallFinish) : null)}
        />
        {room.wallFinishes[wall] && (
          <div className="mt-3">
            <WallFinishEditor finish={room.wallFinishes[wall]!} ceilingCm={room.ceilingHeightCm} wallCm={len} onChange={(f) => setWallFinish(room.id, wall, f)} />
          </div>
        )}
      </Section>
      <Section title="Features on this wall" action={<Badge>{features.length}</Badge>}>
        {features.length ? <FeatureList features={features} warn={warn} /> : <p className="text-[12px] text-muted">Nothing on this wall yet.</p>}
        <p className="mb-2 mt-4 text-[11.5px] text-muted">Add to this wall</p>
        <div className="grid grid-cols-3 gap-1.5">
          {quick.map((t) => (
            <button key={t} onClick={() => add(t, wall)} className="flex flex-col items-center gap-1 rounded-lg border border-line px-1 py-2 text-[11px] text-ink-soft hover:border-line-strong hover:text-ink">
              <FeatureIcon type={t} className="h-4 w-4" />
              <span className="text-center leading-tight">{FEATURE_META[t].label}</span>
            </button>
          ))}
        </div>
      </Section>
    </div>
  );
}

/* --------------------------------- Feature --------------------------------- */

function FeatureInspector({ room, feature: f, warnings }: { room: Room; feature: ArchitecturalFeature; warnings: FeatureWarning[] }) {
  const { updateFeature, duplicateFeature, deleteFeature } = useProjectStore.getState();
  const select = useUIStore((s) => s.select);
  const set = (patch: Partial<ArchitecturalFeature>) => updateFeature(room.id, f.id, patch);
  const len = wallLength(room, f.wall);
  const locked = !!f.locked;
  const H = room.ceilingHeightCm;
  const positive = (v: number) => (v <= 0 ? "Must be more than 0" : null);
  const meta = FEATURE_META[f.type];
  const onlyRail = f.type === "railing" || f.type === "balcony";
  const glazedDoor = f.type === "window" && !!f.style && f.style !== "window";
  const elevationLabel = (f.type === "window" && !glazedDoor) || f.type === "bayWindow" ? "Sill height" : "Height from floor";
  const gate = f.type === "door" && isFenceSide(room, f.wall);
  const nextDoor = useProjectStore((st) => sharedWith(st.rooms, room.id, f));

  return (
    <div>
      <PanelHeader eyebrow={f.type === "window" && f.style && f.style !== "window" ? GLAZING_META[f.style].label : gate ? "Gate" : f.type === "door" && f.garage ? "Garage door" : meta.label} title={f.label} onBack={() => select({ kind: "room" })} backLabel={placeName(room)}>
        <IconButton label={locked ? "Unlock" : "Lock in position"} active={locked} onClick={() => set({ locked: !locked })}>
          {locked ? <Lock className="h-4 w-4" /> : <Unlock className="h-4 w-4" />}
        </IconButton>
      </PanelHeader>
      <Warnings warnings={warnings} />
      {locked && <p className="mx-4 mt-4 rounded-lg bg-panel px-3 py-2 text-[12px] text-ink-soft">Locked. Unlock to edit or delete.</p>}
      {nextDoor && (
        <div data-testid="shared-door" className="mx-4 mt-4 flex items-center justify-between gap-2 rounded-lg bg-panel px-3 py-2 text-[12px] text-ink-soft">
          <span>
            Shared with <b className="font-semibold text-ink">{nextDoor.name}</b>. It&apos;s the same door, so changes show in both rooms.
          </span>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              const twin = nextDoor.features.find((x) => x.sharedId === f.sharedId);
              useProjectStore.getState().setActiveRoom(nextDoor.id);
              if (twin) select({ kind: "feature", id: twin.id });
            }}
          >
            Other side
          </Button>
        </div>
      )}

      <Section title="General">
        <div className="space-y-3">
          <div>
            <FieldLabel>Name</FieldLabel>
            <NameInput value={f.label} disabled={locked} onCommit={(label) => set({ label })} />
          </div>
          <Select<WallId>
            label="Wall"
            value={f.wall}
            disabled={locked}
            onChange={(wall) => set({ wall })}
            options={wallIds(room).map((w) => ({ value: w, label: `${wallName(room, w)} · ${round1(wallLength(room, w))} cm` }))}
          />
        </div>
      </Section>

      <Section title="Size">
        <div className="grid grid-cols-2 gap-3">
          <NumberField label="Width" value={f.widthCm} disabled={locked} min={0.5} max={5000} step={1} validate={positive} onCommit={(widthCm) => set({ widthCm })} />
          <NumberField label={onlyRail ? "Rail height" : "Height"} value={f.heightCm} disabled={locked} min={0.5} max={1000} validate={positive} onCommit={(heightCm) => set({ heightCm })} />
          {"depthCm" in f && (
            <NumberField
              label={f.type === "alcove" ? "Recess depth" : "Depth"}
              hint={f.type === "alcove" ? "into the wall" : f.type === "balcony" ? "out from the wall" : "into the room"}
              value={f.depthCm}
              disabled={locked}
              min={0.5}
              max={500}
              validate={positive}
              onCommit={(depthCm) => set({ depthCm } as Partial<ArchitecturalFeature>)}
            />
          )}
          {f.type === "bayWindow" && (
            <NumberField label="Projection" hint="outward" value={f.projectionCm} disabled={locked} min={5} max={500} onCommit={(projectionCm) => set({ projectionCm } as Partial<ArchitecturalFeature>)} />
          )}
        </div>
      </Section>

      <Section title="Position">
        <div className="grid grid-cols-2 gap-3">
          <NumberField label="From left corner" value={f.offsetCm} disabled={locked} min={-1000} max={5000} onCommit={(offsetCm) => set({ offsetCm })} />
          <NumberField
            label="From right corner"
            value={Math.round((len - f.offsetCm - f.widthCm) * 100) / 100}
            disabled={locked}
            min={-1000}
            max={5000}
            onCommit={(right) => set({ offsetCm: Math.round((len - right - f.widthCm) * 100) / 100 })}
          />
          {f.type !== "door" && !onlyRail && (
            <NumberField label={elevationLabel} hint="from floor" value={f.elevationCm} disabled={locked} min={0} max={H} onCommit={(elevationCm) => set({ elevationCm })} />
          )}
          {f.type !== "door" && !onlyRail && (
            <NumberField
              label="Below ceiling"
              hint="gap above"
              value={Math.round((H - f.elevationCm - f.heightCm) * 100) / 100}
              disabled={locked}
              min={-1000}
              max={H}
              onCommit={(gap) => set({ elevationCm: Math.round((H - gap - f.heightCm) * 100) / 100 })}
            />
          )}
        </div>
        {!onlyRail && <p className="mt-2 text-[11.5px] text-muted">
          Top at <b className="font-semibold tabular-nums text-ink">{f.elevationCm + f.heightCm} cm</b> · wall is <span className="tabular-nums">{len} cm</span> long and <span className="tabular-nums">{H} cm</span> high. Changing a gap moves the {meta.label.toLowerCase()}; its size stays the same.
        </p>}
        <div className="mt-3 flex gap-1.5">
          <Button size="sm" variant="ghost" disabled={locked} onClick={() => set({ offsetCm: Math.round(((len - f.widthCm) / 2) * 100) / 100 })}>
            Centre on wall
          </Button>
        </div>
        <p className="mt-2 text-[11.5px] text-muted">Measured along the {wallName(room, f.wall).toLowerCase()} from its left corner as you face it from inside the room.</p>
      </Section>

      <WindowsOnWall room={room} f={f} />

      <TypeSpecific f={f} set={set} locked={locked} room={room} />

      {(f.type === "window" || f.type === "bayWindow") && (
        <Section title="Curtains & blinds">
          <WindowDressingEditor dressing={f.dressing} spot={{ offsetCm: f.offsetCm, widthCm: f.widthCm, wallCm: wallLength(room, f.wall), topCm: f.elevationCm + f.heightCm, ceilingCm: room.ceilingHeightCm }} onChange={(dressing) => set({ dressing } as Partial<ArchitecturalFeature>)} />
        </Section>
      )}

      <div className="flex gap-2 px-4 py-4">
        <Button
          size="sm"
          onClick={() => {
            const id = duplicateFeature(room.id, f.id);
            if (id) select({ kind: "feature", id });
          }}
        >
          <Copy className="h-3.5 w-3.5" /> Duplicate
        </Button>
        <Button
          size="sm"
          variant="danger"
          disabled={locked}
          onClick={() => {
            deleteFeature(room.id, f.id);
            select({ kind: "wall", wall: f.wall });
          }}
        >
          <Trash2 className="h-3.5 w-3.5" /> {nextDoor ? "Delete from both rooms" : f.type === "railing" ? "Put the wall back" : "Delete"}
        </Button>
      </div>
    </div>
  );
}

/** More windows on the same wall: add another like this one, and even out the gaps. */
function WindowsOnWall({ room, f }: { room: Room; f: ArchitecturalFeature }) {
  const { duplicateFeature, spaceWindows } = useProjectStore.getState();
  const select = useUIStore((s) => s.select);
  const windows = windowsOn(room, f.wall);
  if (!windows.some((w) => w.id === f.id)) return null;
  const many = windows.length > 1;
  const even = many ? evenSpacing(room, f.wall) : null;
  return (
    <Section title="Windows on this wall" action={<Badge>{windows.length}</Badge>}>
      <div className="flex flex-wrap gap-1.5" data-testid="windows-on-wall">
        <Button
          size="sm"
          onClick={() => {
            const id = duplicateFeature(room.id, f.id);
            if (id) select({ kind: "feature", id });
          }}
        >
          <Plus className="h-3.5 w-3.5" /> Add another like this
        </Button>
        {many && (
          <Button size="sm" disabled={!even} onClick={() => spaceWindows(room.id, f.wall)}>
            Space them evenly
          </Button>
        )}
      </div>
      {many && !even && (
        <p className="mt-2 text-[11.5px] text-muted">
          {windows.some((w) => w.locked) ? "Unlock the windows on this wall to space them evenly." : "They can't be spaced evenly here: something else is in the way, or they're too wide for the wall."}
        </p>
      )}
    </Section>
  );
}

/** Push a window back into an alcove, and set up its windowsill. */
function AlcoveSection({ f, room, locked, set }: { f: WindowFeature; room: Room; locked: boolean; set: (patch: Partial<WindowFeature>) => void }) {
  const depth = alcoveOf(f);
  const t = room.wallThicknessCm;
  const out = Math.round((wallBackAt(f, t) - t) * 10) / 10;
  return (
    <Section title="Alcove & windowsill">
      <div className="space-y-3" data-testid="window-alcove">
        <Row label="Window">
          <Segmented
            ariaLabel="Where the window sits"
            value={depth ? "alcove" : "wall"}
            onChange={(v) => !locked && (v === "alcove") !== !!depth && set({ alcoveCm: v === "alcove" ? ALCOVE_START_CM : undefined })}
            options={[{ value: "wall", label: "In the wall" }, { value: "alcove", label: "In an alcove" }]}
          />
        </Row>
        <div className="grid grid-cols-2 gap-3">
          {depth > 0 && <NumberField label="Pushed back" value={depth} disabled={locked} min={1} max={ALCOVE_MAX_CM} onCommit={(alcoveCm) => set({ alcoveCm })} />}
          <NumberField label="Sill sticks out" value={f.sillDepthCm} disabled={locked} min={0} max={60} onCommit={(sillDepthCm) => set({ sillDepthCm })} />
        </div>
        {depth > 0 && (
          <>
            <Row label="Sill">
              <Segmented<SillFinish> ariaLabel="Windowsill" value={f.sillFinish ?? "painted"} onChange={(sillFinish) => !locked && set({ sillFinish })} options={[{ value: "painted", label: "Painted" }, { value: "oak", label: "Oak" }, { value: "stone", label: "Stone" }]} />
            </Row>
            <p className="text-[11.5px] text-muted">
              The windowsill is <b className="font-semibold tabular-nums text-ink">{Math.round((depth + f.sillDepthCm) * 10) / 10} cm</b> deep, and plants and ornaments can stand on it.
              {out > 0 && <> The wall is {t} cm thick, so the alcove sticks out {out} cm outside.</>}
            </p>
          </>
        )}
      </div>
    </Section>
  );
}

/** What a door or a window frame is made of, its colour and its fittings. */
function TimberFields({ f, label, locked, set, projectId }: { projectId: string; f: DoorFeature | WindowFeature | BayWindowFeature; label: string; locked: boolean; set: (p: Record<string, unknown>) => void }) {
  return (
    <>
      {isGlazed(f) && <LinesField key={f.id} f={f} locked={locked} set={set} projectId={projectId} />}
      <MaterialField f={f} locked={locked} set={set} />
      <ColorField label={label} value={f.type === "door" ? f.color : f.frameColor} disabled={locked} onChange={(c) => set({ [f.type === "door" ? "color" : "frameColor"]: c })} />
      {f.type !== "door" && <FrameWidthField f={f} locked={locked} set={set} />}
      {(f.type !== "door" || (f.glazing && f.glazing !== "none")) && <GlassField f={f} locked={locked} set={set} />}
      <FittingsField f={f} locked={locked} set={set} />
    </>
  );
}

function TypeSpecific({ f, set, locked, room }: { f: ArchitecturalFeature; set: (p: Partial<ArchitecturalFeature>) => void; locked: boolean; room: Room }) {
  const s = set as (p: Record<string, unknown>) => void;
  const gate = isFenceSide(room, f.wall);
  switch (f.type) {
    case "door":
      if (f.garage)
        return (
          <Section title="Garage door">
            <div className="space-y-3" data-testid="garage-door-section">
              <Slider label="Shown open" value={Math.round((f.openAngleDeg / 90) * 100)} min={0} max={100} step={5} format={(v) => (v === 0 ? "Shut" : v === 100 ? "Fully up" : `${v}%`)} onChange={(v) => !locked && s({ openAngleDeg: v * 0.9 })} />
              <GarageDoorFields value={f.garage} disabled={locked} onChange={(garage) => s({ garage })} />
              <ColorField label="Door colour" value={f.color} disabled={locked} onChange={(color) => s({ color })} />
            </div>
          </Section>
        );
      return (
        <Section title={gate ? "Gate" : "Door"}>
          <div className="space-y-3">
            <Row label="Leaves">
              <Segmented ariaLabel="Leaves" value={String(f.leaves) as "1" | "2"} onChange={(v) => !locked && s({ leaves: Number(v) })} options={[{ value: "1", label: "Single" }, { value: "2", label: "Double" }]} />
            </Row>
            {f.leaves === 1 && (
              <Row label="Hinges">
                <Segmented ariaLabel="Hinge side" value={f.hinge} onChange={(v) => !locked && s({ hinge: v })} options={[{ value: "left", label: "Left" }, { value: "right", label: "Right" }]} />
              </Row>
            )}
            <Row label="Opens">
              <Segmented ariaLabel="Swing" value={f.swing} onChange={(v) => !locked && s({ swing: v })} options={[{ value: "inward", label: isGarden(room) ? "Into garden" : "Into room" }, { value: "outward", label: "Outward" }]} />
            </Row>
            {!gate && <Select<DoorDesign> label="Design" value={f.design ?? "two"} disabled={locked} options={DOOR_DESIGNS} onChange={(design) => s({ design })} />}
            {!gate && (
            <div>
              <p className="mb-1.5 text-[12px] text-ink-soft">Glass in the door</p>
              <Segmented
                ariaLabel="Glass in the door"
                value={f.glazing ?? "none"}
                onChange={(v) => !locked && s({ glazing: v })}
                options={[
                  { value: "none", label: "None" },
                  { value: "top", label: "Top", title: "A pane across the top" },
                  { value: "half", label: "Half", title: "Glazed top half" },
                  { value: "full", label: "Full", title: "Glazed almost to the floor" },
                  { value: "strip", label: "Strip", title: "A tall narrow strip" },
                ]}
              />
            </div>
            )}
            {!f.sharedId && !isGarden(room) && (
              <Switch
                label="Leads outside"
                description={f.leadsOutside ? "A front or back door: daylight comes in through its glass" : "Off: it opens into the rest of the house"}
                checked={!!f.leadsOutside}
                disabled={locked}
                onChange={(leadsOutside) => s({ leadsOutside })}
              />
            )}
            <Slider label="Shown open" value={f.openAngleDeg} min={0} max={110} step={5} format={(v) => `${v}°`} onChange={(v) => !locked && s({ openAngleDeg: v })} />
            {gate ? (
              <ColorField label="Gate colour" value={f.color} disabled={locked} onChange={(color) => s({ color })} />
            ) : (
              <>
                <TimberFields f={f} label="Door colour" locked={locked} set={s} projectId={room.projectId} />
                <Row label="Handle">
                  <Segmented<DoorHandleKind> ariaLabel="Door handle" value={f.handle ?? "lever"} onChange={(handle) => !locked && s({ handle })} options={[{ value: "lever", label: "Lever" }, { value: "knob", label: "Knob" }, { value: "pull", label: "Bar" }]} />
                </Row>
              </>
            )}
          </div>
        </Section>
      );
    case "window": {
      const style = f.style ?? "window";
      const len = wallLength(room, f.wall);
      const H = room.ceilingHeightCm;
      const toStyle = (v: GlazingStyle) => {
        if (v === "window") return s({ style: undefined });
        // glazed doors and glass walls stand on the floor
        s({ style: v, elevationCm: 0, sillDepthCm: 0, leaves: f.leaves ?? 2, swing: f.swing ?? "outward", openAngleDeg: 0 });
      };
      return (
        <>
        <Section title="Glazing">
          <div className="mb-3 space-y-3">
            <Select<GlazingStyle>
              label="Kind"
              value={style}
              disabled={locked}
              onChange={toStyle}
              options={[
                { value: "window", label: "Window" },
                { value: "frenchDoors", label: "French doors" },
                { value: "slidingDoors", label: "Sliding glass doors" },
                { value: "glassWall", label: "Glass wall (fixed)" },
              ]}
            />
            {style === "window" && (
              <WindowStyleField f={f} locked={locked} set={s} />
            )}
            {style === "frenchDoors" && (
              <>
                <Row label="Doors">
                  <Segmented ariaLabel="Number of doors" value={String(f.leaves === 1 ? 1 : 2) as "1" | "2"} onChange={(v) => !locked && s({ leaves: Number(v) })} options={[{ value: "1", label: "Single" }, { value: "2", label: "Pair" }]} />
                </Row>
                <Row label="Open">
                  <Segmented ariaLabel="Doors open" value={f.swing === "inward" ? "inward" : "outward"} onChange={(v) => !locked && s({ swing: v })} options={[{ value: "outward", label: "Outwards" }, { value: "inward", label: "Into room" }]} />
                </Row>
                <Row label="Shown">
                  <Segmented ariaLabel="Shown open" value={String(f.openAngleDeg ?? 0) === "0" ? "0" : (f.openAngleDeg ?? 0) < 60 ? "30" : "90"} onChange={(v) => !locked && s({ openAngleDeg: Number(v) })} options={[{ value: "0", label: "Closed" }, { value: "30", label: "Ajar" }, { value: "90", label: "Open" }]} />
                </Row>
              </>
            )}
            {style === "slidingDoors" && (
              <>
                <Row label="Panels">
                  <Segmented ariaLabel="Panels" value={String(Math.max(2, Math.min(4, f.leaves ?? 2))) as "2" | "3" | "4"} onChange={(v) => !locked && s({ leaves: Number(v) })} options={[{ value: "2", label: "2" }, { value: "3", label: "3" }, { value: "4", label: "4" }]} />
                </Row>
                <Row label="Shown">
                  <Segmented ariaLabel="Shown open" value={(f.openAngleDeg ?? 0) === 0 ? "0" : (f.openAngleDeg ?? 0) < 75 ? "50" : "100"} onChange={(v) => !locked && s({ openAngleDeg: Number(v) })} options={[{ value: "0", label: "Closed" }, { value: "50", label: "Half" }, { value: "100", label: "Open" }]} />
                </Row>
              </>
            )}
            {style !== "window" && (
              <div className="flex flex-wrap gap-1.5">
                <Button size="sm" disabled={locked || (f.offsetCm === 0 && Math.abs(f.widthCm - len) < 0.5)} onClick={() => s({ offsetCm: 0, widthCm: Math.round(len * 10) / 10 })}>
                  Fill the whole wall
                </Button>
                <Button size="sm" disabled={locked || (f.elevationCm === 0 && f.heightCm === H)} onClick={() => s({ elevationCm: 0, heightCm: H })}>
                  Floor to ceiling
                </Button>
              </div>
            )}
          </div>
          {!linesOf(f) && <div className="grid grid-cols-2 gap-3">
            <NumberField label="Panes across" unit="" value={f.paneColumns} min={1} max={12} disabled={locked} validate={(v) => (Number.isInteger(v) ? null : "Whole number")} onCommit={(paneColumns) => s({ paneColumns })} />
            <NumberField label="Panes down" unit="" value={f.paneRows} min={1} max={12} disabled={locked} validate={(v) => (Number.isInteger(v) ? null : "Whole number")} onCommit={(paneRows) => s({ paneRows })} />
          </div>}
          <div className="mt-3 space-y-3">
            <TimberFields f={f} label="Frame colour" locked={locked} set={s} projectId={room.projectId} />
          </div>
        </Section>
        {style === "window" && <AlcoveSection f={f} room={room} locked={locked} set={s} />}
        </>
      );
    }
    case "railing":
    case "balcony":
      return <WallRailSection f={f} room={room} locked={locked} set={s} />;
    case "bayWindow":
      return (
        <Section title="Bay window">
          <p className="mb-3 text-[11.5px] text-muted">Three-sided bay with 45° sides. The wall is open from the floor to the top of the glazing across the bay&apos;s width.</p>
          <div className="space-y-3">
            <Row label="Opens">
              <Segmented<WindowOpening> ariaLabel="Bay windows open" value={f.opens ?? "casement"} onChange={(opens) => !locked && s({ opens })} options={[{ value: "casement", label: "Hinged" }, { value: "sash", label: "Sash" }, { value: "fixed", label: "Fixed" }]} />
            </Row>
            <TimberFields f={f} label="Frame colour" locked={locked} set={s} projectId={room.projectId} />
          </div>
        </Section>
      );
    case "radiator":
      return (
        <Section title="Radiator">
          <div className="space-y-3">
            <Row label="Style">
              <Segmented ariaLabel="Radiator style" value={f.style} onChange={(v) => !locked && s({ style: v })} options={[{ value: "panel", label: "Panel" }, { value: "column", label: "Column" }]} />
            </Row>
            <ColorField label="Colour" value={f.color} disabled={locked} onChange={(color) => s({ color })} />
            <Switch
              label="Radiator cover"
              description="A wooden or painted cabinet boxed round it"
              checked={!!f.cover}
              disabled={locked}
              onChange={(on) => s({ cover: on ? defaultRadiatorCover(f, f.cover) : undefined })}
            />
            {f.cover && (
              <div className="space-y-3 rounded-lg border border-line p-2.5" data-testid="radiator-cover">
                <Row label="Front">
                  <Segmented
                    ariaLabel="Cover front"
                    value={f.cover.style}
                    onChange={(style) => !locked && s({ cover: { ...f.cover!, style } })}
                    options={[{ value: "slatted", label: "Slatted" }, { value: "lattice", label: "Lattice" }, { value: "shaker", label: "Shaker" }]}
                  />
                </Row>
                <Select<string>
                  label="Finish"
                  value={f.cover.finish ?? "plain"}
                  options={[{ value: "oak", label: "Oak" }, { value: "ash", label: "Pale ash" }, { value: "walnut", label: "Walnut" }, { value: "darkOak", label: "Smoked oak" }, { value: "plain", label: "Painted" }]}
                  onChange={(id) => {
                    const def = surfaceFinish(id as never);
                    s({ cover: { ...f.cover!, finish: id as never, ...(def.swatch ? { color: def.swatch } : {}) } });
                  }}
                />
                <ColorField label={f.cover.finish && f.cover.finish !== "plain" ? "Wood tone" : "Paint colour"} value={f.cover.color} disabled={locked} onChange={(color) => s({ cover: { ...f.cover!, color } })} />
                <div className="grid grid-cols-3 gap-2">
                  <NumberField label="Width" value={f.cover.widthCm} min={f.widthCm} max={400} disabled={locked} onCommit={(widthCm) => s({ cover: { ...f.cover!, widthCm } })} />
                  <NumberField label="Height" value={f.cover.heightCm} min={f.elevationCm + f.heightCm} max={200} disabled={locked} onCommit={(heightCm) => s({ cover: { ...f.cover!, heightCm } })} />
                  <NumberField label="Depth" value={f.cover.depthCm} min={4 + f.depthCm} max={60} disabled={locked} onCommit={(depthCm) => s({ cover: { ...f.cover!, depthCm } })} />
                </div>
              </div>
            )}
          </div>
        </Section>
      );
    case "cupboard":
      return (
        <Section title="Cupboard">
          <div className="grid grid-cols-2 gap-3">
            <NumberField label="Doors" unit="" value={f.doors} min={1} max={12} disabled={locked} validate={(v) => (Number.isInteger(v) ? null : "Whole number")} onCommit={(doors) => s({ doors })} />
          </div>
          <div className="mt-3">
            <ColorField label="Colour" value={f.color} disabled={locked} onChange={(color) => s({ color })} />
          </div>
        </Section>
      );
    case "chimneyBreast":
      return (
        <Section title="Fireplace">
          <Switch label="Fireplace opening" checked={f.hasFireplace} disabled={locked} onChange={(hasFireplace) => s({ hasFireplace })} />
          {f.hasFireplace && (
            <div className="mt-2 grid grid-cols-2 gap-3">
              <NumberField label="Opening width" value={f.fireplaceWidthCm} min={10} max={f.widthCm} disabled={locked} onCommit={(fireplaceWidthCm) => s({ fireplaceWidthCm })} />
              <NumberField label="Opening height" value={f.fireplaceHeightCm} min={10} max={f.heightCm} disabled={locked} onCommit={(fireplaceHeightCm) => s({ fireplaceHeightCm })} />
            </div>
          )}
        </Section>
      );
    case "socket":
      return (
        <Section title="Electrical">
          <div className="space-y-3">
            <Row label="Type">
              <Segmented ariaLabel="Type" value={f.kind} onChange={(v) => !locked && s({ kind: v, ...(v === "switch" && f.elevationCm < 90 ? { elevationCm: 105 } : v !== "switch" && f.kind === "switch" && f.elevationCm === 105 ? { elevationCm: 45 } : {}) })} options={[{ value: "socket", label: "Socket" }, { value: "switch", label: "Switch" }, { value: "data", label: "Data" }]} />
            </Row>
            <Row label="Gangs">
              <Segmented ariaLabel="Gangs" value={String(f.gangs) as "1" | "2"} onChange={(v) => !locked && s({ gangs: Number(v) })} options={[{ value: "1", label: "Single" }, { value: "2", label: "Double" }]} />
            </Row>
          </div>
        </Section>
      );
    default:
      return null;
  }
}

export function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-[12.5px] text-ink-soft">{label}</span>
      {children}
    </div>
  );
}

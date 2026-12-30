"use client";

import * as React from "react";
import { ArrowUpDown, Check, Copy, Pencil, Plus, RotateCcw, Trash2 } from "lucide-react";
import { Button, ColorField, cx, FieldLabel, IconButton, NumberField, Section, Segmented, Select, Slider, Switch } from "@/components/ui";
import type { ArchitecturalFeature, BayWindowFeature, DoorDesign, DoorFeature, DoorGlazing, DoorHandleKind, ExteriorDesign, ExteriorRoof, ExteriorWall, HouseFacing, OpeningTrim, RoofCoveringId, Room, WallId, WindowFeature } from "@/lib/types";
import { createFeature, createGlazing } from "@/lib/defaults";
import { wallLength } from "@/lib/geometry/room";
import type { OutsideRoom } from "@/lib/garden/outside";
import { useProjectStore } from "@/lib/store/projectStore";
import { activeExterior, facingOf, frontOf, HOUSE_SIDES, houseParts, READY_MADE, readyMadeFor, SIDE_NAMES, sideOf, placeOf, reachFor, stretchAt, stretchesOf, stretchesWithin, swapHalves, withHalf, withFront, withHalves, wayOut, withWalls, type HouseHalf, type WallReach } from "@/lib/exterior/design";
import { completeWall, EXTERIOR_GROUPS, EXTERIOR_MATERIALS, exteriorMaterialDef, inMaterial, PATTERN_NAMES, secondColour, SHEEN_NAMES } from "@/lib/exterior/walls";
import { BAND_TIMBER, CANOPIES, detailBrick, HEADS, plinthWall, SHUTTERS, SILLS, SURROUND_CM, SURROUNDS, trimOf, trimsFor, withTrim, withTrimOnWindows } from "@/lib/exterior/trim";
import { isGlazed, linesOf } from "@/lib/glassLines";
import { DOOR_DESIGNS } from "@/lib/joineryChoices";
import { FittingsField, FrameWidthField, GlassField, LinesField, MaterialField, WindowStyleField } from "../joinery/JoineryFields";
import { GarageDoorFields } from "../garden/GarageDoorFields";
import { completeRoof, PITCH, ROOF_COVERINGS, roofCovering } from "@/lib/exterior/roof";
import { roofSurface, wallSurface } from "@/lib/exterior/surface";
import { levelName, storeyHeights } from "@/lib/house";
import { isGarden } from "@/lib/garden/boundaries";
import { houseWalls } from "@/lib/sharedDoors";
import { useExterior } from "../viewport/garden/useExterior";
import type { ExteriorPick } from "./ExteriorView";

/** Everything about how the outside looks: what was tapped first, then the schemes for the whole house. */
export function ExteriorPanel({ projectId, rooms, outside, picked, reach, onReach, className }: { /** In place of its usual spot beside the picture. */ className?: string; projectId: string; rooms: Room[]; outside: OutsideRoom[]; picked: ExteriorPick | null; reach: WallReach; onReach: (r: WallReach) => void }) {
  return (
    <div className={className ?? "z-10 max-h-[46%] w-full shrink-0 overflow-y-auto border-t border-line bg-surface sm:max-h-none sm:w-[320px] sm:border-l sm:border-t-0"} data-testid="exterior-panel">
      {picked?.kind === "wall" ? (
        <WallSection key={`${picked.roomId}/${picked.wall}`} projectId={projectId} rooms={rooms} outside={outside} picked={picked} reach={reach} onReach={onReach} />
      ) : picked?.kind === "opening" ? (
        <OpeningSection key={picked.featureId} rooms={rooms} picked={picked} />
      ) : picked?.kind === "roof" ? (
        <RoofSection projectId={projectId} picked />
      ) : (
        <p className="border-b border-line px-4 py-3 text-[12.5px] leading-snug text-ink-soft">Tap a wall, window, door or the roof to change it, or start from a scheme.{rooms.some(isGarden) ? " Tap anything in the garden or on the drive to change that too." : ""}</p>
      )}
      <Halves projectId={projectId} rooms={rooms} outside={outside} />
      <Schemes projectId={projectId} rooms={rooms} outside={outside} />
      {picked?.kind !== "roof" && <RoofSection projectId={projectId} picked={false} />}
      <CornersAndBase projectId={projectId} />
      <FloorBand projectId={projectId} rooms={rooms} />
      <FrontChoice projectId={projectId} rooms={rooms} />
    </div>
  );
}

/** Holds a value while a slider or colour is being dragged, and passes it on once it rests: each new finish takes a moment to draw. */
function useSettled<T>(value: T, onChange: (v: T) => void): [T, (v: T) => void] {
  const [draft, setDraft] = React.useState<{ v: T } | null>(null);
  const change = React.useEffectEvent(onChange);
  React.useEffect(() => {
    if (!draft) return;
    const id = setTimeout(() => {
      change(draft.v);
      setDraft(null);
    }, 220);
    return () => clearTimeout(id);
  }, [draft]);
  return [draft ? draft.v : value, (v) => setDraft({ v })];
}

const label = "text-[12.5px] font-medium text-ink-soft";

const weatherName = (v: number) => (v < 0.1 ? "New" : v < 0.5 ? "Light" : v < 0.8 ? "Aged" : "Old");

function SettledSlider({ name, value, min, max, step = 0.05, onChange, format }: { step?: number; name: string; value: number; min: number; max: number; onChange: (v: number) => void; format: (v: number) => string }) {
  const [v, set] = useSettled(value, onChange);
  return <Slider label={name} value={v} min={min} max={max} step={step} onChange={set} format={format} />;
}

function Colours({ name, value, colors, onChange }: { name: string; value: string; colors?: { name: string; hex: string }[]; onChange: (hex: string) => void }) {
  const [v, set] = useSettled(value, onChange);
  return (
    <div role="group" aria-label={name}>
      <FieldLabel>{name}</FieldLabel>
      {colors && (
        <div className="mb-2 flex flex-wrap gap-1.5">
          {colors.map((c) => (
            <button key={c.name} type="button" title={c.name} aria-label={c.name} aria-pressed={v === c.hex} onClick={() => onChange(c.hex)} className={cx("h-7 w-7 rounded-md border border-black/10", v === c.hex && "ring-2 ring-accent ring-offset-1")} style={{ background: c.hex }} />
          ))}
        </div>
      )}
      <ColorField value={v} onChange={set} palette="none" />
    </div>
  );
}

/* ---------------------------------- Walls --------------------------------- */

const REACHES: { value: WallReach; label: string }[] = [
  { value: "part", label: "This wall" },
  { value: "side", label: "This side" },
  { value: "floor", label: "This floor" },
  { value: "half", label: "All of this half" },
  { value: "house", label: "All" },
];

function WallSection({ projectId, rooms, outside, picked, reach, onReach }: { projectId: string; rooms: Room[]; outside: OutsideRoom[]; picked: Extract<ExteriorPick, { kind: "wall" }>; reach: WallReach; onReach: (r: WallReach) => void }) {
  const design = useExterior(projectId);
  const setExterior = useProjectStore((s) => s.setExterior);
  const front = frontOf(rooms, design.front);
  const on = outside.find((r) => r.room.id === picked.roomId);
  const wall = on?.walls.find((x) => x.wall.id === picked.wall);
  if (!on || !wall) return null;
  const stretch = stretchAt(stretchesOf(design, picked.roomId, picked.wall, placeOf(on, wall)), picked.y);
  const far = reachFor(design, reach);
  const reached = stretchesWithin(outside, design, picked, far, front);
  const set = (next: ExteriorWall | null) => setExterior(projectId, (d) => withWalls(d, reached, far, next));
  const own = reached.some((x) => design.walls?.[x.key]);
  const reaches = REACHES.filter((r) => (design.upper ? r.value !== "floor" && r.value !== "house" : r.value !== "half" && (r.value !== "floor" || outside.some((o) => o.room.house.level > 0))));
  return (
    <Section title={`${SIDE_NAMES[sideOf(wall, front)]} wall, ${on.room.name}`} fixed action={own && far !== "house" ? <Button size="sm" variant="ghost" onClick={() => set(null)}><RotateCcw className="h-3.5 w-3.5" /> Reset</Button> : undefined}>
      <div className="space-y-4">
        <div>
          <span className={label}>Change</span>
          <div className="mt-1 [&_button]:px-2"><Segmented<WallReach> ariaLabel="How much of the house" value={far} onChange={onReach} options={reaches.map((r) => (r.value === "half" ? { ...r, label: stretch.half === "rest" ? "All other sides" : `All of the ${stretch.half}` } : r))} /></div>
          {far === "floor" && <p className="mt-1 text-[11.5px] text-muted">{levelName(on.room.house.level)}</p>}
          {design.upper && far !== "half" && stretch.half !== "rest" && <p className="mt-1 text-[11.5px] text-muted">Only the {stretch.half} half changes.</p>}
        </div>
        <AddToWall room={on.room} wall={picked.wall} />
        <FinishFields key={stretch.key} value={stretch.wall} onChange={set} />
      </div>
    </Section>
  );
}

/** Put a window or door in the wall that was tapped, straight from outdoors. */
function AddToWall({ room: { id }, wall }: { room: Room; wall: WallId }) {
  const room = useProjectStore((s) => s.rooms.find((r) => r.id === id));
  const addFeature = useProjectStore((s) => s.addFeature);
  if (!room) return null;
  const upstairs = room.house.level > 0;
  const outdoors = (f: ArchitecturalFeature): ArchitecturalFeature => (f.type === "door" ? { ...f, color: DOORS[0].hex, leadsOutside: true } : f);
  const choices: [string, () => ArchitecturalFeature][] = [
    ["Window", () => createFeature("window", wall, room)],
    ["Bay window", () => createFeature("bayWindow", wall, room)],
    ...(upstairs ? [] : [["Door", () => createFeature("door", wall, room)] as [string, () => ArchitecturalFeature], ["French doors", () => createGlazing("frenchDoors", wall, room)] as [string, () => ArchitecturalFeature], ["Sliding doors", () => createGlazing("slidingDoors", wall, room)] as [string, () => ArchitecturalFeature]]),
  ];
  return (
    <div role="group" aria-label="Add to this wall">
      <FieldLabel>Add to this wall</FieldLabel>
      <div className="flex flex-wrap gap-1.5">
        {choices.map(([name, make]) => (
          <Button key={name} size="sm" onClick={() => addFeature(room.id, outdoors(make()))}><Plus className="h-3.5 w-3.5" /> {name}</Button>
        ))}
      </div>
    </div>
  );
}

/** The size of a window or door and where it is on its wall, measured as you see it from outdoors. */
function SizeAndPlace({ room, f }: { room: Room; f: WindowFeature | BayWindowFeature | DoorFeature }) {
  const updateFeature = useProjectStore((s) => s.updateFeature);
  const deleteFeature = useProjectStore((s) => s.deleteFeature);
  const long = wallLength(room, f.wall);
  const set = (patch: Partial<ArchitecturalFeature>) => updateFeature(room.id, f.id, patch);
  const tenth = (v: number) => Math.round(v * 10) / 10;
  const onFloor = f.type === "door" || (f.type === "window" && !!f.style);
  return (
    <div className="space-y-2" data-testid="outside-size">
      <FieldLabel>Size and place</FieldLabel>
      <div className="grid grid-cols-2 gap-3">
        <NumberField label="Width" value={f.widthCm} min={20} max={tenth(long)} onCommit={(widthCm) => set({ widthCm, offsetCm: tenth(Math.max(0, Math.min(long - widthCm, f.offsetCm + (f.widthCm - widthCm) / 2))) })} />
        <NumberField label="Height" value={f.heightCm} min={20} max={tenth(room.ceilingHeightCm - f.elevationCm)} onCommit={(heightCm) => set({ heightCm })} />
        <NumberField label="From the left" value={tenth(long - f.offsetCm - f.widthCm)} min={0} max={tenth(long - f.widthCm)} onCommit={(v) => set({ offsetCm: tenth(long - f.widthCm - v) })} />
        {!onFloor && <NumberField label="Above the floor" value={f.elevationCm} min={0} max={tenth(room.ceilingHeightCm - f.heightCm)} onCommit={(elevationCm) => set({ elevationCm })} />}
      </div>
      {!f.locked && <Button size="sm" variant="ghost" onClick={() => deleteFeature(room.id, f.id)}><Trash2 className="h-3.5 w-3.5" /> Take it out of the wall</Button>}
    </div>
  );
}

/** A finish for a wall: what it is made of, its colours and how it is laid. */
function FinishFields({ value: now, onChange }: { value: ExteriorWall; onChange: (next: ExteriorWall) => void }) {
  const w = completeWall(now);
  const def = exteriorMaterialDef(w.material);
  const [group, setGroup] = React.useState(def.group);
  return (
    <div className="space-y-4">
      <div>
        <div className="mb-2 flex flex-wrap gap-1" role="tablist" aria-label="Kind of finish">
          {EXTERIOR_GROUPS.map((g) => (
            <button key={g} role="tab" aria-selected={group === g} onClick={() => setGroup(g)} className={cx("rounded-md px-2 py-1 text-[12px] font-medium", group === g ? "bg-ink text-canvas" : "bg-panel text-ink-soft hover:text-ink")}>
              {g}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-3 gap-2">
          {EXTERIOR_MATERIALS.filter((m) => m.group === group).map((m) => (
            <button key={m.id} type="button" aria-pressed={w.material === m.id} onClick={() => w.material !== m.id && onChange(inMaterial(m.id, now))} className={cx("overflow-hidden rounded-lg border text-left", w.material === m.id ? "border-ink ring-1 ring-ink" : "border-line hover:border-line-strong")}>
              <SurfacePicture wall={{ material: m.id, color: m.color }} className="h-14 w-full" />
              <span className="block px-1.5 py-1 text-[11px] leading-tight text-ink">{m.name}</span>
            </button>
          ))}
        </div>
      </div>
      <Colours name="Colour" value={w.color} colors={def.colors} onChange={(color) => onChange({ ...now, color })} />
      {def.patterns && def.patterns.length > 1 && (
        <div>
          <FieldLabel>{def.group === "Brick" ? "Brick pattern" : "Laid"}</FieldLabel>
          <Select ariaLabel="Pattern" value={w.pattern} onChange={(pattern) => onChange({ ...now, pattern })} options={def.patterns.map((p) => ({ value: p, label: PATTERN_NAMES[p] }))} />
        </div>
      )}
      {def.mortar && <Colours name={secondColour(def.id)} value={w.mortarColor} onChange={(mortarColor) => onChange({ ...now, mortarColor })} />}
      <div>
        <FieldLabel>Finish</FieldLabel>
        <Segmented ariaLabel="Finish" value={w.sheen} onChange={(sheen) => onChange({ ...now, sheen })} options={(["matt", "satin", "gloss"] as const).map((v) => ({ value: v, label: SHEEN_NAMES[v] }))} />
      </div>
      <SettledSlider name="Texture" value={w.texture} min={0} max={2} onChange={(texture) => onChange({ ...now, texture })} format={(v) => (v < 0.3 ? "Flat" : v < 0.8 ? "Soft" : v <= 1.2 ? "Natural" : "Strong")} />
      <SettledSlider name="Weathering" value={w.weathering} min={0} max={1} onChange={(weathering) => onChange({ ...now, weathering })} format={weatherName} />
    </div>
  );
}

/* ----------------------------- Top and bottom ----------------------------- */

/** The bottom and top halves of the house in finishes of their own, and where they meet. */
function Halves({ projectId, rooms, outside }: { projectId: string; rooms: Room[]; outside: OutsideRoom[] }) {
  const design = useExterior(projectId);
  const setExterior = useProjectStore((s) => s.setExterior);
  const [open, setOpen] = React.useState<HouseHalf | null>(null);
  const upstairs = rooms.some((r) => r.house.level > 0);
  const highest = Math.max(200, ...outside.map((r) => r.floor + r.top));
  const change = (patch: Partial<ExteriorDesign>) => setExterior(projectId, (d) => ({ ...d, ...patch }));
  const start = Math.round(Math.min(...outside.filter((r) => r.room.house.level > 0).map((r) => r.floor), highest / 2) / 5) * 5;
  const front = frontOf(rooms, design.front);
  const sides = design.splitSides;
  const halves = [
    { half: "top" as const, name: "Top", of: "Top half", wall: design.upper },
    { half: "bottom" as const, name: "Bottom", of: "Bottom half", wall: design.wall },
    ...(sides ? [{ half: "rest" as const, name: "Other sides", of: "Other sides", wall: design.rest ?? design.wall }] : []),
  ];
  const shown = open === "top" ? design.upper : open === "rest" ? (design.rest ?? design.wall) : design.wall;
  const turn = (way: HouseFacing) => {
    const next = sides!.includes(way) ? sides!.filter((w) => w !== way) : [...sides!, way];
    // on every side is all the way round, and on none is not two halves at all
    if (next.length) change({ splitSides: next.length === HOUSE_SIDES.length ? undefined : next });
    if (next.length === HOUSE_SIDES.length && open === "rest") setOpen(null);
  };
  return (
    <Section title="Top and bottom" fold="exterior-halves">
      <div className="space-y-3" data-testid="exterior-halves">
        <Switch label="Different top and bottom" description="Two finishes, such as brick with render above" checked={!!design.upper} onChange={(on) => { setExterior(projectId, (d) => withHalves(d, on, upstairs)); setOpen(on ? "top" : null); }} />
        {design.upper && (
          <>
            <div>
              <FieldLabel>Which sides</FieldLabel>
              <Segmented ariaLabel="Which sides" value={sides ? "some" : "all"} onChange={(v) => { change({ splitSides: v === "all" ? undefined : [front] }); if (open === "rest") setOpen(null); }} options={[{ value: "all", label: "All the way round" }, { value: "some", label: "Some sides" }]} />
              {sides && (
                <div role="group" aria-label="Sides with two finishes" className="mt-2 flex flex-wrap gap-1.5">
                  {HOUSE_SIDES.map((s) => {
                    const way = facingOf(s, front);
                    const on = sides.includes(way);
                    return <button key={s} type="button" aria-pressed={on} disabled={on && sides.length === 1} onClick={() => turn(way)} className={cx("rounded-md px-2.5 py-1.5 text-[12px] font-medium", on ? "bg-ink text-canvas" : "bg-panel text-ink-soft hover:text-ink")}>{SIDE_NAMES[s]}</button>;
                  })}
                </div>
              )}
            </div>
            <div className="divide-y divide-line overflow-hidden rounded-lg border border-line">
              {halves.map(({ half, name, of, wall }) => (
                <button key={half} type="button" aria-label={of} aria-expanded={open === half} onClick={() => setOpen(open === half ? null : half)} className={cx("flex w-full items-center gap-3 p-1.5 text-left", open === half && "bg-panel")}>
                  <SurfacePicture wall={wall!} className="h-12 w-20 shrink-0 rounded" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[12.5px] font-medium text-ink">{name}</span>
                    <span className="block truncate text-[11.5px] text-muted">{exteriorMaterialDef(wall!.material).name}</span>
                  </span>
                  <Pencil aria-hidden className="mr-1 h-3.5 w-3.5 text-ink-soft" />
                </button>
              ))}
            </div>
            {open && <FinishFields key={open} value={shown!} onChange={(wall) => setExterior(projectId, (d) => withHalf(d, outside, open, wall))} />}
            <Button size="sm" onClick={() => setExterior(projectId, swapHalves)}><ArrowUpDown className="h-3.5 w-3.5" /> Swap top and bottom</Button>
            <div>
              <FieldLabel>They meet</FieldLabel>
              {upstairs && <Segmented ariaLabel="Where they meet" value={design.splitCm === undefined ? "floors" : "height"} onChange={(v) => change({ splitCm: v === "floors" ? undefined : start })} options={[{ value: "floors", label: "Between floors" }, { value: "height", label: "At a height" }]} />}
              {design.splitCm !== undefined && <div className="mt-2"><SettledSlider name="Height from the ground" value={design.splitCm} min={30} max={Math.floor((highest - 30) / 5) * 5} step={5} onChange={(splitCm) => change({ splitCm })} format={(v) => `${(v / 100).toFixed(2)} m`} /></div>}
            </div>
            <BandFields design={design} name="Band where they meet" change={(band) => change({ band })} />
          </>
        )}
      </div>
    </Section>
  );
}

/** Stones up the corners, and a course round the foot of the house. */
function CornersAndBase({ projectId }: { projectId: string }) {
  const design = useExterior(projectId);
  const setExterior = useProjectStore((s) => s.setExterior);
  const change = (patch: Partial<ExteriorDesign>) => setExterior(projectId, (d) => ({ ...d, ...patch }));
  const { corners, plinth } = design;
  const base = plinth && plinthWall(plinth, design.wall);
  return (
    <Section title="Corners and base" fold="exterior-corners">
      <div className="space-y-4" data-testid="exterior-corners">
        <div className="space-y-2">
          <FieldLabel>Corners</FieldLabel>
          <Segmented ariaLabel="Corners" value={corners?.style ?? "none"} onChange={(v) => change({ corners: v === "none" ? undefined : { style: v } })} options={[{ value: "none", label: "Plain" }, { value: "stone", label: "Stone" }, { value: "brick", label: "Brick" }]} />
          {corners && <Colours name="Corner colour" value={corners.color ?? (corners.style === "stone" ? STONES[0].hex : detailBrick(design.wall).color)} colors={corners.style === "stone" ? STONES : BRICKS} onChange={(color) => change({ corners: { ...corners, color } })} />}
        </div>
        <div className="space-y-2">
          <FieldLabel>Base of the walls</FieldLabel>
          <Segmented ariaLabel="Base of the walls" value={plinth?.style ?? "none"} onChange={(v) => change({ plinth: v === "none" ? undefined : { style: v, heightCm: plinth?.heightCm ?? 30 } })} options={[{ value: "none", label: "None" }, { value: "painted", label: "Painted" }, { value: "brick", label: "Brick" }, { value: "stone", label: "Stone" }]} />
          {plinth && base && (
            <>
              <Colours name="Base colour" value={base.color} colors={plinth.style === "painted" ? BASES : exteriorMaterialDef(base.material).colors} onChange={(color) => change({ plinth: { ...plinth, color } })} />
              <SettledSlider name="Base height" value={plinth.heightCm} min={15} max={100} step={5} onChange={(heightCm) => change({ plinth: { ...plinth, heightCm } })} format={(v) => `${Math.round(v)} cm`} />
            </>
          )}
        </div>
      </div>
    </Section>
  );
}
const BASES = [{ name: "Charcoal", hex: "#3b3d3f" }, { name: "Black", hex: "#232527" }, { name: "Grey", hex: "#8b8f90" }, { name: "White", hex: "#eceae3" }, { name: "Stone", hex: "#cfc6b8" }];

const pictures = new Map<string, string>();
/** A small picture of a finish, drawn when the page has a moment. */
function SurfacePicture({ wall, className }: { wall: ExteriorWall; className?: string }) {
  return <Picture of={JSON.stringify(wall)} color={wall.color} className={className} />;
}
/** The walls of a scheme: one finish, or the top over the bottom. */
function TwoTone({ design, className }: { design: ExteriorDesign; className: string }) {
  if (!design.upper) return <SurfacePicture wall={design.wall} className={className} />;
  return (
    <span aria-hidden className={cx("flex flex-col overflow-hidden", className)}>
      <SurfacePicture wall={design.upper} className="min-h-0 flex-1" />
      <SurfacePicture wall={design.wall} className="min-h-0 flex-1" />
    </span>
  );
}
function RoofPicture({ covering, color, className }: { covering: RoofCoveringId; color: string; className?: string }) {
  return <Picture of={JSON.stringify({ covering, color })} color={color} className={className} />;
}

function Picture({ of: key, color, className }: { of: string; color: string; className?: string }) {
  const [url, setUrl] = React.useState(pictures.get(key));
  React.useEffect(() => {
    if (pictures.has(key)) return setUrl(pictures.get(key));
    const id = setTimeout(() => {
      const what = JSON.parse(key) as ExteriorWall | { covering: RoofCoveringId; color: string };
      const s = "covering" in what ? roofSurface(what.covering, what.color, 256) : wallSurface(what, 256);
      // about a metre of it, the right way up
      const [w, h] = [Math.round((s.w / s.wCm) * Math.min(s.wCm, 95)), Math.round((s.h / s.hCm) * Math.min(s.hCm, 50))];
      const c = document.createElement("canvas");
      [c.width, c.height] = [w, h];
      const img = new ImageData(w, h);
      for (let y = 0; y < h; y++) img.data.set(s.color.subarray((h - 1 - y) * s.w * 4, (h - 1 - y) * s.w * 4 + w * 4), y * w * 4);
      c.getContext("2d")!.putImageData(img, 0, 0);
      pictures.set(key, c.toDataURL());
      setUrl(pictures.get(key));
    }, 0);
    return () => clearTimeout(id);
  }, [key]);
  return <span aria-hidden className={cx("block bg-cover bg-center", className)} style={{ backgroundColor: color, backgroundImage: url && `url(${url})` }} />;
}

/* ---------------------------------- Roof ---------------------------------- */

const TRIMS = [{ name: "White", hex: "#eeece6" }, { name: "Cream", hex: "#e9e0cb" }, { name: "Anthracite grey", hex: "#383e42" }, { name: "Black", hex: "#232527" }, { name: "Oak", hex: "#a87a4c" }, { name: "Dark wood", hex: "#5d4030" }];
const GUTTERS = [{ name: "Black", hex: "#2b2d2f" }, { name: "White", hex: "#eeece6" }, { name: "Anthracite grey", hex: "#383e42" }, { name: "Brown", hex: "#4d3a30" }, { name: "Steel", hex: "#a9adaf" }, { name: "Copper", hex: "#a0684a" }];
const SHAPES: { value: ExteriorRoof["shape"]; label: string }[] = [{ value: "flat", label: "Flat" }, { value: "gable", label: "Gable" }, { value: "hip", label: "Hipped" }];

function RoofSection({ projectId, picked }: { projectId: string; picked: boolean }) {
  const design = useExterior(projectId);
  const setExterior = useProjectStore((s) => s.setExterior);
  const r = completeRoof(design.roof);
  const set = (patch: Partial<ExteriorRoof>) => setExterior(projectId, (d) => ({ ...d, roof: { ...(d.roof ?? { shape: "flat" }), ...patch } }));
  const flat = r.shape === "flat";
  return (
    <Section title="Roof" fold={picked ? undefined : "exterior-roof"} fixed={picked} action={design.roof ? <Button size="sm" variant="ghost" onClick={() => setExterior(projectId, (d) => ({ ...d, roof: undefined }))}><RotateCcw className="h-3.5 w-3.5" /> Reset</Button> : undefined}>
      <div className="space-y-4" data-testid="exterior-roof">
        <Segmented<ExteriorRoof["shape"]> ariaLabel="Roof shape" value={r.shape} onChange={(shape) => set({ shape })} options={SHAPES} />
        {!flat && <SettledSlider name="Slope" value={r.pitchDeg} min={PITCH[0]} max={PITCH[1]} step={1} onChange={(pitchDeg) => set({ pitchDeg })} format={(v) => `${Math.round(v)}°`} />}
        <div className="grid grid-cols-3 gap-2">
          {ROOF_COVERINGS.filter((x) => (x.on === "flat") === flat).map((x) => (
            <button key={x.id} type="button" aria-pressed={r.covering === x.id} onClick={() => r.covering !== x.id && set({ covering: x.id, color: x.color })} className={cx("overflow-hidden rounded-lg border text-left", r.covering === x.id ? "border-ink ring-1 ring-ink" : "border-line hover:border-line-strong")}>
              <RoofPicture covering={x.id} color={x.color} className="h-14 w-full" />
              <span className="block px-1.5 py-1 text-[11px] leading-tight text-ink">{x.name}</span>
            </button>
          ))}
        </div>
        <Colours name="Roof colour" value={r.color} colors={roofCovering(r.covering).colors} onChange={(color) => set({ covering: r.covering, color })} />
        <Colours name="Fascias and soffits" value={r.trimColor} colors={TRIMS} onChange={(trimColor) => set({ trimColor })} />
        {!flat && (
          <>
            <Switch label="Gutters and downpipes" checked={r.gutters} onChange={(gutters) => set({ gutters })} />
            {r.gutters && <Colours name="Gutter colour" value={r.gutterColor} colors={GUTTERS} onChange={(gutterColor) => set({ gutterColor })} />}
            <div>
              <FieldLabel>Chimneys</FieldLabel>
              <Segmented ariaLabel="Chimneys" value={String(r.chimneys)} onChange={(n) => set({ chimneys: Number(n) as 0 | 1 | 2 })} options={[{ value: "0", label: "None" }, { value: "1", label: "One" }, { value: "2", label: "Two" }]} />
            </div>
            <SettledSlider name="Overhang" value={r.overhangCm} min={10} max={70} step={5} onChange={(overhangCm) => set({ overhangCm })} format={(v) => `${Math.round(v)} cm`} />
          </>
        )}
        <SettledSlider name="Roof weathering" value={r.weathering} min={0} max={1} onChange={(weathering) => set({ weathering })} format={weatherName} />
      </div>
    </Section>
  );
}

/* ---------------------------- Windows and doors --------------------------- */

const FRAMES = [{ name: "White", hex: "#f4f3ef" }, { name: "Cream", hex: "#e9e0cb" }, { name: "Anthracite grey", hex: "#383e42" }, { name: "Black", hex: "#232527" }, { name: "Sage", hex: "#8f9d86" }, { name: "Oak", hex: "#a87a4c" }, { name: "Dark wood", hex: "#5d4030" }, { name: "Aluminium", hex: "#a9adaf" }];
const DOORS = [{ name: "Green", hex: "#2f4a3e" }, { name: "Navy", hex: "#263248" }, { name: "Red", hex: "#8a2f2a" }, { name: "Black", hex: "#232527" }, { name: "Anthracite grey", hex: "#383e42" }, { name: "Sage", hex: "#8f9d86" }, { name: "White", hex: "#f4f3ef" }, { name: "Oak", hex: "#a87a4c" }];

function OpeningSection({ rooms, picked }: { rooms: Room[]; picked: Extract<ExteriorPick, { kind: "opening" }> }) {
  const updateFeature = useProjectStore((s) => s.updateFeature);
  const setOpenings = useProjectStore((s) => s.setOpenings);
  const setExterior = useProjectStore((s) => s.setExterior);
  const design = useExterior(rooms[0]?.projectId ?? null);
  const room = rooms.find((r) => r.id === picked.roomId);
  const f = room?.features.find((x) => x.id === picked.featureId);
  if (!room || !f || (f.type !== "window" && f.type !== "bayWindow" && f.type !== "door")) return null;
  const door = f.type === "door";
  const set = (patch: Record<string, unknown>) => updateFeature(room.id, f.id, patch);
  return (
    <Section title={`${f.label}, ${room.name}`} fixed action={design.trims?.[f.id] ? <Button size="sm" variant="ghost" onClick={() => setExterior(room.projectId, (d) => withTrim(d, f.id, null))}><RotateCcw className="h-3.5 w-3.5" /> Reset details</Button> : undefined}>
      <div className="space-y-3">
        <SizeAndPlace room={room} f={f} />
        {f.type === "window" && !f.style && <WindowStyleField f={f} set={set} />}
        {isGlazed(f) && <LinesField key={f.id} f={f} set={set} projectId={room.projectId} />}
        {!(door && f.garage) && <MaterialField f={f} set={set} />}
        <Colours name={door ? "Door colour" : "Frame colour"} value={door ? f.color : f.frameColor} colors={door ? DOORS : FRAMES} onChange={(hex) => updateFeature(room.id, f.id, door ? { color: hex } : { frameColor: hex })} />
        {!door && (
          <>
            <FrameWidthField f={f} set={set} />
            <Button size="sm" onClick={() => setOpenings(room.projectId, { frameColor: f.frameColor, finish: f.finish, metal: f.metal, frame: f.frame })}>
              <Check className="h-3.5 w-3.5" /> Use this frame on every window
            </Button>
            {f.type === "window" && !linesOf(f) && (
              <div className="grid grid-cols-2 gap-3">
                <NumberField label="Panes across" unit="" value={f.paneColumns} min={1} max={12} validate={whole} onCommit={(paneColumns) => set({ paneColumns })} />
                <NumberField label="Panes down" unit="" value={f.paneRows} min={1} max={12} validate={whole} onCommit={(paneRows) => set({ paneRows })} />
              </div>
            )}
            <GlassField f={f} set={set} />
          </>
        )}
        {door && f.garage && <GarageDoorFields value={f.garage} onChange={(garage) => updateFeature(room.id, f.id, { garage })} />}
        {door && !f.garage && (
          <>
          <Select<DoorDesign> label="Design" value={f.design ?? "two"} options={DOOR_DESIGNS} onChange={(design) => set({ design })} />
          <div>
            <FieldLabel>Glass in the door</FieldLabel>
            <Segmented<DoorGlazing> ariaLabel="Glass in the door" value={f.glazing ?? "none"} onChange={(glazing) => updateFeature(room.id, f.id, { glazing })} options={GLASS} />
          </div>
          {f.glazing && f.glazing !== "none" && <GlassField f={f} set={set} />}
          <div>
            <FieldLabel>Handle</FieldLabel>
            <Segmented<DoorHandleKind> ariaLabel="Door handle" value={f.handle ?? "lever"} onChange={(handle) => set({ handle })} options={[{ value: "lever", label: "Lever" }, { value: "knob", label: "Knob" }, { value: "pull", label: "Bar" }]} />
          </div>
          <FittingsField f={f} set={set} />
          </>
        )}
        <p className="text-[11.5px] text-muted">The inside of the {door ? "door" : "window"} changes with it.</p>
        <Details design={design} rooms={rooms} room={room} f={f} change={(d) => setExterior(room.projectId, d)} />
      </div>
    </Section>
  );
}

const whole = (v: number) => (Number.isInteger(v) ? null : "Whole number");
const GLASS: { value: DoorGlazing; label: string }[] = [{ value: "none", label: "None" }, { value: "top", label: "Top" }, { value: "half", label: "Half" }, { value: "full", label: "Full" }, { value: "strip", label: "Strip" }];
const STONES = [{ name: "Buff stone", hex: "#cfc6b8" }, { name: "Pale stone", hex: "#e2dccf" }, { name: "Grey stone", hex: "#a5a39d" }, { name: "White", hex: "#eeece6" }];
const TIMBERS = [{ name: "Oak", hex: "#a87a4c" }, { name: "Brown", hex: "#8a623f" }, { name: "Dark oak", hex: "#6d4c33" }, { name: "Black", hex: "#2f2a26" }];
const FLOWERS = [{ name: "Red", hex: "#c8465a" }, { name: "Pink", hex: "#e39ab4" }, { name: "White", hex: "#f3efe6" }, { name: "Purple", hex: "#7a5aa0" }, { name: "Yellow", hex: "#e6bd45" }];
const BRICKS = [{ name: "Red", hex: "#a4553c" }, { name: "Blue grey", hex: "#4c5058" }, { name: "Buff", hex: "#c7a977" }, { name: "Cream", hex: "#d9cdb0" }];

/** The trimmings only seen from outdoors: sill, top, surround and canopy. */
function Details({ design, rooms, room, f, change }: { design: ExteriorDesign; rooms: Room[]; room: Room; f: Extract<Room["features"][number], { type: "window" | "bayWindow" | "door" }>; change: (d: (now: ExteriorDesign) => ExteriorDesign) => void }) {
  const level = room.house.level;
  const can = trimsFor(f, level);
  const t = trimOf(design, f, level);
  const set = (patch: OpeningTrim) => change((d) => withTrim(d, f.id, patch));
  const floor = storeyHeights(rooms.filter((r) => !isGarden(r))).get(level) ?? 0;
  const at = stretchAt(stretchesOf(design, room.id, f.wall, { level, way: wayOut(houseWalls(room).find((w) => w.id === f.wall)!), y0: floor, y1: floor + room.ceilingHeightCm }), floor + f.elevationCm).wall;
  const brick = detailBrick(at).color;
  const colours = (made: string) => (/soldier|brick|fanned/.test(made) ? BRICKS : made === "timber" ? TIMBERS : made === "slate" ? undefined : made === "painted" || made === "hood" || made === "pediment" ? TRIMS : STONES);
  return (
    <div className="space-y-4 border-t border-line pt-3" data-testid="exterior-details">
      {can.sill && (
        <div className="space-y-2">
          <FieldLabel>Outside sill</FieldLabel>
          <Select ariaLabel="Outside sill" value={t.sill} onChange={(sill) => set({ sill, sillColor: undefined })} options={SILLS} />
          {t.sill !== "none" && <Colours name="Sill colour" value={t.sillColor || brick} colors={colours(t.sill)} onChange={(sillColor) => set({ sillColor })} />}
        </div>
      )}
      {can.head && t.surround !== "pilasters" && (
        <div className="space-y-2">
          <FieldLabel>Above it</FieldLabel>
          <Select ariaLabel="Above it" value={t.head} onChange={(head) => set({ head, headColor: undefined })} options={HEADS} />
          {t.head !== "none" && <Colours name="Colour above" value={t.headColor || brick} colors={colours(t.head)} onChange={(headColor) => set({ headColor })} />}
        </div>
      )}
      {can.surrounds.length > 0 && (
        <div className="space-y-2">
          <FieldLabel>Surround</FieldLabel>
          <Select ariaLabel="Surround" value={t.surround} onChange={(surround) => set({ surround, surroundColor: undefined })} options={SURROUNDS.filter((x) => can.surrounds.includes(x.value))} />
          {t.surround !== "none" && t.surround !== "pilasters" && <SettledSlider name="Surround width" value={t.surroundCm} min={SURROUND_CM.least} max={SURROUND_CM.most} step={1} onChange={(surroundCm) => set({ surroundCm })} format={(v) => `${Math.round(v)} cm`} />}
          {t.surround !== "none" && <Colours name="Surround colour" value={t.surroundColor || brick} colors={t.surround === "brick" ? BRICKS : t.surround === "blocks" ? STONES : TRIMS} onChange={(surroundColor) => set({ surroundColor })} />}
        </div>
      )}
      {can.dressed && (
        <div className="space-y-2">
          <FieldLabel>Shutters</FieldLabel>
          <Segmented ariaLabel="Shutters" value={t.shutters} onChange={(shutters) => set({ shutters })} options={SHUTTERS} />
          {t.shutters !== "none" && <Colours name="Shutter colour" value={t.shutterColor} colors={DOORS} onChange={(shutterColor) => set({ shutterColor })} />}
          {t.shutters !== "none" && <p className="text-[11.5px] text-muted">They need clear wall on both sides of the window.</p>}
        </div>
      )}
      {can.dressed && f.elevationCm > 30 && (
        <div className="space-y-2">
          <Switch label="Window box" checked={t.box} onChange={(box) => set({ box })} />
          {t.box && <Colours name="Flower colour" value={t.flowerColor} colors={FLOWERS} onChange={(flowerColor) => set({ flowerColor })} />}
          {t.box && <Colours name="Box colour" value={t.boxColor} colors={DOORS} onChange={(boxColor) => set({ boxColor })} />}
        </div>
      )}
      {can.canopies.length > 0 && (
        <div className="space-y-2">
          <FieldLabel>Canopy</FieldLabel>
          <Segmented ariaLabel="Canopy" value={t.canopy} onChange={(canopy) => set({ canopy })} options={CANOPIES.filter((x) => can.canopies.includes(x.value))} />
          {t.canopy !== "none" && <Colours name="Canopy colour" value={t.canopyColor} colors={TRIMS} onChange={(canopyColor) => set({ canopyColor })} />}
        </div>
      )}
      {f.type !== "door" && (
        <Button size="sm" onClick={() => change((d) => withTrimOnWindows(d, f.id, rooms.flatMap((r) => r.features.filter((x) => x.type === "window" || x.type === "bayWindow").map((x) => x.id))))}>
          <Check className="h-3.5 w-3.5" /> Use these details on every window
        </Button>
      )}
    </div>
  );
}

/** A course of brick, stone or timber along the walls. */
function BandFields({ design, name, change }: { design: ExteriorDesign; name: string; change: (band: ExteriorDesign["band"]) => void }) {
  const band = design.band;
  const own = band && (band.style === "brick" ? detailBrick(design.wall).color : band.style === "timber" ? BAND_TIMBER : STONES[0].hex);
  return (
    <div className="space-y-3">
      <div>
        <FieldLabel>{name}</FieldLabel>
        <Segmented ariaLabel={name} value={band?.style ?? "none"} onChange={(v) => change(v === "none" ? undefined : { style: v })} options={[{ value: "none", label: "None" }, { value: "brick", label: "Brick" }, { value: "stone", label: "Stone" }, { value: "timber", label: "Timber" }]} />
      </div>
      {band && <Colours name="Band colour" value={band.color ?? own!} colors={band.style === "brick" ? BRICKS : band.style === "timber" ? TIMBERS : STONES} onChange={(color) => change({ ...band, color })} />}
    </div>
  );
}

/** The band between floors, for a house in one finish; with two it is under Top and bottom. */
function FloorBand({ projectId, rooms }: { projectId: string; rooms: Room[] }) {
  const design = useExterior(projectId);
  const setExterior = useProjectStore((s) => s.setExterior);
  if (design.upper || !rooms.some((r) => r.house.level > 0)) return null;
  return (
    <Section title="Band between floors" fold="exterior-band">
      <div data-testid="exterior-band"><BandFields design={design} name="Band between floors" change={(band) => setExterior(projectId, (d) => ({ ...d, band }))} /></div>
    </Section>
  );
}

/* --------------------------------- Schemes -------------------------------- */

function Schemes({ projectId, rooms, outside }: { projectId: string; rooms: Room[]; outside: OutsideRoom[] }) {
  const project = useProjectStore((s) => s.projects.find((p) => p.id === projectId));
  const { addExterior, switchExterior, renameExterior, deleteExterior } = useProjectStore.getState();
  const design = useExterior(projectId);
  const active = activeExterior(project);
  const schemes = project?.exteriors ?? [];
  const [renaming, setRenaming] = React.useState<string | null>(null);
  return (
    <>
      <Section title="Your schemes" fold="exterior-schemes">
        <ul className="space-y-1" data-testid="exterior-schemes">
          {(schemes.length ? schemes : [{ id: "", name: "As it is", design }]).map((s) => {
            const on = s.id === (active?.id ?? "");
            return (
              <li key={s.id} className={cx("flex items-center gap-2 rounded-lg border p-1", on ? "border-ink" : "border-line")}>
                <TwoTone design={s.design} className="h-8 w-10 shrink-0 rounded" />
                {renaming === s.id && s.id ? (
                  <input
                    autoFocus
                    aria-label="Scheme name"
                    defaultValue={s.name}
                    className="min-w-0 flex-1 rounded border border-line bg-surface px-2 py-1 text-[12.5px]"
                    onKeyDown={(e) => (e.stopPropagation(), e.key === "Enter" && e.currentTarget.blur())}
                    onBlur={(e) => (renameExterior(projectId, s.id, e.currentTarget.value), setRenaming(null))}
                  />
                ) : (
                  <button type="button" aria-pressed={on} onClick={() => !on && switchExterior(projectId, s.id)} className="min-w-0 flex-1 truncate py-1.5 text-left text-[12.5px] font-medium text-ink">
                    {s.name}
                  </button>
                )}
                {s.id && <IconButton size="sm" label={`Rename ${s.name}`} onClick={() => setRenaming(s.id)}><Pencil className="h-3.5 w-3.5" /></IconButton>}
                {schemes.length > 1 && <IconButton size="sm" label={`Delete ${s.name}`} onClick={() => deleteExterior(projectId, s.id)}><Trash2 className="h-3.5 w-3.5" /></IconButton>}
              </li>
            );
          })}
        </ul>
        <Button size="sm" className="mt-2" onClick={() => setRenaming(addExterior(projectId, `${active?.name ?? "As it is"} (copy)`))}>
          <Copy className="h-3.5 w-3.5" /> Save a copy to change
        </Button>
      </Section>
      <Section title="Ready-made schemes" fold="exterior-ready">
        <div className="grid grid-cols-2 gap-2">
          {READY_MADE.map((r) => (
            <button key={r.id} type="button" onClick={() => {
              // which way the house faces and the shape of its roof are the house's own, whatever it is dressed in
              const made = readyMadeFor(r, rooms, outside);
              addExterior(projectId, r.name, { ...made, design: { ...made.design, ...houseParts(design) } });
            }} className="overflow-hidden rounded-lg border border-line text-left hover:border-line-strong">
              <span className="relative block">
                <TwoTone design={r.design} className="h-14 w-full" />
                <span className="absolute bottom-1.5 right-1.5 flex gap-1">
                  {[r.windows, r.door].map((c, i) => <span key={i} className="h-4 w-4 rounded border border-white/70" style={{ background: c }} />)}
                </span>
              </span>
              <span className="block px-2 py-1.5 text-[11.5px] leading-tight text-ink">{r.name}</span>
            </button>
          ))}
        </div>
        <p className="mt-2 text-[11.5px] text-muted">Each one is added to your schemes, so nothing you have made is lost.</p>
      </Section>
    </>
  );
}

function FrontChoice({ projectId, rooms }: { projectId: string; rooms: Room[] }) {
  const design = useExterior(projectId);
  const setExterior = useProjectStore((s) => s.setExterior);
  const front = frontOf(rooms, design.front);
  return (
    <Section title="Front of the house" fold="exterior-front">
      <FieldLabel>The front is what is now called</FieldLabel>
      <Select<HouseFacing> ariaLabel="Front of the house" value={front} onChange={(way) => setExterior(projectId, (d) => withFront(d, front, way))} options={HOUSE_SIDES.map((s) => ({ value: facingOf(s, front), label: SIDE_NAMES[s] }))} />
    </Section>
  );
}

"use client";

import * as React from "react";
import { Check, Copy, Pencil, RotateCcw, Trash2 } from "lucide-react";
import { Button, ColorField, cx, FieldLabel, IconButton, Section, Segmented, Select, Slider, Switch } from "@/components/ui";
import type { ExteriorRoof, ExteriorWall, HouseFacing, RoofCoveringId, Room } from "@/lib/types";
import type { OutsideRoom } from "@/lib/garden/outside";
import { useProjectStore } from "@/lib/store/projectStore";
import { activeExterior, facingOf, frontOf, HOUSE_SIDES, READY_MADE, readyMadeFor, SIDE_NAMES, sideOf, wallOf, wallsWithin, withWalls, type WallReach } from "@/lib/exterior/design";
import { completeWall, EXTERIOR_GROUPS, EXTERIOR_MATERIALS, exteriorMaterialDef, inMaterial, PATTERN_NAMES, SHEEN_NAMES } from "@/lib/exterior/walls";
import { completeRoof, PITCH, ROOF_COVERINGS, roofCovering } from "@/lib/exterior/roof";
import { roofSurface, wallSurface } from "@/lib/exterior/surface";
import { levelName } from "@/lib/house";
import { useExterior } from "../viewport/garden/useExterior";
import type { ExteriorPick } from "./ExteriorView";

/** Everything about how the outside looks: what was tapped first, then the schemes for the whole house. */
export function ExteriorPanel({ projectId, rooms, outside, picked, reach, onReach }: { projectId: string; rooms: Room[]; outside: OutsideRoom[]; picked: ExteriorPick | null; reach: WallReach; onReach: (r: WallReach) => void }) {
  return (
    <div className="z-10 max-h-[46%] w-full shrink-0 overflow-y-auto border-t border-line bg-surface sm:max-h-none sm:w-[320px] sm:border-l sm:border-t-0" data-testid="exterior-panel">
      {picked?.kind === "wall" ? (
        <WallSection key={`${picked.roomId}/${picked.wall}`} projectId={projectId} rooms={rooms} outside={outside} picked={picked} reach={reach} onReach={onReach} />
      ) : picked?.kind === "opening" ? (
        <OpeningSection key={picked.featureId} rooms={rooms} picked={picked} />
      ) : picked?.kind === "roof" ? (
        <RoofSection projectId={projectId} picked />
      ) : (
        <p className="border-b border-line px-4 py-3 text-[12.5px] leading-snug text-ink-soft">Tap a wall, window, door or the roof to change it, or start from a scheme.</p>
      )}
      <Schemes projectId={projectId} rooms={rooms} outside={outside} />
      {picked?.kind !== "roof" && <RoofSection projectId={projectId} picked={false} />}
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
  { value: "house", label: "All" },
];

function WallSection({ projectId, rooms, outside, picked, reach, onReach }: { projectId: string; rooms: Room[]; outside: OutsideRoom[]; picked: Extract<ExteriorPick, { kind: "wall" }>; reach: WallReach; onReach: (r: WallReach) => void }) {
  const design = useExterior(projectId);
  const setExterior = useProjectStore((s) => s.setExterior);
  const front = frontOf(rooms, design.front);
  const now = wallOf(design, picked.roomId, picked.wall);
  const w = completeWall(now);
  const def = exteriorMaterialDef(w.material);
  const [group, setGroup] = React.useState(def.group);
  const on = outside.find((r) => r.room.id === picked.roomId);
  const wall = on?.walls.find((x) => x.wall.id === picked.wall);
  if (!on || !wall) return null;
  const keys = wallsWithin(outside, { roomId: picked.roomId, wall: picked.wall }, reach, front);
  const set = (next: ExteriorWall | null) => setExterior(projectId, (d) => withWalls(d, keys, reach, next));
  const own = keys.some((k) => design.walls?.[k]);
  return (
    <Section title={`${SIDE_NAMES[sideOf(wall, front)]} wall, ${on.room.name}`} fixed action={own && reach !== "house" ? <Button size="sm" variant="ghost" onClick={() => set(null)}><RotateCcw className="h-3.5 w-3.5" /> Reset</Button> : undefined}>
      <div className="space-y-4">
        <div>
          <span className={label}>Change</span>
          <div className="mt-1 [&_button]:px-2"><Segmented<WallReach> ariaLabel="How much of the house" value={reach} onChange={onReach} options={on.room.house.level === 0 && !outside.some((r) => r.room.house.level > 0) ? REACHES.filter((r) => r.value !== "floor") : REACHES} /></div>
          {reach === "floor" && <p className="mt-1 text-[11.5px] text-muted">{levelName(on.room.house.level)}</p>}
        </div>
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
              <button key={m.id} type="button" aria-pressed={w.material === m.id} onClick={() => w.material !== m.id && set(inMaterial(m.id, now))} className={cx("overflow-hidden rounded-lg border text-left", w.material === m.id ? "border-ink ring-1 ring-ink" : "border-line hover:border-line-strong")}>
                <SurfacePicture wall={{ material: m.id, color: m.color }} className="h-14 w-full" />
                <span className="block px-1.5 py-1 text-[11px] leading-tight text-ink">{m.name}</span>
              </button>
            ))}
          </div>
        </div>
        <Colours name="Colour" value={w.color} colors={def.colors} onChange={(color) => set({ ...now, color })} />
        {def.patterns && def.patterns.length > 1 && (
          <div>
            <FieldLabel>{def.group === "Brick" ? "Brick pattern" : "Laid"}</FieldLabel>
            <Select ariaLabel="Pattern" value={w.pattern} onChange={(pattern) => set({ ...now, pattern })} options={def.patterns.map((p) => ({ value: p, label: PATTERN_NAMES[p] }))} />
          </div>
        )}
        {def.mortar && <Colours name="Mortar" value={w.mortarColor} onChange={(mortarColor) => set({ ...now, mortarColor })} />}
        <div>
          <FieldLabel>Finish</FieldLabel>
          <Segmented ariaLabel="Finish" value={w.sheen} onChange={(sheen) => set({ ...now, sheen })} options={(["matt", "satin", "gloss"] as const).map((v) => ({ value: v, label: SHEEN_NAMES[v] }))} />
        </div>
        <SettledSlider name="Texture" value={w.texture} min={0} max={2} onChange={(texture) => set({ ...now, texture })} format={(v) => (v < 0.3 ? "Flat" : v < 0.8 ? "Soft" : v <= 1.2 ? "Natural" : "Strong")} />
        <SettledSlider name="Weathering" value={w.weathering} min={0} max={1} onChange={(weathering) => set({ ...now, weathering })} format={weatherName} />
      </div>
    </Section>
  );
}

const pictures = new Map<string, string>();
/** A small picture of a finish, drawn when the page has a moment. */
function SurfacePicture({ wall, className }: { wall: ExteriorWall; className?: string }) {
  return <Picture of={JSON.stringify(wall)} color={wall.color} className={className} />;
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
  const room = rooms.find((r) => r.id === picked.roomId);
  const f = room?.features.find((x) => x.id === picked.featureId);
  if (!room || !f || (f.type !== "window" && f.type !== "bayWindow" && f.type !== "door")) return null;
  const door = f.type === "door";
  return (
    <Section title={`${f.label}, ${room.name}`} fixed>
      <div className="space-y-3">
        <Colours name={door ? "Door colour" : "Frame colour"} value={door ? f.color : f.frameColor} colors={door ? DOORS : FRAMES} onChange={(hex) => updateFeature(room.id, f.id, door ? { color: hex } : { frameColor: hex })} />
        {!door && (
          <Button size="sm" onClick={() => setOpenings(room.projectId, { frameColor: f.frameColor })}>
            <Check className="h-3.5 w-3.5" /> Use on every window
          </Button>
        )}
        <p className="text-[11.5px] text-muted">The inside of the {door ? "door" : "window"} changes with it.</p>
      </div>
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
                <SurfacePicture wall={s.design.wall} className="h-8 w-10 shrink-0 rounded" />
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
              addExterior(projectId, r.name, { ...made, design: { ...made.design, front: design.front, roof: design.roof } });
            }} className="overflow-hidden rounded-lg border border-line text-left hover:border-line-strong">
              <span className="relative block">
                <SurfacePicture wall={r.design.wall} className="h-14 w-full" />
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
      <Select<HouseFacing> ariaLabel="Front of the house" value={front} onChange={(way) => setExterior(projectId, (d) => ({ ...d, front: way }))} options={HOUSE_SIDES.map((s) => ({ value: facingOf(s, front), label: SIDE_NAMES[s] }))} />
    </Section>
  );
}

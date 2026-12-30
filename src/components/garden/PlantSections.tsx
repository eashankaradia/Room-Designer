"use client";

import * as React from "react";
import { BoxSelect, Copy, Group, Shovel, Trash2, Ungroup } from "lucide-react";
import { nanoid } from "nanoid";
import { Button, ColorField, NumberField, Section, Segmented, Select, Switch } from "@/components/ui";
import { together } from "@/lib/furniture/groups";
import { gardenItemOf } from "@/lib/garden/items";
import { gardenLook, lookPatch, optionsFor, type LookValue } from "@/lib/garden/options";
import { MOST_AT_ONCE, WHOLE, plantOut, plantingPlan, plantable, usualSpacing, type PlantWhere } from "@/lib/garden/plantOut";
import { sizeAt, type GrowthStage } from "@/lib/garden/seasons";
import { isGarden } from "@/lib/garden/boundaries";
import { wallName, wallsOf } from "@/lib/geometry/shape";
import { useProjectStore } from "@/lib/store/projectStore";
import { useUIStore } from "@/lib/store/uiStore";
import type { FurniturePlacement, PlantView, Room } from "@/lib/types";
import { useDesignLock } from "../household/Whose";
import { deleteTogether, duplicateTogether } from "../furniture/together";

/** What can be chosen about a garden item, showing only what matters for the choices made so far. */
export function GardenLookSection({ f, set: onChange, locked }: { f: FurniturePlacement; set: (p: Partial<FurniturePlacement>) => void; locked: boolean }) {
  const options = optionsFor(f);
  if (!options.length) return null;
  const look = gardenLook(f);
  const set = (id: string, v: LookValue) => onChange(lookPatch(f, id, v));
  return (
    <Section title="Design">
      <div className="space-y-3" data-testid="garden-look">
        {options
          .filter((o) => !o.when || o.when(look))
          .map((o) => {
            const v = look[o.id];
            if (o.type === "choice") return <Select key={o.id} label={o.label} value={String(v)} disabled={locked} onChange={(x) => set(o.id, x)} options={o.choices.map(([value, label]) => ({ value, label }))} />;
            if (o.type === "switch") return <Switch key={o.id} label={o.label} checked={!!v} disabled={locked} onChange={(x) => set(o.id, x)} />;
            if (o.type === "color") return <ColorField key={o.id} label={o.label} value={String(v)} disabled={locked} onChange={(x) => set(o.id, x)} palette="items" />;
            return <NumberField key={o.id} label={o.label} value={Number(v)} unit={o.unit ?? "cm"} min={o.min} max={o.max} step={o.step} disabled={locked} hint={o.id === "seats" && !v ? "0 is as many as fit" : undefined} onCommit={(x) => set(o.id, x)} />;
          })}
      </div>
    </Section>
  );
}

const STAGES: Array<{ value: GrowthStage; label: string }> = [
  { value: "young", label: "Young" },
  { value: "grown", label: "Established" },
  { value: "mature", label: "Full grown" },
];

/** How big a plant is, by how long it has been growing. */
export function GrowthSection({ f, set, locked }: { f: FurniturePlacement; set: (p: Partial<FurniturePlacement>) => void; locked: boolean }) {
  const item = gardenItemOf(f);
  if (!item?.heading || item.kind === "raisedBed" || item.heading === "pots") return null;
  const now = STAGES.find((s) => Math.abs(sizeAt(f, s.value).heightCm - f.heightCm) < 1 && Math.abs(sizeAt(f, s.value).widthCm - f.widthCm) < 1)?.value;
  return (
    <Section title="Size of plant">
      <div data-testid="growth-stage">
        <Segmented<GrowthStage | "own"> ariaLabel="Size of plant" value={now ?? "own"} onChange={(v) => !locked && v !== "own" && set(sizeAt(f, v))} options={STAGES} />
        <p className="mt-1.5 text-[11.5px] text-muted">A rough guide to how big it gets. For your own size, use the numbers above.</p>
      </div>
    </Section>
  );
}

type How = PlantWhere["how"];

/** Plant many of the same at once: a row, along an edge, or all over an area. */
export function PlantMoreSection({ room, f, locked }: { room: Room; f: FurniturePlacement; locked: boolean }) {
  const [how, setHow] = React.useState<How>("row");
  const [count, setCount] = React.useState(5);
  const [spacing, setSpacing] = React.useState<number | null>(null);
  const [direction, setDirection] = React.useState("0");
  const [of, setOf] = React.useState<string | null>(null);
  const [side, setSide] = React.useState("all");
  const [natural, setNatural] = React.useState(false);
  const areas = plantable(room);
  const place = of !== null && (of === WHOLE || areas.some((a) => a.id === of)) ? of : (areas.find((a) => a.params.area === "flowerBed")?.id ?? WHOLE);
  const gap = spacing ?? usualSpacing(f);
  const where: PlantWhere = how === "row" ? { how, count, directionDeg: Number(direction) } : how === "edge" ? { how, of: place, ...(place === WHOLE && side !== "all" ? { side: Number(side) } : {}) } : { how, of: place };
  const plan = plantingPlan(f, where, { spacingCm: gap, natural }, room);
  if (!isGarden(room) || !gardenItemOf(f)?.heading) return null;
  const spots = plan.spots.length;
  const plant = () => {
    const items = plantOut(f, where, { spacingCm: gap, natural }, room, () => nanoid());
    if (!items.length) return;
    useProjectStore.getState().addFurnitureMany(room.id, items);
    useUIStore.getState().select({ kind: "furniture", id: items[0].id });
  };
  return (
    <Section title="Plant more of these">
      <div className="space-y-3" data-testid="plant-more">
        <Segmented<How> ariaLabel="Where to plant" value={how} onChange={setHow} options={[{ value: "row", label: "In a row" }, { value: "edge", label: "Along an edge" }, { value: "fill", label: "Fill an area" }]} />
        {how === "row" ? (
          <>
            <Select ariaLabel="Direction" label="Going" value={direction} onChange={setDirection} options={[{ value: "0", label: "Right on the plan" }, { value: "180", label: "Left on the plan" }, { value: "270", label: "Up the plan" }, { value: "90", label: "Down the plan" }]} />
            <NumberField label="How many more" unit="" value={count} min={1} max={MOST_AT_ONCE} onCommit={(n) => setCount(Math.round(n))} />
          </>
        ) : (
          <>
            <Select label={how === "edge" ? "Edge of" : "Area"} value={place} onChange={setOf} options={[...areas.map((a) => ({ value: a.id, label: a.name })), { value: WHOLE, label: "The whole garden" }]} />
            {how === "edge" && place === WHOLE && <Select label="Side" value={side} onChange={setSide} options={[{ value: "all", label: "All the way round" }, ...wallsOf(room).map((w, i) => ({ value: String(i), label: wallName(room, w.id) }))]} />}
          </>
        )}
        <NumberField label="Apart" hint="centre to centre" value={gap} min={5} max={1000} onCommit={setSpacing} />
        <Switch label="Natural" description="Slightly out of line, turned and sized at random" checked={natural} onChange={setNatural} />
        <Button size="sm" className="w-full" disabled={locked || !spots} onClick={plant} data-testid="plant-out">
          <Shovel className="h-3.5 w-3.5" /> {spots ? `Plant ${spots}` : "No room here"}
        </Button>
        {plan.spacingCm > gap && <p className="text-[11.5px] text-muted">Spaced {plan.spacingCm} cm apart, to keep to {MOST_AT_ONCE} plants at one time.</p>}
      </div>
    </Section>
  );
}

/** Several pieces that go together: keep them as a group, make them alike, copy or delete them all. */
export function TogetherSection({ room, f }: { room: Room; f: FurniturePlacement }) {
  const picked = useUIStore((s) => s.picked);
  const picking = useUIStore((s) => s.picking);
  const setPicking = useUIStore((s) => s.setPicking);
  const locked = useDesignLock(room).locked;
  const all = together(room.furniture, f.id, picked);
  const several = all.length > 1;
  const grouped = several && !!f.groupId && all.every((m) => m.groupId === f.groupId);
  const alike = all.filter((m) => m.id !== f.id && m.category === f.category && m.params.garden === f.params.garden && !m.locked);
  if (locked || !isGarden(room)) return null;
  const store = useProjectStore.getState;
  const ids = all.map((m) => m.id);
  const match = () =>
    store().updateFurnitureMany(room.id, Object.fromEntries(alike.map((m) => [m.id, { color: f.color, accentColor: f.accentColor, widthCm: f.widthCm, depthCm: f.depthCm, heightCm: f.heightCm, params: { ...m.params, look: f.params.look } }])));
  return (
    <Section title={several ? `${all.length} together` : "Several at once"}>
      <div className="space-y-2" data-testid="together">
        <Button size="sm" aria-pressed={picking} variant={picking ? "primary" : "secondary"} className="w-full" onClick={() => setPicking(!picking)} data-testid="pick-several">
          <BoxSelect className="h-3.5 w-3.5" /> {picking ? "Done choosing" : several ? "Choose more" : "Choose several"}
        </Button>
        {picking && <p className="text-[11.5px] text-muted">Tap pieces to add them, or to leave them out again.</p>}
        {several && (
          <div className="flex flex-wrap gap-1.5">
            <Button size="sm" onClick={() => { store().groupFurniture(room.id, ids, !grouped); useUIStore.getState().setPicking(false); if (grouped) useUIStore.getState().setPicked([]); }}>
              {grouped ? <Ungroup className="h-3.5 w-3.5" /> : <Group className="h-3.5 w-3.5" />} {grouped ? "Ungroup" : "Keep as a group"}
            </Button>
            {alike.length > 0 && <Button size="sm" onClick={match}>Make them all like this</Button>}
            <Button size="sm" onClick={() => duplicateTogether(room.id, f.id)}>
              <Copy className="h-3.5 w-3.5" /> Duplicate all
            </Button>
            <Button size="sm" variant="danger" onClick={() => { deleteTogether(room.id, f.id); useUIStore.getState().select({ kind: "room" }); }}>
              <Trash2 className="h-3.5 w-3.5" /> Delete all
            </Button>
          </div>
        )}
        {several && <p className="text-[11.5px] text-muted">They move and turn together.</p>}
      </div>
    </Section>
  );
}

/** See the plants through the seasons, and as they will be in years to come. Nothing in the design changes. */
export function PlantViewSection({ room }: { room: Room }) {
  const view = room.plantView ?? {};
  const has = room.furniture.some((f) => gardenItemOf(f)?.heading);
  if (!has) return null;
  const set = (patch: Partial<PlantView>) => {
    const next = { ...view, ...patch };
    useProjectStore.getState().updateRoom(room.id, { plantView: next.seasons || next.growth ? next : undefined });
  };
  return (
    <Section title="See the plants">
      <div className="space-y-2.5" data-testid="plant-view">
        <Switch label="As they are in this season" description="Blossom, autumn colour and bare winter branches, by the season chosen above" checked={!!view.seasons} onChange={(seasons) => set({ seasons })} />
        <Segmented<"young" | "now" | "mature"> ariaLabel="Growth" value={view.growth ?? "now"} onChange={(v) => set({ growth: v === "now" ? undefined : v })} options={[{ value: "young", label: "Just planted" }, { value: "now", label: "Now" }, { value: "mature", label: "Full grown" }]} />
        <p className="text-[11.5px] text-muted">For looking only: their sizes stay as you set them.</p>
      </div>
    </Section>
  );
}

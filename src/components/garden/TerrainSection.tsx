"use client";

import * as React from "react";
import { ColorField, FieldLabel, NumberField, Section, Segmented, Select, Subsection } from "@/components/ui";
import { SIDE_WALLS, TERRAIN_LIMITS, isShaped, sideWallDef, stepSizes, steepness, terrainOf } from "@/lib/garden/terrain";
import { currentOutline, outlineOf } from "@/lib/geometry/areaShape";
import type { AreaTerrain, FurniturePlacement, SideWall } from "@/lib/types";
import { ColourChips } from "./BoundaryPicker";

type Set = (p: Partial<FurniturePlacement>) => void;
type Level = "ground" | "raised" | "sunken";
type Lie = "level" | "slope" | "points";

/** An area this high or higher is built up; below it, it lies on the ground with a paving's thickness. */
const RAISED_CM = 12;
const WAYS = [
  { value: "0", label: "Back" },
  { value: "90", label: "Right" },
  { value: "180", label: "Front" },
  { value: "270", label: "Left" },
];

/** Nothing left over from a setting that has been turned off, so a flat patio is stored as it always was. */
const tidy = (t: AreaTerrain): AreaTerrain | undefined => {
  const kept = Object.fromEntries(Object.entries(t).filter(([, v]) => v !== undefined && v !== 0)) as AreaTerrain;
  return Object.keys(kept).length ? kept : undefined;
};

/** How high a garden area lies: raised, sunken, sloping, and what holds its sides. For steps, how many and what of. */
export function TerrainSection({ f, set, locked }: { f: FurniturePlacement; set: Set; locked: boolean }) {
  if (f.category !== "gardenArea") return null;
  if (f.params.area === "steps") return <StepsFields f={f} set={set} locked={locked} />;
  if ((f.params.area ?? "plain") !== "plain") return null;
  return <LevelFields key={f.id} f={f} set={set} locked={locked} />;
}

function LevelFields({ f, set, locked }: { f: FurniturePlacement; set: Set; locked: boolean }) {
  const t = terrainOf(f);
  const outline = outlineOf(f);
  const ups = outline?.points.some((q) => q.upCm);
  const [byPoint, setByPoint] = React.useState(false);
  const level: Level = t.sunkCm ? "sunken" : f.heightCm >= RAISED_CM ? "raised" : "ground";
  const lie: Lie = t.slope ? "slope" : ups || (byPoint && outline) ? "points" : "level";
  const terrain = (patch: AreaTerrain, extra: Partial<FurniturePlacement> = {}, params: Partial<FurniturePlacement["params"]> = {}) => {
    if (!locked) set({ ...extra, params: { ...f.params, ...params, terrain: tidy({ ...t, ...patch }) } });
  };
  /** The outline with these heights at its points, or none. */
  const withUps = (up: (i: number) => number | undefined) => {
    const o = currentOutline(f);
    return { ...o, points: o.points.map(({ upCm: _, ...q }, i) => ({ ...q, ...(up(i) ? { upCm: up(i) } : {}) })) };
  };
  const cleared = ups ? { outline: withUps(() => undefined) } : {};
  const steep = steepness(f);
  const wall = t.bankCm ? "bank" : f.params.sideWall ?? "none";
  const def = sideWallDef(f.params.sideWall);
  const held = level !== "ground" || isShaped(f);
  return (
    <Section title="Height and slope">
      <div className="space-y-3" data-testid="terrain">
        <Segmented<Level>
          ariaLabel="How high it lies"
          value={level}
          onChange={(v) => {
            if (v === "sunken") terrain({ sunkCm: 45 }, { heightCm: Math.min(f.heightCm, 4) });
            else if (v === "raised") terrain({ sunkCm: undefined }, { heightCm: 45 });
            else terrain({ sunkCm: undefined, bankCm: isShaped({ ...f, params: { ...f.params, terrain: { ...t, sunkCm: undefined, bankCm: undefined } } }) ? t.bankCm : undefined }, { heightCm: 3 });
          }}
          options={[
            { value: "ground", label: "On the ground" },
            { value: "raised", label: "Raised" },
            { value: "sunken", label: "Sunken" },
          ]}
        />
        {level === "raised" && <NumberField label="Height above the ground" value={f.heightCm} min={RAISED_CM} max={300} disabled={locked} onCommit={(heightCm) => set({ heightCm })} />}
        {level === "sunken" && <NumberField label="Depth below the ground" value={t.sunkCm!} {...TERRAIN_LIMITS.sunkCm} disabled={locked} onCommit={(sunkCm) => terrain({ sunkCm })} />}
        <div>
          <FieldLabel>Its surface is</FieldLabel>
          <Segmented<Lie>
            ariaLabel="Its surface is"
            value={lie}
            onChange={(v) => {
              setByPoint(v === "points");
              if (v === "level") terrain({ slope: undefined }, {}, cleared);
              else if (v === "slope") terrain({ slope: { riseCm: 30, towardsDeg: 0 } }, {}, cleared);
              else terrain({ slope: undefined }, {}, { shape: "rect", outline: withUps(() => undefined) });
            }}
            options={[
              { value: "level", label: "Level" },
              { value: "slope", label: "Sloping" },
              { value: "points", label: "By corner" },
            ]}
          />
        </div>
        {t.slope && (
          <>
            <Segmented<string> ariaLabel="It rises towards its" value={String(t.slope.towardsDeg)} onChange={(v) => terrain({ slope: { ...t.slope!, towardsDeg: Number(v) } })} options={WAYS} />
            <div className="grid grid-cols-2 gap-3">
              <NumberField label="Rises by" value={t.slope.riseCm} {...TERRAIN_LIMITS.riseCm} disabled={locked} onCommit={(riseCm) => riseCm && terrain({ slope: { ...t.slope!, riseCm } })} />
              <NumberField label="Towards" unit="°" hint="0 = its back" value={t.slope.towardsDeg} min={0} max={359} disabled={locked} onCommit={(towardsDeg) => terrain({ slope: { ...t.slope!, towardsDeg } })} />
            </div>
            {steep !== null && (
              <p className="text-[11.5px] text-ink-soft">
                1 in {steep}. {steep >= 12 ? "Easy for a wheelchair or a pram." : steep >= 8 ? "Fine to walk; steep for a wheelchair." : "Steep to walk on. Steps may be better."}
              </p>
            )}
          </>
        )}
        {lie === "points" && outline && (
          <>
            <p className="text-[11.5px] text-muted">How much higher the ground is at each corner than the area itself. Change its shape on the plan to add or move corners.</p>
            <div className="grid grid-cols-2 gap-3">
              {outline.points.map((q, i) => (
                <NumberField key={i} label={`Corner ${i + 1}`} value={q.upCm ?? 0} {...TERRAIN_LIMITS.upCm} disabled={locked} onCommit={(v) => set({ params: { ...f.params, outline: withUps((k) => (k === i ? v : outline.points[k].upCm)) } })} />
              ))}
            </div>
          </>
        )}
        {held && (
          <Select<SideWall | "bank">
            label="Sides"
            value={wall}
            disabled={locked}
            onChange={(v) => (v === "bank" ? terrain({ bankCm: Math.round(Math.min(100, Math.min(f.widthCm, f.depthCm) / 4)) }, {}, { sideWall: undefined }) : terrain({ bankCm: undefined }, {}, { sideWall: v === "none" ? undefined : v, sideWallColor: undefined }))}
            options={[...SIDE_WALLS.map((w) => ({ value: w.id, label: w.id === "none" ? "Plain edge" : `${w.name} retaining wall`, swatch: w.id === "none" ? undefined : w.color })), { value: "bank" as const, label: "Grassy bank" }]}
          />
        )}
        {held && t.bankCm !== undefined && <NumberField label="Width of the bank" hint="inside its edge" value={t.bankCm} {...TERRAIN_LIMITS.bankCm} disabled={locked} onCommit={(bankCm) => terrain({ bankCm })} />}
        {held && def.id !== "none" && !t.bankCm && <WallColour f={f} set={set} locked={locked} />}
      </div>
    </Section>
  );
}

function WallColour({ f, set, locked }: { f: FurniturePlacement; set: Set; locked: boolean }) {
  const def = sideWallDef(f.params.sideWall);
  const value = f.params.sideWallColor ?? def.color;
  const pick = (sideWallColor: string) => set({ params: { ...f.params, sideWallColor } });
  return (
    <Subsection title="Colour of the wall" fold="side-wall">
      <div className="space-y-2 pt-1">
        <ColourChips label="Colour of the wall" colours={def.colors} value={value} disabled={locked} onChange={pick} />
        <ColorField label="Any colour" value={value} disabled={locked} onChange={pick} />
      </div>
    </Subsection>
  );
}

function StepsFields({ f, set, locked }: { f: FurniturePlacement; set: Set; locked: boolean }) {
  const s = stepSizes(f);
  return (
    <Section title="Steps">
      <div className="space-y-3" data-testid="terrain">
        <div className="grid grid-cols-2 gap-3">
          <NumberField label="How many" unit="" value={s.count} {...TERRAIN_LIMITS.steps} step={1} disabled={locked} onCommit={(v) => set({ depthCm: Math.round(s.treadCm * Math.round(v)), params: { ...f.params, stepCount: Math.round(v) } })} />
          <NumberField label="Up by" hint="in all" value={f.heightCm} min={5} max={400} disabled={locked} onCommit={(heightCm) => set({ heightCm, params: { ...f.params, stepCount: s.count } })} />
        </div>
        <p className="text-[11.5px] text-ink-soft">
          Each step is {s.riserCm} cm high and {s.treadCm} cm deep. {s.easy ? "Comfortable to walk." : s.riserCm > 18.5 ? "That is high for a garden step: add another, or make it lower." : s.treadCm < 28 ? "That is short for a foot: make the flight deeper." : ""}
        </p>
        <Select<SideWall>
          label="Built of"
          value={f.params.sideWall ?? "none"}
          disabled={locked}
          onChange={(v) => set({ params: { ...f.params, sideWall: v === "none" ? undefined : v, sideWallColor: undefined } })}
          options={SIDE_WALLS.map((w) => ({ value: w.id, label: w.id === "none" ? "The same as the top" : w.name, swatch: w.id === "none" ? undefined : w.color }))}
        />
        {f.params.sideWall && <WallColour f={f} set={set} locked={locked} />}
        <p className="text-[11.5px] text-muted">They go up from the front to the back. Turn them round with Rotate.</p>
      </div>
    </Section>
  );
}

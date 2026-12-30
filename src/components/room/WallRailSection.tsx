"use client";

import type { BalconyFeature, ProceduralParams, RailDress, RailingFeature, RailStyle, Room } from "@/lib/types";
import { ColorField, Section, Segmented, Select, Switch } from "@/components/ui";
import { MIN_RAIL_CM, RAIL_LOOKS, RAIL_STYLES, lookOf, lookPatch, railColours } from "@/lib/furniture/stairRail";
import { surfaceFinish } from "@/lib/materials/surfaces";
import { isJuliet, JULIET_CM } from "@/lib/wallRail";
import { FinishSelect } from "../furniture/FinishSelect";
import { Row } from "../layout/RightPanel";

/** Building rules ask for more outdoors, or over a longer drop. */
const OUTDOOR_RAIL_CM = 110;

/** How a handrail in place of a wall, or a balcony, looks. */
export function WallRailSection({ f, room, locked, set }: { f: RailingFeature | BalconyFeature; room: Room; locked: boolean; set: (patch: Record<string, unknown>) => void }) {
  const { rail } = f;
  const p = rail.params;
  const setRail = (patch: Partial<RailDress>) => !locked && set({ rail: { ...rail, ...patch } });
  const setParams = (patch: Partial<ProceduralParams>) => setRail({ params: { ...p, ...patch } });
  const now = lookOf(rail);
  const c = railColours(p, rail.accentColor);
  const style = p.railStyle ?? "spindles";
  const least = f.type === "balcony" || f.outside ? OUTDOOR_RAIL_CM : MIN_RAIL_CM;
  const down = room.wells?.over.some((o) => o.featureId === f.id);
  return (
    <Section title={f.type === "balcony" ? "Balcony" : "Handrail"}>
      <div className="space-y-3" data-testid="wall-rail">
        {f.type === "balcony" ? (
          <p className="text-[11.5px] text-muted">{isJuliet(f) ? "A rail across the doors, with nothing to stand on." : `It is on the outside of this wall, so add French doors, sliding doors or a door to go out. Under ${JULIET_CM} cm deep it becomes a rail across the doors.`}</p>
        ) : down ? (
          <p className="text-[11.5px] text-muted">Looks down on the stairs.</p>
        ) : (
          <Switch label="Open to the outdoors" description="Daylight comes in, and you see out." checked={!!f.outside} disabled={locked} onChange={(on) => set({ outside: on || undefined })} />
        )}
        {f.heightCm < least && <p className="text-[11px] text-muted">UK building rules ask for a rail of at least {least} cm here.</p>}
        <Select<string>
          label="Look"
          value={now?.id ?? "own"}
          disabled={locked}
          onChange={(id) => {
            const l = RAIL_LOOKS.find((o) => o.id === id);
            if (l) setRail(lookPatch(rail, l));
          }}
          options={[...(now ? [] : [{ value: "own", label: "Your own" }]), ...RAIL_LOOKS.map((l) => ({ value: l.id, label: l.label }))]}
        />
        <Select<RailStyle> label="Style" value={style} disabled={locked} onChange={(railStyle) => setParams({ railStyle })} options={RAIL_STYLES.map((s) => ({ value: s.id, label: s.label }))} />
        <Row label="Post tops">
          <Segmented ariaLabel="Post tops" value={p.postTop ?? "plain"} onChange={(postTop) => setParams({ postTop })} options={[{ value: "plain", label: "Plain" }, { value: "cap", label: "Capped" }, { value: "ball", label: "Ball" }]} />
        </Row>
        <Row label="Handrail">
          <Segmented ariaLabel="Handrail shape" value={p.railShape ?? "square"} onChange={(railShape) => setParams({ railShape })} options={[{ value: "square", label: "Square" }, { value: "round", label: "Round" }, { value: "flat", label: "Wide" }]} />
        </Row>
        <FinishSelect label="Handrail finish" value={p.railFinish} disabled={locked} onChange={(railFinish) => setParams({ railFinish, railColor: surfaceFinish(railFinish).swatch ?? c.rail })} />
        <ColorField label="Handrail colour" value={c.rail} disabled={locked} onChange={(railColor) => setParams({ railColor })} palette="items" />
        <ColorField label={style === "panel" ? "Panel" : style === "glass" ? "Glass fittings" : c.metalBars ? "Bars" : "Spindles"} value={c.bars} disabled={locked} onChange={(barColor) => setParams({ barColor })} palette="items" />
        <ColorField label="Posts" value={rail.accentColor} disabled={locked} onChange={(accentColor) => setRail({ accentColor })} palette="items" />
        {f.type === "balcony" && !isJuliet(f) && <ColorField label="Balcony floor" value={f.floorColor} disabled={locked} onChange={(floorColor) => set({ floorColor })} />}
      </div>
    </Section>
  );
}

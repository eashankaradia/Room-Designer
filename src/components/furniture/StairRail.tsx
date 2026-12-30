"use client";

import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { Check, Fence } from "lucide-react";
import type { FurniturePlacement, ProceduralParams, RailStyle } from "@/lib/types";
import { ColorField, NumberField, Section, Segmented, Select, Switch, cx } from "@/components/ui";
import { MIN_RAIL_CM, RAIL_LOOKS, RAIL_STYLES, banisterSides, lookOf, lookPatch, railColours } from "@/lib/furniture/stairRail";
import { surfaceFinish } from "@/lib/materials/surfaces";
import { Row } from "../layout/RightPanel";
import { FinishSelect } from "./FinishSelect";

type Patch = Partial<FurniturePlacement>;

/** The little picture of a rail look: its handrail over its spindles or panel. */
function LookSwatch({ rail, bars, solid }: { rail: string; bars: string; solid: boolean }) {
  return (
    <span className="flex h-6 w-6 shrink-0 flex-col overflow-hidden rounded-md border border-line bg-[#a89f92]">
      <span className="h-1.5 w-full" style={{ background: rail }} />
      <span className="flex flex-1 justify-evenly">{solid ? <span className="w-full" style={{ background: bars }} /> : [0, 1, 2].map((i) => <span key={i} className="w-[3px]" style={{ background: bars }} />)}</span>
    </span>
  );
}

const swatchOf = (l: (typeof RAIL_LOOKS)[number]) => {
  const c = railColours(l.params, l.accentColor);
  const glass = l.params.railStyle === "glass";
  return <LookSwatch rail={c.rail} bars={glass ? "#cfe3e6" : c.bars} solid={glass || l.params.railStyle === "panel"} />;
};

/** On the staircase's toolbar: pick a rail, or take it away, in two taps. */
export function StairRailMenu({ item, onChange }: { item: FurniturePlacement; onChange: (patch: Patch) => void }) {
  const locked = !!item.locked;
  const now = lookOf(item);
  const none = !banisterSides(item.params).length;
  const row = "flex min-h-[40px] cursor-pointer items-center gap-2.5 rounded-lg px-2 text-[13px] text-ink outline-none data-[highlighted]:bg-panel";
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button disabled={locked} data-testid="stair-rail" className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-[12px] font-medium text-ink-soft hover:bg-panel hover:text-ink disabled:opacity-40">
          <Fence className="h-4 w-4" />
          <span>Stair rail</span>
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="start" sideOffset={6} collisionPadding={8} className="z-50 max-h-[min(60vh,var(--radix-dropdown-menu-content-available-height))] w-64 overflow-y-auto rounded-xl border border-line bg-surface p-1 shadow-float" data-testid="stair-rail-looks">
          {RAIL_LOOKS.map((l) => (
            <DropdownMenu.Item key={l.id} className={cx(row, now === l && "bg-accent-soft/60")} onSelect={() => onChange(lookPatch(item, l))}>
              {swatchOf(l)}
              <span className="flex-1">{l.label}</span>
              {now === l && <Check className="h-4 w-4 text-accent" />}
            </DropdownMenu.Item>
          ))}
          <DropdownMenu.Item className={cx(row, none && "bg-accent-soft/60")} onSelect={() => onChange({ params: { ...item.params, banister: "none" } })}>
            <span className="h-6 w-6 shrink-0 rounded-md border border-dashed border-line" />
            <span className="flex-1">No rail</span>
            {none && <Check className="h-4 w-4 text-accent" />}
          </DropdownMenu.Item>
          <DropdownMenu.Separator className="my-1 h-px bg-line" />
          <DropdownMenu.CheckboxItem className={row} checked={!!item.params.wallHandrail} disabled={item.params.banister === "both"} onCheckedChange={(wallHandrail) => onChange({ params: { ...item.params, wallHandrail } })}>
            <span className={cx("flex-1", item.params.banister === "both" && "opacity-40")}>Handrail on the wall side</span>
            {item.params.wallHandrail && <Check className="h-4 w-4 text-accent" />}
          </DropdownMenu.CheckboxItem>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

/** Everything about a staircase's rail, in the piece's panel. */
export function StairRailSection({ stairs, set, locked, nearby }: { stairs: FurniturePlacement; set: (patch: Patch) => void; locked: boolean; nearby: string[] }) {
  const p = stairs.params;
  const setParams = (patch: Partial<ProceduralParams>) => !locked && set({ params: { ...p, ...patch } });
  const has = banisterSides(p).length > 0;
  const style = p.railStyle ?? "spindles";
  const c = railColours(p, stairs.accentColor);
  const now = lookOf(stairs);
  const height = p.railHeightCm ?? 90;
  return (
    <Section title="Stair rail">
      <div className="space-y-3">
        <Row label="Which side">
          <Segmented ariaLabel="Stair rail side" value={p.banister ?? "right"} onChange={(banister) => setParams({ banister })} options={[{ value: "left", label: "Left" }, { value: "right", label: "Right" }, { value: "both", label: "Both" }, { value: "none", label: "None" }]} />
        </Row>
        <p className="text-[11px] text-muted">Left and right are as you go up.</p>
        <Switch label="Rail round the opening upstairs" description="In the same look, wherever there is a drop." checked={!p.noLandingRail} disabled={locked} onChange={(on) => setParams({ noLandingRail: !on || undefined })} />
        {p.banister !== "both" && <Switch label="Handrail on the wall" description={has ? "On the side with no stair rail." : "On both sides."} checked={!!p.wallHandrail} disabled={locked} onChange={(wallHandrail) => setParams({ wallHandrail })} />}
        {has && (
          <>
            <Select<string>
              label="Look"
              value={now?.id ?? "own"}
              disabled={locked}
              onChange={(id) => {
                const l = RAIL_LOOKS.find((o) => o.id === id);
                if (l) set(lookPatch(stairs, l));
              }}
              options={[...(now ? [] : [{ value: "own", label: "Your own" }]), ...RAIL_LOOKS.map((l) => ({ value: l.id, label: l.label }))]}
            />
            <Select<RailStyle> label="Style" value={style} disabled={locked} onChange={(railStyle) => setParams({ railStyle })} options={RAIL_STYLES.map((s) => ({ value: s.id, label: s.label }))} />
            <Row label="Post tops">
              <Segmented ariaLabel="Post tops" value={p.postTop ?? "plain"} onChange={(postTop) => setParams({ postTop })} options={[{ value: "plain", label: "Plain" }, { value: "cap", label: "Capped" }, { value: "ball", label: "Ball" }]} />
            </Row>
          </>
        )}
        {(has || p.wallHandrail) && (
          <>
            <Row label="Handrail">
              <Segmented ariaLabel="Handrail shape" value={p.railShape ?? "square"} onChange={(railShape) => setParams({ railShape })} options={[{ value: "square", label: "Square" }, { value: "round", label: "Round" }, { value: "flat", label: "Wide" }]} />
            </Row>
            <NumberField label="Rail height" hint="above the steps" value={height} min={80} max={120} disabled={locked} onCommit={(railHeightCm) => setParams({ railHeightCm })} />
            {height < MIN_RAIL_CM && <p className="text-[11px] text-muted">UK building rules ask for at least {MIN_RAIL_CM} cm.</p>}
            <FinishSelect label="Handrail finish" value={p.railFinish} disabled={locked} onChange={(railFinish) => setParams({ railFinish, railColor: surfaceFinish(railFinish).swatch ?? c.rail })} />
            <ColorField label="Handrail colour" value={c.rail} disabled={locked} onChange={(railColor) => setParams({ railColor })} palette="items" nearby={nearby} />
            <ColorField label={!has ? "Brackets" : style === "panel" ? "Panel" : style === "glass" ? "Glass fittings" : style === "metal" || style === "bars" ? "Bars" : "Spindles"} value={c.bars} disabled={locked} onChange={(barColor) => setParams({ barColor })} palette="items" nearby={nearby} />
            {has && <p className="text-[11px] text-muted">The posts are under Colours &amp; finishes below.</p>}
          </>
        )}
      </div>
    </Section>
  );
}

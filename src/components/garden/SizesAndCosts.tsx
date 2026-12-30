"use client";

import * as React from "react";
import { Ruler } from "lucide-react";
import { Button, Dialog, Section, cx } from "@/components/ui";
import { SURFACE_NAMES, gardenCost, gardenQuantities, lineCost, withPrice, type GardenSizes, type QuantityGroup, type QuantityLine, type SurfaceKind, type Unit } from "@/lib/garden/quantities";
import { placeNoun } from "@/lib/garden/boundaries";
import { roomInDesign } from "@/lib/designs";
import { formatPrice } from "@/lib/products/library";
import { isViewOnly } from "@/lib/share/viewOnly";
import { useProjectStore } from "@/lib/store/projectStore";
import type { Room } from "@/lib/types";

const SWATCH: Record<SurfaceKind, string> = { lawn: "#7f9d55", patio: "#c2ab87", decking: "#a5794f", planting: "#6d5140", loose: "#b9b2a2", water: "#6f98a6", other: "#8f8d88" };
const GROUPS: QuantityGroup[] = ["Ground", "Fences and walls", "Groundwork", "Plants and furniture"];
const ONE: Record<Unit, string> = { "m²": "m²", m: "m", "m³": "m³", tonnes: "tonne", panels: "panel", posts: "post", plants: "plant", steps: "step", stones: "stone", gates: "gate", each: "one" };

const num = (v: number) => (Math.round(v * 100) / 100).toLocaleString("en-GB");
const amount = (q: { amount: number; unit: Unit }) => (q.unit === "each" ? num(q.amount) : `${num(q.amount)} ${q.amount === 1 ? ONE[q.unit] : q.unit}`);
const exact = (q: { amount: number; unit: Unit }) => `${q.amount.toFixed(2)} ${q.unit}`;

/** A garden's quantities in one of its designs. */
export function useGardenQuantities(room: Room, designId = room.activeDesignId) {
  const rooms = useProjectStore((s) => s.rooms);
  const products = useProjectStore((s) => s.products);
  // what stands in it, its shape and the house; not the light or the plants' season
  return React.useMemo(() => gardenQuantities(roomInDesign(room, designId), rooms.filter((r) => r.projectId === room.projectId), products), [room, designId, rooms, products]);
}

/** Total of the priced lines as text, or null when nothing has a price. */
export const costText = (c: ReturnType<typeof gardenCost>) => (c.totals.length ? c.totals.map((t) => formatPrice({ ...t, amount: Math.round(t.amount) })).join(" + ") : null);

function Areas({ sizes }: { sizes: GardenSizes }) {
  return (
    <ul className="space-y-1 text-[12.5px]" data-testid="garden-areas">
      {sizes.byKind.map((k) => (
        <li key={k.kind} className="flex items-center gap-2">
          <span className="h-3 w-3 shrink-0 rounded-sm border border-black/10" style={{ background: SWATCH[k.kind] }} />
          <span className="min-w-0 flex-1 text-ink-soft">{SURFACE_NAMES[k.kind]}</span>
          <span className="tabular-nums text-ink">{k.m2.toFixed(2)} m²</span>
        </li>
      ))}
    </ul>
  );
}

/** What is in the garden by area, and the way to quantities and costs. */
export function SizesSection({ room }: { room: Room }) {
  const [open, setOpen] = React.useState(false);
  const { sizes } = useGardenQuantities(room);
  return (
    <Section title="What it's made of">
      <Areas sizes={sizes} />
      <Button size="sm" className="mt-3 w-full" onClick={() => setOpen(true)}>
        <Ruler className="h-3.5 w-3.5" /> Quantities and costs
      </Button>
      {open && <QuantitiesDialog room={room} onClose={() => setOpen(false)} />}
    </Section>
  );
}

function QuantitiesDialog({ room, onClose }: { room: Room; onClose: () => void }) {
  const { sizes, lines } = useGardenQuantities(room);
  const design = room.designs.find((d) => d.id === room.activeDesignId);
  const cost = gardenCost(lines, room.prices);
  const setPrice = (key: string, each: number | null) => useProjectStore.getState().updateRoom(room.id, { prices: withPrice(room.prices, key, each) });
  return (
    <Dialog open onOpenChange={(v) => !v && onClose()} title="Quantities and costs" description={`${room.name}${design ? `, ${design.name}` : ""}`} width="max-w-2xl">
      <div data-testid="garden-quantities">
        <section className="rounded-xl border border-line p-3">
          <h3 className="mb-2 text-[13px] font-semibold text-ink">Measured from your plan</h3>
          <dl className="mb-2 grid grid-cols-[1fr_auto] gap-y-1 border-b border-line/60 pb-2 text-[12.5px]">
            <dt className="text-ink-soft">The whole {placeNoun(room)}</dt>
            <dd className="text-right font-medium tabular-nums text-ink">{sizes.areaM2.toFixed(2)} m²</dd>
            <dt className="text-ink-soft">Round the edge</dt>
            <dd className="text-right tabular-nums text-ink">{sizes.edgeM.toFixed(2)} m</dd>
            <dt className="text-ink-soft">Fences, walls and hedges, without gates</dt>
            <dd className="text-right tabular-nums text-ink">{sizes.boundaryM.toFixed(2)} m</dd>
          </dl>
          <Areas sizes={sizes} />
        </section>

        <div className="mb-3 mt-5">
          <h3 className="text-[13px] font-semibold text-ink">What to buy</h3>
          <p className="mt-0.5 text-[12px] leading-relaxed text-muted">
            Amounts marked <Tag>Estimate</Tag> allow for waste and usual depths, so check them with your supplier or builder. Type a price for one of anything to add it up. Your prices are used in every design.
          </p>
        </div>
        {GROUPS.map((g) => {
          const own = lines.filter((l) => l.group === g);
          return own.length ? (
            <section key={g} className="mb-4">
              <h4 className="label-caps mb-1">{g}</h4>
              <ul>
                {own.map((l) => (
                  <Row key={l.key} line={l} price={room.prices?.[l.key]} cost={lineCost(l, room.prices)?.amount} onPrice={(v) => setPrice(l.key, v)} />
                ))}
              </ul>
            </section>
          ) : null;
        })}
        <div className="border-t border-line pt-3" data-testid="garden-cost">
          <p className="flex items-baseline justify-between gap-3">
            <span className="text-[13px] text-ink-soft">{cost.unpriced ? "Estimate so far" : "Estimate"}</span>
            <span className="font-display text-[22px] font-medium tabular-nums text-ink">{costText(cost) ?? "No prices yet"}</span>
          </p>
          <p className="mt-0.5 text-[12px] text-muted">
            {cost.unpriced > 0 && cost.totals.length > 0 && `${cost.unpriced} ${cost.unpriced === 1 ? "line has" : "lines have"} no price yet. `}
            Labour, delivery and hire aren&rsquo;t included.
          </p>
        </div>
      </div>
    </Dialog>
  );
}

const Tag = ({ children }: { children: React.ReactNode }) => <span className="whitespace-nowrap rounded bg-panel px-1 py-px text-[10.5px] font-medium text-ink-soft">{children}</span>;

function Row({ line: l, price, cost, onPrice }: { line: QuantityLine; price?: number; cost?: number; onPrice: (v: number | null) => void }) {
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 border-b border-line/60 py-2.5 last:border-0 sm:grid-cols-[minmax(0,1fr)_auto_7.5rem_5rem]" data-testid="quantity-line" data-key={l.key}>
      <div className="min-w-0">
        <p className="text-[13px] font-medium leading-snug text-ink">{l.name}</p>
        <p className="text-[11.5px] leading-snug text-muted">
          {l.measured && <span className="tabular-nums">{exact(l.measured)} on the plan{l.how ? ". " : ""}</span>}
          {l.how}
        </p>
      </div>
      <p className="text-right">
        <span className="block whitespace-nowrap text-[13px] tabular-nums text-ink">{amount(l.order)}</span>
        {l.counted ? null : <Tag>Estimate</Tag>}
      </p>
      {l.own ? (
        <span className="text-[12px] text-muted sm:text-right">{formatPrice(l.own)} each</span>
      ) : (
        <PriceField name={l.name} unit={ONE[l.order.unit]} value={price} onCommit={onPrice} />
      )}
      <span className={cx("text-right text-[13px] tabular-nums", cost === undefined ? "text-muted" : "font-medium text-ink")}>{cost === undefined ? "" : formatPrice({ amount: Math.round(cost), currency: l.own?.currency ?? "GBP" })}</span>
    </li>
  );
}

/** What one costs. Empty means no price, which isn't the same as free. */
function PriceField({ name, unit, value, onCommit }: { name: string; unit: string; value?: number; onCommit: (v: number | null) => void }) {
  const [draft, setDraft] = React.useState<string | null>(null);
  const commit = () => {
    if (draft === null) return;
    const v = Number(draft.replace(/[£,\s]/g, ""));
    setDraft(null);
    if (draft.trim() === "") {
      if (value !== undefined) onCommit(null);
    } else if (Number.isFinite(v) && v >= 0 && v <= 1e6 && v !== value) onCommit(Math.round(v * 100) / 100);
  };
  return (
    <label className="flex items-center gap-1 text-[12px] text-muted">
      <span className="flex h-8 w-[4.75rem] items-center rounded-lg border border-line bg-surface px-2 focus-within:border-accent">
        £
        <input
          inputMode="decimal"
          aria-label={`Price of ${name}`}
          disabled={isViewOnly()}
          value={draft ?? (value === undefined ? "" : Number.isInteger(value) ? String(value) : value.toFixed(2))}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
          className="w-full min-w-0 bg-transparent pl-1 text-[13px] tabular-nums text-ink outline-none"
        />
      </span>
      <span className="whitespace-nowrap">{unit === "one" ? "each" : `a ${unit}`}</span>
    </label>
  );
}

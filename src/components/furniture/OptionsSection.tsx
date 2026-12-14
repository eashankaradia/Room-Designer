"use client";

import * as React from "react";
import { Check, ChevronLeft, ChevronRight, X } from "lucide-react";
import { Button, IconButton, Section, Select, cx } from "@/components/ui";
import { useProjectStore } from "@/lib/store/projectStore";
import { CATEGORY_META, PRESETS, placementFromPreset } from "@/lib/furniture/catalog";
import { placementFromProduct, formatPrice } from "@/lib/products/library";
import { addOption, keepOption, optionOf, removeOption, showOption } from "@/lib/designs";
import type { FurniturePlacement, Room } from "@/lib/types";

/** Pieces that can stand in for each other in one spot. */
const RELATED: Partial<Record<FurniturePlacement["category"], FurniturePlacement["category"][]>> = {
  tvUnit: ["tvUnit", "sideboard"],
  sideboard: ["sideboard", "tvUnit"],
  sofa: ["sofa", "armchair"],
  armchair: ["armchair", "sofa"],
  coffeeTable: ["coffeeTable", "sideTable"],
  sideTable: ["sideTable", "coffeeTable"],
};

/**
 * Compare several pieces in one spot: each option keeps the spot (back edge
 * and centre line), and cycling swaps what stands there.
 */
/** What can stand in this spot, and how to add one as an option. */
export function useOptionAdder(room: Room, piece: FurniturePlacement, set: (patch: Partial<FurniturePlacement>) => void, locked: boolean) {
  const products = useProjectStore((s) => s.products);
  const cats = RELATED[piece.category] ?? [piece.category];
  const byId = new Map(products.map((p) => [p.id, p]));
  const candidates = [
    ...products.filter((p) => cats.includes(p.category)).map((p) => ({ value: `product:${p.id}`, label: `${p.name}${p.price ? ` · ${formatPrice(p.price)}` : ""}`, group: "Your products" })),
    ...PRESETS.filter((p) => cats.includes(p.category)).map((p) => ({ value: `preset:${p.id}`, label: `${p.name} (${p.widthCm}×${p.depthCm})`, group: "Generic pieces" })),
  ];
  const add = (value: string) => {
    if (!value || locked) return;
    const [kind, id] = value.split(":");
    let source: FurniturePlacement | null = null;
    if (kind === "product") {
      const prod = byId.get(id);
      if (prod) source = placementFromProduct(prod, room);
    } else if (kind === "preset") {
      const pre = PRESETS.find((p) => p.id === id);
      if (pre) source = placementFromPreset(pre, room);
    } else if (kind === "copy") {
      source = { ...piece, name: `${piece.name} (variation)` };
    }
    if (!source) return;
    const { id: _ignored, ...option } = optionOf(source);
    void _ignored;
    set(addOption(piece, option));
  };
  return { candidates, add, byId, hasProducts: products.some((p) => cats.includes(p.category)) };
}

export function OptionsSection({ room, piece, set, locked }: { room: Room; piece: FurniturePlacement; set: (patch: Partial<FurniturePlacement>) => void; locked: boolean }) {
  const [adding, setAdding] = React.useState("");
  const { candidates, add: addRaw, byId, hasProducts } = useOptionAdder(room, piece, set, locked);
  const opts = piece.options ?? [];
  const index = piece.optionIndex ?? 0;
  const add = (value: string) => { addRaw(value); setAdding(""); };

  return (
    <Section title="Options to compare">
      <div className="space-y-2.5">
        {opts.length > 1 ? (
          <>
            <div className="flex items-center gap-1.5">
              <IconButton size="sm" label="Previous option" disabled={locked} onClick={() => set(showOption(piece, "prev"))}>
                <ChevronLeft className="h-4 w-4" />
              </IconButton>
              <span className="flex-1 text-center text-[12px] tabular-nums text-ink-soft">
                Option {index + 1} of {opts.length}
              </span>
              <IconButton size="sm" label="Next option" disabled={locked} onClick={() => set(showOption(piece, "next"))}>
                <ChevronRight className="h-4 w-4" />
              </IconButton>
            </div>
            <ul className="space-y-1" aria-label="Options for this spot">
              {opts.map((o, i) => {
                const price = o.productId ? byId.get(o.productId)?.price : undefined;
                const active = i === index;
                return (
                  <li key={o.id} className={cx("flex items-center gap-1 rounded-lg border px-2 py-1.5", active ? "border-accent bg-accent-soft/50" : "border-line")}>
                    <button className="min-w-0 flex-1 text-left" disabled={locked} onClick={() => set(showOption(piece, i))}>
                      <span className="block truncate text-[12.5px] font-medium text-ink">{active ? piece.name : o.name}</span>
                      <span className="block text-[11px] tabular-nums text-muted">
                        {Math.round(active ? piece.widthCm : o.widthCm)} × {Math.round(active ? piece.depthCm : o.depthCm)} × {Math.round(active ? piece.heightCm : o.heightCm)} cm
                        {price ? ` · ${formatPrice(price)}` : ""}
                      </span>
                    </button>
                    <IconButton size="sm" label={`Remove ${o.name} from the options`} disabled={locked} onClick={() => set(removeOption(piece, i))}>
                      <X className="h-3.5 w-3.5" />
                    </IconButton>
                  </li>
                );
              })}
            </ul>
            <Button size="sm" disabled={locked} onClick={() => set(keepOption(piece))}>
              <Check className="h-3.5 w-3.5" /> Keep this one, drop the others
            </Button>
          </>
        ) : (
          <p className="text-[11.5px] leading-relaxed text-muted">
            Try other {CATEGORY_META[piece.category].plural.toLowerCase()} in this exact spot and flick between them with the arrows on the toolbar.
          </p>
        )}
        <Select<string>
          ariaLabel="Add an option"
          value={adding}
          disabled={locked}
          onChange={add}
          placeholder="Add an option…"
          options={[{ value: "copy:", label: "A copy of this one, to change" }, ...candidates]}
        />
        {!hasProducts && <p className="text-[11px] text-muted">Add products in Furniture &amp; products to compare real pieces here.</p>}
      </div>
    </Section>
  );
}

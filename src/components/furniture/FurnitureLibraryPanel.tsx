"use client";

import * as React from "react";
import { Plus, Search } from "lucide-react";
import { Badge, Select, TextInput } from "@/components/ui";
import { CATEGORY_META, CATEGORY_ORDER, PRESETS, type FurniturePreset } from "@/lib/furniture/catalog";
import type { FurnitureCategory } from "@/lib/types";
import { FurnitureIcon } from "./FurnitureIcon";
import { useAddFurniture } from "./useAddFurniture";

/**
 * Phase 2 library: generic, dimension-driven pieces. Imported products from
 * retailer URLs join this library in Phase 3.
 */
export function FurnitureLibraryPanel() {
  const [query, setQuery] = React.useState("");
  const [category, setCategory] = React.useState<FurnitureCategory | "all">("all");
  const add = useAddFurniture();
  const q = query.trim().toLowerCase();
  const filtered = PRESETS.filter(
    (p) =>
      (category === "all" || p.category === category) &&
      (!q || p.name.toLowerCase().includes(q) || CATEGORY_META[p.category].label.toLowerCase().includes(q)),
  );
  const usedCategories = CATEGORY_ORDER.filter((c) => PRESETS.some((p) => p.category === c));

  return (
    <div className="p-4">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="label-caps">Furniture library</h2>
        <Badge>{filtered.length}</Badge>
      </div>
      <div className="relative mb-3">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
        <TextInput aria-label="Search furniture" placeholder="Search furniture" value={query} onChange={(e) => setQuery(e.target.value)} className="pl-8" />
      </div>
      <div className="mb-3">
        <Select<FurnitureCategory | "all">
          ariaLabel="Furniture type"
          value={category}
          onChange={setCategory}
          options={[
            { value: "all", label: `All types (${PRESETS.length})` },
            ...usedCategories.map((c) => ({ value: c, label: `${CATEGORY_META[c].plural} (${PRESETS.filter((p) => p.category === c).length})` })),
          ]}
        />
      </div>
      <p className="mb-3 text-[11.5px] leading-relaxed text-muted">
        Generic pieces drawn from their dimensions. They are approximate models, not manufacturers&apos; 3D files. Every size can be changed after placing.
      </p>
      {filtered.length === 0 ? (
        <p className="py-6 text-center text-[12.5px] text-muted">Nothing matches “{query}”.</p>
      ) : (
        <div className="space-y-3">
          {usedCategories
            .filter((c) => filtered.some((p) => p.category === c))
            .map((c) => (
              <div key={c}>
                {category === "all" && <h3 className="label-caps mb-1 px-1">{CATEGORY_META[c].plural}</h3>}
                <ul className="space-y-1">
                  {filtered
                    .filter((p) => p.category === c)
                    .map((p) => (
                      <li key={p.id}>
                        <PresetRow preset={p} onAdd={() => add(p)} />
                      </li>
                    ))}
                </ul>
              </div>
            ))}
        </div>
      )}
    </div>
  );
}

function PresetRow({ preset, onAdd }: { preset: FurniturePreset; onAdd: () => void }) {
  return (
    <button onClick={onAdd} className="group flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left hover:bg-panel" aria-label={`Add ${preset.name}`}>
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-line" style={{ background: `linear-gradient(135deg, ${preset.color} 0 60%, ${preset.accentColor} 60%)` }}>
        <span className="flex h-6 w-6 items-center justify-center rounded bg-surface/85">
          <FurnitureIcon category={preset.category} params={preset.params} className="h-3.5 w-3.5 text-ink-soft" />
        </span>
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[12.5px] text-ink">{preset.name}</span>
        <span className="block text-[11px] tabular-nums text-muted">
          {preset.widthCm} × {preset.depthCm} × {preset.heightCm} cm
        </span>
      </span>
      <Plus className="h-3.5 w-3.5 text-muted opacity-0 transition-opacity group-hover:opacity-100" />
    </button>
  );
}

"use client";

import * as React from "react";
import { Plus, Search } from "lucide-react";
import { Badge, Select, TextInput } from "@/components/ui";
import { CATEGORY_META, CATEGORY_ORDER, FURNITURE_PRESETS as PRESETS, type FurniturePreset } from "@/lib/furniture/catalog";
import type { FurnitureCategory } from "@/lib/types";
import { FurnitureIcon } from "./FurnitureIcon";
import { useProjectStore } from "@/lib/store/projectStore";
import { useUIStore } from "@/lib/store/uiStore";
import { defaultDressing } from "@/lib/defaults";
import { DRESSING_OPTIONS } from "@/components/room/WindowDressingEditor";
import type { ArchitecturalFeature, WindowDressingKind } from "@/lib/types";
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
        <h2 className="label-caps">Generic furniture</h2>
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
      <button
        type="button"
        onClick={() => useUIStore.getState().setKitchenDialog(true)}
        className="mb-3 flex w-full items-center gap-2.5 rounded-lg border border-line px-3 py-2 text-left hover:border-line-strong"
      >
        <FurnitureIcon category="kitchenBase" className="h-4 w-4 text-ink-soft" />
        <span>
          <span className="block text-[13px] font-medium text-ink">Fit a kitchen</span>
          <span className="block text-[11.5px] text-muted">Units, worktop, sink, hob and oven along a wall, or a peninsula</span>
        </span>
      </button>
      <WindowDressings />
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

type Glazed = Extract<ArchitecturalFeature, { type: "window" | "bayWindow" }>;

/** Blinds and curtains go on windows rather than in the room, so pick them per window here. */
function WindowDressings() {
  const room = useProjectStore((s) => s.rooms.find((r) => r.id === s.activeRoomId));
  const updateFeature = useProjectStore((s) => s.updateFeature);
  const select = useUIStore((s) => s.select);
  if (!room) return null;
  const windows = room.features.filter((f): f is Glazed => f.type === "window" || f.type === "bayWindow");
  if (windows.length === 0) return null;
  return (
    <details className="mb-3 rounded-lg border border-line" data-testid="window-dressings">
      <summary className="cursor-pointer px-2.5 py-2 text-[12.5px] font-medium text-ink">Blinds and curtains on your windows</summary>
      <div className="space-y-2 px-2.5 pb-2.5">
        {windows.map((w) => (
          <div key={w.id} className="flex items-center gap-2">
            <button className="min-w-0 flex-1 truncate text-left text-[12px] text-ink-soft hover:text-ink" onClick={() => select({ kind: "feature", id: w.id })} title="Select the window for colours and more">
              {w.label}
            </button>
            <div className="w-40 shrink-0">
              <Select<WindowDressingKind>
                ariaLabel={`Dressing for ${w.label}`}
                value={w.dressing?.kind ?? "none"}
                options={DRESSING_OPTIONS}
                onChange={(k) => updateFeature(room.id, w.id, { dressing: k === "none" ? undefined : defaultDressing(k, w.dressing) })}
              />
            </div>
          </div>
        ))}
        <p className="text-[11px] text-muted">Tap a window&apos;s name for colours, a blind behind curtains, and how far they&apos;re closed.</p>
      </div>
    </details>
  );
}

"use client";

import * as React from "react";
import { ColorField, FieldLabel, NumberField, Segmented, cx } from "@/components/ui";
import type { PaintSheen, WallFinish, WallFinishKind } from "@/lib/types";
import { DECORATIVE, DEFAULT_UPPER_COLOR, PANELLING, SHEENS, WALLPAPERS, type PatternDef } from "@/lib/materials/walls";

const thumbCache = new Map<string, string>();

/** A swatch of a pattern showing `spanCm` of it at true relative scale. */
export function PatternThumb({ def, finish, spanCm = 80, className }: { def: PatternDef<string>; finish: WallFinish; spanCm?: number; className?: string }) {
  const key = [def.id, finish.color, finish.patternColor ?? def.defaultPattern, spanCm].join("|");
  const [url, setUrl] = React.useState<string | null>(() => thumbCache.get(key) ?? null);
  React.useEffect(() => {
    const cached = thumbCache.get(key);
    if (cached) return setUrl(cached);
    const size = 120;
    const ppc = size / spanCm;
    const tileH = def.tileHCm || spanCm * 1.2;
    const tile = document.createElement("canvas");
    tile.width = Math.max(4, Math.round(def.tileWCm * ppc));
    tile.height = Math.max(4, Math.round(tileH * ppc));
    def.draw(tile.getContext("2d")!, tile.width, tile.height, ppc, { ...finish, patternColor: finish.patternColor ?? def.defaultPattern });
    const c = document.createElement("canvas");
    c.width = c.height = size;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = ctx.createPattern(tile, "repeat")!;
    ctx.fillRect(0, 0, size, size);
    const data = c.toDataURL("image/jpeg", 0.85);
    thumbCache.set(key, data);
    setUrl(data);
  }, [key, def, finish, spanCm]);
  return <div className={cx("bg-cover bg-center", className)} style={{ backgroundColor: finish.color, backgroundImage: url ? `url(${url})` : undefined }} />;
}

function PatternGrid<Id extends string>({ defs, value, finish, onPick, label }: { defs: PatternDef<Id>[]; value: Id | undefined; finish: WallFinish; onPick: (id: Id) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="grid grid-cols-3 gap-1.5">
      {defs.map((d) => {
        const active = (value ?? defs[0].id) === d.id;
        return (
          <button
            key={d.id}
            role="radio"
            aria-checked={active}
            onClick={() => onPick(d.id)}
            className={cx("overflow-hidden rounded-lg border text-left transition-all", active ? "border-accent ring-2 ring-accent/25" : "border-line hover:border-line-strong")}
          >
            <PatternThumb def={d} finish={finish} className="aspect-square w-full" />
            <span className="block truncate px-1.5 py-1 text-[10.5px] font-medium text-ink">{d.name}</span>
          </button>
        );
      })}
    </div>
  );
}

const KIND_OPTIONS: Array<{ value: WallFinishKind; label: string }> = [
  { value: "paint", label: "Paint" },
  { value: "wallpaper", label: "Wallpaper" },
  { value: "panelling", label: "Panelling" },
  { value: "decorative", label: "Plaster & tile" },
];

const SHEEN_OPTIONS = (Object.keys(SHEENS) as PaintSheen[]).map((s) => ({ value: s, label: SHEENS[s].label }));

/** Edits one wall finish. Every control changes something visible in 3D. */
export function WallFinishEditor({ finish, onChange, ceilingCm }: { finish: WallFinish; onChange: (f: WallFinish) => void; ceilingCm: number }) {
  const kind = finish.kind ?? "paint";
  const set = (patch: Partial<WallFinish>) => onChange({ ...finish, ...patch });
  const setKind = (k: WallFinishKind) => {
    const next: WallFinish = { ...finish, kind: k };
    if (k === "wallpaper" && !next.wallpaper) next.wallpaper = "stripe";
    if (k === "panelling") {
      next.panelling ??= "shaker";
      next.panelHeightCm ??= Math.min(90, Math.round(ceilingCm * 0.4));
    }
    if (k === "decorative" && !next.decorative) next.decorative = "limewash";
    if (k !== kind) next.patternColor = undefined;
    onChange(next);
  };
  const height = finish.panelHeightCm ?? 0;
  const fullHeight = height <= 0 || height >= ceilingCm;
  const decorative = DECORATIVE.find((d) => d.id === (finish.decorative ?? "limewash"));
  const usesPatternColour = kind === "wallpaper" || (kind === "decorative" && (finish.decorative === "brick" || finish.decorative === "metroTile")) || (kind === "panelling" && finish.panelling === "slatted");
  const patternLabel = kind === "wallpaper" ? "Pattern colour" : kind === "panelling" ? "Gap colour" : finish.decorative === "brick" ? "Mortar" : "Grout";
  const groundLabel = kind === "paint" ? "Colour" : kind === "wallpaper" ? "Background" : kind === "panelling" ? "Panelling colour" : finish.decorative === "brick" ? "Brick colour" : finish.decorative === "metroTile" ? "Tile colour" : "Colour";
  const defaultPattern =
    kind === "wallpaper" ? WALLPAPERS.find((d) => d.id === finish.wallpaper)?.defaultPattern : kind === "panelling" ? PANELLING.find((d) => d.id === finish.panelling)?.defaultPattern : decorative?.defaultPattern;

  return (
    <div className="space-y-3.5">
      <Segmented<WallFinishKind> ariaLabel="Finish type" value={kind} onChange={setKind} options={KIND_OPTIONS} />
      {kind === "wallpaper" && <PatternGrid label="Wallpaper pattern" defs={WALLPAPERS} value={finish.wallpaper} finish={finish} onPick={(wallpaper) => set({ wallpaper })} />}
      {kind === "panelling" && <PatternGrid label="Panelling style" defs={PANELLING} value={finish.panelling} finish={finish} onPick={(panelling) => set({ panelling })} />}
      {kind === "decorative" && <PatternGrid label="Decorative finish" defs={DECORATIVE} value={finish.decorative} finish={finish} onPick={(decorative) => set({ decorative, patternColor: undefined })} />}
      <ColorField label={groundLabel} value={finish.color} onChange={(color) => set({ color })} />
      {usesPatternColour && <ColorField label={patternLabel} value={finish.patternColor ?? defaultPattern ?? "#999999"} onChange={(patternColor) => set({ patternColor })} />}
      {(kind === "paint" || kind === "panelling") && (
        <div>
          <FieldLabel>Sheen</FieldLabel>
          <Segmented<PaintSheen> ariaLabel="Sheen" value={finish.sheen ?? (kind === "panelling" ? "eggshell" : "matt")} onChange={(sheen) => set({ sheen })} options={SHEEN_OPTIONS} />
        </div>
      )}
      {kind === "panelling" && (
        <>
          <div>
            <FieldLabel>Height</FieldLabel>
            <Segmented<string>
              ariaLabel="Panelling height"
              value={fullHeight ? "full" : height === 90 ? "dado" : height === 120 ? "half" : "custom"}
              onChange={(v) => set({ panelHeightCm: v === "full" ? 0 : v === "dado" ? 90 : v === "half" ? 120 : Math.min(150, ceilingCm - 20) })}
              options={[
                { value: "dado", label: "Dado 90" },
                { value: "half", label: "120" },
                { value: "full", label: "Full" },
                { value: "custom", label: "Custom" },
              ]}
            />
          </div>
          {!fullHeight && (
            <NumberField label="Panelling height" value={height} min={20} max={ceilingCm - 5} onCommit={(panelHeightCm) => set({ panelHeightCm })} hint="from the floor" />
          )}
          {!fullHeight && <ColorField label="Wall above" value={finish.upperColor ?? DEFAULT_UPPER_COLOR} onChange={(upperColor) => set({ upperColor })} />}
        </>
      )}
    </div>
  );
}

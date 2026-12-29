"use client";

import * as React from "react";
import { ColorField, FieldLabel, NumberField, Segmented, cx } from "@/components/ui";
import type { PaintSheen, WallFinish, WallFinishKind } from "@/lib/types";
import { DECORATIVE, DEFAULT_UPPER_COLOR, PANELLING, SHEENS, WALLPAPERS, panelSpan, panelSplit, type PatternDef } from "@/lib/materials/walls";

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

/** Edits one wall finish. Every control changes something visible in 3D. The house's outside walls are one finish from top to bottom. */
export function WallFinishEditor({ finish, onChange, ceilingCm, wallCm, outside = false }: { finish: WallFinish; onChange: (f: WallFinish) => void; ceilingCm: number; /** The wall's length; left out when the finish is for every wall. */ wallCm?: number; outside?: boolean }) {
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
  const decorative = DECORATIVE.find((d) => d.id === (finish.decorative ?? "limewash"));
  const usesPatternColour = kind === "wallpaper" || (kind === "decorative" && (finish.decorative === "brick" || finish.decorative === "metroTile")) || (kind === "panelling" && finish.panelling === "slatted");
  const patternLabel = kind === "wallpaper" ? "Pattern colour" : kind === "panelling" ? "Gap colour" : finish.decorative === "brick" ? "Mortar" : "Grout";
  const groundLabel = kind === "paint" ? "Colour" : kind === "wallpaper" ? "Background" : kind === "panelling" ? "Panelling colour" : finish.decorative === "brick" ? "Brick colour" : finish.decorative === "metroTile" ? "Tile colour" : "Colour";
  const defaultPattern =
    kind === "wallpaper" ? WALLPAPERS.find((d) => d.id === finish.wallpaper)?.defaultPattern : kind === "panelling" ? PANELLING.find((d) => d.id === finish.panelling)?.defaultPattern : decorative?.defaultPattern;

  const partHeight = panelSplit(finish, ceilingCm) !== null && !(outside && kind === "decorative");
  const partWidth = !outside && panelSpan(finish, wallCm ?? Infinity) !== null;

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
      {kind === "panelling" && <HeightFields what="Panelling" height={finish.panelHeightCm ?? 0} half={120} ceilingCm={ceilingCm} onHeight={(panelHeightCm) => set({ panelHeightCm })} />}
      {kind === "panelling" && !outside && <WidthFields finish={finish} wallCm={wallCm} set={set} />}
      {kind === "decorative" && !outside && (
        <HeightFields
          what={decorative?.id === "metroTile" ? "Tile" : decorative?.id === "brick" ? "Brick" : "Plaster"}
          height={finish.decorativeHeightCm ?? 0}
          half={Math.round(ceilingCm / 2)}
          halfLabel="Halfway"
          ceilingCm={ceilingCm}
          onHeight={(decorativeHeightCm) => set({ decorativeHeightCm })}
        />
      )}
      {(partHeight || partWidth) && <ColorField label={partHeight && partWidth ? "Wall around" : partWidth ? "Wall beside" : "Wall above"} value={finish.upperColor ?? DEFAULT_UPPER_COLOR} onChange={(upperColor) => set({ upperColor })} />}
    </div>
  );
}

/** How far up the wall a finish goes. A height of 0 is floor to ceiling. */
function HeightFields({ what, height, half, halfLabel = String(half), ceilingCm, onHeight }: { what: string; height: number; half: number; halfLabel?: string; ceilingCm: number; onHeight: (cm: number) => void }) {
  const full = height <= 0 || height >= ceilingCm;
  return (
    <>
      <div>
        <FieldLabel>Height</FieldLabel>
        <Segmented<string>
          ariaLabel={`${what} height`}
          value={full ? "full" : height === 90 ? "dado" : height === half ? "half" : "custom"}
          onChange={(v) => onHeight(v === "full" ? 0 : v === "dado" ? 90 : v === "half" ? half : Math.min(half + 30, ceilingCm - 20))}
          options={[
            { value: "dado", label: "Dado 90" },
            { value: "half", label: halfLabel },
            { value: "full", label: "Full" },
            { value: "custom", label: "Custom" },
          ]}
        />
      </div>
      {!full && <NumberField label={`${what} height`} value={height} min={20} max={ceilingCm - 5} onCommit={onHeight} hint="from the floor" />}
    </>
  );
}

/** How far along the wall panelling runs, and where it sits. A width of 0 is the whole wall. */
function WidthFields({ finish, wallCm, set }: { finish: WallFinish; wallCm?: number; set: (patch: Partial<WallFinish>) => void }) {
  const width = finish.panelWidthCm ?? 0;
  const full = panelSpan(finish, wallCm ?? Infinity) === null;
  const half = wallCm === undefined ? null : Math.round(wallCm / 2);
  const place = finish.panelPlace ?? "centre";
  const spare = wallCm === undefined ? 1000 : Math.floor(wallCm - width);
  return (
    <>
      <div>
        <FieldLabel>Width</FieldLabel>
        <Segmented<string>
          ariaLabel="Panelling width"
          value={full ? "full" : width === half ? "half" : "custom"}
          onChange={(v) => set({ panelWidthCm: v === "full" ? 0 : v === "half" ? half! : half === null ? 150 : Math.max(20, Math.min(150, half - 10)) })}
          options={[...(half === null ? [] : [{ value: "half", label: "Half" }]), { value: "full", label: "Full" }, { value: "custom", label: "Custom" }]}
        />
      </div>
      {!full && (
        <>
          <NumberField label="Panelling width" value={width} min={20} max={wallCm === undefined ? 2000 : Math.floor(wallCm)} onCommit={(panelWidthCm) => set({ panelWidthCm })} hint="along the wall" />
          <div>
            <FieldLabel>Position</FieldLabel>
            <Segmented<NonNullable<WallFinish["panelPlace"]>>
              ariaLabel="Panelling position"
              value={place}
              onChange={(panelPlace) => {
                const from = wallCm === undefined ? 0 : Math.round(panelSpan(finish, wallCm)![0]);
                set(panelPlace === "custom" ? { panelPlace, panelFromCm: from } : { panelPlace });
              }}
              options={[
                { value: "left", label: "Left" },
                { value: "centre", label: "Middle" },
                { value: "right", label: "Right" },
                { value: "custom", label: "Custom" },
              ]}
            />
          </div>
          {place === "custom" && <NumberField label="From left corner" value={Math.min(spare, finish.panelFromCm ?? 0)} min={0} max={spare} onCommit={(panelFromCm) => set({ panelFromCm })} hint="facing the wall" />}
        </>
      )}
    </>
  );
}

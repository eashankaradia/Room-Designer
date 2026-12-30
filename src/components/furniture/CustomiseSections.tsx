"use client";

import * as React from "react";
import { ChevronDown, Copy, Shuffle } from "lucide-react";
import { Button, ColorField, FieldLabel, Section, Segmented, cx } from "@/components/ui";
import { CATEGORY_META } from "@/lib/furniture/catalog";
import { copyFronts, otherStorage } from "@/lib/furniture/fronts";
import { LOOKS, alike, applyLook, copyLook, currentLook, hasLooks, isCloth, lookColours } from "@/lib/furniture/looks";
import { partLook, partsOf, setPart } from "@/lib/furniture/parts";
import { showsLikely } from "@/lib/materials/likely";
import { POLISHES, surfaceFinish, takesPolish } from "@/lib/materials/surfaces";
import { useProjectStore } from "@/lib/store/projectStore";
import type { FurniturePlacement, PartId, PartLook, Polish, ProceduralParams, Room, SurfaceFinishId } from "@/lib/types";
import { FinishSelect, finishName } from "./FinishSelect";

type Set = (patch: Partial<FurniturePlacement>) => void;

/** Ready-made looks, one tap each, and a way to make the rest of the room's chairs (or whatever it is) match. */
export function LooksSection({ room, f, set, locked }: { room: Room; f: FurniturePlacement; set: Set; locked: boolean }) {
  const fits = hasLooks(f);
  const others = alike(f, room.furniture);
  const storage = otherStorage(f, room.furniture);
  if (!fits && !others.length && !storage.length) return null;
  const now = currentLook(f);
  const shuffle = () => {
    const rest = LOOKS.filter((l) => l.id !== now);
    set(applyLook(f, rest[Math.floor(Math.random() * rest.length)]));
  };
  const meta = CATEGORY_META[f.category];
  return (
    <Section title="Ready-made looks">
      {fits && (
        <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="Ready-made looks" data-testid="looks">
          {LOOKS.map((l) => (
            <button
              key={l.id}
              disabled={locked}
              aria-pressed={now === l.id}
              onClick={() => set(applyLook(f, l))}
              className={cx("flex h-9 items-center gap-2 rounded-lg border px-2 text-left text-[12px] font-medium disabled:opacity-40", now === l.id ? "border-accent bg-accent-soft/50 text-ink" : "border-line text-ink-soft hover:border-line-strong")}
            >
              <span className="flex shrink-0" aria-hidden>
                {lookColours(f, l).map((c, i) => (
                  <span key={i} className={cx("h-4 w-4 rounded-full border border-black/15", i > 0 && "-ml-1.5")} style={{ background: c }} />
                ))}
              </span>
              {l.label}
            </button>
          ))}
        </div>
      )}
      <div className={cx("flex flex-wrap gap-1.5", fits && "mt-2")}>
        {fits && (
          <Button size="sm" disabled={locked} onClick={shuffle}>
            <Shuffle className="h-3.5 w-3.5" /> Surprise me
          </Button>
        )}
        {others.length > 0 && (
          <Button size="sm" disabled={locked} title="Give them this one's colours, materials and design. Sizes stay as they are." onClick={() => useProjectStore.getState().updateFurnitureMany(room.id, Object.fromEntries(others.map((o) => [o.id, copyLook(f, o)])))}>
            <Copy className="h-3.5 w-3.5" /> Match the other {others.length === 1 ? meta.label.toLowerCase() : `${others.length} ${meta.plural.toLowerCase()}`}
          </Button>
        )}
        {storage.length > 0 && (
          <Button size="sm" disabled={locked} title="Give every cupboard, wardrobe and drawer unit in the room this one's door style and handles. Their colours stay as they are, unless you coloured this one's doors separately." onClick={() => useProjectStore.getState().updateFurnitureMany(room.id, Object.fromEntries(storage.map((o) => [o.id, { params: copyFronts(f, o) }])))}>
            <Copy className="h-3.5 w-3.5" /> Same doors and handles on all storage
          </Button>
        )}
      </div>
    </Section>
  );
}

/** A material, how shiny it is where it can be, and a colour: the same three for the whole piece and for each part of it. */
function MaterialFields({ label, look, onChange, cloth, comes, locked, nearby, plainOnly }: { label: string; look: PartLook; onChange: (look: PartLook) => void; cloth: boolean; comes: boolean; locked: boolean; nearby: string[]; plainOnly?: boolean }) {
  const shines = (id: SurfaceFinishId | undefined) => takesPolish(id) && !(cloth && (!id || id === "plain"));
  return (
    <div className="space-y-3">
      {!plainOnly && (
        <FinishSelect
          label={`${label} material`}
          value={look.finish}
          comes={comes}
          disabled={locked}
          onChange={(id) => {
            const next = surfaceFinish(id);
            // woods, metals and stones bring their own colour; cloth keeps the one it has
            onChange({ color: next.swatch && next.group !== "Fabric" ? next.swatch : look.color, finish: id, polish: shines(id) ? look.polish : undefined });
          }}
        />
      )}
      {!plainOnly && shines(look.finish) && (
        <div>
          <FieldLabel>Shine</FieldLabel>
          <Segmented<Polish | "own"> ariaLabel={`${label} shine`} value={look.polish ?? "own"} onChange={(v) => !locked && onChange({ color: look.color, finish: look.finish, polish: v === "own" ? undefined : v })} options={[{ value: "own", label: "Natural" }, ...POLISHES]} />
        </div>
      )}
      <ColorField label={`${label} colour`} value={look.color} disabled={locked} onChange={(color) => onChange({ color, finish: look.finish, polish: look.polish })} palette="items" nearby={nearby} />
    </div>
  );
}

/** Parts that are cloth whatever the rest of the piece is. */
const CLOTH_PARTS: ReadonlySet<PartId> = new Set<PartId>(["cushions", "scatter", "throw"]);

/**
 * What a piece is made of: its main material, its second one, then every part
 * that can differ, one line each until tapped. The same list for every kind of piece.
 */
export function MaterialsEditor({ f, set, setParams, locked, nearby, labels, plainMain, hideAccent }: {
  f: FurniturePlacement;
  set: Set;
  setParams: (p: Partial<ProceduralParams>) => void;
  locked: boolean;
  nearby: string[];
  labels: { main: string; accent: string };
  /** The main material has a look of its own: only its colour changes. */
  plainMain?: boolean;
  hideAccent?: boolean;
}) {
  const [open, setOpen] = React.useState<PartId | "main" | "accent" | null>("main");
  const comes = showsLikely(f.category) || f.params.decor === "throw";
  const row = (id: PartId | "main" | "accent", name: string, look: PartLook, note: string, body: React.ReactNode) => (
    <div key={id}>
      <button type="button" aria-expanded={open === id} onClick={() => setOpen(open === id ? null : id)} className="flex min-h-11 w-full items-center gap-2.5 px-2.5 py-2 text-left text-[12.5px] text-ink">
        <span aria-hidden className="h-5 w-5 shrink-0 rounded-md border border-black/15" style={{ background: look.color }} />
        <span className="min-w-0 flex-1">{name}</span>
        <span className="shrink-0 text-[11px] text-muted">{note}</span>
        <ChevronDown className={cx("h-3.5 w-3.5 shrink-0 text-muted transition-transform", open === id && "rotate-180")} />
      </button>
      {open === id && <div className="space-y-3 border-t border-line px-2.5 py-3">{body}</div>}
    </div>
  );
  const named = (l: PartLook) => finishName(l.finish, comes) + (l.polish ? `, ${l.polish}` : "");
  // "Main finish" and "Field colour" are said as "Main material", "Field colour"
  const [mainName, accentName] = [labels.main, labels.accent].map((l) => l.replace(/ (finish|colour)$/i, ""));
  const main: PartLook = { color: f.color, finish: f.finish?.main, polish: f.finish?.mainPolish };
  const accent: PartLook = { color: f.accentColor, finish: f.finish?.accent, polish: f.finish?.accentPolish };
  const shared = { locked, nearby, comes };
  return (
    <div data-testid="parts" className="divide-y divide-line rounded-lg border border-line">
      {row("main", mainName, main, plainMain ? "" : named(main), <MaterialFields {...shared} label={mainName} look={main} cloth={isCloth(f, "main")} plainOnly={plainMain} onChange={(l) => set({ color: l.color, finish: { ...f.finish, main: l.finish, mainPolish: l.polish } })} />)}
      {!hideAccent && row("accent", accentName, accent, named(accent), <MaterialFields {...shared} label={accentName} look={accent} cloth={isCloth(f, "accent")} onChange={(l) => set({ accentColor: l.color, finish: { ...f.finish, accent: l.finish, accentPolish: l.polish } })} />)}
      {partsOf(f).map((def) => {
        const look = partLook(f, def);
        const cloth = CLOTH_PARTS.has(def.id) || ((def.follows === "main" || def.follows === "accent") && isCloth(f, def.follows));
        return row(
          def.id,
          def.label,
          look,
          look.own ? named(look) : "Matching",
          <>
            <MaterialFields {...shared} label={def.label} look={look} cloth={cloth} onChange={(l) => setParams(setPart(f.params, def.id, l))} />
            {look.own && (
              <Button size="sm" disabled={locked} onClick={() => setParams(setPart(f.params, def.id, null))}>
                Match the piece again
              </Button>
            )}
          </>,
        );
      })}
    </div>
  );
}

"use client";

import * as React from "react";
import { ChevronDown, Copy, Shuffle } from "lucide-react";
import { Button, ColorField, Section, cx } from "@/components/ui";
import { CATEGORY_META } from "@/lib/furniture/catalog";
import { copyFronts, otherStorage } from "@/lib/furniture/fronts";
import { LOOKS, alike, applyLook, copyLook, currentLook, hasLooks, lookColours } from "@/lib/furniture/looks";
import { partLook, partsOf, setPart } from "@/lib/furniture/parts";
import { surfaceFinish } from "@/lib/materials/surfaces";
import { useProjectStore } from "@/lib/store/projectStore";
import type { FurniturePlacement, PartId, ProceduralParams, Room } from "@/lib/types";
import { FinishSelect } from "./FinishSelect";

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

/** Each part's own colour and material, folded to one line until tapped. */
export function PartsEditor({ f, setParams, locked, nearby }: { f: FurniturePlacement; setParams: (p: Partial<ProceduralParams>) => void; locked: boolean; nearby: string[] }) {
  const [open, setOpen] = React.useState<PartId | null>(null);
  const parts = partsOf(f);
  if (!parts.length) return null;
  return (
    <div data-testid="parts">
      <p className="mb-1.5 text-[12px] font-medium text-ink-soft">Colour each part</p>
      <div className="divide-y divide-line rounded-lg border border-line">
        {parts.map((def) => {
          const look = partLook(f, def);
          const shown = open === def.id;
          const finish = surfaceFinish(look.finish);
          return (
            <div key={def.id}>
              <button type="button" aria-expanded={shown} onClick={() => setOpen(shown ? null : def.id)} className="flex min-h-10 w-full items-center gap-2.5 px-2.5 py-2 text-left text-[12.5px] text-ink">
                <span aria-hidden className="h-5 w-5 shrink-0 rounded-md border border-black/15" style={{ background: look.color }} />
                <span className="min-w-0 flex-1 truncate">{def.label}</span>
                <span className="text-[11px] text-muted">{look.own ? (finish.id === "plain" ? "Own colour" : finish.name) : "Matching"}</span>
                <ChevronDown className={cx("h-3.5 w-3.5 shrink-0 text-muted transition-transform", shown && "rotate-180")} />
              </button>
              {shown && (
                <div className="space-y-3 border-t border-line px-2.5 py-3">
                  <FinishSelect
                    label={`${def.label} material`}
                    value={look.finish}
                    disabled={locked}
                    onChange={(id) => {
                      const next = surfaceFinish(id);
                      setParams(setPart(f.params, def.id, { color: next.swatch && next.group !== "Fabric" ? next.swatch : look.color, finish: id }));
                    }}
                  />
                  <ColorField label={`${def.label} colour`} value={look.color} disabled={locked} onChange={(color) => setParams(setPart(f.params, def.id, { color, finish: look.finish }))} palette="items" nearby={nearby} />
                  {look.own && (
                    <Button size="sm" disabled={locked} onClick={() => setParams(setPart(f.params, def.id, null))}>
                      Match the piece again
                    </Button>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

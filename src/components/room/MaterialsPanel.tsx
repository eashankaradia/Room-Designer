"use client";

import * as React from "react";
import { RotateCcw } from "lucide-react";
import { ColorField, IconButton, Section, cx } from "@/components/ui";
import { useActiveRoom, useProjectStore } from "@/lib/store/projectStore";
import { FLOOR_MATERIALS, type FloorMaterialDef } from "@/lib/materials/floors";
import { WALL_SIDES, type WallSide } from "@/lib/types";

const thumbCache = new Map<string, string>();
function useThumbnail(def: FloorMaterialDef) {
  const [url, setUrl] = React.useState<string | null>(() => thumbCache.get(def.id) ?? null);
  React.useEffect(() => {
    if (thumbCache.has(def.id)) return;
    const size = 160;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    // Thumbnails show 100 cm of the material (at true relative scale).
    const pxPerCm = size / 100;
    const big = document.createElement("canvas");
    const tileSize = Math.ceil(def.tileCm * pxPerCm);
    big.width = big.height = tileSize;
    def.draw(big.getContext("2d")!, tileSize, pxPerCm);
    if (def.rotation) {
      ctx.translate(size / 2, size / 2);
      ctx.rotate(def.rotation);
      ctx.translate(-size, -size);
      ctx.fillStyle = ctx.createPattern(big, "repeat")!;
      ctx.fillRect(0, 0, size * 2, size * 2);
    } else {
      ctx.fillStyle = ctx.createPattern(big, "repeat")!;
      ctx.fillRect(0, 0, size, size);
    }
    const data = canvas.toDataURL("image/jpeg", 0.85);
    thumbCache.set(def.id, data);
    setUrl(data);
  }, [def]);
  return url;
}

function MaterialTile({ def, active, onClick }: { def: FloorMaterialDef; active: boolean; onClick: () => void }) {
  const url = useThumbnail(def);
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      className={cx("group overflow-hidden rounded-lg border text-left transition-all", active ? "border-accent ring-2 ring-accent/25" : "border-line hover:border-line-strong")}
    >
      <div className="aspect-[4/3] w-full bg-cover bg-center" style={{ backgroundColor: def.swatch, backgroundImage: url ? `url(${url})` : undefined }} />
      <div className="px-2 py-1.5 text-[11.5px] font-medium text-ink">{def.name}</div>
    </button>
  );
}

export function MaterialsPanel() {
  const room = useActiveRoom();
  const updateRoom = useProjectStore((s) => s.updateRoom);
  const setWallColor = useProjectStore((s) => s.setWallColor);
  if (!room) return <p className="p-4 text-[12.5px] text-muted">Create or open a room to edit its finishes.</p>;
  const groups = Array.from(new Set(FLOOR_MATERIALS.map((m) => m.group)));
  return (
    <div>
      <Section title="Flooring">
        {groups.map((g) => (
          <div key={g} className="mb-3 last:mb-0">
            <p className="mb-1.5 text-[11.5px] text-muted">{g}</p>
            <div className="grid grid-cols-3 gap-2">
              {FLOOR_MATERIALS.filter((m) => m.group === g).map((m) => (
                <MaterialTile key={m.id} def={m} active={room.floorMaterial === m.id} onClick={() => updateRoom(room.id, { floorMaterial: m.id })} />
              ))}
            </div>
          </div>
        ))}
      </Section>
      <Section title="Walls">
        <ColorField label="All walls" value={room.wallColor} onChange={(c) => updateRoom(room.id, { wallColor: c })} />
        <p className="mb-2 mt-4 text-[11.5px] text-muted">Individual walls</p>
        <div className="space-y-1.5">
          {WALL_SIDES.map((w) => (
            <WallColorRow key={w} wall={w} color={room.wallFinishes[w]?.color} fallback={room.wallColor} onChange={(c) => setWallColor(room.id, w, c)} />
          ))}
        </div>
      </Section>
      <Section title="Ceiling & joinery">
        <div className="space-y-4">
          <ColorField label="Ceiling" value={room.ceilingColor} onChange={(c) => updateRoom(room.id, { ceilingColor: c })} />
          <ColorField label="Skirting, architraves & window boards" value={room.skirtingColor} onChange={(c) => updateRoom(room.id, { skirtingColor: c })} />
        </div>
      </Section>
    </div>
  );
}

function WallColorRow({ wall, color, fallback, onChange }: { wall: WallSide; color?: string; fallback: string; onChange: (c: string | null) => void }) {
  const value = color ?? fallback;
  return (
    <div className="flex items-center gap-2.5 rounded-lg border border-line bg-surface px-2.5 py-1.5">
      <label className="relative h-6 w-6 shrink-0 cursor-pointer overflow-hidden rounded border border-black/10" style={{ background: value }}>
        <input type="color" value={value} aria-label={`${wall} wall colour`} onChange={(e) => onChange(e.target.value)} className="absolute inset-0 cursor-pointer opacity-0" />
      </label>
      <span className="flex-1 text-[12.5px] capitalize text-ink">{wall} wall</span>
      {color ? (
        <IconButton size="sm" label="Use the room colour" onClick={() => onChange(null)}>
          <RotateCcw className="h-3.5 w-3.5" />
        </IconButton>
      ) : (
        <span className="text-[11px] text-muted">Room colour</span>
      )}
    </div>
  );
}

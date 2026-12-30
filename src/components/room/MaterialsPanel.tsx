"use client";

import { RoomContextBar } from "./RoomContextBar";

import * as React from "react";
import { RotateCcw, Save, Trash2 } from "lucide-react";
import { Badge, Button, ColorField, FieldLabel, IconButton, Section, Segmented, TextInput, cx } from "@/components/ui";
import { useActiveRoom, useProjectStore } from "@/lib/store/projectStore";
import { useUIStore } from "@/lib/store/uiStore";
import { isGarden } from "@/lib/garden/boundaries";
import { FLOOR_MATERIALS, floorsFor, type FloorMaterialDef } from "@/lib/materials/floors";
import { finishLabel, patternOf, resolveWallFinish } from "@/lib/materials/walls";
import { type BayWindowFeature, type MaterialScheme, type SkirtingProfile, type WallFinish, type WallId, type WindowFeature } from "@/lib/types";
import { wallLength } from "@/lib/geometry/room";
import { wallName, wallsOf } from "@/lib/geometry/shape";
import { PatternThumb, WallFinishEditor } from "./WallFinishEditor";
import { WindowDressingEditor } from "./WindowDressingEditor";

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
  const setWallFinish = useProjectStore((s) => s.setWallFinish);
  const updateFeature = useProjectStore((s) => s.updateFeature);
  const select = useUIStore((s) => s.select);
  const [openWall, setOpenWall] = React.useState<WallId | null>(null);
  if (!room) return <p className="p-4 text-[12.5px] text-muted">Create or open a room to edit its finishes.</p>;
  const garden = isGarden(room);
  const floors = floorsFor(garden);
  const groups = Array.from(new Set(floors.map((m) => m.group)));
  const windows = room.features.filter((f): f is WindowFeature | BayWindowFeature => f.type === "window" || f.type === "bayWindow");
  return (
    <div>
      <RoomContextBar what="Finishes" />
      {!garden && <SchemesSection roomId={room.id} />}
      <Section title={garden ? "Ground" : "Flooring"}>
        {groups.map((g) => (
          <div key={g} className="mb-3 last:mb-0">
            <p className="mb-1.5 text-[11.5px] text-muted">{g}</p>
            <div className="grid grid-cols-3 gap-2">
              {floors.filter((m) => m.group === g).map((m) => (
                <MaterialTile key={m.id} def={m} active={room.floorMaterial === m.id} onClick={() => updateRoom(room.id, { floorMaterial: m.id, floorLaying: undefined })} />
              ))}
            </div>
          </div>
        ))}
      </Section>
      {!garden && (
        <>
      <Section title="Walls">
        <p className="mb-2.5 text-[11.5px] text-muted">Every wall, unless it has its own finish below.</p>
        <WallFinishEditor finish={room.wallFinish} ceilingCm={room.ceilingHeightCm} onChange={(f) => setWallFinish(room.id, null, f)} />
        <p className="mb-2 mt-5 text-[11.5px] text-muted">Individual walls</p>
        <div className="space-y-1.5">
          {wallsOf(room).map(({ id: w, length }) => {
            const own = room.wallFinishes[w];
            const f = resolveWallFinish(room, w);
            const open = openWall === w;
            return (
              <div key={w} className="rounded-lg border border-line bg-surface">
                <div className="flex items-center gap-2.5 px-2.5 py-1.5">
                  <WallSwatch finish={f} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[12.5px] text-ink">{wallName(room, w)}</p>
                    <p className="truncate text-[11px] text-muted">{own ? finishLabel(own, room.ceilingHeightCm, length) : "Same as the room"}</p>
                  </div>
                  {own ? (
                    <>
                      <Button size="sm" variant="ghost" onClick={() => setOpenWall(open ? null : w)} aria-expanded={open}>
                        {open ? "Done" : "Edit"}
                      </Button>
                      <IconButton size="sm" label={`Use the room finish on the ${wallName(room, w).toLowerCase()}`} onClick={() => { setWallFinish(room.id, w, null); setOpenWall(null); }}>
                        <RotateCcw className="h-3.5 w-3.5" />
                      </IconButton>
                    </>
                  ) : (
                    <Button size="sm" variant="ghost" onClick={() => { setWallFinish(room.id, w, structuredClone(room.wallFinish)); setOpenWall(w); }}>
                      Customise
                    </Button>
                  )}
                </div>
                {own && open && (
                  <div className="border-t border-line p-2.5">
                    <WallFinishEditor finish={own} ceilingCm={room.ceilingHeightCm} wallCm={length} onChange={(nf) => setWallFinish(room.id, w, nf)} />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </Section>
      <Section title="Ceiling & joinery">
        <div className="space-y-4">
          <ColorField label="Ceiling" value={room.ceilingColor} onChange={(c) => updateRoom(room.id, { ceilingColor: c })} />
          <ColorField label="Skirting, architraves & window boards" value={room.skirtingColor} onChange={(c) => updateRoom(room.id, { skirtingColor: c })} />
          <div>
            <FieldLabel>Skirting profile</FieldLabel>
            <Segmented<SkirtingProfile>
              ariaLabel="Skirting profile"
              value={room.skirtingProfile}
              onChange={(skirtingProfile) => updateRoom(room.id, { skirtingProfile })}
              options={[
                { value: "square", label: "Square" },
                { value: "bullnose", label: "Bullnose" },
                { value: "ogee", label: "Ogee" },
              ]}
            />
          </div>
        </div>
      </Section>
      <Section title="Curtains & blinds" action={<Badge>{windows.length}</Badge>}>
        {windows.length === 0 ? (
          <p className="text-[12px] text-muted">Add a window to dress it with curtains or blinds.</p>
        ) : (
          <div className="space-y-3">
            {windows.map((wf) => (
              <div key={wf.id} className="rounded-lg border border-line p-2.5">
                <button onClick={() => select({ kind: "feature", id: wf.id })} className="mb-2 text-[12px] font-medium text-ink hover:underline">
                  {wf.label} <span className="font-normal capitalize text-muted">· {wf.wall} wall</span>
                </button>
                <WindowDressingEditor dressing={wf.dressing} spot={{ offsetCm: wf.offsetCm, widthCm: wf.widthCm, wallCm: wallLength(room, wf.wall), topCm: wf.elevationCm + wf.heightCm, ceilingCm: room.ceilingHeightCm }} onChange={(dressing) => updateFeature(room.id, wf.id, { dressing } as Partial<WindowFeature>)} />
              </div>
            ))}
          </div>
        )}
      </Section>
        </>
      )}
    </div>
  );
}

function WallSwatch({ finish }: { finish: WallFinish }) {
  const def = patternOf(finish);
  if (!def) return <span className="h-7 w-7 shrink-0 rounded border border-black/10" style={{ background: finish.color }} />;
  return <PatternThumb def={def} finish={finish} spanCm={60} className="h-7 w-7 shrink-0 rounded border border-black/10" />;
}

function SchemesSection({ roomId }: { roomId: string }) {
  const schemes = useProjectStore((s) => s.schemes);
  const saveScheme = useProjectStore((s) => s.saveScheme);
  const applyScheme = useProjectStore((s) => s.applyScheme);
  const renameScheme = useProjectStore((s) => s.renameScheme);
  const deleteScheme = useProjectStore((s) => s.deleteScheme);
  const [name, setName] = React.useState("");
  const [confirm, setConfirm] = React.useState<string | null>(null);
  const save = () => {
    saveScheme(roomId, name || `Scheme ${schemes.length + 1}`);
    setName("");
  };
  return (
    <Section title="Saved schemes" action={<Badge>{schemes.length}</Badge>}>
      <p className="mb-2 text-[11.5px] text-muted">Save this room&apos;s floor, walls, ceiling and joinery as a combination you can apply to any room. Furniture and dimensions are never changed.</p>
      <div className="flex gap-2">
        <TextInput aria-label="Scheme name" placeholder="Name, e.g. Warm neutrals" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && save()} />
        <Button size="sm" onClick={save}>
          <Save className="h-3.5 w-3.5" /> Save
        </Button>
      </div>
      {schemes.length > 0 && (
        <ul className="mt-3 space-y-1.5" data-testid="scheme-list">
          {schemes.map((sc) => (
            <li key={sc.id} className="flex items-center gap-2 rounded-lg border border-line bg-surface px-2 py-1.5">
              <SchemeSwatch scheme={sc} />
              <input
                aria-label="Scheme name"
                defaultValue={sc.name}
                onBlur={(e) => renameScheme(sc.id, e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
                className="min-w-0 flex-1 rounded bg-transparent px-1 text-[12.5px] text-ink outline-none focus:bg-panel"
              />
              <Button size="sm" variant="ghost" onClick={() => applyScheme(roomId, sc.id)}>
                Apply
              </Button>
              {confirm === sc.id ? (
                <Button size="sm" variant="danger" onClick={() => { deleteScheme(sc.id); setConfirm(null); }}>
                  Delete
                </Button>
              ) : (
                <IconButton size="sm" label={`Delete ${sc.name}`} onClick={() => setConfirm(sc.id)}>
                  <Trash2 className="h-3.5 w-3.5" />
                </IconButton>
              )}
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

function SchemeSwatch({ scheme }: { scheme: MaterialScheme }) {
  const floor = FLOOR_MATERIALS.find((m) => m.id === scheme.floorMaterial);
  return (
    <span className="flex h-7 w-7 shrink-0 flex-col overflow-hidden rounded border border-black/10" title={`${finishLabel(scheme.wallFinish)}, ${floor?.name ?? ""}`}>
      <span className="flex-[2]" style={{ background: scheme.wallFinish.color }} />
      <span className="flex-1" style={{ background: floor?.swatch }} />
    </span>
  );
}

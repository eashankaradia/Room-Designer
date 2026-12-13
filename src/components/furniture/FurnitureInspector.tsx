"use client";

import * as React from "react";
import { AlertTriangle, ArrowDownToLine, Copy, Crosshair, Info, Lock, PanelBottomClose, RotateCcw, RotateCw, Trash2, Unlock } from "lucide-react";
import { Badge, Button, ColorField, FieldLabel, IconButton, NumberField, Section, Segmented, Select, cx } from "@/components/ui";
import { useProjectStore } from "@/lib/store/projectStore";
import { useUIStore } from "@/lib/store/uiStore";
import { CATEGORY_META, CATEGORY_ORDER, FURNITURE_LIMITS } from "@/lib/furniture/catalog";
import { againstNearestWall, analyseLayout, round, wallClearances } from "@/lib/geometry/furniture";
import type { FurnitureCategory, FurniturePlacement, ProceduralParams, Room } from "@/lib/types";
import { NameInput, PanelHeader, Row, Stat } from "../layout/RightPanel";

const norm = (d: number) => Math.round((((d % 360) + 360) % 360) * 10) / 10;

export function FurnitureInspector({ room, item: f }: { room: Room; item: FurniturePlacement }) {
  const { updateFurniture, duplicateFurniture, deleteFurniture } = useProjectStore.getState();
  const select = useUIStore((s) => s.select);
  const set = (patch: Partial<FurniturePlacement>) => updateFurniture(room.id, f.id, patch);
  const setParams = (patch: Partial<ProceduralParams>) => set({ params: { ...f.params, ...patch } });
  const locked = !!f.locked;
  const issues = React.useMemo(() => analyseLayout(room).filter((i) => i.ids.includes(f.id)), [room, f.id]);
  const clear = wallClearances(f, room);
  const positive = (v: number) => (v <= 0 ? "Must be more than 0" : null);

  return (
    <div>
      <PanelHeader eyebrow={CATEGORY_META[f.category].label} title={f.name} onBack={() => select({ kind: "room" })}>
        <IconButton label={locked ? "Unlock" : "Lock in position"} active={locked} onClick={() => set({ locked: !locked })}>
          {locked ? <Lock className="h-4 w-4" /> : <Unlock className="h-4 w-4" />}
        </IconButton>
      </PanelHeader>

      <div className="mx-4 mt-4 flex gap-2 rounded-lg bg-panel px-3 py-2 text-[11.5px] text-ink-soft">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-taupe" />
        <span>
          <b className="font-semibold text-ink">Approximate model.</b> Generated from the dimensions below; it is not the manufacturer&apos;s 3D model.
        </span>
      </div>

      {issues.length > 0 && (
        <div className="space-y-1.5 px-4 pt-3">
          {issues.map((w, i) => (
            <div
              key={i}
              className={cx(
                "flex gap-2 rounded-lg px-3 py-2 text-[12px]",
                w.severity === "error" ? "bg-danger/8 text-danger" : w.severity === "warning" ? "bg-warn/10 text-[#8a6223]" : "bg-[#eef4f6] text-[#3f6878]",
              )}
            >
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{w.message}</span>
            </div>
          ))}
          <p className="text-[11px] text-muted">These are suggestions only. Nothing is moved for you.</p>
        </div>
      )}
      {locked && <p className="mx-4 mt-3 rounded-lg bg-panel px-3 py-2 text-[12px] text-ink-soft">Locked. Unlock to move, resize or delete.</p>}

      <Section title="General">
        <div className="space-y-3">
          <div>
            <FieldLabel>Name</FieldLabel>
            <NameInput value={f.name} disabled={locked} onCommit={(name) => set({ name })} />
          </div>
          <Select<FurnitureCategory>
            label="Category"
            value={f.category}
            disabled={locked}
            onChange={(category) => set({ category })}
            options={CATEGORY_ORDER.map((c) => ({ value: c, label: CATEGORY_META[c].label }))}
          />
        </div>
      </Section>

      <Section title="Dimensions">
        <div className="grid grid-cols-3 gap-2.5">
          <NumberField label="Width" value={f.widthCm} disabled={locked} {...FURNITURE_LIMITS.widthCm} validate={positive} onCommit={(widthCm) => set({ widthCm })} />
          <NumberField label="Depth" value={f.depthCm} disabled={locked} {...FURNITURE_LIMITS.depthCm} validate={positive} onCommit={(depthCm) => set({ depthCm })} />
          <NumberField label="Height" value={f.heightCm} disabled={locked} {...FURNITURE_LIMITS.heightCm} validate={positive} onCommit={(heightCm) => set({ heightCm })} />
        </div>
        <ShapeOptions f={f} setParams={setParams} locked={locked} />
      </Section>

      <Section title="Position">
        <div className="grid grid-cols-2 gap-3">
          <NumberField label="X (from west wall)" hint="centre" value={f.xCm} disabled={locked} min={-2000} max={7000} onCommit={(xCm) => set({ xCm })} />
          <NumberField label="Z (from north wall)" hint="centre" value={f.zCm} disabled={locked} min={-2000} max={7000} onCommit={(zCm) => set({ zCm })} />
          <NumberField label="Height off floor" value={f.elevationCm} disabled={locked} min={0} max={room.ceilingHeightCm} onCommit={(elevationCm) => set({ elevationCm })} />
          <NumberField label="Rotation" unit="°" value={f.rotationDeg} disabled={locked} min={-360} max={360} onCommit={(r) => set({ rotationDeg: norm(r) })} />
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          <Button size="sm" disabled={locked} onClick={() => set({ rotationDeg: norm(f.rotationDeg - 90) })}>
            <RotateCcw className="h-3.5 w-3.5" /> 90°
          </Button>
          <Button size="sm" disabled={locked} onClick={() => set({ rotationDeg: norm(f.rotationDeg + 90) })}>
            <RotateCw className="h-3.5 w-3.5" /> 90°
          </Button>
          <Button size="sm" disabled={locked} onClick={() => { const r = againstNearestWall(f, room); set({ xCm: round(r.xCm), zCm: round(r.zCm), rotationDeg: r.rotationDeg }); }}>
            <PanelBottomClose className="h-3.5 w-3.5" /> Against wall
          </Button>
          <Button size="sm" disabled={locked || f.elevationCm === 0} onClick={() => set({ elevationCm: 0 })}>
            <ArrowDownToLine className="h-3.5 w-3.5" /> To floor
          </Button>
          <Button size="sm" disabled={locked} onClick={() => set({ xCm: room.lengthCm / 2, zCm: room.widthCm / 2 })}>
            <Crosshair className="h-3.5 w-3.5" /> Centre
          </Button>
        </div>
        <p className="mb-1.5 mt-4 text-[11.5px] text-muted">Space to each wall</p>
        <dl className="grid grid-cols-4 gap-1 rounded-lg bg-panel px-2 py-2 text-center">
          {(["north", "east", "south", "west"] as const).map((w) => (
            <Stat key={w} label={w[0].toUpperCase() + w.slice(1)} value={`${Math.round(clear[w].distance)} cm`} />
          ))}
        </dl>
      </Section>

      <Section title="Colours">
        <div className="space-y-4">
          <ColorField label={mainLabel(f.category)} value={f.color} disabled={locked} onChange={(color) => set({ color })} />
          <ColorField label={accentLabel(f.category)} value={f.accentColor} disabled={locked} onChange={(accentColor) => set({ accentColor })} />
        </div>
      </Section>

      <div className="flex gap-2 px-4 py-4">
        <Button
          size="sm"
          onClick={() => {
            const id = duplicateFurniture(room.id, f.id);
            if (id) select({ kind: "furniture", id });
          }}
        >
          <Copy className="h-3.5 w-3.5" /> Duplicate
        </Button>
        <Button
          size="sm"
          variant="danger"
          disabled={locked}
          onClick={() => {
            deleteFurniture(room.id, f.id);
            select({ kind: "room" });
          }}
        >
          <Trash2 className="h-3.5 w-3.5" /> Delete
        </Button>
        <Badge tone="neutral">{f.modelKind === "procedural" ? "Generated" : f.modelKind}</Badge>
      </div>
    </div>
  );
}

function mainLabel(c: FurnitureCategory) {
  if (c === "sofa" || c === "armchair" || c === "bed" || c === "curtains") return "Fabric";
  if (c === "rug") return "Field colour";
  if (c === "plant") return "Foliage";
  if (c === "mirror") return "Frame";
  if (c === "lighting") return "Shade";
  return "Main finish";
}
function accentLabel(c: FurnitureCategory) {
  if (c === "rug") return "Border";
  if (c === "bed") return "Bedding";
  if (c === "plant") return "Pot";
  if (c === "lighting") return "Base & stand";
  if (c === "curtains") return "Pole";
  return "Legs, handles & frame";
}

function ShapeOptions({ f, setParams, locked }: { f: FurniturePlacement; setParams: (p: Partial<ProceduralParams>) => void; locked: boolean }) {
  const p = f.params;
  const guard = <T,>(fn: (v: T) => void) => (v: T) => !locked && fn(v);
  const rows: React.ReactNode[] = [];
  if (f.category === "sofa" || f.category === "armchair") {
    rows.push(
      <Row key="arms" label="Arms">
        <Segmented ariaLabel="Arms" value={p.arms ?? "both"} onChange={guard((arms) => setParams({ arms }))} options={[{ value: "both", label: "Both" }, { value: "left", label: "Left" }, { value: "right", label: "Right" }, { value: "none", label: "None" }]} />
      </Row>,
    );
    if (f.category === "sofa") {
      rows.push(
        <Row key="chaise" label="Chaise">
          <Segmented ariaLabel="Chaise" value={p.chaise ?? "none"} onChange={guard((chaise) => setParams({ chaise, seatDepthCm: p.seatDepthCm ?? Math.min(95, f.depthCm) }))} options={[{ value: "none", label: "None" }, { value: "left", label: "Left" }, { value: "right", label: "Right" }]} />
        </Row>,
      );
      if ((p.chaise ?? "none") !== "none") {
        rows.push(
          <NumberField key="sd" label="Seat depth" hint="excluding chaise" value={p.seatDepthCm ?? 95} min={30} max={f.depthCm} disabled={locked} onCommit={(seatDepthCm) => setParams({ seatDepthCm })} />,
        );
      }
    }
    rows.push(<NumberField key="sh" label="Seat height" value={p.seatHeightCm ?? 45} min={10} max={f.heightCm} disabled={locked} onCommit={(seatHeightCm) => setParams({ seatHeightCm })} />);
  }
  if (f.category === "coffeeTable" || f.category === "diningTable" || f.category === "rug" || f.category === "mirror") {
    rows.push(
      <Row key="shape" label="Shape">
        <Segmented ariaLabel="Shape" value={p.shape ?? "rect"} onChange={guard((shape) => setParams({ shape }))} options={[{ value: "rect", label: "Rectangle" }, { value: "round", label: "Round" }, { value: "oval", label: "Oval" }]} />
      </Row>,
    );
  }
  if (["tvUnit", "sideboard", "bedsideTable", "wardrobe", "chestOfDrawers"].includes(f.category)) {
    rows.push(
      <Row key="fronts" label="Fronts">
        <Segmented ariaLabel="Fronts" value={p.fronts ?? "doors"} onChange={guard((fronts) => setParams({ fronts }))} options={[{ value: "doors", label: "Doors" }, { value: "drawers", label: "Drawers" }, { value: "mixed", label: "Mixed" }, { value: "open", label: "Open" }]} />
      </Row>,
      <NumberField key="sections" label="Sections across" unit="" value={p.sections ?? 2} min={1} max={8} disabled={locked} validate={(v) => (Number.isInteger(v) ? null : "Whole number")} onCommit={(sections) => setParams({ sections })} />,
    );
  }
  if (f.category === "lighting") {
    rows.push(
      <Row key="lamp" label="Type">
        <Segmented ariaLabel="Lamp type" value={p.lamp ?? "floor"} onChange={guard((lamp) => setParams({ lamp }))} options={[{ value: "floor", label: "Floor" }, { value: "table", label: "Table" }, { value: "pendant", label: "Pendant" }]} />
      </Row>,
    );
  }
  if (["sofa", "armchair", "coffeeTable", "diningTable", "diningChair", "tvUnit", "sideboard", "bedsideTable", "wardrobe", "chestOfDrawers", "bed"].includes(f.category)) {
    rows.push(
      <Row key="legs" label="Base">
        <Segmented ariaLabel="Base" value={p.legs ?? "block"} onChange={guard((legs) => setParams({ legs }))} options={[{ value: "tapered", label: "Tapered" }, { value: "block", label: "Block" }, { value: "metal", label: "Metal" }, { value: "plinth", label: "Plinth" }]} />
      </Row>,
    );
  }
  if (!rows.length) return null;
  return <div className="mt-4 space-y-3">{rows}</div>;
}

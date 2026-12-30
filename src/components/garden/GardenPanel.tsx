"use client";

import * as React from "react";
import { Eye, EyeOff, PenLine } from "lucide-react";
import { Badge, Button, FieldLabel, IconButton, NumberField, Section, Select, Switch } from "@/components/ui";
import { FeatureIcon } from "../room/FeatureIcon";
import { SunTimeSection, WeatherSwitch } from "../lighting/Daylight";
import { FeatureList, DeleteRoom, DismissedChecks, FurnitureSummary, NameInput, PanelHeader } from "../layout/RightPanel";
import { DesignCycler } from "../designs/DesignCycler";
import { useAddFeature } from "../layout/Workspace";
import { WallFinishEditor } from "../room/WallFinishEditor";
import { boundaryDef, boundaryIn, boundaryOf, isFenceSide, placeName, placeNoun } from "@/lib/garden/boundaries";
import { areaCm2, defaultWallNames, perimeterCm, wallIds, wallName, wallsOf } from "@/lib/geometry/shape";
import { wallLength } from "@/lib/geometry/room";
import type { FeatureWarning } from "@/lib/geometry/validation";
import { useProjectStore } from "@/lib/store/projectStore";
import { useUIStore } from "@/lib/store/uiStore";
import { hasDrive } from "@/lib/garden/drives";
import { STREET_LIMITS, defaultStreet } from "@/lib/garden/street";
import type { FloorMaterialId, Room, Street, WallId } from "@/lib/types";
import { DRAWN_AREAS, drawNew, metres, sqm } from "../plan/ShapeDetails";
import { useDesignLock } from "../household/Whose";
import { BoundaryPicker } from "./BoundaryPicker";
import { groundOptions } from "./GardenForm";
import { PlantViewSection } from "./PlantSections";
import { LayingFields } from "./LayingSection";
import { PresentButton } from "./PresentBar";
import { GardenStylesButton } from "./GardenStyles";
import { SizesSection } from "./SizesAndCosts";
import { CombineButton } from "./CombineOutside";

const round1 = (v: number) => Math.round(v * 10) / 10;

/** The garden's own properties: the sun, the ground, and what goes round it. */
export function GardenInspector({ room, warn }: { room: Room; warn: Map<string, FeatureWarning["severity"]> }) {
  const updateRoom = useProjectStore((s) => s.updateRoom);
  const setBoundary = useProjectStore((s) => s.setBoundary);
  const select = useUIStore((s) => s.select);
  const setPlanTool = useUIStore((s) => s.setPlanTool);
  const set = (patch: Partial<Room>) => updateRoom(room.id, patch);
  const gates = room.features;
  const designLocked = useDesignLock(room).locked;
  return (
    <div data-testid="garden-inspector">
      <PanelHeader eyebrow={placeName(room)} title={room.name} below={<><DesignCycler room={room} className="mt-3" /><GardenStylesButton room={room} className="mt-2 w-full" /><CombineButton room={room} className="mt-2 w-full" /></>} />
      <Section title="Sun and time of day">
        <div className="space-y-2.5">
          <SunTimeSection room={room} />
          <WeatherSwitch />
          <PresentButton />
          <Button size="sm" className="w-full" onClick={() => useUIStore.getState().openSection("lighting")}>
            Which way it faces, and lights
          </Button>
        </div>
      </Section>
      <PlantViewSection room={room} />
      <Section title="Ground">
        <Select<FloorMaterialId> ariaLabel="Ground" value={room.floorMaterial} onChange={(floorMaterial) => set({ floorMaterial, floorLaying: undefined })} options={groundOptions} />
        <div className="mt-3">
          <LayingFields key={room.floorMaterial} ground={room.floorMaterial} value={room.floorLaying} onChange={(floorLaying) => set({ floorLaying })} />
        </div>
        <p className="mt-1.5 text-[11.5px] text-muted">Patios, decking, paths, beds and ponds go on top: use Add.</p>
      </Section>
      {!designLocked && (
        <Section title="Draw an area">
          <p className="mb-2 text-[11.5px] text-muted">Any shape you like, with straight or curved sides, on the plan.</p>
          <div className="flex flex-wrap gap-1.5" data-testid="draw-area">
            {DRAWN_AREAS.map((p) => (
              <Button key={p.id} size="sm" onClick={() => drawNew(p.id)}>
                <PenLine className="h-3.5 w-3.5" /> {p.name}
              </Button>
            ))}
          </div>
        </Section>
      )}
      <Section title="Fences and walls">
        <BoundaryPicker value={room.boundary ?? boundaryIn("closeboard")} onChange={(b) => setBoundary(room.id, null, b)} />
        <p className="mb-1.5 mt-4 text-[11.5px] text-muted">Tap a side to give it its own fence, or to add a gate.</p>
        <div className="grid grid-cols-1 gap-1.5">
          {wallIds(room).map((w) => {
            const b = boundaryOf(room, w);
            return (
              <button key={w} onClick={() => select({ kind: "wall", wall: w })} className="flex min-w-0 items-center gap-2 rounded-lg border border-line px-2.5 py-2 text-left hover:border-line-strong">
                <span className="h-3.5 w-3.5 shrink-0 rounded-sm border border-black/10" style={{ background: b.style === "house" ? room.wallFinish.color : b.style === "open" ? "transparent" : b.color }} />
                <span className="min-w-0 flex-1 truncate text-[12.5px]">{wallName(room, w)}</span>
                <span className="truncate text-[11px] text-muted">
                  {b.style === "house" ? "" : `${b.style === "open" ? "Open" : boundaryDef(b.style).name} · `}
                  {round1(wallLength(room, w) / 100)} m
                </span>
              </button>
            );
          })}
        </div>
      </Section>
      <StreetSection room={room} />
      <SizesSection room={room} />
      <Section title="Size and name">
        <div className="space-y-3">
          <p className="text-[12.5px] tabular-nums text-ink-soft" data-testid="garden-size">
            <span className="font-semibold text-ink">{sqm(areaCm2(room))}</span> · {metres(perimeterCm(room))} round the edge
          </p>
          <div>
            <FieldLabel htmlFor="garden-name-edit">Name</FieldLabel>
            <NameInput id="garden-name-edit" value={room.name} onCommit={(name) => set({ name })} />
          </div>
          {room.shape ? (
            <p className="rounded-lg bg-panel px-3 py-2 text-[12.5px] text-ink-soft">
              {wallIds(room).length} sides, {round1(room.lengthCm)} × {round1(room.widthCm)} cm overall. Tap a side to set its length.
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <NumberField label="Width across" value={room.lengthCm} min={100} max={5000} onCommit={(lengthCm) => set({ lengthCm })} />
              <NumberField label="Depth down" value={room.widthCm} min={100} max={5000} onCommit={(widthCm) => set({ widthCm })} />
            </div>
          )}
          <Button size="sm" className="w-full" onClick={() => setPlanTool("shape")}>
            <PenLine className="h-3.5 w-3.5" /> Draw or change the shape
          </Button>
        </div>
      </Section>
      {gates.length > 0 && (
        <Section title="Gates and doors" action={<Badge>{gates.length}</Badge>}>
          <FeatureList features={gates} warn={warn} />
        </Section>
      )}
      <FurnitureSummary room={room} />
      <DismissedChecks room={room} />
      <DeleteRoom room={room} />
    </div>
  );
}

/** The road and pavement: whether they're there, which side they run past, and how wide. */
function StreetSection({ room }: { room: Room }) {
  const updateRoom = useProjectStore((s) => s.updateRoom);
  const ids = wallIds(room);
  const street = room.street && ids.includes(room.street.side) ? room.street : undefined;
  // across from the house to begin with, otherwise the first open side
  const start = () => {
    const walls = wallsOf(room);
    const house = walls.find((w) => boundaryOf(room, w.id).style === "house");
    const away = house && walls.reduce((p, w) => (w.normal.x * house.normal.x + w.normal.z * house.normal.z < p.normal.x * house.normal.x + p.normal.z * house.normal.z ? w : p));
    return defaultStreet((away ?? walls[0]).id, hasDrive(room));
  };
  const set = (patch: Partial<Street>) => street && updateRoom(room.id, { street: { ...street, ...patch } });
  return (
    <Section title="Road and pavement">
      <div className="space-y-3" data-testid="street-section">
        <Switch label="Show the road and pavement" checked={!!street} onChange={(on) => updateRoom(room.id, { street: on ? start() : undefined })} />
        {street && (
          <>
            <Select<WallId> label="Runs past the" value={street.side} onChange={(side) => set({ side })} options={ids.filter((w) => isFenceSide(room, w)).map((w) => ({ value: w, label: wallName(room, w) }))} />
            <div className="grid grid-cols-2 gap-3">
              <NumberField label="Pavement" value={street.pavementCm} {...STREET_LIMITS.pavementCm} onCommit={(pavementCm) => set({ pavementCm })} />
              <NumberField label="Road" value={street.roadCm} {...STREET_LIMITS.roadCm} onCommit={(roadCm) => set({ roadCm })} />
            </div>
            <Switch label="Lowered kerb" description="So cars can cross the pavement" checked={!!street.droppedKerb} onChange={(droppedKerb) => set({ droppedKerb })} />
          </>
        )}
      </div>
    </Section>
  );
}

/** One side of the garden: what stands there, how high, and its gates. */
export function GardenSideInspector({ room, wall, warn }: { room: Room; wall: WallId; warn: Map<string, FeatureWarning["severity"]> }) {
  const store = useProjectStore.getState();
  const select = useUIStore((s) => s.select);
  const hidden = useUIStore((s) => s.hiddenWalls.includes(wall));
  const toggleWall = useUIStore((s) => s.toggleWall);
  const { add, addGlazing, addGarageDoor } = useAddFeature();
  const b = boundaryOf(room, wall);
  const fence = isFenceSide(room, wall);
  const len = wallLength(room, wall);
  const features = room.features.filter((f) => f.wall === wall).sort((x, y) => x.offsetCm - y.offsetCm);
  const own = room.boundaries?.[wall];
  return (
    <div data-testid="garden-side-inspector">
      <PanelHeader eyebrow="Side" title={wallName(room, wall)} onBack={() => select({ kind: "room" })} backLabel={placeName(room)}>
        <IconButton label={hidden ? "Show in 3D" : "Hide in 3D"} onClick={() => toggleWall(wall)} active={hidden}>
          {hidden ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </IconButton>
      </PanelHeader>
      <Section title="What's on this side">
        <BoundaryPicker value={b} withHouse onChange={(v) => store.setBoundary(room.id, wall, v)} />
        {fence && b.style !== "open" && (
          <Button size="sm" className="mt-3 w-full" disabled={!own} onClick={() => store.setBoundary(room.id, null, b)}>
            {own ? "Use this on every side" : "Every side is like this"}
          </Button>
        )}
        {b.style === "house" && <p className="mt-2 text-[11.5px] text-muted">The windows of the rooms behind it show here. Change them in their own room.</p>}
      </Section>
      {b.style !== "open" && (
        <Section title={fence ? "Gates" : `Doors onto the ${placeNoun(room)}`} action={<Badge>{features.length}</Badge>}>
          {features.length > 0 && <FeatureList features={features} warn={warn} />}
          <div className="mt-2 flex flex-wrap gap-1.5">
            {fence ? (
              <Button size="sm" onClick={() => add("door", wall)}>
                <FeatureIcon type="door" className="h-3.5 w-3.5" /> Add a gate
              </Button>
            ) : (
              <>
                <Button size="sm" onClick={() => add("door", wall)}>
                  <FeatureIcon type="door" className="h-3.5 w-3.5" /> {room.outside ? "Front door" : "Back door"}
                </Button>
                {room.outside && (
                  <Button size="sm" onClick={() => addGarageDoor(wall)}>
                    <FeatureIcon type="door" className="h-3.5 w-3.5" /> Garage door
                  </Button>
                )}
                <Button size="sm" onClick={() => addGlazing("frenchDoors", wall)}>
                  <FeatureIcon type="door" className="h-3.5 w-3.5" /> French doors
                </Button>
                <Button size="sm" onClick={() => addGlazing("slidingDoors", wall)}>
                  <FeatureIcon type="door" className="h-3.5 w-3.5" /> Sliding doors
                </Button>
              </>
            )}
          </div>
        </Section>
      )}
      {!fence && (
        <Section title="Outside of the house">
          <WallFinishEditor outside finish={room.wallFinishes[wall] ?? room.wallFinish} ceilingCm={room.ceilingHeightCm} onChange={(f) => store.setWallFinish(room.id, wall, f)} />
        </Section>
      )}
      <Section title="Length and shape">
        <div className="space-y-3">
          {room.shape ? (
            <NumberField label="Length" value={round1(len)} min={10} max={5000} onCommit={(v) => store.setWallLength(room.id, wall, v)} />
          ) : (
            <p className="text-[12.5px] text-ink-soft">{round1(len)} cm long. It follows the {placeNoun(room)}&rsquo;s size.</p>
          )}
          {!fence && <NumberField label="Height of the house wall" value={room.ceilingHeightCm} min={180} max={700} onCommit={(ceilingHeightCm) => store.updateRoom(room.id, { ceilingHeightCm })} />}
          <Button
            size="sm"
            className="w-full"
            onClick={() => {
              const at = wallIds(room).indexOf(wall);
              if (!store.splitWall(room.id, wall, Math.round(len / 2))) return;
              const ui = useUIStore.getState();
              ui.setPlanTool("shape");
              ui.setShapeCorner(at + 1);
            }}
          >
            Add a corner half way
          </Button>
        </div>
      </Section>
      <Section title="Name">
        <NameInput key={wall} value={room.wallNames?.[wall] ?? ""} placeholder={defaultWallNames(room)[wall]} onCommit={(name) => store.setWallName(room.id, wall, name)} ariaLabel="Side name" />
      </Section>
    </div>
  );
}

"use client";

import * as React from "react";
import { AlertTriangle, ArrowDownToLine, ArrowDownUp, ChevronDown, FlipHorizontal2, Copy, Crosshair, Lock, PanelBottomClose, RotateCcw, RotateCw, Trash2, Unlock, PenLine } from "lucide-react";
import { areaOfCm2, edgeOfCm } from "@/lib/geometry/areaShape";
import { metres, sqm } from "../plan/ShapeDetails";
import { Badge, Button, ColorField, FieldLabel, IconButton, NumberField, Section, Segmented, Select, Switch, cx } from "@/components/ui";
import { StairRailSection } from "./StairRail";
import { isStairs } from "@/lib/stairwells";
import { StairSection } from "./StairSection";
import { sofaLayout } from "@/lib/furniture/sofa";
import { useProjectStore } from "@/lib/store/projectStore";
import { useUIStore } from "@/lib/store/uiStore";
import { CATEGORY_META, CATEGORY_ORDER, FURNITURE_LIMITS, OUTDOOR_CATEGORIES, newLight } from "@/lib/furniture/catalog";
import { insideRoom, againstWall, round, surfaceBelow, wallClearances } from "@/lib/geometry/furniture";
import { activeIssues } from "@/lib/geometry/notices";
import { scaled } from "@/lib/furniture/looks";
import { LooksSection, MaterialsEditor } from "./CustomiseSections";
import { RUG_PATTERNS, designRows, legRow } from "./designRows";
import { LAMP_META, LIGHT_LIMITS, isLight, lampOf, lightOf } from "@/lib/lighting";
import { MIRROR_LIGHTS, MIRROR_SHAPES, TABLE_DESIGNS, hasMirrorLights, setDressingMirror, setTableDesign, tableDef, tableDesign, tableMirror } from "@/lib/furniture/dressingTable";
import { LIGHT_STYLES, PICTURE_LIGHT_FINISHES, hangsFromCeiling, lightLabel, stylesFor } from "@/lib/furniture/lights";
import { tvSize, typeName } from "@/lib/furniture/catalog";
import { TvPanelSection, TvBackboardSection } from "./TvPanelDesigner";
import { OptionsSection } from "./OptionsSection";
import { BedSection } from "./BedSection";
import { FrameSection } from "./FrameSection";
import { PutOnSelect } from "./PutOn";
import { WalkInSection } from "./WalkInSection";
import { StorageDesignSection } from "./StorageDesign";
import { StorageSection } from "./StorageSection";
import { PLANT_ORDER, PLANT_SPECIES, POT_STYLES, nearestPlantSize, plantPatch, plantSizeLabel } from "@/lib/furniture/plants";
import { ArtPicker } from "./ArtPicker";
import { seatingRows } from "./seatingRows";
import { isSeating, seatingLabels, seatingLook } from "@/lib/furniture/seating";
import { bathLayout, bathroomKind, endShelfRange, bathroomType, bathroomTypes, isBathroom } from "@/lib/furniture/bathroom";
import { PRESETS } from "@/lib/furniture/catalog";
import { MEDIA_WALL_DESIGNS, asDesign, designNow } from "@/lib/furniture/mediaWallDesigns";
import { CABINET_KINDS, cabinetKind, cabinetLayout, cabinetPresetFor, hasCabinetDoors } from "@/lib/furniture/cabinets";
import { HANGING_OPTIONS, HEADING_OPTIONS } from "../room/WindowDressingEditor";
import { hangingColor } from "@/lib/curtains";
import { WALK_IN_UNITS, dressingDef } from "@/lib/furniture/dressing";
import { KITCHEN_DESIGN_BY_ID, TAP_STYLES, hoodHeight, kitchenDesign } from "@/lib/furniture/kitchenware";
import { carDef } from "@/lib/furniture/cars";
import { hasFrame, usualFinish } from "@/lib/furniture/frames";
import { householdDef } from "@/lib/furniture/household";
import { CLOCKS, CLOCK_FACES, clockDef, clockFace, clockPatch } from "@/lib/furniture/clocks";
import { bookcaseKind, cubeColumns, shelfCount, shelvingKinds, shelvingPresetFor, type StoragePreset } from "@/lib/furniture/shelving";
import { DOOR_STYLES, seesThrough, HANDLES, WARDROBE_TYPES, wardrobeLayout, wardrobeTypeKey } from "@/lib/furniture/wardrobe";
import { nearestSeat } from "@/lib/furniture/people";
import { onStarter } from "@/lib/designs";
import { TV_SIZES } from "@/lib/furniture/tvPlaces";
import { MONITOR_SIZES, monitorSize } from "@/lib/furniture/screens";
import { isOn, powerOf } from "@/lib/furniture/switches";
import { ProjectorOptions } from "./ProjectorOptions";
import { MIN_OUT_CM, maxOut, maxTurn, pulledSetting, tvOnArm } from "@/lib/furniture/tvArm";
import { alongWall, elevationForCentre, mountTvAs, mountTvOnWall, moveTvAlongWall, nearestUnit, SEATED_EYE_CM, seatToFace, turnToFace, tvMountKind, tvWall, wallLengthOf, type TvMountKind } from "@/lib/furniture/tvMount";
import { KelvinSlider } from "../room/LightingPanel";
import { isHanded, mirrorHand, turnRound } from "@/lib/furniture/flip";
import type { CabinetKind, ClockFace, ClockStyle, DressingKind, DressingTableDesign, FurnitureCategory, FurniturePlacement, KitchenBuiltIn, LightStyle, MirrorLights, PictureLightFinish, PlantSize, PlantSpecies, PotStyle, ProceduralParams, Room, TableMirrorShape, TapStyle, WallId } from "@/lib/types";
import { wallIds, wallName } from "@/lib/geometry/shape";
import { alongWall as pieceAlongWall, seatView, slideAlongWall } from "@/lib/views";
import { alignAcross, alignUp, centreBetween, gapAbove, gapLeft, gapRight, gapsOf, relationTo, wallContext } from "@/lib/geometry/wallNeighbours";
import { isWallPiece } from "@/lib/geometry/drag";
import { needsSupport } from "@/lib/geometry/rest";
import { BOUNDARIES, BOUNDARY_LIMITS, boundaryDef, boundaryIn, finishesFor } from "@/lib/garden/boundaries";
import { finishLabel } from "../garden/BoundaryPicker";
import { gardenItemOf } from "@/lib/garden/items";
import type { ColourPick } from "@/lib/garden/plants";
import { ColourChips } from "../garden/BoundaryPicker";
import { groundOptions } from "../garden/GardenForm";
import { GardenLookSection, GrowthSection, PlantMoreSection, TogetherSection } from "../garden/PlantSections";
import { deleteTogether, duplicateTogether } from "./together";
import { EdgingFields, LayingFields } from "../garden/LayingSection";
import { gardenLampOf } from "@/lib/garden/lamps";
import { TimerFields } from "../garden/TimerFields";
import { TerrainSection } from "../garden/TerrainSection";
import { isGarden } from "@/lib/garden/boundaries";
import { isLaid } from "@/lib/garden/laying";
import type { BoundaryFinish, BoundaryStyle, FloorMaterialId } from "@/lib/types";
import { openWallFlat } from "../viewport/openWallFlat";
import { seatsIn } from "@/lib/furniture/people";
import { DEFAULT_HAIR, DEFAULT_SKIN, HAIR_COLOURS, SKIN_TONES, formatFeetInches, fromFeetInches, isChild, personSize, toFeetInches } from "@/lib/people/figure";
import { garageRows } from "./GarageFields";
import { NameInput, PanelHeader, Row, Stat } from "../layout/RightPanel";
import { PlacementSource } from "../products/PlacementSource";
import { useDesignLock } from "../household/Whose";

const norm = (d: number) => Math.round((((d % 360) + 360) % 360) * 10) / 10;

export function FurnitureInspector({ room, item: f }: { room: Room; item: FurniturePlacement }) {
  const { updateFurniture } = useProjectStore.getState();
  const select = useUIStore((s) => s.select);
  const set = (patch: Partial<FurniturePlacement>) => updateFurniture(room.id, f.id, patch);
  const setParams = (patch: Partial<ProceduralParams>, extra?: Partial<FurniturePlacement>) => {
    const to = { params: { ...f.params, ...patch }, ...extra };
    // garage storage grows a section at a time: it slides along rather than out through a wall
    set(f.category === "garageStorage" && extra?.widthCm ? { ...to, ...insideRoom({ ...f, ...to }, room) } : to);
  };
  const designLock = useDesignLock(room);
  const locked = !!f.locked || designLock.locked;
  const issues = React.useMemo(() => activeIssues(room).filter((i) => i.ids.includes(f.id)), [room, f.id]);
  const clear = wallClearances(f, room);
  const below = surfaceBelow(f, room);
  // unless things may float, its height comes from what it stands on
  const rests = !useUIStore((s) => s.settings.floating) && needsSupport(f);
  // colours of the other pieces, to match one quickly
  const roomColours = React.useMemo(() => [...new Set(room.furniture.filter((o) => o.id !== f.id && o.category !== "person").flatMap((o) => [o.color.toLowerCase(), o.accentColor.toLowerCase()]))], [room.furniture, f.id]);
  const positive = (v: number) => (v <= 0 ? "Must be more than 0" : null);

  const outdoor = OUTDOOR_CATEGORIES.has(f.category);
  // a TV's size follows its screen, a staircase's the room's height
  const sizeable = f.category !== "tv" && f.category !== "staircase" && f.category !== "gardenArea" && f.category !== "gardenWall";
  const [inProportion, setInProportion] = React.useState(false);
  const resize = (to: Partial<Pick<FurniturePlacement, "widthCm" | "depthCm" | "heightCm">>) => {
    const [key, value] = Object.entries(to)[0] as ["widthCm" | "depthCm" | "heightCm", number];
    const next = inProportion && sizeable ? { ...scaled(f, value / f[key]), ...to } : to;
    // what hangs from the ceiling stays up there when it gets taller or shorter
    set((f.category === "garageStorage" || f.category === "household") && f.params.hanging && next.heightCm ? { ...next, elevationCm: Math.max(0, f.elevationCm + f.heightCm - next.heightCm) } : next);
  };
  const labels = isSeating(f) ? seatingLabels(f) : { main: mainLabel(f.category, f.params), accent: accentLabel(f.category, f.params) };
  // cord has its own weave: only its colour changes
  const cordOnly = isSeating(f) && seatingLook(f).seat === "woven" && !seatingLook(f).padded;
  const plant = gardenItemOf(f);
  // how it is made, apart from how big it is and what it is made of; called rather than drawn, to leave the heading out when a piece has nothing to choose
  const design =
    f.modelKind !== "manufacturer" && f.category !== "person"
      ? ShapeOptions({
          f,
          setParams,
          locked,
          onOwnShape: () => useUIStore.getState().editArea({ id: f.id }, "shape"),
          onTvMount: (m) => set(mountTvAs(f, room, m)),
          // a light you put up shines, even if the room's lights were dimmed to nothing
          onNewLight: () => room.lighting.fixtures <= 0 && useProjectStore.getState().switchLights(room.id, f.id, true),
        })
      : null;
  const madeOf = f.modelKind !== "manufacturer" && !outdoor && f.category !== "car";
  return (
    <div>
      <PanelHeader eyebrow={CATEGORY_META[f.category].label} title={f.name} onBack={() => select({ kind: "room" })}>
        {!designLock.locked && (
          <IconButton label={locked ? "Unlock" : "Lock in position"} active={locked} onClick={() => set({ locked: !locked })}>
            {locked ? <Lock className="h-4 w-4" /> : <Unlock className="h-4 w-4" />}
          </IconButton>
        )}
      </PanelHeader>

      <PlacementSource f={f} onChange={set} locked={locked} />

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
      {designLock.locked ? (
        <p className="mx-4 mt-3 rounded-lg bg-panel px-3 py-2 text-[12px] text-ink-soft">{designLock.by} locked this design. Make your own copy to change it.</p>
      ) : (
        locked && <p className="mx-4 mt-3 rounded-lg bg-panel px-3 py-2 text-[12px] text-ink-soft">Locked. Unlock to move, resize or delete.</p>
      )}

      <Section>
        <div className="space-y-3">
          <div>
            <FieldLabel>Name</FieldLabel>
            <NameInput value={f.name} disabled={locked} onCommit={(name) => set({ name })} />
          </div>
          {f.category !== "person" &&
            (onStarter(room) ? (
              <Switch
                label="I already own this"
                description={f.owned ? "Everything in the starter room is yours." : "Tick if you own it."}
                checked={!!f.owned}
                disabled={!!f.owned}
                onChange={(owned) => set({ owned })}
              />
            ) : (
              <Switch
                label="I already own this"
                description={f.owned ? "Also in your starter room." : "Tick once you've bought it."}
                checked={!!f.owned}
                onChange={(owned) => useProjectStore.getState().setOwned(room.id, f.id, owned)}
              />
            ))}
        </div>
      </Section>

      {f.category === "tvPanel" && f.modelKind !== "manufacturer" && <TvPanelSection room={room} panel={f} set={set} locked={locked} />}
      {f.category === "staircase" && f.modelKind !== "manufacturer" && <StairSection room={room} stairs={f} set={set} locked={locked} />}
      {f.category === "staircase" && f.modelKind !== "manufacturer" && <StairRailSection stairs={f} set={set} locked={locked} nearby={roomColours} />}
      {tvOnArm(f) && f.modelKind !== "manufacturer" && <TvArmSection room={room} tv={f} setParams={setParams} locked={locked} />}
      {f.category === "tv" && <TvBackboardSection room={room} tv={f} locked={locked} />}

      {f.category === "person" ? (
        <PersonSection room={room} person={f} set={set} locked={locked} />
      ) : (
      <Section title="Size" fold="Dimensions">
        <div className="grid grid-cols-3 gap-2.5">
          <NumberField label="Width" value={f.widthCm} disabled={locked} {...FURNITURE_LIMITS.widthCm} validate={positive} onCommit={(widthCm) => resize({ widthCm })} />
          <NumberField label="Depth" value={f.depthCm} disabled={locked} {...FURNITURE_LIMITS.depthCm} validate={positive} onCommit={(depthCm) => resize({ depthCm })} />
          <NumberField label="Height" value={f.heightCm} disabled={locked || isStairs(f)} {...FURNITURE_LIMITS.heightCm} validate={positive} onCommit={(heightCm) => resize({ heightCm })} />
        </div>
        {f.category === "gardenArea" && f.params.area !== "steppingStones" && f.params.area !== "steps" && (
          <div className="mt-2.5 space-y-2">
            <p className="text-[12.5px] tabular-nums text-ink-soft" data-testid="area-size">
              <span className="font-semibold text-ink">{sqm(areaOfCm2(f))}</span> · {metres(edgeOfCm(f))} round the edge
            </p>
            <Button size="sm" className="w-full" disabled={locked} onClick={() => useUIStore.getState().editArea({ id: f.id }, "shape")}>
              <PenLine className="h-3.5 w-3.5" /> Change its shape
            </Button>
          </div>
        )}
        {sizeable && (
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            <Button size="sm" disabled={locked} onClick={() => set(scaled(f, 1 / 1.1))}>Smaller</Button>
            <Button size="sm" disabled={locked} onClick={() => set(scaled(f, 1.1))}>Bigger</Button>
            <Button size="sm" disabled={locked} aria-pressed={inProportion} variant={inProportion ? "primary" : "secondary"} title="Change one measurement and the other two follow" onClick={() => setInProportion(!inProportion)}>Keep proportions</Button>
          </div>
        )}
        {f.modelKind !== "manufacturer" && (
          <ProjectorOptions f={f} room={room} setParams={setParams} set={set} locked={locked} />
        )}
      </Section>
      )}

      {design && <Section title="Design">{design}</Section>}
      {hasFrame(f) && f.modelKind !== "manufacturer" && <FrameSection room={room} f={f} set={set} locked={locked} />}

      <TerrainSection f={f} set={set} locked={locked} />
      {f.category === "garden" && f.modelKind !== "manufacturer" && (
        <>
          <GrowthSection f={f} set={set} locked={locked} />
          <GardenLookSection f={f} set={set} locked={locked} />
          <PlantMoreSection room={room} f={f} locked={designLock.locked} />
        </>
      )}
      <TogetherSection room={room} f={f} />
      {f.category === "bed" && f.modelKind !== "manufacturer" && <BedSection f={f} setParams={setParams} locked={locked} nearby={roomColours} />}
      {f.category === "shower" && f.params.shower === "walkIn" && f.modelKind !== "manufacturer" && <WalkInSection f={f} set={set} locked={locked} />}
      <StorageDesignSection room={room} f={f} setParams={setParams} locked={locked} />
      <StorageSection room={room} item={f} />
      {isLight(f) && <LightSection f={f} set={set} roomId={room.id} />}

      {!outdoor && f.category !== "person" && f.modelKind !== "manufacturer" && <LooksSection room={room} f={f} set={set} locked={locked} />}

      <Section title="Materials & colours" fold="Colours & finishes">
        {madeOf ? (
          <MaterialsEditor key={f.id} f={usualFinish(f) ? { ...f, finish: { main: usualFinish(f), ...f.finish } } : f} set={set} setParams={setParams} locked={locked} nearby={roomColours} labels={labels} plainMain={cordOnly} hideAccent={f.category === "bed"} />
        ) : (
          <div className="space-y-4">
            {f.category === "gardenWall" && <ColourChips colours={boundaryDef(f.params.boundary ?? "closeboard").colors} value={f.color} disabled={locked} onChange={(color) => set({ color })} />}
            {plant?.mainPicks && <PlantPicks part={plant.parts![0]} picks={plant.mainPicks} value={f.color} disabled={locked} onChange={(color) => set({ color })} />}
            {f.category === "car" && f.modelKind !== "manufacturer" && <ColourChips colours={carDef(f).colors} value={f.color} disabled={locked} onChange={(color) => set({ color })} />}
            {f.category !== "gardenArea" && <ColorField label={plant?.parts?.[0] ?? labels.main} value={f.color} disabled={locked} onChange={(color) => set({ color })} palette="items" nearby={roomColours} />}
            {plant?.picks && <PlantPicks part={plant.parts![1]} picks={plant.picks} value={f.accentColor} disabled={locked} onChange={(accentColor) => set({ accentColor })} />}
            {f.category !== "gardenWall" && <ColorField label={f.category === "gardenArea" ? (f.params.area === "flowerBed" ? "Flowers" : "Edge") : plant?.parts?.[1] ?? labels.accent} value={f.accentColor} disabled={locked} onChange={(accentColor) => set({ accentColor })} palette="items" nearby={roomColours} />}
            {f.modelKind === "manufacturer" && <p className="text-[11.5px] text-muted">Manufacturer 3D files keep their own materials.</p>}
          </div>
        )}
      </Section>

      <PieceDetails>
        <Section>
          <Select<FurnitureCategory>
            label="Category"
            value={f.category}
            disabled={locked}
            onChange={(category) => set({ category })}
            options={CATEGORY_ORDER.map((c) => ({ value: c, label: CATEGORY_META[c].label }))}
          />
        </Section>
      <OptionsSection room={room} piece={f} set={set} locked={locked} />


      {f.category === "tv" && f.params.tvMount === "wall" && <TvWallSection room={room} tv={f} set={set} locked={locked} />}
      {!(f.category === "tv" && f.params.tvMount === "wall") && <AlongWallSection room={room} p={f} set={set} locked={locked} />}
      <WallNeighboursSection room={room} p={f} set={set} locked={locked} />
      <SitHere room={room} p={f} />

      <Section title="Position">
        <div className="grid grid-cols-2 gap-3">
          <NumberField label="X (from west wall)" hint="centre" value={f.xCm} disabled={locked} min={-2000} max={7000} onCommit={(xCm) => set({ xCm })} />
          <NumberField label="Z (from north wall)" hint="centre" value={f.zCm} disabled={locked} min={-2000} max={7000} onCommit={(zCm) => set({ zCm })} />
          <NumberField
            label={isGarden(room) ? "Height off the lawn" : "Height off floor"}
            hint={rests ? "rests on what's under it" : undefined}
            value={f.elevationCm}
            disabled={locked || rests}
            min={isGarden(room) ? -300 : 0}
            max={room.ceilingHeightCm}
            onCommit={(elevationCm) => set({ elevationCm })}
          />
          <NumberField label="Rotation" unit="°" value={f.rotationDeg} disabled={locked} min={-360} max={360} onCommit={(r) => set({ rotationDeg: norm(r) })} />
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          <Button size="sm" disabled={locked} onClick={() => set({ rotationDeg: norm(f.rotationDeg - 90) })}>
            <RotateCcw className="h-3.5 w-3.5" /> 90°
          </Button>
          <Button size="sm" disabled={locked} onClick={() => set({ rotationDeg: norm(f.rotationDeg + 90) })}>
            <RotateCw className="h-3.5 w-3.5" /> 90°
          </Button>
          <Button size="sm" disabled={locked} onClick={() => set(turnRound(f))} title="Turn it round on the spot to face the other way">
            <ArrowDownUp className="h-3.5 w-3.5" /> Face the other way
          </Button>
          {isHanded(f) && (
            <Button size="sm" disabled={locked} onClick={() => set(mirrorHand(f))} title="Swap left for right, e.g. move the chaise to the other end">
              <FlipHorizontal2 className="h-3.5 w-3.5" /> Swap sides
            </Button>
          )}
          <Button size="sm" disabled={locked || f.elevationCm === 0} onClick={() => set({ elevationCm: 0 })}>
            <ArrowDownToLine className="h-3.5 w-3.5" /> To floor
          </Button>
          {below.name && (
            <Button size="sm" disabled={locked || Math.abs(f.elevationCm - below.heightCm) < 0.05} onClick={() => set({ elevationCm: round(below.heightCm) })} title={`Sit on top of ${below.name}, ${round(below.heightCm)} cm up`}>
              <ArrowDownToLine className="h-3.5 w-3.5" /> Onto the {below.category ? typeName(below.category) : "piece below"}
            </Button>
          )}
          <Button size="sm" disabled={locked} onClick={() => set({ xCm: room.lengthCm / 2, zCm: room.widthCm / 2 })}>
            <Crosshair className="h-3.5 w-3.5" /> Centre
          </Button>
        </div>
        <PutOnSelect room={room} item={f} disabled={locked} onPlace={set} />
        {wallIds(room).length <= 4 ? (
          <div className="mt-3 flex flex-wrap items-center gap-1.5" role="group" aria-label="Put against a wall">
            <span className="flex items-center gap-1 text-[12px] text-ink-soft">
              <PanelBottomClose className="h-3.5 w-3.5" /> Against
            </span>
            {wallIds(room).map((w) => {
              const name = wallName(room, w);
              return (
                <Button key={w} size="sm" disabled={locked} aria-label={`Against the ${name.toLowerCase()}`} title={`Back against the ${name.toLowerCase()}, facing into the room`} onClick={() => set(againstWall(f, room, w))}>
                  {name.replace(/ wall$/i, "")}
                </Button>
              );
            })}
          </div>
        ) : (
          <div className="mt-3">
            <Select<WallId>
              ariaLabel="Put against a wall"
              placeholder="Put it against a wall…"
              value={"" as WallId}
              disabled={locked}
              onChange={(w) => set(againstWall(f, room, w))}
              options={wallIds(room).map((w) => ({ value: w, label: `Against the ${wallName(room, w).toLowerCase()}` }))}
            />
          </div>
        )}
        <p className="mb-1.5 mt-4 text-[11.5px] text-muted">Space to the nearest walls</p>
        <dl className="grid grid-cols-4 gap-1 rounded-lg bg-panel px-2 py-2 text-center">
          {(room.shape ? Object.keys(clear).sort((a, b) => clear[a].distance - clear[b].distance).slice(0, 4) : wallIds(room)).map((w) => (
            <Stat key={w} label={wallName(room, w).replace(/ wall/i, "")} value={`${Math.round(clear[w]?.distance ?? 0)} cm`} />
          ))}
        </dl>
      </Section>

      </PieceDetails>

      <div className="flex gap-2 px-4 py-4">
        <Button
          size="sm"
          onClick={() => duplicateTogether(room.id, f.id)}
        >
          <Copy className="h-3.5 w-3.5" /> Duplicate
        </Button>
        <Button
          size="sm"
          variant="danger"
          disabled={locked}
          onClick={() => {
            deleteTogether(room.id, f.id);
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

/** Where it stands, options to compare and the rest, folded away until wanted (the fold remembers). */
function PieceDetails({ children }: { children: React.ReactNode }) {
  const open = useUIStore((s) => s.pieceDetails);
  const setOpen = useUIStore((s) => s.setPieceDetails);
  return (
    <div className="border-b border-line" data-testid="piece-details" data-open={open}>
      <button
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="flex w-full items-center justify-between px-4 py-3.5 text-left text-[13px] font-medium text-ink hover:bg-panel/60"
      >
        Position, options and more
        <ChevronDown className={cx("h-4 w-4 text-muted transition-transform", open && "rotate-180")} />
      </button>
      {open && <div className="border-t border-line">{children}</div>}
    </div>
  );
}

/** Bulb settings for a light fitting. */
function LightSection({ f, set, roomId }: { f: FurniturePlacement; set: (p: Partial<FurniturePlacement>) => void; roomId: string }) {
  const light = lightOf(f);
  const kind = lampOf(f);
  const outdoors = useProjectStore((s) => s.rooms.some((r) => r.id === roomId && isGarden(r)));
  const aims = gardenLampOf(f)?.aims;
  const setLight = (patch: Partial<typeof light>) => set({ light: { ...light, ...patch } });
  return (
    <Section title="Light">
      <div className="space-y-3.5">
        <Switch label={light.on ? "On" : "Off"} description={`${lightLabel(f, LAMP_META[kind].label)}${LAMP_META[kind].overhead ? " · follows the room's overhead switch" : ""}`} checked={light.on} onChange={(on) => useProjectStore.getState().switchLights(roomId, f.id, on)} />
        <NumberField label="Brightness" unit="lm" hint="lumens" value={light.lumens} {...LIGHT_LIMITS.lumens} step={50} onCommit={(lumens) => setLight({ lumens })} />
        <p className="-mt-2 text-[11px] text-muted">About {Math.round(light.lumens / 10.5)} W old-style bulb equivalent.</p>
        <KelvinSlider label="Colour temperature" value={light.kelvin} onChange={(kelvin) => setLight({ kelvin })} />
        {kind === "spot" && (
          <>
            <NumberField label="Beam angle" unit="°" value={light.beamDeg ?? 40} {...LIGHT_LIMITS.beamDeg} onCommit={(beamDeg) => setLight({ beamDeg })} />
            <NumberField label="Tilt" unit="°" hint="towards the front" value={light.tiltDeg ?? 0} min={-60} max={60} onCommit={(tiltDeg) => setLight({ tiltDeg })} />
          </>
        )}
        {(aims || kind === "fenceLight" || kind === "pathLight" || kind === "stepLight" || kind === "deckLight") && (
          <NumberField label="Beam angle" unit="°" hint="how wide it spreads" value={light.beamDeg ?? LAMP_META[kind].beamDeg ?? 40} min={10} max={kind === "pathLight" ? 160 : 120} onCommit={(beamDeg) => setLight({ beamDeg })} />
        )}
        {aims && (
          <NumberField label="Tilt" unit="°" hint={aims === "up" ? "0 = straight up" : "0 = straight down"} value={light.tiltDeg ?? 0} min={-90} max={90} onCommit={(tiltDeg) => setLight({ tiltDeg })} />
        )}
        {aims && <p className="-mt-2 text-[11px] text-muted">It tilts towards its front. Turn it with Rotate to aim it.</p>}
        {outdoors && <TimerFields light={light} set={setLight} onAll={() => useProjectStore.getState().timeLights(roomId, light.timer)} />}
        {kind === "strip" && (
          <Row label="Shines">
            <Segmented<string>
              ariaLabel="Strip direction"
              value={String(light.tiltDeg ?? 0)}
              onChange={(v) => setLight({ tiltDeg: Number(v) })}
              options={[{ value: "0", label: "Down" }, { value: "90", label: "Forward" }, { value: "180", label: "Up" }]}
            />
          </Row>
        )}
      </div>
    </Section>
  );
}

/** The colours a garden plant is really sold in, one tap each, with the name of the one it is now. */
function PlantPicks({ part, picks, value, disabled, onChange }: { part: string; picks: readonly ColourPick[]; value: string; disabled?: boolean; onChange: (c: string) => void }) {
  const on = picks.find(([, hex]) => hex.toLowerCase() === value.toLowerCase());
  return (
    <div data-testid="plant-picks">
      <p className="mb-1.5 text-[12px] text-ink-soft">
        {part}: {on ? on[0] : "your own colour"}
      </p>
      <ColourChips label={`${part} colours`} colours={picks.map(([, hex]) => hex)} names={picks.map(([name]) => name)} value={value} disabled={disabled} onChange={onChange} />
    </div>
  );
}

export function mainLabel(c: FurnitureCategory, params?: ProceduralParams) {
  if (params?.decor === "candles") return "Candles";
  if (c === "sofa" || c === "armchair" || c === "bed" || c === "curtains") return "Fabric";
  if (c === "rug") return "Field colour";
  if (c === "plant") return "Foliage";
  if (c === "mirror" || c === "wallArt") return "Frame";
  if (c === "lighting") return "Shade";
  if (c === "tvPanel") return "Panel";
  if (c === "staircase") return "Steps";
  if (c === "garden") return "Main colour";
  if (c === "gardenWall") return "Colour";
  if (c === "person") return "Top";
  if (c === "car") return "Paint";
  return "Main finish";
}
export function accentLabel(c: FurnitureCategory, params?: ProceduralParams) {
  if (params?.decor === "candles") return params.candleKind === "wreath" ? "Berries & holders" : params.candleKind === "floating" ? "Petals" : "Holder";
  if (c === "rug") return "Border";
  if (c === "wallArt") return "Mount";
  if (c === "bed") return "Bedding";
  if (c === "plant") return "Pot";
  if (c === "lighting") return "Base & stand";
  if (c === "tvPanel") return "Backing & gaps";
  if (c === "staircase") return "Rail posts & sides";
  if (c === "curtains") return params?.curtainRail === "track" ? "Track" : "Pole";
  if (isBathroom(c)) return "Taps & fittings";
  if (c === "garden") return "Second colour";
  if (c === "person") return "Trousers";
  if (c === "car") return "Wheels";
  return "Legs, handles & frame";
}

export function ShapeOptions({ f, setParams, locked, onTvMount, onNewLight, onOwnShape }: { /** Shape a garden area on the plan. */ onOwnShape?: () => void; f: Pick<FurniturePlacement, "category" | "params" | "depthCm" | "heightCm" | "widthCm"> & Partial<Pick<FurniturePlacement, "elevationCm" | "light" | "color" | "accentColor">>; setParams: (p: Partial<ProceduralParams>, extra?: Partial<FurniturePlacement>) => void; locked: boolean; onTvMount?: (m: TvMountKind) => void; onNewLight?: () => void }) {
  const p = f.params;
  const guard = <T,>(fn: (v: T) => void) => (v: T) => !locked && fn(v);
  const rows: React.ReactNode[] = [];
  if (f.category === "gardenArea") {
    if (p.area !== "flowerBed" && p.area !== "pond")
      rows.push(<Select<FloorMaterialId> key="ground" label="Made of" value={p.ground ?? "sandstone-paving"} disabled={locked} onChange={(ground) => setParams({ ground, laying: undefined })} options={groundOptions} />);
    if (p.area === "steps")
      rows.push(
        <Row key="shape" label="Shape">
          <Segmented ariaLabel="Shape" value={p.shape === "round" ? "round" : "rect"} onChange={guard((shape: "round" | "rect") => setParams({ shape }))} options={[{ value: "rect", label: "Straight" }, { value: "round", label: "Curved" }]} />
        </Row>,
      );
    else if (p.area !== "steppingStones")
      rows.push(
        <Row key="shape" label="Shape">
          <Segmented ariaLabel="Shape" value={p.outline ? "own" : p.shape === "round" ? "round" : "rect"} onChange={guard((shape: "round" | "rect" | "own") => (shape === "own" ? onOwnShape?.() : setParams({ shape, outline: undefined })))} options={[{ value: "rect", label: "Straight" }, { value: "round", label: "Round" }, ...(onOwnShape || p.outline ? [{ value: "own" as const, label: "Your own" }] : [])]} />
        </Row>,
      );
    if (p.area === "flowerBed")
      rows.push(
        <Select<FloorMaterialId> key="bed" label="Covered with" value={p.ground ?? "soil"} disabled={locked} onChange={(ground) => setParams({ ground, laying: undefined })} options={groundOptions.filter((g) => ["soil", "bark", "gravel", "decorative-stone"].includes(g.value))} />,
      );
    if (p.area !== "pond") {
      const ground = p.ground ?? (p.area === "flowerBed" ? "soil" : "sandstone-paving");
      rows.push(<LayingFields key={`laying-${ground}`} ground={ground} value={p.laying} disabled={locked} edges={p.area !== "steps"} colourOnly={p.area === "steppingStones"} onChange={(laying) => setParams({ laying })} />);
      if (p.area === "flowerBed" || (p.area !== "steppingStones" && p.area !== "steps" && !p.terrain && (p.sideWall ?? "none") === "none" && !isLaid(ground) && ground !== "tarmac" && ground !== "resin-gravel"))
        rows.push(<EdgingFields key="edging" value={p.bedEdge ?? (p.area === "flowerBed" ? (p.shape === "round" && !p.outline ? "brick" : "timber") : undefined)} color={p.bedEdgeColor} disabled={locked} onChange={setParams} />);
    }
  }
  if (f.category === "gardenWall") {
    rows.push(
      <Select<BoundaryStyle>
        key="style"
        label="Kind"
        value={p.boundary ?? "closeboard"}
        disabled={locked}
        onChange={(boundary) => {
          const def = boundaryDef(boundary);
          setParams({ boundary, boundaryFinish: undefined, endHeightCm: undefined }, { depthCm: def.thicknessCm, heightCm: boundaryIn(boundary, { style: p.boundary ?? "closeboard", heightCm: f.heightCm, color: "" }).heightCm, color: def.color, accentColor: def.color, name: def.name });
        }}
        options={BOUNDARIES.filter((b) => b.freestanding).map((b) => ({ value: b.id, label: b.name, group: b.group, swatch: b.color }))}
      />,
    );
    const finishes = finishesFor(p.boundary ?? "closeboard");
    if (finishes.length) rows.push(<Select<BoundaryFinish> key="finish" label={finishLabel(p.boundary ?? "closeboard")} value={p.boundaryFinish ?? finishes[0].id} disabled={locked} onChange={(boundaryFinish) => setParams({ boundaryFinish })} options={finishes.map((o) => ({ value: o.id, label: o.name }))} />);
    rows.push(<NumberField key="end" label="Height at the far end" hint="steps up or down to it" value={p.endHeightCm ?? f.heightCm} {...BOUNDARY_LIMITS} disabled={locked} onCommit={(h) => setParams({ endHeightCm: h === f.heightCm ? undefined : h })} />);
  }
  if (f.category === "sofa" || f.category === "armchair") {
    const corner = f.category === "sofa" ? p.corner ?? "none" : "none";
    const lay = sofaLayout({ ...f, widthCm: "widthCm" in f ? (f as FurniturePlacement).widthCm : 200 } as FurniturePlacement);
    if (f.category === "sofa") {
      rows.push(
        <Row key="shape" label="Shape">
          <Segmented
            ariaLabel="Sofa shape"
            value={corner !== "none" ? "corner" : (p.chaise ?? "none") !== "none" ? "chaise" : "straight"}
            onChange={guard((v: string) =>
              setParams(
                v === "corner"
                  ? { corner: p.corner && p.corner !== "none" ? p.corner : "right", chaise: "none", seatDepthCm: p.seatDepthCm ?? Math.min(100, f.depthCm) }
                  : v === "chaise"
                    ? { corner: "none", chaise: p.chaise && p.chaise !== "none" ? p.chaise : "right", seatDepthCm: p.seatDepthCm ?? Math.min(95, f.depthCm) }
                    : { corner: "none", chaise: "none" },
              ),
            )}
            options={[
              { value: "straight", label: "Straight" },
              { value: "chaise", label: "Chaise" },
              { value: "corner", label: "Corner" },
            ]}
          />
        </Row>,
      );
      if (corner !== "none") {
        rows.push(
          <Row key="cornerSide" label="Turns">
            <Segmented ariaLabel="Corner side" value={corner as "left" | "right"} onChange={guard((c: "left" | "right") => setParams({ corner: c }))} options={[{ value: "left", label: "Left" }, { value: "right", label: "Right" }]} />
          </Row>,
          <Row key="returnEnd" label="Corner end">
            <Segmented ariaLabel="Corner end" value={p.returnEnd ?? "arm"} onChange={guard((returnEnd: "arm" | "open") => setParams({ returnEnd }))} options={[{ value: "arm", label: "Arm" }, { value: "open", label: "Open chaise" }]} />
          </Row>,
        );
      } else if ((p.chaise ?? "none") !== "none") {
        rows.push(
          <Row key="chaise" label="Chaise">
            <Segmented ariaLabel="Chaise side" value={p.chaise === "left" ? "left" : "right"} onChange={guard((chaise: "left" | "right") => setParams({ chaise }))} options={[{ value: "left", label: "Left" }, { value: "right", label: "Right" }]} />
          </Row>,
          <NumberField key="cw" label="Chaise width" value={p.chaiseWidthCm ?? 95} min={40} max={f.depthCm * 3} disabled={locked} onCommit={(chaiseWidthCm) => setParams({ chaiseWidthCm })} />,
        );
      }
      if (corner !== "none" || (p.chaise ?? "none") !== "none") {
        rows.push(
          <NumberField key="sd" label="Sofa depth" hint="back to front of a run" value={p.seatDepthCm ?? 95} min={30} max={f.depthCm} disabled={locked} onCommit={(seatDepthCm) => setParams({ seatDepthCm })} />,
        );
      }
      if (corner === "none" && (p.chaise ?? "none") === "none") {
        rows.push(
          <Row key="arms" label="Arms">
            <Segmented ariaLabel="Arms" value={p.arms ?? "both"} onChange={guard((arms) => setParams({ arms }))} options={[{ value: "both", label: "Both" }, { value: "left", label: "Left" }, { value: "right", label: "Right" }, { value: "none", label: "None" }]} />
          </Row>,
        );
      }
      rows.push(<p key="lr" className="text-[11px] text-muted">Left and right are as you stand facing the sofa.</p>);
    } else {
      rows.push(
        <Row key="arms" label="Arms">
          <Segmented ariaLabel="Arms" value={p.arms ?? "both"} onChange={guard((arms) => setParams({ arms }))} options={[{ value: "both", label: "Both" }, { value: "left", label: "Left" }, { value: "right", label: "Right" }, { value: "none", label: "None" }]} />
        </Row>,
      );
    }
    rows.push(
      <div key="sofaDims" className="grid grid-cols-2 gap-3">
        <NumberField label="Seat height" value={p.seatHeightCm ?? 45} min={10} max={f.heightCm} disabled={locked} onCommit={(seatHeightCm) => setParams({ seatHeightCm })} />
        <NumberField label="Seat depth" hint="cushion" value={p.cushionDepthCm ?? Math.round(lay.sectionDepth - lay.backThickness)} min={20} max={lay.sectionDepth - 8} disabled={locked} onCommit={(cushionDepthCm) => setParams({ cushionDepthCm })} />
        <NumberField label="Arm width" value={p.armWidthCm ?? 20} min={0} max={60} disabled={locked} onCommit={(armWidthCm) => setParams({ armWidthCm })} />
        <NumberField label="Arm height" value={Math.round(lay.armHeight)} min={10} max={f.heightCm} disabled={locked} onCommit={(armHeightCm) => setParams({ armHeightCm })} />
        <NumberField label="Foot height" value={Math.round(lay.legHeight)} min={0} max={40} disabled={locked} onCommit={(legHeightCm) => setParams({ legHeightCm })} />
      </div>,
    );
    const recl = new Set(p.recliners ?? []);
    rows.push(
      <div key="recliners">
        <FieldLabel hint="tap a seat">Recliner seats</FieldLabel>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Recliner seats">
          {lay.seats.map((st, i) => {
            const on = recl.has(i);
            const disabled = locked || st.kind === "chaise";
            return (
              <button
                key={i}
                aria-pressed={on}
                disabled={disabled}
                title={st.kind === "chaise" ? "Chaise ends don't recline" : undefined}
                onClick={() => {
                  const next = new Set(recl);
                  if (on) next.delete(i);
                  else next.add(i);
                  setParams({ recliners: [...next].sort((a, b) => a - b) });
                }}
                className={cx(
                  "h-7 rounded-md border px-2 text-[11.5px] font-medium",
                  on ? "border-ink bg-ink text-canvas" : "border-line text-ink-soft hover:border-line-strong",
                  disabled && "cursor-not-allowed opacity-40",
                )}
              >
                {st.kind === "corner" ? "Corner" : st.kind === "chaise" ? "Chaise" : `Seat ${i + 1}`}
              </button>
            );
          })}
        </div>
      </div>,
    );
    if (recl.size) {
      rows.push(
        <Switch key="reclined" label="Show recliners open" description="Footrests out; the extra floor they need is checked for clashes." checked={!!p.reclined} disabled={locked} onChange={(reclined: boolean) => setParams({ reclined })} />,
        <NumberField key="od" label="Open depth" hint="back to footrest" value={p.openDepthCm ?? Math.round(lay.sectionDepth + 60)} min={lay.sectionDepth} max={300} disabled={locked} onCommit={(openDepthCm) => setParams({ openDepthCm })} />,
      );
    }
  }
  if (f.category === "curtains") {
    rows.push(
      <Row key="hanging" label="Hang from">
        <Segmented ariaLabel="Hang curtains from" value={p.curtainRail ?? "pole"} onChange={guard((curtainRail) => setParams({ curtainRail }, f.accentColor ? { accentColor: hangingColor(f.accentColor, curtainRail) } : undefined))} options={HANGING_OPTIONS} />
      </Row>,
      <Select key="heading" label="Heading" value={p.curtainHeading ?? "pinch"} disabled={locked} options={HEADING_OPTIONS} onChange={(curtainHeading) => setParams({ curtainHeading })} />,
    );
  }
  if (f.category === "diningChair" || f.category === "barStool") rows.push(...seatingRows(f, setParams, locked));
  if (f.category === "barStool" && !isSeating(f)) {
    rows.push(<NumberField key="sh" label="Seat height" value={p.seatHeightCm ?? f.heightCm} min={30} max={f.heightCm} disabled={locked} onCommit={(seatHeightCm) => setParams({ seatHeightCm })} />);
    rows.push(<p key="bs" className="text-[11px] text-muted">Set the height above the seat to add a low back.</p>);
  }
  if (f.category === "mirrorCabinet") {
    rows.push(<NumberField key="doors" label="Mirrored doors" unit="" value={p.sections ?? 2} min={1} max={4} disabled={locked} validate={(v) => (Number.isInteger(v) ? null : "Whole number")} onCommit={(sections) => setParams({ sections })} />);
  }
  if (f.category === "coffeeTable" || f.category === "diningTable" || f.category === "sideTable" || f.category === "rug" || f.category === "mirror") {
    rows.push(
      <div key="shape" className={cx(f.category === "mirror" ? "space-y-1.5 [&_button]:px-2" : "flex items-center justify-between gap-3")}>
        <span className="block text-[12.5px] text-ink-soft">Shape</span>
        <Segmented ariaLabel="Shape" value={p.shape ?? "rect"} onChange={guard((shape) => setParams({ shape }))} options={[{ value: "rect", label: "Rectangle" }, { value: "round", label: "Round" }, { value: "oval", label: "Oval" }, ...(f.category === "mirror" ? [{ value: "arch" as const, label: "Arched" }, { value: "organic" as const, label: "Organic" }] : [])]} />
      </div>,
    );
  }
  if (f.category === "wardrobe") rows.push(...wardrobeRows(f, setParams, locked));
  if (f.category === "shelf" || f.category === "bookcase") rows.push(...shelvingRows(f, setParams, locked));
  if (f.category === "cabinet") rows.push(...cabinetRows(f, setParams, locked));
  if (f.category === "dressingRoom") rows.push(...dressingRows(f, setParams, locked));
  if (f.category === "garageStorage") rows.push(...garageRows(f, setParams, locked));
  const house = householdDef(f);
  if (house) {
    if (house.kind === "wallClock") rows.push(...clockRows(f, setParams, locked));
    if (house.fills) rows.push(<Switch key="hfill" label={house.fills} description="Turn it off to see the piece on its own." checked={p.filled !== false} disabled={locked} onChange={(filled) => setParams({ filled })} />);
    rows.push(<p key="hnote" className="text-[11px] text-muted">{house.kind === "wallClock" ? clockDef(f).note : house.note}</p>);
  }
  if (f.category === "bed") {
    rows.push(
      <Row key="headboard" label="Headboard">
        <Select<NonNullable<ProceduralParams["headboard"]>>
          ariaLabel="Headboard"
          value={p.headboard ?? "panel"}
          onChange={guard((headboard) => setParams({ headboard }))}
          options={[
            { value: "panel", label: "Upholstered panel" },
            { value: "buttoned", label: "Buttoned" },
            { value: "wingback", label: "Wingback" },
            { value: "slatted", label: "Wooden slats" },
            { value: "fourPoster", label: "Four-poster" },
            { value: "none", label: "No headboard" },
          ]}
        />
      </Row>,
      <Row key="bedBase" label="Bed base">
        <Segmented ariaLabel="Bed base" value={p.bedBase ?? "frame"} onChange={guard((bedBase) => setParams({ bedBase }))} options={[{ value: "frame", label: "On legs" }, { value: "divan", label: "Divan" }, { value: "drawers", label: "Divan, drawers" }]} />
      </Row>,
    );
  }
  if (["tvUnit", "sideboard", "bedsideTable", "chestOfDrawers"].includes(f.category)) {
    rows.push(
      <Row key="fronts" label="Fronts">
        <Segmented ariaLabel="Fronts" value={p.fronts ?? "doors"} onChange={guard((fronts) => setParams({ fronts }))} options={[{ value: "doors", label: "Doors" }, { value: "drawers", label: "Drawers" }, { value: "mixed", label: "Mixed" }, { value: "open", label: "Open" }]} />
      </Row>,
      <NumberField key="sections" label="Sections across" unit="" value={p.sections ?? 2} min={1} max={8} disabled={locked} validate={(v) => (Number.isInteger(v) ? null : "Whole number")} onCommit={(sections) => setParams({ sections })} />,
    );
  }
  if (f.category === "kitchenBase" || f.category === "kitchenWall" || f.category === "kitchenTall") {
    const builtOptions: Array<{ value: KitchenBuiltIn; label: string }> =
      f.category === "kitchenBase"
        ? [{ value: "none", label: "Cupboard" }, { value: "oven", label: "Built-in oven" }, { value: "dishwasher", label: "Dishwasher" }, { value: "washer", label: "Washing machine" }, { value: "fridge", label: "Under-counter fridge" }]
        : f.category === "kitchenTall"
          ? [{ value: "none", label: "Larder cupboard" }, { value: "oven", label: "Built-in oven" }, { value: "ovenMicrowave", label: "Oven and microwave" }, { value: "doubleOven", label: "Double oven" }, { value: "fridgeFreezer", label: "Fridge freezer" }, { value: "fridge", label: "Tall fridge" }]
          : [];
    if (builtOptions.length)
      rows.push(
        <Row key="built" label="Inside">
          <Select<KitchenBuiltIn> ariaLabel="Built in" value={p.builtIn ?? "none"} onChange={guard((builtIn) => setParams({ builtIn }))} options={builtOptions} />
        </Row>,
      );
    if ((p.builtIn ?? "none") === "none" && f.category !== "kitchenTall")
      rows.push(
        <Row key="fronts" label="Fronts">
          <Segmented
            ariaLabel="Fronts"
            value={p.fronts ?? (f.category === "kitchenBase" ? "mixed" : "doors")}
            onChange={guard((fronts) => setParams({ fronts }))}
            options={f.category === "kitchenBase" ? [{ value: "doors", label: "Doors" }, { value: "mixed", label: "Drawer + doors" }, { value: "drawers", label: "Drawers" }] : [{ value: "doors", label: "Doors" }, { value: "open", label: "Open shelves" }]}
          />
        </Row>,
        <Row key="sections" label={p.fronts === "drawers" ? "Drawers" : "Doors"}>
          <Segmented ariaLabel="How many" value={String(Math.max(1, Math.min(4, p.sections ?? 1))) as "1" | "2" | "3" | "4"} onChange={guard((v) => setParams({ sections: Number(v) }))} options={(p.fronts === "drawers" ? ["2", "3", "4"] : ["1", "2"]).map((v) => ({ value: v as "1" | "2" | "3" | "4", label: v }))} />
        </Row>,
      );
    rows.push(
      <Row key="handle" label="Handles">
        <Select ariaLabel="Handles" value={p.handle ?? "bar"} onChange={guard((handle) => setParams({ handle }))} options={HANDLES} />
      </Row>,
    );
  }
  if (f.category === "mediaWall") {
    // a product being added has no colours of its own yet
    const placed = "color" in f ? (f as FurniturePlacement) : null;
    const design = placed && designNow(placed);
    if (placed)
      rows.push(
        <Row key="mw-design" label="Design">
          <Select<string>
            ariaLabel="Media wall design"
            value={design ?? "own"}
            onChange={guard((id: string) => {
              const to = asDesign(placed, id);
              const name = MEDIA_WALL_DESIGNS.find((d) => d.id === id)?.name;
              // a name the person gave it stays
              if (to) setParams({}, { ...to, ...(name && MEDIA_WALL_DESIGNS.some((d) => d.name === placed.name) ? { name } : {}) });
            })}
            options={[...(design ? [] : [{ value: "own", label: "Your own" }]), ...MEDIA_WALL_DESIGNS.map((d) => ({ value: d.id, label: d.label }))]}
          />
        </Row>,
      );
    rows.push(
      <Row key="recess" label="TV recess">
        <Select<string> ariaLabel="TV recess" value={String(p.recessInches ?? 65)} onChange={guard((v) => setParams({ recessInches: Number(v) }))} options={[{ value: "0", label: "No recess" }, ...[...new Set([32, 43, 50, 55, 65, 75, 77, 83, 85, 98, p.recessInches || 65])].sort((a, b) => a - b).map((n) => ({ value: String(n), label: `For a ${n}" TV` }))]} />
      </Row>,
      <Row key="fire" label="Electric fire">
        <Segmented ariaLabel="Electric fire" value={p.fire ? "yes" : "no"} onChange={guard((v) => setParams({ fire: v === "yes" }))} options={[{ value: "yes", label: "Fire" }, { value: "no", label: "None" }]} />
      </Row>,
      <p key="mw-hint" className="text-[11px] text-muted">Main colour is the plaster, accent colour the shelves and fire surround. Drag a wall TV over the recess, or use Put in on the toolbar, and the recess is cut to fit it. Other things can stand in the recess and on the shelves.</p>,
    );
  }
  if (f.category === "staircase")
    rows.push(
      <Row key="risers" label="Risers">
        <Segmented ariaLabel="Risers" value={p.openRisers ? "open" : "closed"} onChange={guard((v) => setParams({ openRisers: v === "open" }))} options={[{ value: "closed", label: "Closed" }, { value: "open", label: "Open" }]} />
      </Row>,
      <Row key="understairs" label="Under the stairs">
        <Segmented ariaLabel="Under the stairs" value={p.understairs ?? "open"} onChange={guard((understairs) => setParams({ understairs }))} options={[{ value: "open", label: "Nothing" }, { value: "cupboard", label: "Cupboard" }]} />
      </Row>,
    );
  if (f.category === "plant") {
    const species = p.plantSpecies;
    // switching plant or size takes that plant's real size, pot and colours
    const apply = (sp: PlantSpecies, size: PlantSize) => {
      const patch = plantPatch(sp, size);
      setParams({ ...patch.params, hanging: patch.hanging || undefined }, {
        widthCm: patch.widthCm,
        depthCm: patch.depthCm,
        heightCm: patch.heightCm,
        color: patch.color,
        accentColor: patch.accentColor,
        ...("name" in f ? { name: patch.name } : {}),
        ...(patch.elevationCm !== undefined && "elevationCm" in f && (f as FurniturePlacement).elevationCm === 0 ? { elevationCm: patch.elevationCm } : {}),
      });
    };
    const size = species ? (p.plantSize ?? nearestPlantSize(species, f.heightCm)) : "medium";
    rows.push(
      <Row key="plant" label="Plant">
        <Select<string>
          ariaLabel="Plant"
          value={species ?? "generic"}
          onChange={guard((v: string) => {
            if (v === "generic") setParams({ plantSpecies: undefined, plantSize: undefined, potStyle: undefined, potCm: undefined, hanging: undefined });
            else apply(v as PlantSpecies, size);
          })}
          options={[{ value: "generic", label: "Simple plant shape" }, ...PLANT_ORDER.map((s) => ({ value: s, label: PLANT_SPECIES[s].label }))]}
        />
      </Row>,
    );
    if (species) {
      const sizes = PLANT_SPECIES[species].sizes;
      if (sizes.length > 1)
        rows.push(
          <Row key="psize" label="Size">
            <Segmented<PlantSize> ariaLabel="Plant size" value={size} onChange={guard((sz: PlantSize) => apply(species, sz))} options={sizes.map((x) => ({ value: x.size, label: plantSizeLabel(species, x.size).replace(/^./, (c) => c.toUpperCase()) }))} />
          </Row>,
        );
      rows.push(
        <Row key="pot" label="Pot">
          <Select<PotStyle> ariaLabel="Pot" value={p.potStyle ?? "cylinder"} onChange={guard((potStyle: PotStyle) => setParams({ potStyle }))} options={POT_STYLES} />
        </Row>,
        <NumberField key="potcm" label="Pot width" value={p.potCm ?? Math.round(f.widthCm * 0.45)} min={4} max={150} disabled={locked} onCommit={(potCm) => setParams({ potCm })} />,
        <p key="pnote" className="text-[11px] text-muted">{PLANT_SPECIES[species].note}</p>,
      );
    }
  }
  if (isBathroom(f.category)) {
    const cat = f.category;
    const kind = bathroomKind(cat, p);
    const types = bathroomTypes(cat);
    // switching type takes that type's usual size; colours stay as chosen
    const pickType = (k: string) => {
      const t = types.find(([v]) => v === k)?.[1];
      if (t) setParams({ ...t.params, showerScreen: cat === "bath" && k === "builtIn" ? !!p.showerScreen : undefined, fittingSide: p.fittingSide ?? t.params.fittingSide }, { widthCm: t.widthCm, depthCm: t.depthCm, heightCm: t.heightCm });
    };
    rows.push(
      <Row key="bathkind" label="Type">
        {types.length > 3 ? (
          <Select<string> ariaLabel="Type" value={kind} onChange={guard(pickType)} options={types.map(([v, t]) => ({ value: v, label: t.label }))} />
        ) : (
          <Segmented<string> ariaLabel="Type" value={kind} onChange={guard(pickType)} options={types.map(([v, t]) => ({ value: v, label: t.label }))} />
        )}
      </Row>,
    );
    if (cat === "bath" && kind === "builtIn")
      rows.push(<Switch key="screen" label="Shower over the bath" description="A glass screen and a shower at the tap end" checked={!!p.showerScreen} disabled={locked} onChange={(showerScreen) => setParams({ showerScreen })} />);
    if (cat === "bath" || cat === "shower") {
      const label = cat === "bath" ? "Taps at" : kind === "walkIn" ? "Closed end" : kind === "quadrant" ? "Door at" : "Glass side";
      rows.push(
        <Row key="side" label={label}>
          <Segmented<"left" | "right"> ariaLabel={label} value={p.fittingSide ?? (bathroomType(cat, p).params.fittingSide as "left" | "right")} onChange={guard((fittingSide: "left" | "right") => setParams({ fittingSide }))} options={[{ value: "left", label: "Left" }, { value: "right", label: "Right" }]} />
        </Row>,
      );
    }
    if (cat === "bath" && kind === "builtIn") {
      const { shelf } = bathLayout(f);
      const [lo, hi] = endShelfRange(f);
      rows.push(
        <Row key="endShelf" label="Shelf at one end">
          <Segmented<"none" | "taps" | "far"> ariaLabel="Shelf at one end" value={p.endShelf ?? "none"} onChange={guard((v: "none" | "taps" | "far") => setParams({ endShelf: v === "none" ? undefined : v }))} options={[{ value: "none", label: "None" }, { value: "taps", label: "Tap end" }, { value: "far", label: "Far end" }]} />
        </Row>,
      );
      if (shelf) rows.push(<NumberField key="endShelfCm" label="Shelf width" value={Math.round(shelf.x1 - shelf.x0)} min={lo} max={hi} disabled={locked} onCommit={(endShelfCm) => setParams({ endShelfCm })} />);
      else if (p.endShelf) rows.push(<p key="endShelfShort" className="text-[11px] text-muted">This bath is too short for a shelf as well.</p>);
    }
    rows.push(<p key="bathnote" className="text-[11px] text-muted">{bathroomType(cat, p).note}</p>);
  }
  if (f.category === "appliance") rows.push(...kitchenRows(f, setParams, locked));
  if (f.category === "appliance" && p.appliance === "sink" && !p.kitchenDesign) {
    rows.push(
      <Row key="bowls" label="Bowls">
        <Segmented ariaLabel="Bowls" value={String(p.bowls ?? 1) as "1" | "2"} onChange={guard((v) => setParams({ bowls: Number(v) as 1 | 2 }))} options={[{ value: "1", label: "One" }, { value: "2", label: "One and a half" }]} />
      </Row>,
    );
  }
  if (f.category === "lighting") {
    rows.push(
      <Row key="lamp" label="Type">
        <Select<NonNullable<ProceduralParams["lamp"]>> ariaLabel="Lamp type" value={p.lamp ?? "floor"} onChange={guard((lamp) => setParams({ lamp, lampStyle: undefined }))} options={(Object.keys(LAMP_META) as Array<NonNullable<ProceduralParams["lamp"]>>).filter((k) => k !== "mirror").map((k) => ({ value: k, label: LAMP_META[k].label }))} />
      </Row>,
    );
    const styles = stylesFor(p.lamp ?? "floor");
    if (styles.length)
      rows.push(
        <Row key="lampStyle" label="Design">
          <Select<LightStyle | "plain">
            ariaLabel="Light design"
            value={p.lampStyle ?? "plain"}
            onChange={guard((v) => {
              const next = v === "plain" ? undefined : v;
              const preset = PRESETS.find((x) => x.category === "lighting" && x.params.lamp === (p.lamp ?? "floor") && x.params.lampStyle === next);
              if (!preset) return;
              // a design comes at its own size; what hangs from the ceiling keeps its top where it was
              const top = (f.elevationCm ?? 0) + f.heightCm;
              setParams(
                { lampStyle: next, shade: preset.params.shade },
                { widthCm: preset.widthCm, depthCm: preset.depthCm, heightCm: preset.heightCm, color: preset.color, accentColor: preset.accentColor, light: { ...newLight(preset.params), on: lightOf(f).on }, ...(hangsFromCeiling(p.lamp) && f.elevationCm !== undefined ? { elevationCm: Math.max(0, top - preset.heightCm) } : {}) },
              );
            })}
            options={[{ value: "plain" as const, label: `Plain ${LAMP_META[p.lamp ?? "floor"].label.toLowerCase()}` }, ...styles.map((v) => ({ value: v, label: LIGHT_STYLES[v].label }))]}
          />
        </Row>,
      );
    if (p.lamp !== "spot" && p.lamp !== "strip" && p.lamp !== "picture" && (!p.lampStyle || p.lampStyle === "tripod")) {
      rows.push(
        <Row key="shade" label="Shade">
          <Select<NonNullable<ProceduralParams["shade"]>>
            ariaLabel="Lamp shade"
            value={p.shade ?? "drum"}
            onChange={guard((shade) => setParams({ shade }))}
            options={[
              { value: "drum", label: "Drum" },
              { value: "cone", label: "Empire (cone)" },
              { value: "dome", label: "Dome" },
              { value: "globe", label: "Globe" },
              { value: "none", label: "No shade (bare bulb)" },
            ]}
          />
        </Row>,
      );
    }
  }
  if (f.category === "tv") {
    const inches = p.screenInches ?? 55;
    const mount = tvMountKind({ params: p });
    rows.push(
      <Row key="tvsize" label="Screen">
        <Select<string>
          ariaLabel="Screen size"
          value={String(inches)}
          onChange={guard((v: string) => {
            const n = Number(v);
            setParams({ screenInches: n }, tvSize(n, mount));
          })}
          options={TV_SIZES.map((n) => ({ value: String(n), label: `${n}" (${Math.round(tvSize(n, mount).widthCm)} cm wide)` }))}
        />
      </Row>,
      <Row key="tvmount" label="Mount">
        <Segmented ariaLabel="TV mount" value={mount} onChange={guard((m: TvMountKind) => (onTvMount ? onTvMount(m) : setParams({ tvMount: m === "stand" ? "stand" : "wall", tvArm: m === "arm", tvPulled: m === "arm" }, tvSize(inches, m))))} options={[{ value: "stand", label: "Stand" }, { value: "wall", label: "Flat on wall" }, { value: "arm", label: "Pull-out" }]} />
      </Row>,
      <Switch key="tvon" label="Screen on" checked={!!p.tvOn} disabled={locked} onChange={(tvOn) => setParams({ tvOn })} />,
      <p key="tvnote" className="text-[11px] text-muted">Size is worked out from the diagonal (16:9). Type the exact width and height above if you have the spec.</p>,
    );
  }
  if (f.category === "monitor") {
    const size = (v: { inches: number; wide?: boolean }) => `${v.inches}${v.wide ? "w" : ""}`;
    const sizes = MONITOR_SIZES.map((v) => ({ value: size(v), label: `${v.inches}"${v.wide ? " ultrawide" : ""} (${Math.round(monitorSize(v.inches, v.wide).widthCm)} cm wide)` }));
    rows.push(
      <Row key="monitorsize" label="Screen">
        <Select<string>
          ariaLabel="Screen size"
          value={size({ inches: p.screenInches ?? 27, wide: p.screenWide })}
          onChange={guard((v: string) => {
            const to = MONITOR_SIZES.find((x) => size(x) === v)!;
            setParams({ screenInches: to.inches, screenWide: !!to.wide }, monitorSize(to.inches, to.wide));
          })}
          options={sizes}
        />
      </Row>,
      <Switch key="lightBar" label="Light bar" description="Sits on top and lights the desk" checked={!!p.lightBar} disabled={locked} onChange={(lightBar) => {
        setParams({ lightBar }, lightBar && !f.light ? { light: newLight({ lightBar }) } : {});
        if (lightBar) onNewLight?.();
      }} />,
    );
  }
  const power = f.category === "tv" ? null : powerOf(f);
  if (power) rows.push(<Switch key="power" label={`${power.noun[0].toUpperCase()}${power.noun.slice(1)} on`} checked={isOn(f)} disabled={locked} onChange={(on) => setParams({ on })} />);
  if (f.category === "mirror") {
    rows.push(
      <Row key="mount" label="Mount">
        <Segmented
          ariaLabel="Mirror mount"
          value={p.mount ?? "wall"}
          onChange={guard((mount: "wall" | "leaning") => setParams({ mount }, mount === "leaning" ? { elevationCm: 0, depthCm: Math.max(f.depthCm, Math.round(f.heightCm * 0.14)) } : { depthCm: 3 }))}
          options={[{ value: "wall", label: "On the wall" }, { value: "leaning", label: "Leaning" }]}
        />
      </Row>,
    );
    if (p.mount === "leaning") rows.push(<p key="lean" className="text-[11px] text-muted">The depth sets how far the foot stands from the wall, and so the lean.</p>);
  }
  if (f.category === "dressingTable") {
    const withMirror = p.withMirror !== false;
    const [mirrorLabel, mirrorNote] = tableDef(f).mirrorSwitch ?? ["Mirror", "A mirror standing on the table"];
    rows.push(
      <Row key="tableDesign" label="Design">
        <Select<DressingTableDesign>
          ariaLabel="Dressing table design"
          value={tableDesign(f)}
          disabled={locked}
          onChange={guard((design: DressingTableDesign) => {
            const next = setTableDesign(f, design);
            setParams(next.params, next.extra);
          })}
          options={(Object.keys(TABLE_DESIGNS) as DressingTableDesign[]).map((value) => ({ value, label: TABLE_DESIGNS[value].label }))}
        />
      </Row>,
      <Switch key="withMirror" label={mirrorLabel} description={mirrorNote} checked={withMirror} disabled={locked} onChange={(on) => {
        const next = setDressingMirror(f, on);
        setParams(next.params, next.extra);
      }} />,
    );
    if (withMirror && tableDesign(f) !== "liftUp")
      rows.push(
        <Row key="tableMirror" label="Mirror shape">
          <Segmented<TableMirrorShape>
            ariaLabel="Mirror shape"
            value={tableMirror(f)}
            onChange={guard((shape: TableMirrorShape) => setParams({ tableMirror: shape }))}
            options={(Object.keys(MIRROR_SHAPES) as TableMirrorShape[]).map((v) => ({ value: v, label: MIRROR_SHAPES[v] }))}
          />
        </Row>,
      );
    if (withMirror)
      rows.push(
        <Row key="mirrorLights" label="Lights on the mirror">
          <Segmented<MirrorLights>
            ariaLabel="Lights on the mirror"
            value={p.mirrorLights ?? "none"}
            onChange={guard((mirrorLights: MirrorLights) => {
              const fresh = mirrorLights !== "none" && !hasMirrorLights(f);
              setParams({ mirrorLights }, fresh ? { light: { ...(f.light ?? newLight({ mirrorLights })), on: true } } : {});
              if (fresh) onNewLight?.();
            })}
            options={(Object.keys(MIRROR_LIGHTS) as MirrorLights[]).map((v) => ({ value: v, label: MIRROR_LIGHTS[v] }))}
          />
        </Row>,
      );
  }
  if (f.category === "wallArt") {
    rows.push(<ArtPicker key="art" params={p} setParams={(patch) => !locked && setParams(patch)} locked={locked} />);
    rows.push(<Switch key="pictureLight" label="Light above it" description="A picture light fixed over the frame" checked={!!p.pictureLight} disabled={locked} onChange={(pictureLight) => {
      setParams({ pictureLight }, pictureLight && !f.light ? { light: newLight({ pictureLight }) } : {});
      if (pictureLight) onNewLight?.();
    }} />);
    if (p.pictureLight)
      rows.push(
        <Row key="pictureLightFinish" label="Fitting">
          <Segmented<PictureLightFinish> ariaLabel="Picture light fitting" value={p.pictureLightFinish ?? "brass"} onChange={guard((pictureLightFinish: PictureLightFinish) => setParams({ pictureLightFinish }))} options={(Object.keys(PICTURE_LIGHT_FINISHES) as PictureLightFinish[]).map((v) => ({ value: v, label: PICTURE_LIGHT_FINISHES[v].label }))} />
        </Row>,
      );
  }
  if (f.category === "rug") {
    rows.push(
      <Row key="rugPattern" label="Pattern">
        <Select<NonNullable<ProceduralParams["rugPattern"]>>
          ariaLabel="Rug pattern"
          value={p.rugPattern ?? "border"}
          onChange={guard((rugPattern) => setParams({ rugPattern }))}
          options={RUG_PATTERNS}
        />
      </Row>,
    );
  }
  rows.push(...designRows(f, setParams, locked));
  const legs = legRow(f, setParams, locked);
  if (legs) rows.push(legs);
  if ((f.category === "diningChair" && !isSeating(f)) || (f.category === "wardrobe" && p.wardrobeDoors !== "open")) {
    rows.push(
      <Row key="legs" label="Base">
        <Segmented ariaLabel="Base" value={p.legs ?? "block"} onChange={guard((legs) => setParams({ legs }))} options={[{ value: "tapered", label: "Tapered" }, { value: "block", label: "Block" }, { value: "metal", label: "Metal" }, { value: "plinth", label: "Plinth" }]} />
      </Row>,
    );
  }
  if (!rows.length) return null;
  return <div className="space-y-3">{rows}</div>;
}


/** Where a wall-mounted TV sits: which wall, how far along, how high, with one-click centring. */
/** A piece with its back on a wall: slide it along the wall by exact distances. */
function AlongWallSection({ room, p, set, locked }: { room: Room; p: FurniturePlacement; set: (patch: Partial<FurniturePlacement>) => void; locked: boolean }) {
  const at = pieceAlongWall(room, p);
  if (!at) return null;
  const to = (left: number) => set(slideAlongWall(room, p, at.wall, Math.max(0, Math.min(at.length - p.widthCm, left))));
  return (
    <Section title={`Along the ${wallName(room, at.wall).toLowerCase()}`}>
      <div className="space-y-3" data-testid="along-wall">
        <div className="grid grid-cols-2 gap-3">
          <NumberField label="From the left corner" value={at.leftCm} disabled={locked} min={0} max={at.length} onCommit={to} />
          <NumberField label="From the right corner" value={at.rightCm} disabled={locked} min={0} max={at.length} onCommit={(r) => to(at.length - r - p.widthCm)} />
        </div>
        <div className="flex flex-wrap gap-1.5">
          <Button size="sm" disabled={locked || at.leftCm <= 0} onClick={() => to(at.leftCm - 10)} aria-label="Slide 10 cm left">
            ← 10 cm
          </Button>
          <Button size="sm" disabled={locked || at.rightCm <= 0} onClick={() => to(at.leftCm + 10)} aria-label="Slide 10 cm right">
            10 cm →
          </Button>
          <Button size="sm" disabled={locked} onClick={() => to((at.length - p.widthCm) / 2)}>
            Centre on the wall
          </Button>
        </div>
        <p className="text-[11.5px] text-muted">Left and right as you face the wall. The back stays against it.</p>
      </div>
    </Section>
  );
}

/** A piece on a wall: exact gaps to the door, window or piece beside it, and lining up with anything else on that wall. */
function WallNeighboursSection({ room, p, set, locked }: { room: Room; p: FurniturePlacement; set: (patch: Partial<FurniturePlacement>) => void; locked: boolean }) {
  const [withKey, setWithKey] = React.useState("");
  const flatWall = useUIStore((s) => s.wallFlat?.wall ?? null);
  const floating = useUIStore((s) => s.settings.floating);
  const ctx = wallContext(room, p, flatWall ?? undefined);
  if (!ctx || !ctx.things.length) return null;
  const gaps = gapsOf(ctx);
  const mid = (ctx.self.x0 + ctx.self.x1) / 2;
  const nearest = [...ctx.things].sort((a, b) => Math.abs((a.x0 + a.x1) / 2 - mid) - Math.abs((b.x0 + b.x1) / 2 - mid))[0];
  const t = ctx.things.find((x) => x.key === withKey) ?? nearest;
  const rel = relationTo(ctx, t);
  const hangs = isWallPiece(p) || !needsSupport(p) || (floating && p.elevationCm > 0);
  const g = (v: number) => (v < 0 ? "Can't be less than 0" : null);
  return (
    <Section title="Next to things on this wall">
      <div className="space-y-3" data-testid="wall-neighbours">
        <div className="grid grid-cols-2 gap-3">
          <NumberField label={`Gap to ${ctx.left ? ctx.left.name : "the corner"}`} hint="on the left" value={gaps.left} disabled={locked} min={0} max={ctx.wall.length} validate={g} onCommit={(v) => set(gapLeft(ctx, p, v))} />
          <NumberField label={`Gap to ${ctx.right ? ctx.right.name : "the corner"}`} hint="on the right" value={gaps.right} disabled={locked} min={0} max={ctx.wall.length} validate={g} onCommit={(v) => set(gapRight(ctx, p, v))} />
        </div>
        {(ctx.left || ctx.right) && (
          <Button size="sm" disabled={locked} onClick={() => set(centreBetween(ctx, p))}>
            Centre in the space between
          </Button>
        )}
        <div>
          <FieldLabel>Line up with</FieldLabel>
          <Select ariaLabel="Line up with" value={t.key} onChange={setWithKey} options={ctx.things.map((x) => ({ value: x.key, label: x.name }))} />
        </div>
        <div className="flex flex-wrap gap-1.5">
          <Button size="sm" disabled={locked} onClick={() => set(alignAcross(ctx, p, t, "centre"))}>Centre on it</Button>
          <Button size="sm" disabled={locked} onClick={() => set(alignAcross(ctx, p, t, "left"))}>Left edges</Button>
          <Button size="sm" disabled={locked} onClick={() => set(alignAcross(ctx, p, t, "right"))}>Right edges</Button>
        </div>
        {hangs && (
          <>
            <div className="flex flex-wrap gap-1.5">
              <Button size="sm" disabled={locked} onClick={() => set({ elevationCm: alignUp(p, t, "top", room.ceilingHeightCm) })}>Tops level</Button>
              <Button size="sm" disabled={locked} onClick={() => set({ elevationCm: alignUp(p, t, "middle", room.ceilingHeightCm) })}>Middles level</Button>
              <Button size="sm" disabled={locked} onClick={() => set({ elevationCm: alignUp(p, t, "bottom", room.ceilingHeightCm) })}>Bottoms level</Button>
            </div>
            <NumberField
              label="Gap above it"
              hint="bottom of this to its top"
              value={Math.max(0, Math.round(ctx.self.y0 - t.y1))}
              disabled={locked}
              min={0}
              max={room.ceilingHeightCm}
              validate={g}
              onCommit={(v) => set({ elevationCm: gapAbove(p, t, v, room.ceilingHeightCm) })}
            />
          </>
        )}
        <p className="text-[11.5px] text-muted" data-testid="wall-relation">
          {rel.across}. {hangs ? `${rel.up}.` : ""}
        </p>
        {flatWall !== ctx.wall.id && (
          <Button size="sm" variant="secondary" onClick={() => void openWallFlat(room, ctx.wall.id)}>
            See this wall flat
          </Button>
        )}
      </div>
    </Section>
  );
}

/** Seats: jump to the view of someone sitting there. */
function SitHere({ room, p }: { room: Room; p: FurniturePlacement }) {
  const goToView = useUIStore((s) => s.goToView);
  const seats = seatsIn({ furniture: [p] });
  if (!seats.length) return null;
  return (
    <Section title="See the room from here">
      <div className="flex flex-wrap gap-1.5">
        {seats.map((seat, i) => (
          <Button key={i} size="sm" onClick={() => goToView(seatView(room, seat))}>
            {seats.length > 1 ? `Sit in seat ${i + 1}` : "Sit here"}
          </Button>
        ))}
      </div>
    </Section>
  );
}

/** A TV on a pull-out bracket: out or back, how far, and which way it is turned. */
function TvArmSection({ room, tv, setParams, locked }: { room: Room; tv: FurniturePlacement; setParams: (p: Partial<ProceduralParams>) => void; locked: boolean }) {
  const { outCm, turnDeg } = pulledSetting(tv);
  const furthest = maxOut(tv.widthCm);
  const most = maxTurn(tv.widthCm, outCm);
  const seat = seatToFace(tv, room);
  const turn = (by: number) => setParams({ tvPulled: true, tvTurnDeg: Math.max(-most, Math.min(most, turnDeg + by)) });
  // as you look at the screen: clockwise from above swings it to your left
  const facing = turnDeg === 0 ? "Straight ahead" : `${Math.abs(turnDeg)}° to the ${turnDeg > 0 ? "left" : "right"}`;
  return (
    <Section title="Pull-out bracket">
      <div className="space-y-3" data-testid="tv-arm-section">
        <Switch label="Pulled out" description={tv.params.tvPulled ? "Switch off to push it back to the wall." : "Folded flat against the wall."} checked={!!tv.params.tvPulled} disabled={locked} onChange={(tvPulled) => setParams({ tvPulled })} />
        {tv.params.tvPulled && (
          <>
            <NumberField label="Out from the wall" hint={`up to ${furthest} cm`} value={outCm} min={MIN_OUT_CM} max={furthest} disabled={locked} onCommit={(tvOutCm) => setParams({ tvOutCm })} />
            <div>
              <div className="flex items-center justify-between gap-2">
                <Button size="sm" disabled={locked || turnDeg >= most} onClick={() => turn(10)} aria-label="Turn the TV to the left">
                  Left
                </Button>
                <span className="text-[12px] tabular-nums text-ink" data-testid="tv-facing">{facing}</span>
                <Button size="sm" disabled={locked || turnDeg <= -most} onClick={() => turn(-10)} aria-label="Turn the TV to the right">
                  Right
                </Button>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {seat && (
                  <Button size="sm" disabled={locked} onClick={() => setParams({ tvTurnDeg: turnToFace(tv, seat) })}>
                    Face the {typeName(seat.category)}
                  </Button>
                )}
                <Button size="sm" disabled={locked || turnDeg === 0} onClick={() => setParams({ tvTurnDeg: 0 })}>
                  Straighten
                </Button>
              </div>
            </div>
            <p className="text-[11px] text-muted">
              At {outCm} cm out this screen turns up to {most}° each way{most < 60 ? " before its corner meets the wall. Pull it further out to turn it more" : ""}. Brackets differ, so check yours.
            </p>
          </>
        )}
      </div>
    </Section>
  );
}

function TvWallSection({ room, tv, set, locked }: { room: Room; tv: FurniturePlacement; set: (patch: Partial<FurniturePlacement>) => void; locked: boolean }) {
  const wall = tvWall(tv, room);
  const along = alongWall(tv, wall, room);
  const len = wallLengthOf(room, wall);
  const unit = nearestUnit(tv, room);
  const centre = tv.elevationCm + tv.heightCm / 2;
  const unitTop = unit ? unit.elevationCm + unit.heightCm : null;
  return (
    <Section title="On the wall">
      <div className="space-y-3">
        <Select<WallId>
          ariaLabel="TV wall"
          value={wall}
          disabled={locked}
          onChange={(w) => set(moveTvAlongWall(tv, room, w))}
          options={wallIds(room).map((w) => ({ value: w, label: wallName(room, w) }))}
        />
        <div className="flex flex-wrap gap-1.5">
          {unit && (
            <Button size="sm" disabled={locked} onClick={() => set(mountTvOnWall(tv, room, { over: "unit" }).patch)}>
              Centre over the {typeName(unit.category)}
            </Button>
          )}
          <Button size="sm" disabled={locked} onClick={() => set(moveTvAlongWall(tv, room, wall, len / 2))}>
            Centre on wall
          </Button>
          <Button size="sm" disabled={locked} onClick={() => set({ elevationCm: elevationForCentre(SEATED_EYE_CM, tv.heightCm, room.ceilingHeightCm) })}>
            Eye level ({SEATED_EYE_CM} cm)
          </Button>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <NumberField
            label="Centre from left corner"
            hint="facing the wall"
            value={Math.round(along)}
            disabled={locked}
            min={0}
            max={len}
            onCommit={(a) => set(moveTvAlongWall(tv, room, wall, a))}
          />
          <NumberField
            label="Screen centre height"
            hint="from the floor"
            value={Math.round(centre)}
            disabled={locked}
            min={0}
            max={room.ceilingHeightCm}
            onCommit={(c) => set({ elevationCm: elevationForCentre(c, tv.heightCm, room.ceilingHeightCm) })}
          />
        </div>
        <p className="text-[11px] text-muted">
          Bottom of the screen {Math.round(tv.elevationCm)} cm from the floor
          {unitTop !== null && tv.elevationCm >= unitTop ? `, ${Math.round(tv.elevationCm - unitTop)} cm above ${unit!.name}` : ""}. You can still drag it along the wall.
        </p>
      </div>
    </Section>
  );
}

/** Someone in the room: who they are, how tall, how they look, and whether they stand, sit or walk about. */
function PersonSection({ room, person, set, locked }: { room: Room; person: FurniturePlacement; set: (patch: Partial<FurniturePlacement>) => void; locked: boolean }) {
  const pose = person.params.pose ?? "stand";
  const seat = nearestSeat(room, person.xCm, person.zCm, 100000, person.id);
  const seatPiece = seat ? room.furniture.find((x) => x.id === seat.pieceId) : undefined;
  const seatName = seatPiece ? `the ${typeName(seatPiece.category)}` : null;
  const param = (patch: Partial<ProceduralParams>) => !locked && set({ params: { ...person.params, ...patch } });
  const { feet, inches } = toFeetInches(person.heightCm);
  const tall = (ft: number, inch: number) => set(personSize(fromFeetInches(ft, inch)));
  const sitDown = () => {
    if (!seat) return;
    set({ xCm: round(seat.xCm), zCm: round(seat.zCm), rotationDeg: seat.rotationDeg, elevationCm: 0, params: { ...person.params, pose: "sit", sitCm: Math.round(seat.seatCm) } });
  };
  return (
    <Section title="Person">
      <div className="space-y-3" data-testid="person-section">
        <Segmented<"girl" | "guy">
          ariaLabel="Girl or guy"
          value={person.params.figure ?? "guy"}
          onChange={(figure) => {
            if (locked) return;
            // "Girl" becomes "Guy"; a name of their own stays
            const name = person.name.replace(/^(Girl|Guy)(?= standing still$|$)/, figure === "girl" ? "Girl" : "Guy");
            set({ name, params: { ...person.params, figure } });
          }}
          options={[
            { value: "girl", label: "Girl" },
            { value: "guy", label: "Guy" },
          ]}
        />
        <div>
          <div className="grid grid-cols-2 gap-2.5">
            <NumberField label="Feet" unit="ft" value={feet} min={2} max={7} step={1} disabled={locked} onCommit={(v) => tall(Math.round(v), inches)} />
            <NumberField label="Inches" unit="in" value={inches} min={0} max={11.5} step={1} disabled={locked} onCommit={(v) => tall(feet, v)} />
          </div>
          <p className="mt-1.5 text-[11.5px] text-muted">
            {formatFeetInches(person.heightCm)} tall, or {Math.round(person.heightCm)} cm.{isChild(person) ? " Under 4 ft 7 they have a child's build." : ""}
          </p>
        </div>
        <Switch label="Plain figure, for scale" description="All one grey, to judge sizes by." checked={!!person.params.plain} onChange={(plain) => param({ plain: plain || undefined })} />
        {!person.params.plain && (
          <>
            <Swatches label="Skin" colours={SKIN_TONES} value={person.params.skin ?? DEFAULT_SKIN} disabled={locked} onPick={(skin) => param({ skin })} />
            <Swatches label="Hair" colours={HAIR_COLOURS} value={person.params.hair ?? DEFAULT_HAIR} disabled={locked} onPick={(hair) => param({ hair })} />
          </>
        )}
        <Segmented<"stand" | "sit" | "walk">
          ariaLabel="Pose"
          value={pose}
          onChange={(v) => {
            if (locked) return;
            if (v === "sit") return sitDown();
            set({ elevationCm: 0, params: { ...person.params, pose: v } });
          }}
          options={[
            { value: "stand", label: "Standing" },
            { value: "sit", label: "Sitting" },
            { value: "walk", label: "Walking" },
          ]}
        />
        {seat ? (
          <Button size="sm" disabled={locked} onClick={sitDown}>
            Sit on {seatName}
          </Button>
        ) : (
          <p className="text-[11.5px] text-muted">Add a sofa, armchair, chair, stool or bed to sit someone down.</p>
        )}
        <p className="text-[11.5px] leading-relaxed text-muted">
          {pose === "walk"
            ? "Walks about this room, sits down, looks in mirrors, opens doors and uses things. With someone else here, they talk and sit together. They wait here while selected: tap away and they set off."
            : "Drag a person onto a seat and they sit down; drag them off and they stand up."}
        </p>
      </div>
    </Section>
  );
}

function Swatches({ label, colours, value, disabled, onPick }: { label: string; colours: string[]; value: string; disabled: boolean; onPick: (c: string) => void }) {
  return (
    <div>
      <FieldLabel>{label}</FieldLabel>
      <div className="flex flex-wrap gap-2">
        {colours.map((c, i) => (
          <button
            key={c}
            type="button"
            aria-label={`${label} ${i + 1}`}
            aria-pressed={c === value}
            disabled={disabled}
            onClick={() => onPick(c)}
            className={cx("h-8 w-8 rounded-full border border-line disabled:opacity-50", c === value && "ring-2 ring-ink ring-offset-2 ring-offset-surface")}
            style={{ background: c }}
          />
        ))}
      </div>
    </div>
  );
}

/**
 * Wardrobe options: the type (picking one takes its usual size), corner side
 * and arm depth, doors and their look, which doors are mirrors, handles,
 * drawers, cornice, and doors shown open.
 */
function wardrobeRows(f: Pick<FurniturePlacement, "category" | "params" | "depthCm" | "heightCm" | "widthCm">, setParams: (p: Partial<ProceduralParams>, extra?: Partial<FurniturePlacement>) => void, locked: boolean): React.ReactNode[] {
  const p = f.params;
  const guard = <T,>(fn: (v: T) => void) => (v: T) => !locked && fn(v);
  const typeKey = wardrobeTypeKey(f);
  const lay = wardrobeLayout(f);
  const doors = lay.runs.flatMap((r) => r.doors);
  const rows: React.ReactNode[] = [];
  const pickType = (k: string) => {
    const t = WARDROBE_TYPES.find(([v]) => v === k)?.[1];
    if (!t) return;
    const sliding = t.params.wardrobeDoors === "sliding";
    setParams({ ...t.params, sections: sliding ? 2 : t.params.corner && t.params.corner !== "none" ? undefined : 2, mirrorDoors: undefined, doorsOpen: false, drawers: sliding ? undefined : p.drawers }, { widthCm: t.widthCm, depthCm: t.depthCm, heightCm: t.heightCm });
  };
  rows.push(
    <Row key="wtype" label="Type">
      <Segmented<string> ariaLabel="Wardrobe type" value={typeKey} onChange={guard(pickType)} options={WARDROBE_TYPES.map(([v, t]) => ({ value: v, label: t.label }))} />
    </Row>,
  );
  if (typeKey === "open") {
    rows.push(<p key="wnote" className="text-[11px] text-muted">{WARDROBE_TYPES.find(([v]) => v === "open")![1].note}</p>);
    return rows;
  }
  if (typeKey === "corner") {
    rows.push(
      <Row key="wcorner" label="Turns">
        <Segmented ariaLabel="Corner side" value={p.corner === "left" ? "left" : "right"} onChange={guard((corner: "left" | "right") => setParams({ corner, mirrorDoors: undefined }))} options={[{ value: "left", label: "Left" }, { value: "right", label: "Right" }]} />
      </Row>,
      <NumberField key="warm" label="Depth of each side" hint="front to back" value={p.armDepthCm ?? 60} min={30} max={Math.min(f.widthCm, f.depthCm) - 20} disabled={locked} onCommit={(armDepthCm) => setParams({ armDepthCm })} />,
    );
  } else {
    const sliding = typeKey === "sliding";
    const counts = sliding ? ["2", "3", "4"] : ["1", "2", "3", "4", "5", "6"];
    rows.push(
      <Row key="wdoors" label="Doors">
        <Segmented<string> ariaLabel="Doors" value={String(doors.length)} onChange={guard((v: string) => setParams({ sections: Number(v), mirrorDoors: (p.mirrorDoors ?? []).filter((i) => i < Number(v)) }))} options={counts.map((v) => ({ value: v, label: v }))} />
      </Row>,
    );
  }
  rows.push(
    <Row key="wstyle" label="Door style">
      <Select ariaLabel="Door style" value={p.doorStyle ?? "flat"} onChange={guard((doorStyle) => setParams({ doorStyle }))} options={DOOR_STYLES} />
    </Row>,
  );
  if ((p.doorStyle ?? "flat") !== "mirror") {
    const mirrors = new Set(p.mirrorDoors ?? []);
    rows.push(
      <div key="wmirrors">
        <FieldLabel hint="tap a door">Mirror doors</FieldLabel>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Mirror doors">
          {doors.map((dr) => {
            const on = mirrors.has(dr.index);
            return (
              <button
                key={dr.index}
                aria-pressed={on}
                disabled={locked}
                onClick={() => {
                  const next = new Set(mirrors);
                  if (on) next.delete(dr.index);
                  else next.add(dr.index);
                  setParams({ mirrorDoors: [...next].sort((a, b) => a - b) });
                }}
                className={cx("h-7 rounded-md border px-2 text-[11.5px] font-medium", on ? "border-ink bg-ink text-canvas" : "border-line text-ink-soft hover:border-line-strong", locked && "cursor-not-allowed opacity-40")}
              >
                Door {dr.index + 1}
              </button>
            );
          })}
        </div>
      </div>,
    );
  }
  rows.push(
    <Row key="whandle" label="Handles">
      <Select ariaLabel="Handles" value={lay.handle} onChange={guard((handle) => setParams({ handle }))} options={HANDLES} />
    </Row>,
  );
  if (lay.doors === "hinged")
    rows.push(
      <Row key="wdrawers" label="Drawers below">
        <Segmented<string> ariaLabel="Drawers below" value={String(lay.drawerCount)} onChange={guard((v: string) => setParams({ drawers: Number(v) }))} options={["0", "1", "2", "3"].map((v) => ({ value: v, label: v === "0" ? "None" : v }))} />
      </Row>,
    );
  rows.push(
    <Switch key="wcornice" label="Cornice" description="A moulding round the top" checked={!!p.cornice} disabled={locked} onChange={(cornice) => setParams({ cornice })} />,
    <Switch key="wopen" label="Show doors open" description={lay.doors === "sliding" ? "The first door slides behind the next, so you can see inside." : "Doors swing open, so you can see the rail and shelves inside."} checked={!!p.doorsOpen} onChange={(doorsOpen) => setParams({ doorsOpen })} />,
    <p key="wnote" className="text-[11px] text-muted">Doors are numbered from the left{typeKey === "corner" ? ", then along the side" : ""}. Main colour is the wardrobe, accent the handles and legs.</p>,
  );
  return rows;
}

type ShapeInput = Pick<FurniturePlacement, "category" | "params" | "depthCm" | "heightCm" | "widthCm">;
type SetParams = (p: Partial<ProceduralParams>, extra?: Partial<FurniturePlacement>) => void;

/** What changes when a piece is switched to another kind: its usual size, and its name if that was only the old kind's name. */
function kindPatch(f: ShapeInput, to: StoragePreset): Partial<FurniturePlacement> {
  const name = (f as Partial<FurniturePlacement>).name;
  const stock = PRESETS.some((p) => p.category === f.category && p.name === name);
  return { widthCm: to.widthCm, depthCm: to.depthCm, heightCm: to.heightCm, ...(stock ? { name: to.name } : {}) };
}

const upTo = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => String(from + i)).map((v) => ({ value: v, label: v }));

/** Wall shelves and bookcases: the kind, how many shelves, and books on them. */
function shelvingRows(f: ShapeInput, setParams: SetParams, locked: boolean): React.ReactNode[] {
  const p = f.params;
  const guard = <T,>(fn: (v: T) => void) => (v: T) => !locked && fn(v);
  const { kind, type, all } = shelvingKinds(f);
  const cubes = f.category === "bookcase" && bookcaseKind(f) === "cubes";
  const rows: React.ReactNode[] = [
    <Row key="skind" label="Type">
      <Select<string>
        ariaLabel={f.category === "shelf" ? "Shelf type" : "Bookcase type"}
        value={kind}
        onChange={guard((k: string) => {
          const to = shelvingPresetFor(f.category, k);
          if (to) setParams({ shelves: undefined, sections: undefined, corner: undefined, doorStyle: undefined, handle: undefined, cells: undefined, shelfSpacing: undefined, shelfGaps: undefined, cupboardCm: undefined, legs: undefined, topStyle: undefined, backPanel: undefined, bracketStyle: undefined, ...to.params }, kindPatch(f, to));
        })}
        options={all.map(([value, t]) => ({ value, label: t.label }))}
      />
    </Row>,
  ];
  if (type.counts)
    rows.push(
      <Row key="scount" label={cubes ? "Cubes high" : "Shelves"}>
        <Segmented<string> ariaLabel={cubes ? "Cubes high" : "Shelves"} value={String(shelfCount(f))} onChange={guard((v: string) => setParams({ shelves: Number(v) }))} options={upTo(...type.counts)} />
      </Row>,
    );
  if (cubes)
    rows.push(
      <Row key="scols" label="Cubes across">
        <Segmented<string> ariaLabel="Cubes across" value={String(cubeColumns(f))} onChange={guard((v: string) => setParams({ sections: Number(v) }))} options={upTo(1, 8)} />
      </Row>,
    );
  if (kind === "corner")
    rows.push(
      <Row key="scorner" label="Corner">
        <Segmented ariaLabel="Corner side" value={p.corner === "right" ? "right" : "left"} onChange={guard((corner: "left" | "right") => setParams({ corner }))} options={[{ value: "left", label: "Left" }, { value: "right", label: "Right" }]} />
      </Row>,
    );
  if (kind === "cupboard")
    rows.push(
      <Row key="sdoor" label="Door style">
        <Select ariaLabel="Door style" value={p.doorStyle ?? "flat"} onChange={guard((doorStyle) => setParams({ doorStyle }))} options={DOOR_STYLES.filter((d) => !seesThrough(d.value) && d.value !== "mirror")} />
      </Row>,
      <Row key="shandle" label="Handles">
        <Select ariaLabel="Handles" value={p.handle ?? "knob"} onChange={guard((handle) => setParams({ handle }))} options={HANDLES} />
      </Row>,
    );
  rows.push(
    <Switch key="sfill" label="Show books on it" description="Books and ornaments, to see how it looks in use. Leave it off to put your own things on." checked={!!p.filled} disabled={locked} onChange={(filled) => setParams({ filled })} />,
    <p key="snote" className="text-[11px] text-muted">{type.note}</p>,
  );
  return rows;
}

/** Dressing room pieces: what is inside a walk-in unit, and whether clothes and shoes are shown. */
function dressingRows(f: ShapeInput, setParams: SetParams, locked: boolean): React.ReactNode[] {
  const def = dressingDef(f);
  if (!def) return [];
  const rows: React.ReactNode[] = [];
  if (def.group === "walkIn")
    rows.push(
      <Row key="dkind" label="Inside">
        <Select<DressingKind>
          ariaLabel="Inside the unit"
          value={def.kind}
          onChange={(kind) => {
            // the unit keeps its size, so a fitted run stays lined up
            const to = WALK_IN_UNITS.find((u) => u.kind === kind);
            if (!to || locked) return;
            setParams({ dressing: kind }, (f as Partial<FurniturePlacement>).name === def.name ? { name: to.name } : {});
          }}
          options={WALK_IN_UNITS.map((u) => ({ value: u.kind, label: u.name.replace(/^Walk-in unit, ./, (s) => s.slice(-1).toUpperCase()) }))}
        />
      </Row>,
    );
  if (def.fills) rows.push(<Switch key="dfill" label="Show clothes and shoes" description="Turn it off to see the piece empty, or to put your own things in it." checked={f.params.filled !== false} disabled={locked} onChange={(filled) => setParams({ filled })} />);
  rows.push(<p key="dnote" className="text-[11px] text-muted">{def.note}</p>);
  return rows;
}

/** Cabinets: the kind, doors and their look, drawers, handles, and doors shown open. */
/** Wall clocks: the design, and what marks the hours on it. */
function clockRows(f: ShapeInput, setParams: SetParams, locked: boolean): React.ReactNode[] {
  const guard = <T,>(fn: (v: T) => void) => (v: T) => !locked && fn(v);
  const def = clockDef(f);
  const rows = [
    <Row key="clock" label="Design">
      <Select<ClockStyle>
        ariaLabel="Clock design"
        value={def.style}
        onChange={guard((style: ClockStyle) => {
          const to = clockPatch(f, style);
          setParams(to.params, to.rest);
        })}
        options={CLOCKS.map((c) => ({ value: c.style, label: c.style === "classic" ? "Plain round" : c.name.replace(/ wall clock/, "") }))}
      />
    </Row>,
  ];
  if (def.faces.length > 1)
    rows.push(
      <Row key="clockFace" label="Hours shown by">
        <Select<ClockFace> ariaLabel="Hours shown by" value={clockFace(f)} onChange={guard((face: ClockFace) => setParams({ clockFace: face }))} options={def.faces.map((value) => ({ value, label: CLOCK_FACES[value] }))} />
      </Row>,
    );
  return rows;
}

function cabinetRows(f: ShapeInput, setParams: SetParams, locked: boolean): React.ReactNode[] {
  const p = f.params;
  const guard = <T,>(fn: (v: T) => void) => (v: T) => !locked && fn(v);
  const kind = cabinetKind(f);
  const lay = cabinetLayout(f);
  const wall = p.mount === "wall";
  const doors = hasCabinetDoors(f);
  const kinds = (Object.keys(CABINET_KINDS) as CabinetKind[]).filter((k) => k === kind || cabinetPresetFor(k, wall));
  const rows: React.ReactNode[] = [
    <Row key="ckind" label="Type">
      <Select<CabinetKind>
        ariaLabel="Cabinet type"
        value={kind}
        onChange={guard((k: CabinetKind) => {
          const to = cabinetPresetFor(k, wall);
          if (to) setParams({ sections: undefined, drawers: undefined, doorStyle: undefined, doorsOpen: false, shelves: undefined, upperDoors: undefined, drawersAt: undefined, topStyle: undefined, backPanel: undefined, ...to.params }, kindPatch(f, to));
        })}
        options={kinds.map((value) => ({ value, label: CABINET_KINDS[value].label }))}
      />
    </Row>,
  ];
  if (doors && kind !== "arched")
    rows.push(
      <Row key="cdoors" label="Doors">
        <Segmented<string> ariaLabel="Doors" value={String(lay.across)} onChange={guard((v: string) => setParams({ sections: Number(v) }))} options={kind === "niche" ? upTo(1, 3).map((o) => ({ value: String(Number(o.value) * 2), label: String(Number(o.value) * 2) })) : upTo(1, 5)} />
      </Row>,
    );
  if (doors) {
    // an arched door is glass, rattan or plain
    const styles = kind === "arched" ? DOOR_STYLES.filter((d) => ["flat", "glass", "rattan"].includes(d.value)) : DOOR_STYLES;
    rows.push(
      <Row key="cstyle" label="Door style">
        <Select ariaLabel="Door style" value={lay.doorStyle} onChange={guard((doorStyle) => setParams({ doorStyle }))} options={styles} />
      </Row>,
    );
  }
  if (lay.grid)
    rows.push(
      <Row key="ccols" label="Columns">
        <Segmented<string> ariaLabel="Columns" value={String(lay.grid.cols)} onChange={guard((v: string) => setParams({ sections: Number(v) }))} options={upTo(1, 5)} />
      </Row>,
    );
  rows.push(
    <Row key="cdrawers" label={lay.grid ? "Rows high" : kind === "shoe" ? "Fronts high" : doors ? "Drawers" : "Drawers high"}>
      <Segmented<string>
        ariaLabel="Drawers"
        value={String(doors ? Math.max(0, Math.min(3, Math.round(p.drawers ?? 0))) : lay.grid ? lay.grid.rows : new Set(lay.drawers.map((d) => d.y0)).size)}
        onChange={guard((v: string) => setParams({ drawers: Number(v) }))}
        options={doors ? upTo(0, 3).map((o) => (o.value === "0" ? { ...o, label: "None" } : o)) : upTo(1, 5)}
      />
    </Row>,
    <Row key="chandle" label="Handles">
      <Select ariaLabel="Handles" value={lay.handle} onChange={guard((handle) => setParams({ handle }))} options={HANDLES} />
    </Row>,
  );
  if (doors) rows.push(<Switch key="copen" label="Show doors open" description="Doors swing open, so you can see the shelves inside." checked={!!p.doorsOpen} onChange={(doorsOpen) => setParams({ doorsOpen })} />);
  if (lay.showInside || lay.bays.length > 0) rows.push(<Switch key="cfill" label="Show things inside" checked={p.filled !== false} disabled={locked} onChange={(filled) => setParams({ filled })} />);
  rows.push(<p key="cnote" className="text-[11px] text-muted">{CABINET_KINDS[kind].note} Main colour is the cabinet, accent the handles and legs.</p>);
  return rows;
}

/** Appliances: the designs of the same kind, and a sink's tap. */
function kitchenRows(f: ShapeInput & { elevationCm?: number }, setParams: SetParams, locked: boolean): React.ReactNode[] {
  const now = kitchenDesign(f);
  const kind = f.params.appliance ?? "washer";
  const choices = PRESETS.filter((x) => x.category === "appliance" && (x.params.appliance ?? "washer") === kind);
  const rows: React.ReactNode[] = [];
  if (choices.length > 1) {
    const plain = choices.filter((x) => !x.params.kitchenDesign);
    const pick = (id: string) => {
      const to = choices.find((x) => x.id === id);
      if (!to || locked) return;
      const def = to.params.kitchenDesign ? KITCHEN_DESIGN_BY_ID[to.params.kitchenDesign] : null;
      // a hood keeps its height off the floor unless the new design hangs somewhere else
      const elevationCm = kind === "extractor" ? (to.elevationCm ?? 150) : f.elevationCm;
      const { rooms, activeRoomId } = useProjectStore.getState();
      const ceilingCm = rooms.find((r) => r.id === activeRoomId)?.ceilingHeightCm ?? 240;
      const heightCm = def?.toCeiling ? hoodHeight(elevationCm ?? 0, ceilingCm) : to.heightCm;
      setParams({ kitchenDesign: undefined, tap: undefined, bowls: undefined, mount: undefined, ...to.params }, { widthCm: to.widthCm, depthCm: to.depthCm, heightCm, elevationCm, color: to.color, accentColor: to.accentColor, finish: to.finish });
    };
    rows.push(
      <Row key="kdesign" label="Design">
        <Select<string>
          ariaLabel="Design"
          value={now ? `appliance-${now.design}` : (plain.find((x) => (x.params.bowls ?? 1) === (f.params.bowls ?? 1)) ?? plain[0])?.id ?? ""}
          onChange={pick}
          options={choices.map((x) => ({ value: x.id, label: x.params.kitchenDesign ? KITCHEN_DESIGN_BY_ID[x.params.kitchenDesign].label : `${x.name} (plain)` }))}
        />
      </Row>,
    );
  }
  if (now?.tap)
    rows.push(
      <Row key="ktap" label="Tap">
        <Select<TapStyle> ariaLabel="Tap" value={f.params.tap ?? now.tap} onChange={(tap) => !locked && setParams({ tap })} options={(Object.keys(TAP_STYLES) as TapStyle[]).map((v) => ({ value: v, label: TAP_STYLES[v] }))} />
      </Row>,
    );
  if (now) rows.push(<p key="knote" className="text-[11px] text-muted">{now.note}</p>);
  return rows;
}

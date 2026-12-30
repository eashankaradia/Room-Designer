"use client";

import { ARCHITECTURE_CATEGORIES, placementFromPreset, type FurniturePreset } from "@/lib/furniture/catalog";
import { fitsInside, goesOn, placeOn, putInside, putOn, sitsOnThings } from "@/lib/furniture/placeOn";
import { mountTvOnWall, nearestUnit, standTv } from "@/lib/furniture/tvMount";
import { LAMP_META, isLight, lampOf } from "@/lib/lighting";
import { isMediaWall, mediaWallBehind } from "@/lib/furniture/mediaWallTv";
import { fitPanel, isTvPanel, panelBehind, placeNewPanel } from "@/lib/furniture/tvPanel";
import { useProjectStore } from "@/lib/store/projectStore";
import { useUIStore } from "@/lib/store/uiStore";
import { isTopPiece, isWallPiece } from "@/lib/geometry/drag";
import { sillPieces, withSills } from "@/lib/windowAlcove";
import { needsSupport, restHeight } from "@/lib/geometry/rest";
import { gardenLampOf } from "@/lib/garden/lamps";
import { groundUnder } from "@/lib/garden/ground";
import { connected } from "@/lib/stairwells";
import type { FurniturePlacement, Room } from "@/lib/types";

/** Seats a new TV isn't put on just because one is selected; "Put on" still does it. */
const SEATS = new Set(["sofa", "armchair", "bed", "footstool", "bench", "diningChair", "barStool", "officeChair"]);

/** The selected cupboard, standing open, if a new TV on its stand would go in it. */
export function openCupboardFor(preset: FurniturePreset, room: Room): { patch: Partial<FurniturePlacement>; also: { id: string; patch: Partial<FurniturePlacement> } | null } | null {
  const sel = useUIStore.getState().selection;
  const t = sel?.kind === "furniture" ? room.furniture.find((o) => o.id === sel.id) : undefined;
  const item = placementFromPreset(preset, room);
  if (!t?.params.doorsOpen || item.category !== "tv" || item.params.tvMount === "wall" || !fitsInside(item, t, room.furniture)) return null;
  const { patch, cupboard } = putInside(item, t, room);
  return { patch, also: cupboard && { id: t.id, patch: cupboard } };
}

/** A library piece where it starts off in a room: on the selected piece, on its wall, or on free floor. */
export function startingPlace(preset: FurniturePreset, room: Room): FurniturePlacement {
  let item = placementFromPreset(preset, room);
  // TVs go straight onto the wall above the TV unit, or onto the unit, when there is one
  if (item.category === "tv" && (item.params.tvMount === "wall" || nearestUnit(item, room))) {
    item = { ...item, ...(item.params.tvMount === "wall" ? mountTvOnWall(item, room) : standTv(item, room)).patch };
  }
  // small things (a record player, a lamp, books) added while a cabinet, table or shelf is selected go straight on top of it
  const sel = useUIStore.getState().selection;
  // a TV panel goes behind the wall TV (the selected one first), or above the TV unit
  // (a TV in a media wall already has its backing)
  const loose = { ...room, furniture: room.furniture.filter((o) => !mediaWallBehind(o, room.furniture)) };
  if (isTvPanel(item)) item = placeNewPanel(item, loose, sel?.kind === "furniture" ? sel.id : undefined);
  // a media wall goes on the wall behind the TV, if it is hanging on one with room for it, and the TV goes in it
  if (isMediaWall(item)) {
    const tv = loose.furniture.find((o) => o.category === "tv" && o.params.tvMount === "wall" && !panelBehind(o, room.furniture));
    const at = tv && fitPanel(item, room, "full", tv);
    if (at && at.widthCm === item.widthCm) item = { ...item, xCm: at.xCm!, zCm: at.zCm!, rotationDeg: at.rotationDeg! };
  }
  const target = sel?.kind === "furniture" ? room.furniture.find((o) => o.id === sel.id) : undefined;
  // ...or on its windowsill, with a window in an alcove selected
  const sill = sel?.kind === "feature" ? sillPieces({ ...room, features: room.features.filter((f) => f.id === sel.id) })[0] : undefined;
  // ...or inside, when it is a cupboard standing open
  if (target?.params.doorsOpen && item.category !== "tv" && sitsOnThings(item) && fitsInside(item, target)) item = { ...item, ...placeOn(item, target, room, "inside") };
  else if (target && (item.category !== "tv" || isMediaWall(target) || (item.params.tvMount !== "wall" && !SEATS.has(target.category))) && goesOn(item, target, room.furniture)) item = { ...item, ...putOn(item, target, room) };
  else if (sill && item.category !== "tv" && sitsOnThings(item)) item = { ...item, ...placeOn(item, sill, room) };
  // unless things may float, a new piece rests on what is under it (a table lamp in the middle of the room goes on the coffee table, or the floor)
  else if (!useUIStore.getState().settings.floating && needsSupport(item)) item = { ...item, elevationCm: restHeight(item, withSills(room), { climb: isTopPiece(item) }) };
  const roof = hungUnder(item, target, room);
  if (roof) item = { ...item, ...roof };
  if (item.category === "person") item = { ...item, elevationCm: groundUnder(item, room.furniture) };
  // a picture light added while a picture or mirror on the wall is selected goes just above it
  if (target && item.params.lamp === "picture" && isWallPiece(target)) {
    const rot = (target.rotationDeg * Math.PI) / 180;
    const out = (item.depthCm - target.depthCm) / 2;
    const top = Math.min(target.elevationCm + target.heightCm + 1, room.ceilingHeightCm - item.heightCm);
    item = { ...item, rotationDeg: target.rotationDeg, xCm: target.xCm - Math.sin(rot) * out, zCm: target.zCm + Math.cos(rot) * out, elevationCm: Math.max(0, top), widthCm: Math.round(Math.min(100, Math.max(16, target.widthCm * 0.55))) };
  }
  // staircases run floor to ceiling
  if (item.category === "staircase") item = { ...item, heightCm: room.ceilingHeightCm };
  return item;
}

/** A light that hangs goes up under the pergola or gazebo that is selected, or that it would hang in the middle of. */
function hungUnder(item: FurniturePlacement, target: FurniturePlacement | undefined, room: Room): Partial<FurniturePlacement> | null {
  const lamp = gardenLampOf(item);
  if (lamp?.goes !== "up") return null;
  const roofs = room.furniture.filter((f) => f.params.garden === "pergola" || f.params.garden === "gazebo");
  const roof = roofs.find((f) => f.id === target?.id) ?? roofs.find((f) => Math.abs(f.xCm - item.xCm) < f.widthCm / 2 && Math.abs(f.zCm - item.zCm) < f.depthCm / 2);
  if (!roof) return null;
  const under = roof.elevationCm + (roof.params.garden === "gazebo" ? roof.heightCm * 0.7 : roof.heightCm - 20);
  return { xCm: roof.xCm, zCm: roof.zCm, rotationDeg: roof.rotationDeg, elevationCm: Math.round(Math.max(0, under - item.heightCm)), ...(item.params.lamp === "stringLights" ? { widthCm: Math.max(60, roof.widthCm - 30) } : {}) };
}

/** Place a library piece in the active room and select it. */
export function useAddFurniture() {
  return (preset: FurniturePreset) => {
    const { rooms, activeRoomId, addFurniture, addArchitecturePiece } = useProjectStore.getState();
    const room = connected(rooms).find((r) => r.id === activeRoomId);
    if (!room) return;
    const inside = openCupboardFor(preset, room);
    const item = { ...startingPlace(preset, room), ...inside?.patch };
    if (ARCHITECTURE_CATEGORIES.has(item.category)) addArchitecturePiece(room.id, item);
    else addFurniture(room.id, item, inside?.also);
    // a new light shines: if the room's lights are dimmed to nothing (or the overhead ones are off), they come up
    if (isLight(item) && (room.lighting.fixtures <= 0 || (LAMP_META[lampOf(item)].overhead && !room.lighting.overhead))) useProjectStore.getState().switchLights(room.id, item.id, true);
    const ui = useUIStore.getState();
    ui.setShowFurniture(true);
    ui.setGizmo("move");
    ui.select({ kind: "furniture", id: item.id });
    return item.id;
  };
}

import type { FurniturePlacement, Room } from "../types";
import { bathroomType, isBathroom } from "./bathroom";
import { CABINET_KINDS, cabinetKind } from "./cabinets";
import { hangsOnWall, newLight, type FurniturePreset } from "./catalog";
import { clockDef } from "./clocks";
import { dressingDef } from "./dressing";
import { tableDef } from "./dressingTable";
import { GARAGE_KINDS, garageKind, isGarage } from "./garage";
import { householdDef, pieceTraits } from "./household";
import { kitchenDesign } from "./kitchenware";
import { hasLooks } from "./looks";
import { mediaWallNote } from "./mediaWallDesigns";
import { PLANT_SPECIES } from "./plants";
import { isShelving, shelvingKinds } from "./shelving";
import { PANEL_STYLES, panelStyleOf } from "./tvPanel";
import { WARDROBE_TYPES, wardrobeTypeKey } from "./wardrobe";
import { gardenItemOf } from "../garden/items";
import { describeKelvin, isLight } from "../lighting";

/** What to say about a piece before it is added: read by the full-page list of pieces. */

/** Sentences about which colour is which part only help once it's in the room. */
const ABOUT_COLOURS = /\b(main|second|accent) (colour|finish)\b/i;

/** A line or two on what the piece is, where its kind has something to say. */
export function pieceNote(p: FurniturePreset): string {
  const { category: c, params } = p;
  const house = householdDef(p);
  const note =
    house?.kind === "wallClock" ? clockDef(p).note
    : house ? house.note
    : dressingDef(p)?.note
    ?? kitchenDesign(p)?.note
    ?? (c === "plant" && params.plantSpecies ? PLANT_SPECIES[params.plantSpecies].note
      : isBathroom(c) ? bathroomType(c, params).note
      : c === "dressingTable" ? (params.tableDesign ? tableDef(p).note : "")
      : c === "cabinet" ? CABINET_KINDS[cabinetKind(p)].note
      : isGarage(p) ? GARAGE_KINDS[garageKind(p)].note
      : c === "shelf" || c === "bookcase" ? (isShelving(p) ? shelvingKinds(p).type.note : "")
      : c === "wardrobe" ? WARDROBE_TYPES.find(([k]) => k === wardrobeTypeKey(p))?.[1].note
      : c === "mediaWall" ? mediaWallNote(p)
      : c === "tvPanel" ? `${PANEL_STYLES.find((s) => s.id === panelStyleOf(params))?.hint}. Goes on the wall behind a TV.`
      : "")
    ?? "";
  return note.split(/(?<=\.)\s+/).filter((s) => !ABOUT_COLOURS.test(s)).join(" ");
}

const cm = (n: number) => `${Math.round(n * 10) / 10} cm`;

/** Its measurements and the numbers that matter for its kind. */
export function pieceFacts(p: FurniturePreset): Array<[label: string, value: string]> {
  const { params } = p;
  const facts: Array<[string, string]> = [["Width", cm(p.widthCm)], ["Depth", cm(p.depthCm)], ["Height", cm(p.heightCm)]];
  const seat = params.seatHeightCm ?? pieceTraits(p)?.seatCm;
  if (seat) facts.push(["Seat height", cm(seat)]);
  if ((params.openDepthCm ?? 0) > p.depthCm) facts.push(["Depth opened out", cm(params.openDepthCm!)]);
  if (params.screenInches) facts.push(["Screen", `${params.screenInches} inches`]);
  if (isLight(p)) {
    const { lumens, kelvin } = newLight(params);
    facts.push(["Light", `${lumens} lumens, ${describeKelvin(kelvin).toLowerCase()}`]);
  }
  if (hangsOnWall(p)) facts.push(["Goes on", gardenItemOf(p) ? "A wall or fence" : p.elevationCm ? `The wall, ${cm(p.elevationCm)} up` : "The wall"]);
  return facts;
}

/** What can be changed once it is in the room. */
export function pieceChanges(p: FurniturePreset): string {
  if (p.category === "person") return "You can change how they stand and what they wear after adding them.";
  if (p.category === "car") return "You can change its colour after adding it.";
  const things = ["size", "colours", ...(hasLooks(p) ? ["style and materials"] : [])];
  return `You can change its ${things.length === 2 ? things.join(" and ") : `${things.slice(0, -1).join(", ")}, ${things.at(-1)}`} after adding it.`;
}

/** Why a piece can't go in a room at the size it comes in, or null when it can. */
export function tooBigFor(p: Pick<FurniturePlacement, "widthCm" | "depthCm" | "heightCm">, room: Pick<Room, "lengthCm" | "widthCm" | "ceilingHeightCm">, outdoors = false): string | null {
  const [long, short] = [Math.max(room.lengthCm, room.widthCm), Math.min(room.lengthCm, room.widthCm)];
  if (Math.max(p.widthCm, p.depthCm) > long || Math.min(p.widthCm, p.depthCm) > short) return "It is bigger than the floor at this size.";
  if (!outdoors && p.heightCm > room.ceilingHeightCm) return `It is ${cm(p.heightCm - room.ceilingHeightCm)} taller than the ceiling at this size.`;
  return null;
}

/** Said on a card: "210 × 95 cm", or how tall a plant or a person is. */
export const sizeLine = (p: Pick<FurniturePreset, "category" | "widthCm" | "depthCm" | "heightCm">): string =>
  p.category === "plant" || p.category === "person" ? `${cm(p.heightCm)} tall` : `${p.widthCm} × ${p.depthCm} × ${p.heightCm} cm`;

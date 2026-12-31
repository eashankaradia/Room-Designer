import type { FurnitureCategory, HouseholdKind, Room } from "../types";
import { GARDEN_BY_KIND, GARDEN_GROUPS, type GardenGroup } from "../garden/items";
import { PLANT_HEADINGS, type PlantHeading } from "../garden/plants";
import { BATHROOM_CATEGORIES } from "./bathroom";
import { CATEGORY_META, presetsFor, type FurniturePreset } from "./catalog";
import { DECOR_BY_KIND, DECOR_GROUPS, type DecorGroup } from "./decor";
import { VALET_KINDS, dressingGroups } from "./dressing";
import { garageGroups } from "./garage";
import { HOUSEHOLD_BY_KIND, householdGroups, type HouseholdGroup } from "./household";
import { applianceGroups } from "./kitchenware";
import { lightGroups } from "./lights";
import { PLANT_ORDER, PLANT_SPECIES } from "./plants";

/**
 * What the Add menu offers and how it is arranged: sections that start folded, each with its
 * pieces under headings. A new piece in a category or home item group already placed here
 * shows up by itself; anything not placed anywhere lands in "Everything else".
 */
export interface AddGroup {
  title: string;
  items: FurniturePreset[];
}
export interface AddSection {
  id: string;
  title: string;
  /** Sections are listed under two headings: the room a thing belongs in, or things for any room. */
  kind: "room" | "any" | "garden";
  note?: string;
  groups: AddGroup[];
}

/** A section with more pieces than this folds its headings too, so opening it never makes one long list. */
export const FOLD_GROUPS_OVER = 16;

export const sectionItems = (s: AddSection) => s.groups.flatMap((g) => g.items);
export const foldsGroups = (s: AddSection) => s.groups.length > 1 && sectionItems(s).length > FOLD_GROUPS_OVER;

const BLANKET_BOX = "blanket-box";
const DRESSING_STOOL = "dressing-stool";
const HALL_BENCH = "bench-hall";
/** Cabinets that stand with the designer pieces as well as with the other cabinets. */
const DESIGNER_CABINETS = ["cabinet-curved", "cabinet-curved-tall", "cabinet-niche", "cabinet-niche-tall", "cabinet-modular", "cabinet-modular-tall"];
/** Pieces from other lists that a hallway wants, offered there as well. */
const HALLWAY = {
  seats: [HALL_BENCH],
  coats: ["dressing-coatStand", "dressing-pegRail", "shelf-hooks"],
  shoes: ["dressing-shoeRack", "cabinet-shoe", "doormat"],
};

/** What people keep in a garage, under headings of its own; the small things to stand on a shelf come last. */
const GARAGE_THINGS: Array<[title: string, kinds: HouseholdKind[]]> = [
  ["Bikes, sport and camping", ["bicycle", "kidsBike", "scooter", "campingGear", "golfBag", "surfboard", "skis", "punchBag", "tableTennis"]],
  ["Workshop machines", ["trestles", "tableSaw", "pillarDrill", "airCompressor", "generator", "shopVac"]],
  ["For the car", ["tyreStack", "trolleyJack", "carRamps", "roofBox"]],
  ["Garden machines and ladders", ["lawnmower", "wheelbarrow", "pressureWasher", "hoseReel", "extensionLadder", "sackTruck"]],
];
function garageThings(items: FurniturePreset[]): AddGroup[] {
  const placed = new Set(GARAGE_THINGS.flatMap(([, kinds]) => kinds));
  return [
    ...GARAGE_THINGS.map(([title, kinds]) => ({ title, items: items.filter((p) => p.params.household && kinds.includes(p.params.household)) })),
    { title: "Freezer, boiler and safety", items: items.filter((p) => p.params.household && !placed.has(p.params.household)) },
    { title: "Small tools and garage bits", items: items.filter((p) => !p.params.household) },
  ];
}

/** The home gym, by the kind of exercise. */
const GYM: Array<[title: string, kinds: HouseholdKind[]]> = [
  ["Running, cycling and rowing", ["treadmill", "walkingPad", "exerciseBike", "airBike", "rowingMachine", "crossTrainer", "miniTrampoline"]],
  ["Racks, benches and machines", ["powerRack", "benchPress", "weightBench", "cableMachine", "multiGym", "pullUpTower"]],
  ["Weights", ["dumbbellRack", "adjustableDumbbells", "barbell", "plateTree", "kettlebells", "medicineBalls"]],
  ["Boxing and wall kit", ["punchBag", "wallPunchBag", "pullUpBar", "wallBars", "resistanceBands"]],
];
/** `shared` are the garage's things, whose punch bag belongs here as well. */
function gymGroups(items: FurniturePreset[], shared: FurniturePreset[]): AddGroup[] {
  const placed = new Set(GYM.flatMap(([, kinds]) => kinds));
  const kindOf = (p: FurniturePreset) => p.params.household;
  return [
    ...GYM.map(([title, kinds]) => ({ title, items: kinds.flatMap((k) => [...items, ...shared].find((p) => kindOf(p) === k) ?? []) })),
    { title: "Mats, Pilates and stretching", items: items.filter((p) => !kindOf(p) || !placed.has(kindOf(p)!)) },
  ];
}

const byKind = (items: FurniturePreset[], kinds: HouseholdKind[]) => kinds.flatMap((k) => items.find((p) => p.params.household === k) ?? []);

const PLUGS: ReadonlySet<string> = new Set(["plugSocket", "plugSocketDouble", "plugSocketUsb", "smartPlug", "shaverSocket", "cookerSwitch", "dataSocket"]);
function switchesAndPlugs(items: FurniturePreset[]): AddGroup[] {
  const plug = (p: FurniturePreset) => PLUGS.has(p.params.household ?? "");
  return [{ title: "Light switches", items: items.filter((p) => !plug(p)) }, { title: "Plug sockets", items: items.filter(plug) }];
}

/** The smart home: what is on the wall or ceiling, what keeps watch, and what stands on a shelf. */
const WATCHING: ReadonlySet<string> = new Set(["alarmPanel", "motionSensor", "domeCamera", "smokeAlarm", "coAlarm"]);
/** Smart things listed under other headings as well. */
const SMART_TOO = ["household-thermostat", "household-smartSwitch", "household-smartPlug", "decor-smartSpeaker", "decor-smartDisplay", "decor-router", "decor-robotVacuum"];
function smartGroups(items: FurniturePreset[], all: FurniturePreset[]): AddGroup[] {
  const watching = (p: FurniturePreset) => WATCHING.has(p.params.household ?? "") || p.params.decor === "indoorCamera";
  return [
    { title: "Controls, hubs and doorbells", items: [...items.filter((p) => !watching(p)), ...SMART_TOO.flatMap((id) => all.find((p) => p.id === id) ?? [])] },
    { title: "Alarms, sensors and cameras", items: items.filter(watching) },
  ];
}

/** A garage gets its own things first, then the cars; everything else follows as in any room. */
export const isGarageRoom = (room: Pick<Room, "name" | "outside">): boolean => room.outside === "garage" || /\bgarage\b/i.test(room.name);
const GARAGE_FIRST = ["garage", "cars"];

/** A garden section's pieces: trees and plants under their headings, everything else in one list. */
function gardenGroups(g: GardenGroup, all: FurniturePreset[]): AddGroup[] {
  const items = all.filter((p) => p.params.garden && GARDEN_BY_KIND[p.params.garden].group === g);
  const headings = (Object.keys(PLANT_HEADINGS) as PlantHeading[]).filter((h) => PLANT_HEADINGS[h].group === g);
  if (!headings.length) return [{ title: GARDEN_GROUPS[g], items }];
  return headings.map((h) => ({ title: PLANT_HEADINGS[h].title, items: items.filter((p) => GARDEN_BY_KIND[p.params.garden!].heading === h) }));
}

export function addMenuSections(garden: boolean, garage = false): AddSection[] {
  const all = presetsFor(garden);
  const of = (...cs: FurnitureCategory[]) => all.filter((p) => cs.includes(p.category));
  const group = (c: FurnitureCategory, title = CATEGORY_META[c].plural): AddGroup => ({ title, items: of(c) });
  const ids = (list: string[]) => list.flatMap((id) => all.find((p) => p.id === id) ?? []);
  const decorGroup = (p: FurniturePreset): DecorGroup => (p.params.decor ? DECOR_BY_KIND[p.params.decor]?.group : undefined) ?? "decor";
  const decor = (g: DecorGroup): AddGroup => ({ title: DECOR_GROUPS[g], items: of("decoration").filter((p) => decorGroup(p) === g) });
  const plants: AddGroup[] = [
    { title: "Simple", items: of("plant").filter((p) => !p.params.plantSpecies) },
    ...PLANT_ORDER.map((s) => ({ title: PLANT_SPECIES[s].label, items: of("plant").filter((p) => p.params.plantSpecies === s) })),
  ];
  // home item groups with a section of their own below; every other group is under Home items
  const elsewhere: DecorGroup[] = ["tech", "music", "soft", "dressing", "kitchen", "bathroom", "desk", "pets", "games", "christmas", "garage", "smart"];
  // the everyday pieces for each part of the house, with the small things and mats that go with them
  const everyday = householdGroups(all);
  const household = (g: HouseholdGroup, title?: string): AddGroup => {
    const found = everyday.find((e) => e.id === g);
    return { title: title ?? found?.label ?? "", items: found?.items ?? [] };
  };
  const kitchenThings = household("kitchen").items;

  // the boiler and fuse box are kept with the garage's things, and wanted here too
  const withBoiler = (g: AddGroup): AddGroup => ({ ...g, items: [...byKind(all, ["boiler"]), ...g.items] });
  const withFuseBox = (g: AddGroup): AddGroup => ({ ...g, items: [...byKind(all, ["fuseBox"]), ...g.items] });

  const designer = household("designer").items;
  const swivel = designer.filter((p) => HOUSEHOLD_BY_KIND[p.params.household!].swivel && p.params.household !== "loungeStool");

  const sections: AddSection[] = garden
    ? [
        { id: "garden-areas", title: "Patios, paths and beds", kind: "garden", groups: [group("gardenArea")] },
        { id: "garden-walls", title: "Walls and fences", kind: "garden", note: "A length of wall or fence to put anywhere. For the edges of the garden, tap a side.", groups: [group("gardenWall")] },
        ...(Object.keys(GARDEN_GROUPS) as GardenGroup[]).map((g): AddSection => ({
          id: `garden-${g}`,
          title: GARDEN_GROUPS[g],
          kind: "garden",
          ...(g === "plants" ? { note: "Climbers go on a wall or fence. Every size and colour can be changed after placing." } : {}),
          groups: gardenGroups(g, all),
        })),
        { id: "garden-fittings", title: "Fittings for the outside walls", kind: "garden", note: "For the house or a fence: sockets, a tap, the meter and the alarm.", groups: [{ title: "Fittings for the outside walls", items: of("household") }] },
        { id: "garden-lights", title: "Garden lights", kind: "garden", groups: [group("lighting")] },
        { id: "plants", title: "Plants in pots", kind: "garden", groups: plants },
        { id: "cars", title: "Cars", kind: "garden", groups: [group("car")] },
        { id: "garden-people", title: "People", kind: "garden", groups: [group("person")] },
        { id: "garden-other", title: "Cushions and other things", kind: "garden", groups: [group("cushion"), group("other")] },
      ]
    : [
        { id: "living", title: "Living room", kind: "room", groups: [group("sofa"), group("armchair"), { title: "Swivel armchairs", items: swivel }, { title: "Footstools and pouffes", items: of("footstool").filter((p) => p.id !== DRESSING_STOOL) }, group("coffeeTable"), group("sideTable"), group("tvUnit"), group("tv"), household("living", "Fireplaces, tables and more")] },
        { id: "kitchen", title: "Kitchen and dining", kind: "room", groups: [group("diningTable"), group("diningChair"), { title: "Dining benches", items: of("bench").filter((p) => p.id !== BLANKET_BOX && p.id !== HALL_BENCH) }, group("barStool", "Stools, low and high"), group("sideboard"), group("kitchenBase"), group("kitchenWall"), group("kitchenTall"), group("worktop"), { title: "Islands, trolleys and splashbacks", items: kitchenThings.filter((p) => p.category === "household") }, ...applianceGroups(all), { title: "Worktop and table things", items: kitchenThings.filter((p) => p.category === "decoration") }] },
        { id: "bedroom", title: "Bedroom", kind: "room", groups: [group("bed"), group("bedsideTable"), group("wardrobe"), group("chestOfDrawers"), group("dressingTable"), { title: "Stools and blanket boxes", items: ids([BLANKET_BOX, DRESSING_STOOL]) }, { title: "Valet tables", items: ids(VALET_KINDS.map((k) => `dressing-${k}`)) }] },
        { id: "children", title: "Children's room", kind: "room", groups: [household("children")] },
        { id: "dressing-room", title: "Dressing room", kind: "room", note: "To stand something on a shelf or table, tap that piece first, then add it.", groups: dressingGroups(all).map((g) => ({ title: g.label, items: g.items })) },
        { id: "bathroom", title: "Bathroom", kind: "room", groups: [...BATHROOM_CATEGORIES.map((c) => group(c)), group("mirrorCabinet"), household("bathroom", "Towels, mats and accessories")] },
        { id: "office", title: "Home office", kind: "room", groups: [group("desk"), group("officeChair"), { title: "Monitors and laptops", items: of("monitor", "laptop") }, household("office", "Filing and desk things")] },
        { id: "hallway", title: "Hallway", kind: "room", groups: [{ title: "Hallway benches", items: ids(HALLWAY.seats) }, { title: "Coats and bags", items: ids(HALLWAY.coats) }, { title: "Shoes and doormats", items: ids(HALLWAY.shoes) }, household("hallway", "Keys, umbrellas and runners")] },
        { id: "laundry", title: "Laundry and cleaning", kind: "room", groups: [household("laundry")] },
        { id: "gym", title: "Home gym", kind: "room", groups: gymGroups(household("fitness").items, household("garage").items) },
        { id: "garage", title: "Garage", kind: "room", note: "To stand something on a shelf or worktop, tap that piece first, then add it.", groups: [...garageGroups(all), ...garageThings(household("garage").items)] },
        {
          id: "designer",
          title: "Designer pieces",
          kind: "any",
          groups: [
            { title: "Swivel armchairs", items: swivel },
            { title: "Statement seats", items: designer.filter((p) => !swivel.includes(p) && HOUSEHOLD_BY_KIND[p.params.household!].seatCm) },
            { title: "Statement tables", items: designer.filter((p) => !HOUSEHOLD_BY_KIND[p.params.household!].seatCm) },
            { title: "Statement cabinets", items: ids(DESIGNER_CABINETS) },
          ],
        },
        { id: "lighting", title: "Lighting", kind: "any", groups: lightGroups(all).map((g) => ({ title: g.label, items: g.items })) },
        { id: "electrics", title: "Switches, plugs and heating", kind: "any", note: "Light switches work the room's lights.", groups: [...switchesAndPlugs(household("electrics").items), withBoiler(household("heating")), household("air"), household("loft"), withFuseBox(household("power"))] },
        { id: "smart-home", title: "Smart home and alarms", kind: "any", groups: smartGroups(household("smart").items, all) },
        { id: "storage", title: "Shelves and storage", kind: "any", note: "To stand something on a shelf, tap the shelf first, then add it.", groups: [group("shelf"), group("bookcase"), group("cabinet")] },
        { id: "tech", title: "TV, music and tech", kind: "any", groups: [group("tv"), group("tvUnit"), group("tvPanel"), group("mediaWall"), decor("music"), decor("tech")] },
        { id: "walls", title: "Mirrors, pictures, clocks and curtains", kind: "any", groups: [group("mirror"), group("wallArt"), household("clocks"), group("curtains")] },
        { id: "soft", title: "Rugs, cushions and throws", kind: "any", groups: [group("rug"), group("cushion"), decor("soft"), group("doormat")] },
        { id: "plants", title: "Plants", kind: "any", groups: plants },
        { id: "home-items", title: "Home items", kind: "any", note: "To stand something on a table or shelf, tap that piece first, then add it.", groups: [...(Object.keys(DECOR_GROUPS) as DecorGroup[]).filter((g) => !elsewhere.includes(g)).map(decor), group("bin")] },
        { id: "games", title: "Music and games", kind: "any", groups: [household("games")] },
        { id: "pets", title: "Pets", kind: "any", groups: [household("pets")] },
        { id: "christmas", title: "Christmas", kind: "any", groups: [household("christmas")] },
        { id: "cars", title: "Cars", kind: "any", note: "For the garage.", groups: [group("car")] },
        { id: "people", title: "People", kind: "any", groups: [group("person")] },
      ];

  const placed = new Set(sections.flatMap(sectionItems));
  const rest = all.filter((p) => !placed.has(p));
  const cats = [...new Set(rest.map((p) => p.category))];
  sections.push({ id: "other", title: "Everything else", kind: garden ? "garden" : "any", groups: cats.map((c) => ({ title: CATEGORY_META[c].plural, items: rest.filter((p) => p.category === c) })) });
  const shown = sections.map((s) => ({ ...s, groups: s.groups.filter((g) => g.items.length > 0) })).filter((s) => s.groups.length > 0);
  if (!garage || garden) return shown;
  const first = GARAGE_FIRST.flatMap((id) => shown.filter((s) => s.id === id)).map((s) => ({ ...s, kind: "room" as const }));
  return [...first, ...shown.filter((s) => !GARAGE_FIRST.includes(s.id))];
}

/** The words typed, without a plural "s", so "lamps" finds "Floor lamp". */
export const searchWords = (query: string) =>
  query
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => (w.length > 3 ? w.replace(/s$/, "") : w));

/** What else people call a piece whose name doesn't say it. */
const ALSO_CALLED: Partial<Record<HouseholdKind, string>> = {
  loftHatch: "attic hole door access",
  loftHatchPanelled: "attic hole door access",
  loftLadder: "attic hole stairs access",
  loftTank: "attic",
  plugSocket: "outlet power point",
  plugSocketDouble: "outlet power point",
  plugSocketUsb: "outlet power point charger",
  outdoorSocket: "outlet plug",
  dataSocket: "aerial ethernet outlet",
  smartSwitch: "light",
  waterCylinder: "tank heater",
  waterHeater: "boiler tank",
  instantHeater: "boiler",
  airCon: "ac unit cooling",
  portableAirCon: "ac unit cooling",
  smokeAlarm: "detector fire",
  coAlarm: "detector co",
  motionSensor: "pir detector",
  domeCamera: "security cctv",
  alarmPanel: "security burglar",
  alarmBox: "security burglar bell",
  doorChime: "bell ringer",
  videoIntercom: "bell entry phone",
  smartPanel: "home hub control",
  wallCharger: "ev electric",
  extractorFan: "bathroom vent",
  outdoorTap: "garden faucet",
};

export interface AddSearch {
  /** Sections whose title matches what was typed, offered whole. */
  sections: AddSection[];
  /** Pieces that match by name, type or the heading they are under, best first. No piece is listed twice. */
  hits: Array<{ section: string; group: string; items: FurniturePreset[] }>;
}

export function searchAddMenu(sections: AddSection[], query: string): AddSearch {
  const words = searchWords(query);
  if (!words.length) return { sections: [], hits: [] };
  const seen = new Set<string>();
  const hits: AddSearch["hits"] = [];
  const own = (g: AddGroup, p: FurniturePreset) => `${p.name} ${CATEGORY_META[p.category].label} ${CATEGORY_META[p.category].plural} ${g.title} ${ALSO_CALLED[p.params.household!] ?? ""}`.toLowerCase();
  // first the pieces that match on their own; then those that need the section's title too ("bedroom stool")
  for (const withSection of [false, true])
    for (const s of sections)
      for (const g of s.groups) {
        const title = s.title.toLowerCase();
        // named in full, the section is offered whole: "living room" shouldn't pick out its room divider
        if (withSection && words.every((w) => title.includes(w))) continue;
        const items = g.items.filter((p) => {
          if (seen.has(p.id)) return false;
          const hay = own(g, p);
          return withSection ? words.some((w) => hay.includes(w)) && words.every((w) => hay.includes(w) || title.includes(w)) : words.every((w) => hay.includes(w));
        });
        items.forEach((p) => seen.add(p.id));
        if (items.length) hits.push({ section: s.title, group: g.title, items });
      }
  return {
    // a section whose every piece is already listed would only repeat them
    sections: sections.filter((s) => words.every((w) => s.title.toLowerCase().includes(w)) && sectionItems(s).some((p) => !seen.has(p.id))),
    hits,
  };
}

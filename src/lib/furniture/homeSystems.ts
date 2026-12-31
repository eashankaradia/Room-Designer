import type { HouseholdDef } from "./household";

/**
 * What a home runs on: light switches and sockets, heating and hot water, air,
 * the smart home and alarms, loft hatches, and what is fixed to the outside.
 * They are household pieces like any other (see household.ts); to add one, a
 * line here, its id in HouseholdKind and its recipe in
 * viewport/furniture/household/systems.ts.
 */

const WHITE = "#f4f3ef";
const BLACK = "#26282a";
const STEEL = "#b9bcbe";
const BRASS = "#b8934f";
const GREY = "#8d9094";

/** Heights sockets and switches are fitted at in new homes (their middles, less half a plate). */
const SOCKET_AT = 45;
const SWITCH_AT = 105;

export const HOME_SYSTEMS: HouseholdDef[] = [
  // switches: tapping one while looking round works the room's lights (see lib/tapSwitch.ts)
  { kind: "lightSwitch", name: "Light switch", group: "electrics", size: [8.6, 1.6, 8.6], color: WHITE, accentColor: WHITE, wallAtCm: SWITCH_AT, fitting: true, noTop: true, note: "Works the room's lights. Main colour is the plate, accent the switch. Pick brass, steel or black under Materials." },
  { kind: "lightSwitchDouble", name: "Light switch, double", group: "electrics", size: [8.6, 1.6, 8.6], color: WHITE, accentColor: WHITE, wallAtCm: SWITCH_AT, fitting: true, noTop: true, note: "Works the room's lights. Main colour is the plate, accent the switches." },
  { kind: "lightSwitchTriple", name: "Light switch, triple", group: "electrics", size: [8.6, 1.6, 8.6], color: WHITE, accentColor: WHITE, wallAtCm: SWITCH_AT, fitting: true, noTop: true, note: "Works the room's lights. Main colour is the plate, accent the switches." },
  { kind: "dimmerSwitch", name: "Dimmer switch", group: "electrics", size: [8.6, 2.8, 8.6], color: BLACK, accentColor: BLACK, wallAtCm: SWITCH_AT, fitting: true, noTop: true, note: "Works the room's lights. Main colour is the plate, accent the knob." },
  { kind: "toggleSwitch", name: "Brass toggle switch", group: "electrics", size: [14.6, 2.8, 8.6], color: BRASS, accentColor: BRASS, finish: { main: "brass", accent: "brass" }, wallAtCm: SWITCH_AT, fitting: true, noTop: true, note: "Works the room's lights. Main colour is the plate, accent the toggles." },
  { kind: "smartSwitch", name: "Smart touch switch", group: "electrics", size: [8.6, 1.2, 8.6], color: BLACK, accentColor: "#dfe9ee", wallAtCm: SWITCH_AT, fitting: true, noTop: true, note: "A glass plate you touch. Works the room's lights. Main colour is the glass, accent the rings." },
  { kind: "pullCord", name: "Bathroom pull cord", group: "electrics", size: [8, 8, 110], color: WHITE, accentColor: BRASS, onCeiling: true, round: true, fitting: true, noTop: true, note: "Works the room's lights. Main colour is the switch on the ceiling, accent the pull." },

  { kind: "plugSocket", name: "Plug socket, single", group: "electrics", size: [8.6, 1.5, 8.6], color: WHITE, accentColor: WHITE, wallAtCm: SOCKET_AT, fitting: true, noTop: true, note: "Main colour is the plate, accent the switch. Raise it to 105 cm over a worktop." },
  { kind: "plugSocketDouble", name: "Plug socket, double", group: "electrics", size: [14.6, 1.5, 8.6], color: WHITE, accentColor: WHITE, wallAtCm: SOCKET_AT, fitting: true, noTop: true, note: "Main colour is the plate, accent the switches. Raise it to 105 cm over a worktop." },
  { kind: "plugSocketUsb", name: "Plug socket, double with USB", group: "electrics", size: [14.6, 1.5, 8.6], color: STEEL, accentColor: BLACK, finish: { main: "steel" }, wallAtCm: SOCKET_AT, fitting: true, noTop: true, note: "Main colour is the plate, accent the switches." },
  { kind: "smartPlug", name: "Smart plug in a socket", group: "electrics", size: [8.6, 7, 8.6], color: WHITE, accentColor: "#4f9d6b", wallAtCm: SOCKET_AT, fitting: true, noTop: true, note: "Main colour is the socket and plug, accent its button." },
  { kind: "shaverSocket", name: "Shaver socket", group: "electrics", size: [8.6, 5, 14.6], color: WHITE, accentColor: GREY, wallAtCm: 140, fitting: true, noTop: true, note: "For a bathroom, at least 60 cm from the bath or shower. Main colour is the plate, accent the trim." },
  { kind: "cookerSwitch", name: "Cooker switch", group: "electrics", size: [14.6, 1.8, 8.6], color: WHITE, accentColor: "#c0332b", wallAtCm: SWITCH_AT, fitting: true, noTop: true, note: "Goes over the worktop within 200 cm of the cooker. Main colour is the plate, accent the switch." },
  { kind: "dataSocket", name: "TV and network socket", group: "electrics", size: [14.6, 1.4, 8.6], color: WHITE, accentColor: BRASS, wallAtCm: SOCKET_AT, fitting: true, noTop: true, note: "An aerial, a satellite and two network points. Main colour is the plate, accent the metal." },

  // heating and hot water; the boiler itself is with the garage's things (household.ts)
  { kind: "thermostat", name: "Smart thermostat", group: "heating", size: [8.4, 2.8, 8.4], color: STEEL, accentColor: "#e0813a", finish: { main: "steel" }, wallAtCm: 145, fitting: true, noTop: true, note: "Best on an inside wall, away from radiators and the sun. Main colour is the ring, accent the temperature." },
  { kind: "dialThermostat", name: "Thermostat with a dial", group: "heating", size: [8.6, 4, 8.6], color: WHITE, accentColor: GREY, wallAtCm: 145, fitting: true, noTop: true, note: "Main colour is the case, accent the pointer." },
  { kind: "heatingTimer", name: "Heating and hot water timer", group: "heating", size: [15, 3.4, 10], color: WHITE, accentColor: GREY, wallAtCm: 145, fitting: true, noTop: true, note: "Main colour is the case, accent the buttons." },
  { kind: "waterCylinder", name: "Hot water cylinder", group: "heating", size: [58, 62, 160], color: WHITE, accentColor: "#b87b4b", big: true, noTop: true, note: "Holds about 210 litres; 120 cm tall holds about 150. Main colour is the tank, accent the copper pipes." },
  { kind: "waterHeater", name: "Electric water heater", group: "heating", size: [45, 48, 80], color: WHITE, accentColor: "#b87b4b", wallAtCm: 120, noTop: true, note: "Holds about 80 litres, and needs a solid wall. Main colour is the tank, accent the pipes." },
  { kind: "instantHeater", name: "Water heater over a sink", group: "heating", size: [25, 14, 38], color: WHITE, accentColor: STEEL, wallAtCm: 118, noTop: true, note: "Heats water as you run it. Main colour is the case, accent the spout and trim." },
  { kind: "panelHeater", name: "Electric panel heater", group: "heating", size: [70, 9, 43], color: WHITE, accentColor: GREY, wallAtCm: 15, noTop: true, note: "Keep 15 cm clear above and at the sides. Main colour is the heater, accent the controls." },
  { kind: "storageHeater", name: "Storage heater", group: "heating", size: [86, 19, 73], color: WHITE, accentColor: GREY, noTop: true, note: "Charges up overnight and warms the room by day. Main colour is the case, accent the grille." },
  { kind: "loftTank", name: "Cold water tank", group: "heating", size: [97, 66, 62], color: "#2f3436", accentColor: "#b87b4b", big: true, noTop: true, note: "Stands in the loft. Main colour is the tank, accent the pipes." },
  { kind: "waterSoftener", name: "Water softener", group: "heating", size: [27, 48, 52], color: WHITE, accentColor: "#4f86a8", noTop: true, note: "Fits in a kitchen cupboard by the sink. Main colour is the case, accent the lid." },

  { kind: "airCon", name: "Air conditioner on the wall", group: "air", size: [85, 21, 30], color: WHITE, accentColor: GREY, wallAtCm: 205, noTop: true, note: "Leave 15 cm above it. Main colour is the case, accent the vent." },
  { kind: "portableAirCon", name: "Portable air conditioner", group: "air", size: [42, 38, 76], color: WHITE, accentColor: BLACK, noTop: true, note: "Its hose goes out of a window. Main colour is the case, accent the vent." },
  { kind: "ceilingFan", name: "Ceiling fan", group: "air", size: [122, 122, 34], color: "#8b6a47", accentColor: BRASS, finish: { main: "oak", accent: "brass" }, onCeiling: true, round: true, noTop: true, note: "Keep the blades 230 cm off the floor. Main colour is the blades, accent the motor and rod." },
  { kind: "extractorFan", name: "Extractor fan", group: "air", size: [16, 4, 16], color: WHITE, accentColor: "#d9d8d3", wallAtCm: 210, fitting: true, noTop: true, note: "For a bathroom, kitchen or laundry. Main colour is the cover, accent the grille." },
  { kind: "ceilingVent", name: "Ceiling vent", group: "air", size: [17, 17, 3], color: WHITE, accentColor: WHITE, onCeiling: true, round: true, fitting: true, noTop: true, note: "Main colour is the rim, accent the middle." },
  { kind: "dehumidifier", name: "Dehumidifier", group: "air", size: [36, 24, 58], color: WHITE, accentColor: "#4f86a8", noTop: true, note: "Main colour is the case, accent the water tank." },
  { kind: "waterCooler", name: "Water cooler", group: "air", size: [31, 34, 132], color: WHITE, accentColor: BLACK, noTop: true, note: "Main colour is the stand, accent its front." },

  { kind: "smartPanel", name: "Smart home touch panel", group: "smart", size: [20, 1.8, 13.5], color: BLACK, accentColor: STEEL, wallAtCm: 135, fitting: true, noTop: true, note: "Lights, heating and music on one screen. Main colour is the frame." },
  { kind: "videoIntercom", name: "Video doorbell screen", group: "smart", size: [13, 2.6, 20], color: WHITE, accentColor: "#4f9d6b", wallAtCm: 135, fitting: true, noTop: true, note: "Shows who is at the door. Main colour is the case, accent the answer button." },
  { kind: "doorChime", name: "Doorbell chime", group: "smart", size: [14, 5, 20], color: WHITE, accentColor: BRASS, wallAtCm: 200, fitting: true, noTop: true, note: "The part that rings indoors. Main colour is the cover, accent the bars." },
  { kind: "alarmPanel", name: "Alarm keypad", group: "smart", size: [14, 3, 12], color: WHITE, accentColor: GREY, wallAtCm: 135, fitting: true, noTop: true, note: "Main colour is the case, accent the keys." },
  { kind: "motionSensor", name: "Motion sensor", group: "smart", size: [6.5, 5, 11], color: WHITE, accentColor: "#e4e3de", wallAtCm: 215, fitting: true, noTop: true, note: "Sees most from a corner. Main colour is the case, accent the lens." },
  { kind: "domeCamera", name: "Dome camera on the ceiling", group: "smart", size: [11, 11, 8], color: WHITE, accentColor: BLACK, onCeiling: true, round: true, fitting: true, noTop: true, note: "Main colour is the base, accent the dome." },
  { kind: "smokeAlarm", name: "Smoke alarm", group: "smart", size: [11, 11, 4.5], color: WHITE, accentColor: "#d9d8d3", onCeiling: true, round: true, fitting: true, noTop: true, note: "One on every floor, at least 30 cm from walls and lights. Main colour is the case, accent the vents." },
  { kind: "coAlarm", name: "Carbon monoxide alarm", group: "smart", size: [12, 3.6, 7.5], color: WHITE, accentColor: GREY, wallAtCm: 180, fitting: true, noTop: true, note: "One to three metres from a boiler, stove or fire. Main colour is the case, accent the vents." },

  { kind: "loftHatch", name: "Loft hatch", group: "loft", size: [66, 76, 4], color: WHITE, accentColor: STEEL, onCeiling: true, noTop: true, note: "Sits in the ceiling. Main colour is the hatch and frame, accent the catch." },
  { kind: "loftHatchPanelled", name: "Loft hatch, panelled", group: "loft", size: [66, 120, 5], color: WHITE, accentColor: BRASS, onCeiling: true, noTop: true, note: "Long enough for a folding ladder. Main colour is the hatch and frame, accent the ring." },
  { kind: "loftLadder", name: "Loft hatch, open with a ladder", group: "loft", size: [66, 124, 240], color: WHITE, accentColor: "#c9a679", finish: { accent: "pine" }, onCeiling: true, toCeiling: true, big: true, noTop: true, note: "Reaches from the floor to the ceiling, whatever its height. Main colour is the hatch and frame, accent the ladder." },

  { kind: "wallCharger", name: "Car charger on the wall", group: "power", size: [20, 13, 52], color: "#e9e9e6", accentColor: BLACK, wallAtCm: 80, noTop: true, note: "For a garage. Main colour is the case, accent its front and cable." },
  { kind: "homeBattery", name: "Home battery", group: "power", size: [75, 16, 115], color: WHITE, accentColor: "#4f9d6b", wallAtCm: 20, noTop: true, note: "Stores power from solar panels or cheap hours. Needs a solid wall. Main colour is the case, accent the light." },
  { kind: "meterBox", name: "Meter box", group: "power", size: [41, 21, 60], color: WHITE, accentColor: BLACK, wallAtCm: 60, outdoors: true, noTop: true, note: "For the gas or electric meter. Main colour is the box, accent the lock and label." },
  { kind: "outdoorSocket", name: "Outdoor socket", group: "power", size: [17, 10, 15], color: "#a9acad", accentColor: "#d9dcdd", wallAtCm: 60, outdoors: true, fitting: true, noTop: true, note: "Weatherproof, with a lid. Main colour is the case, accent the lid." },
  { kind: "outdoorTap", name: "Outdoor tap", group: "power", size: [8, 14, 16], color: BRASS, accentColor: "#b8433a", finish: { main: "brass" }, wallAtCm: 55, outdoors: true, fitting: true, noTop: true, note: "Main colour is the tap, accent the handle." },
  { kind: "alarmBox", name: "Alarm box", group: "power", size: [27, 7, 30], color: WHITE, accentColor: "#2f6fa8", wallAtCm: 260, outdoors: true, fitting: true, noTop: true, note: "Goes high on the outside of the house. Main colour is the box, accent the band and light." },
];

/** Tapping or selecting one of these works every light in its room. */
const SWITCHES: ReadonlySet<string> = new Set(["lightSwitch", "lightSwitchDouble", "lightSwitchTriple", "dimmerSwitch", "toggleSwitch", "smartSwitch", "pullCord"]);
export const isLightSwitch = (p: { category: string; params: { household?: string } }): boolean => p.category === "household" && SWITCHES.has(p.params.household ?? "");

import type { ClockFace, ClockStyle, FurniturePlacement, ProceduralParams } from "../types";

/**
 * Wall clock designs (category "household", params.household "wallClock",
 * params.clock). A clock placed before there were designs has no `clock` and
 * stays the plain round one. Shapes: viewport/furniture/household/clocks.ts.
 */
export interface ClockDef {
  style: ClockStyle;
  name: string;
  size: [w: number, d: number, h: number];
  /** Height of its base when it goes up. */
  atCm: number;
  color: string;
  accentColor: string;
  finish?: FurniturePlacement["finish"];
  /** What can mark the hours, the usual one first. One entry: nothing to choose. */
  faces: ClockFace[];
  /** Which colour is which part. */
  note: string;
}

const BLACK = "#2d2a27";
const BRASS = "#b8934f";
const WALNUT = "#5d3d29";
const FACE = "#f7f4ec";
const ANY: ClockFace[] = ["marks", "numbers", "roman", "dots", "plain"];
const from = (first: ClockFace, list: ClockFace[] = ANY): ClockFace[] => [first, ...list.filter((f) => f !== first)];

/** To add a design: its id in ClockStyle (types.ts), a line here, and its recipe in viewport/furniture/household/clocks.ts. */
export const CLOCKS: ClockDef[] = [
  { style: "classic", name: "Wall clock", size: [40, 5, 40], atCm: 165, color: BLACK, accentColor: FACE, faces: ANY, note: "Main colour is the rim and hands, accent the face." },
  { style: "station", name: "Station wall clock", size: [45, 9, 45], atCm: 160, color: BLACK, accentColor: "#fbfaf6", faces: from("marks"), note: "Bold marks and a red second hand. Main colour is the rim and hands, accent the face." },
  { style: "porthole", name: "Brass porthole wall clock", size: [36, 8, 36], atCm: 165, color: BRASS, accentColor: FACE, finish: { main: "brass" }, faces: from("numbers"), note: "Main colour is the rim, accent the face." },
  { style: "skeleton", name: "Large open wall clock, Roman numerals", size: [80, 4, 80], atCm: 135, color: BLACK, accentColor: BRASS, finish: { main: "blackMetal", accent: "brass" }, faces: from("roman", ["roman", "numbers", "marks"]), note: "The wall shows through. Main colour is the frame, accent the hands." },
  { style: "sunburst", name: "Sunburst wall clock", size: [75, 5, 75], atCm: 140, color: BRASS, accentColor: FACE, finish: { main: "brass" }, faces: from("marks"), note: "Main colour is the rays, accent the face." },
  { style: "ballSpoke", name: "Ball wall clock", size: [48, 7, 48], atCm: 155, color: "#c2553a", accentColor: BRASS, finish: { accent: "brass" }, faces: ["plain"], note: "A ball for each hour. Main colour is the balls, accent the rods and hands." },
  { style: "disc", name: "Wooden wall clock", size: [35, 5, 35], atCm: 165, color: WALNUT, accentColor: "#dcc188", finish: { main: "walnut" }, faces: from("plain"), note: "Try marble or another wood as its finish. Main colour is the face, accent the hands and marks." },
  { style: "hoop", name: "Hoop wall clock", size: [60, 4, 60], atCm: 145, color: BLACK, accentColor: "#d8c8b0", finish: { main: "blackMetal", accent: "travertine" }, faces: from("dots"), note: "A small face hung in a thin hoop. Main colour is the hoop and hands, accent the face." },
  { style: "square", name: "Square wall clock", size: [38, 5, 38], atCm: 165, color: "#7f917f", accentColor: FACE, faces: from("numbers"), note: "Main colour is the frame and hands, accent the face." },
  { style: "pendulum", name: "Pendulum wall clock", size: [28, 13, 66], atCm: 125, color: WALNUT, accentColor: FACE, finish: { main: "walnut" }, faces: from("roman"), note: "Main colour is the case, accent the face." },
  { style: "stickOn", name: "Frameless wall clock, large", size: [90, 2, 90], atCm: 125, color: BLACK, accentColor: BLACK, faces: from("marks", ["marks", "numbers", "roman", "dots"]), note: "Fixed straight onto the wall, with no frame. Main colour is the hours, accent the hands." },
  { style: "digital", name: "Digital wall clock", size: [42, 5, 16], atCm: 170, color: BLACK, accentColor: BLACK, faces: ["plain"], note: "Main colour is the case, accent its edge." },
];

export const CLOCK_BY_STYLE = Object.fromEntries(CLOCKS.map((c) => [c.style, c])) as Record<ClockStyle, ClockDef>;

export const CLOCK_FACES: Record<ClockFace, string> = { marks: "Lines", numbers: "Numbers", roman: "Roman numerals", dots: "Dots", plain: "Nothing" };

type Piece = Pick<FurniturePlacement, "params">;
export const clockDef = (p: Piece): ClockDef => CLOCK_BY_STYLE[p.params.clock ?? "classic"] ?? CLOCKS[0];
/** What marks the hours, put right if this design doesn't come with what was asked for. */
export const clockFace = (p: Piece): ClockFace => {
  const { faces } = clockDef(p);
  return p.params.clockFace && faces.includes(p.params.clockFace) ? p.params.clockFace : faces[0];
};

/** The designs offered in the Add menu besides the plain one, which is listed with the household pieces. */
export const clockPresets = () =>
  CLOCKS.filter((c) => c.style !== "classic").map((c) => {
    const params: ProceduralParams = { household: "wallClock", mount: "wall", clock: c.style };
    return { id: `clock-${c.style}`, name: c.name, category: "household" as const, widthCm: c.size[0], depthCm: c.size[1], heightCm: c.size[2], elevationCm: c.atCm, color: c.color, accentColor: c.accentColor, params, ...(c.finish ? { finish: c.finish } : {}) };
  });

type Placed = Piece & Partial<Pick<FurniturePlacement, "name" | "color" | "accentColor" | "heightCm" | "elevationCm">>;

/** Change a clock to another design: its middle stays where it is on the wall, and colours or a name you chose are kept. */
export function clockPatch(p: Placed, style: ClockStyle): { params: Partial<ProceduralParams>; rest: Partial<FurniturePlacement> } {
  const was = clockDef(p);
  const to = CLOCK_BY_STYLE[style];
  const [widthCm, depthCm, heightCm] = to.size;
  const rest: Partial<FurniturePlacement> = { widthCm, depthCm, heightCm };
  if (p.color === was.color && p.accentColor === was.accentColor) Object.assign(rest, { color: to.color, accentColor: to.accentColor, finish: to.finish ?? {} });
  if (p.name === was.name) rest.name = to.name;
  if (p.elevationCm !== undefined && p.heightCm !== undefined) rest.elevationCm = Math.max(0, Math.round(p.elevationCm + (p.heightCm - heightCm) / 2));
  return { params: { clock: style, clockFace: undefined }, rest };
}

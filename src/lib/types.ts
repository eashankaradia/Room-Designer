/**
 * Domain model. All lengths are centimetres. All angles are degrees.
 * The shapes here mirror the Supabase schema in supabase/migrations so that
 * Phase 5 persistence is a mapping exercise rather than a redesign.
 */

export type WallSide = "north" | "east" | "south" | "west";
export const WALL_SIDES: WallSide[] = ["north", "east", "south", "west"];
/**
 * A wall of a room. Rectangular rooms keep the ids "north", "east", "south" and
 * "west"; walls of a drawn room get their own ids, kept when corners move.
 */
export type WallId = string;

/** A room drawn as a floor outline: interior corners in plan coordinates, clockwise seen from above. */
export interface RoomShape {
  points: Array<{ xCm: number; zCm: number }>;
  /** Id of the wall from points[i] to points[i + 1] (the last one closes the outline). */
  wallIds: WallId[];
}

export type FloorMaterialId =
  | "natural-oak"
  | "dark-oak"
  | "walnut"
  | "herringbone-oak"
  | "carpet-oatmeal"
  | "carpet-grey"
  | "stone-tile"
  | "porcelain-tile"
  | "polished-concrete"
  // outdoors (gardens and garden areas)
  | "lawn"
  | "meadow"
  | "artificial-grass"
  | "sandstone-paving"
  | "porcelain-paving"
  | "slate-paving"
  | "block-paving"
  | "deck-softwood"
  | "deck-composite"
  | "gravel"
  | "bark"
  | "soil"
  | "tarmac"
  | "resin-gravel"
  | "brushed-concrete"
  | "pavement"
  | "limestone-paving"
  | "travertine-paving"
  | "natural-stone-paving"
  | "brick-paving"
  | "deck-oak"
  | "deck-teak"
  | "deck-cedar"
  | "deck-composite-dark"
  | "decorative-stone";

/** Show plants as the season has them, and as they are when planted or full grown. For looking only: nothing about them changes. */
export interface PlantView {
  seasons?: boolean;
  growth?: "young" | "mature";
}

export type LayPattern = "straight" | "staggered" | "herringbone" | "mixed" | "random";
export type LayFinish = "polished" | "smooth" | "textured" | "riven" | "grooved" | "oiled";
export type AreaEdge = "plain" | "bullnose" | "border";
export type BedEdge = "timber" | "sleepers" | "brick" | "stone" | "steel" | "none";

/** How a patio, deck or lawn is laid; anything left out is as the material usually comes (see lib/garden/laying.ts). */
export interface Laying {
  color?: string;
  /** Each slab, block or board. */
  longCm?: number;
  wideCm?: number;
  thicknessCm?: number;
  jointCm?: number;
  jointColor?: string;
  pattern?: LayPattern;
  finish?: LayFinish;
  /** The way it's laid, turned from the area's own. */
  turnDeg?: number;
  edge?: AreaEdge;
  borderCm?: number;
  borderColor?: string;
}

/* ---------------------------------- Gardens --------------------------------- */

/** Places round the house besides the garden itself (see lib/garden/outside.ts). */
export type OutsidePlace = "frontGarden" | "driveway" | "garage";

/** The public pavement and road running past one side of a front garden or driveway. */
export interface Street {
  side: WallId;
  pavementCm: number;
  roadCm: number;
  /** The kerb is lowered along this side, for cars to cross. */
  droppedKerb?: boolean;
}

/**
 * What stands along one side of a garden (see lib/garden/boundaries.ts).
 * "house" is the back wall of the house, with doors and windows like a room's
 * wall; "open" is nothing at all.
 */
export type BoundaryStyle =
  | "closeboard"
  | "lapPanel"
  | "slatted"
  | "slattedUp"
  | "picket"
  | "postRail"
  | "trellis"
  | "railings"
  | "brick"
  | "rendered"
  | "stone"
  | "hedge"
  | "house"
  | "open";

export interface Boundary {
  style: BoundaryStyle;
  heightCm: number;
  color: string;
  /** Left out: as thick as the style usually is. */
  thicknessCm?: number;
  /** What it's made of, or how a wall is topped. Left out: as the style usually comes. */
  finish?: BoundaryFinish;
  /** Its height at the far end, reached in level steps. Left out: the same all along. */
  endHeightCm?: number;
}
export type BoundaryFinish = "timber" | "painted" | "composite" | "metal" | "coping" | "brickTop" | "flatTop";

/* ------------------------------ Finishes (Phase 4) ------------------------------ */

export type WallFinishKind = "paint" | "wallpaper" | "panelling" | "decorative";
export type PaintSheen = "matt" | "eggshell" | "satin";
export type WallpaperPattern = "stripe" | "pinstripe" | "trellis" | "botanical" | "ogee" | "grasscloth" | "check";
export type PanellingStyle = "shaker" | "tongueGroove" | "slatted" | "picture" | "boardBatten" | "fluted" | "grid" | "arched";
export type DecorativeFinish = "limewash" | "microcement" | "venetian" | "brick" | "metroTile";

/** The finish on a wall's interior face. Everything except `color` is optional and defaults sensibly. */
export interface WallFinish {
  kind?: WallFinishKind;
  /** Paint colour; the base/ground colour for wallpaper, panelling and decorative finishes. */
  color: string;
  sheen?: PaintSheen;
  wallpaper?: WallpaperPattern;
  /** Pattern colour for wallpaper; grout or mortar for brick and tile. */
  patternColor?: string;
  panelling?: PanellingStyle;
  /** Panelling height from the floor. 0 means full height. Painted wall above. */
  panelHeightCm?: number;
  /** How far along the wall panelling runs. 0 or unset means the whole wall. Painted wall either side. */
  panelWidthCm?: number;
  /** Where panelling narrower than its wall sits, facing the wall from inside. Unset means the middle. */
  panelPlace?: "left" | "centre" | "right" | "custom";
  /** For a custom place: the gap from the wall's left corner. */
  panelFromCm?: number;
  /** How far up tiles, brick or plaster go from the floor. 0 or unset means full height. Painted wall above. */
  decorativeHeightCm?: number;
  /** Paint colour above part-height panelling, tiles, brick or plaster, and beside part-width panelling. */
  upperColor?: string;
  decorative?: DecorativeFinish;
}

export type SkirtingProfile = "square" | "bullnose" | "ogee";

/** Curtains and blinds dressed on a window. */
export type WindowDressingKind = "none" | "curtains" | "sheers" | "roman" | "roller" | "venetian" | "vertical" | "pleated" | "shutters";
/** How a curtain is made at the top: pinched pleats, tight gathers, metal eyelets on the pole, or one even wave. */
export type CurtainHeading = "pinch" | "pencil" | "eyelet" | "wave";

export interface WindowDressing {
  kind: WindowDressingKind;
  color: string;
  /** Curtains: how far the drop falls. */
  length: "sill" | "belowSill" | "floor";
  /** Curtains: 0 = drawn open, 100 = fully closed. Blinds: 0 = raised, 100 = fully lowered. */
  closedPct: number;
  /** Curtains: how far they reach past each side of the opening (see curtainSpan for corners). */
  extendCm: number;
  /** Curtains: what they hang from (left out, a pole). */
  hanging?: "pole" | "track";
  /** Curtains: width of each one when drawn open (left out, worked out from the full width). */
  openWidthCm?: number;
  /** Curtains: how the top is made (left out, pinched pleats). */
  heading?: CurtainHeading;
  /** Curtains: how much fabric there is for the width it covers (left out, twice as much). */
  fullness?: number;
  /** Curtains: how far the pole or track is above the window (left out, 12 cm for a pole and 8 for a track). */
  aboveCm?: number;
  /** Curtains and roman blinds: the fabric. Wooden blinds: the wood. Left out, linen. */
  finish?: SurfaceFinishId;
  /** Venetian blinds: wide wooden slats instead of slim metal ones. */
  wooden?: boolean;
  /** Pole, rail or slat colour. */
  hardwareColor: string;
  /** Fabric that lets no light through (see lib/blackout for which kinds come in it). */
  blackout?: boolean;
  /** Blackout only: the edges closed off too, by curtains that wrap to the wall or a blind in side channels. */
  sealed?: boolean;
  /** Curtains only: a blind hung inside them, behind the fabric. */
  blind?: WindowDressing;
}

/** Surface finishes for generated furniture (manufacturer 3D files keep their own). */
/** What fills a stair banister between its posts. */
export type RailStyle = "spindles" | "turned" | "metal" | "bars" | "glass" | "panel";

export type SurfaceFinishId =
  | "plain"
  | "linen"
  | "boucle"
  | "velvet"
  | "wool"
  | "leather"
  | "oak"
  | "walnut"
  | "darkOak"
  | "ash"
  | "lacquer"
  | "brass"
  | "blackMetal"
  | "chrome"
  | "marble"
  | "travertine"
  | "rattan"
  // patterned and textured fabrics
  | "stripe"
  | "check"
  | "herringbone"
  | "corduroy"
  | "tweed"
  | "suede"
  | "quilted"
  | "knit"
  | "waffle"
  // more woods
  | "pine"
  | "teak"
  | "cherry"
  | "whitewashed"
  | "reclaimed"
  | "bamboo"
  | "chalkPaint"
  // more metals
  | "gold"
  | "copper"
  | "steel"
  | "bronze"
  // more stone
  | "blackMarble"
  | "greenMarble"
  | "terrazzo"
  | "concrete"
  | "slate"
  // the rest
  | "wicker"
  | "tiles"
  | "clearGlass"
  | "chenille"
  | "limestone"
  | "granite"
  | "cotton"
  | "jute"
  | "ceramic"
  | "nickel"
  | "agedBrass"
  | "frostedGlass";

/** How shiny something is finished, when it isn't the material's own: a matt, satin or gloss lacquer, or a brushed or polished metal. */
export type Polish = "matt" | "satin" | "gloss";

export type RugPattern = "plain" | "border" | "stripes" | "diamond" | "abstract" | "check" | "chevron" | "trellis" | "medallion" | "dots" | "fade";

/* ------------------------------ Outside of the house ------------------------------ */

/** What an outside wall is faced with (see lib/exterior/walls.ts). */
export type ExteriorMaterialId =
  | "redBrick"
  | "multiBrick"
  | "buffBrick"
  | "greyBrick"
  | "blueBrick"
  | "paintedBrick"
  | "smoothRender"
  | "texturedRender"
  | "roughcast"
  | "rubbleStone"
  | "ashlarStone"
  | "splitSlate"
  | "timberBoards"
  | "featherBoards"
  | "charredTimber"
  | "tileHanging"
  | "cementPanels"
  | "standingSeam"
  | "tudorFrame"
  | "timberSlats"
  | "flint";

/** How its bricks, stones or boards are laid. */
export type ExteriorPattern = "stretcher" | "thirdBond" | "flemish" | "english" | "stack" | "horizontal" | "vertical";
export type ExteriorSheen = "matt" | "satin" | "gloss";

export interface ExteriorWall {
  material: ExteriorMaterialId;
  color: string;
  /** Left out, the usual one for the material. */
  pattern?: ExteriorPattern;
  /** Mortar between bricks or stones. */
  mortarColor?: string;
  sheen?: ExteriorSheen;
  /** How weathered it is, 0 (just built) to 1. Left out, a little. */
  weathering?: number;
  /** How rough the surface is, 0 to 2 times the usual. */
  texture?: number;
}

/** A side of the house in the house plan: the way it faces. */
export type HouseFacing = "north" | "east" | "south" | "west";

/** Colours a window or door had in a scheme, by the feature's id. */
export type OpeningLook = { frameColor?: string; color?: string; /** null: painted, not wood. */ finish?: SurfaceFinishId | null; metal?: boolean | null; frame?: FrameWeight | null };

/** What a roof is covered with (see lib/exterior/roof.ts). */
export type RoofCoveringId = "clayTile" | "pantile" | "concreteTile" | "slate" | "shingle" | "seamedMetal" | "membrane" | "sedum";

export interface ExteriorRoof {
  /** Gable: walls carry on up to the ridge at each end. Hip: it slopes on every side. */
  shape: "flat" | "gable" | "hip";
  pitchDeg?: number;
  /** How far it reaches out past the walls. */
  overhangCm?: number;
  covering?: RoofCoveringId;
  color?: string;
  /** The boards along its edges, and under them. */
  trimColor?: string;
  gutterColor?: string;
  gutters?: boolean;
  /** On the ridge of the main roof. */
  chimneys?: 0 | 1 | 2;
  weathering?: number;
}

/** What the ledge under a window is made of, outside. */
export type SillMaterial = "stone" | "brick" | "slate" | "painted" | "timber" | "none";
/** What spans the top of an opening: bricks on end, a stone, or a beam. */
export type OpeningHead = "none" | "soldier" | "stone" | "keystone" | "timber" | "fanned" | "hood" | "pediment";
/** What goes round an opening. Pilasters are for doors. */
export type OpeningSurround = "none" | "band" | "moulded" | "blocks" | "brick" | "pilasters";
/** Shutters on the wall either side of a window. */
export type OutsideShutters = "none" | "louvred" | "panelled" | "boarded";
/** What keeps the rain off a door. A porch stands on posts. */
export type DoorCanopy = "none" | "flat" | "pitched" | "porch";

/** The outside trimmings of a window or door (see lib/exterior/trim.ts). All of it is only seen from outdoors. */
export interface OpeningTrim {
  sill?: SillMaterial;
  sillColor?: string;
  head?: OpeningHead;
  headColor?: string;
  surround?: OpeningSurround;
  surroundColor?: string;
  /** How wide the surround is. */
  surroundCm?: number;
  shutters?: OutsideShutters;
  shutterColor?: string;
  /** A planted box under the window. */
  box?: boolean;
  boxColor?: string;
  flowerColor?: string;
  canopy?: DoorCanopy;
  canopyColor?: string;
}

export interface ExteriorDesign {
  /** Every outside wall without a finish of its own. */
  wall: ExteriorWall;
  /** The top half of the house, when it is finished differently from the bottom half (`wall`). */
  upper?: ExteriorWall;
  /** Where the two halves meet, cm above the ground. Left out, where the upstairs starts. */
  splitCm?: number;
  /** The sides of the house with the two halves. Left out, all the way round. */
  splitSides?: HouseFacing[];
  /** The other sides, all in one finish from top to bottom. Left out, the same as the bottom half. */
  rest?: ExteriorWall;
  /** Stones or bricks up the corners of the house. */
  corners?: { style: "stone" | "brick"; color?: string };
  /** A course round the foot of the house. */
  plinth?: { style: "painted" | "brick" | "stone"; heightCm: number; color?: string };
  /** Walls with their own finish, by room and wall (see wallKey). */
  walls?: Record<string, ExteriorWall>;
  /** Left out, flat roofs. */
  roof?: ExteriorRoof;
  /** Every window without trimmings of its own. */
  windowTrim?: OpeningTrim;
  /** Windows and doors with their own trimmings, by feature id. */
  trims?: Record<string, OpeningTrim>;
  /** A course along the wall between one floor and the next, or where the two halves meet. Left out, none. */
  band?: { style: "brick" | "stone" | "timber"; color?: string };
  /** Which way the front faces. Left out, it is worked out from the front door and the road. */
  front?: HouseFacing;
}

export interface ExteriorScheme {
  id: string;
  name: string;
  design: ExteriorDesign;
  /**
   * How the windows and doors looked when this scheme was last put away. They are kept on the
   * windows and doors themselves while it is in use, so the inside and outside can't differ.
   */
  openings?: Record<string, OpeningLook>;
  createdAt: string;
}

/* --------------------------------- Lighting --------------------------------- */

export type LightingPresetId = "daylight" | "brightDay" | "warmEvening" | "ambientEvening";

/** Scene-wide light for a room. Presets fill these values; any edit makes it "custom". */
export interface RoomLighting {
  preset: LightingPresetId | "custom";
  /** Strength of sun and sky, 0 (night) to 1.5. */
  daylight: number;
  /** Compass direction the sun comes from, clockwise from plan north (the top of the plan). */
  sunAzimuthDeg: number;
  sunElevationDeg: number;
  sunKelvin: number;
  /** Soft bounce/fill light, 0 to 1. */
  ambient: number;
  /** Master dimmer for the room's light fittings, 0 (all off) to 1.5. */
  fixtures: number;
  /** Ceiling lights, pendants and spotlights on. Lamps and wall lights follow `fixtures` only. */
  overhead: boolean;
  /** Camera exposure, 0.5 to 2. */
  exposure: number;
  /** The season and time of day the sun was set from (UK latitude), if it was. */
  sunTime?: { season: Season; hour: number };
}

export type Season = "winter" | "spring" | "summer" | "autumn";

/** A light fitting's bulb. */
export interface LightSettings {
  on: boolean;
  /** Light output in lumens. */
  lumens: number;
  /** Colour temperature in kelvin (2200 very warm to 6500 cool daylight). */
  kelvin: number;
  /** Spotlights: beam angle. */
  beamDeg?: number;
  /** Spotlights and wall lights: tilt from straight down (spot) or from the wall (wall light), degrees. */
  tiltDeg?: number;
  /** Garden lights: when they come on by themselves, while switched on. Hours are clock time, 0 to 24. */
  timer?: { from: "dusk" | number; to: "dawn" | number };
}

/** A saved camera position, so a view can be revisited and compared. */
export interface SavedView {
  id: string;
  name: string;
  mode: "orbit" | "dollhouse" | "top" | "walk";
  projection: "perspective" | "orthographic";
  /** Scene metres, room centre at the origin. */
  position: [number, number, number];
  target: [number, number, number];
  zoom?: number;
  createdAt: string;
}

/** A saved combination of finishes that can be applied to any room. */
export interface MaterialScheme {
  id: string;
  name: string;
  floorMaterial: FloorMaterialId;
  wallFinish: WallFinish;
  wallFinishes: Partial<Record<WallId, WallFinish>>;
  ceilingColor: string;
  skirtingColor: string;
  skirtingProfile: SkirtingProfile;
  createdAt: string;
}

export type FeatureType =
  | "door"
  | "window"
  | "bayWindow"
  | "radiator"
  | "cupboard"
  | "chimneyBreast"
  | "alcove"
  | "structural"
  | "socket"
  | "railing"
  | "balcony";

/**
 * Every architectural feature is anchored to one wall.
 * Wall-local coordinates, as seen standing INSIDE the room facing that wall:
 *  - offsetCm: distance from the wall's LEFT interior corner to the feature's left edge
 *  - elevationCm: distance from the finished floor to the feature's bottom edge
 */
interface FeatureBase {
  id: string;
  type: FeatureType;
  label: string;
  wall: WallId;
  offsetCm: number;
  elevationCm: number;
  widthCm: number;
  heightCm: number;
  locked?: boolean;
  /**
   * Doors between two rooms: the same door seen from each side. Both rooms hold
   * a copy with the same sharedId (the id of the door it was first drawn as);
   * lib/sharedDoors.ts keeps the copies in step.
   */
  sharedId?: string;
}

export interface DoorFeature extends FeatureBase {
  type: "door";
  leaves: 1 | 2;
  hinge: "left" | "right";
  swing: "inward" | "outward";
  /** 0 = closed, 90 = fully open. */
  openAngleDeg: number;
  color: string;
  /** The panels of the leaf (left out, two). */
  design?: DoorDesign;
  /** The wood it is made of. Missing means painted. */
  finish?: SurfaceFinishId;
  handle?: DoorHandleKind;
  handleFinish?: FittingFinish;
  /** Glass in the door leaf (front doors, kitchen doors). Missing means solid. */
  glazing?: DoorGlazing;
  /** What that glass is like. Missing means clear. */
  glass?: GlassKind;
  lines?: GlassLines;
  /** Its letter box, bell and so on (see lib/doorFittings.ts). */
  fittings?: DoorFittings;
  /** A front or back door: daylight comes in through its glass. Missing means it leads into the house. */
  leadsOutside?: boolean;
  /** Set on a shared door that opens onto a garden, so its glass still lets daylight in. */
  toGarden?: boolean;
  /** A garage door: it lifts up and back into the garage (the way `swing` says) instead of swinging. openAngleDeg 90 is fully up. */
  garage?: GarageDoor;
}

export type DoorDesign = "two" | "four" | "six" | "shaker" | "ladder" | "boarded" | "flush";
export type DoorHandleKind = "lever" | "knob" | "pull" | "plate" | "longBar";
/** What is on and beside a front door, on the side that faces outdoors. */
export interface DoorFittings {
  /** Where letters go: a flap across the door, one upright by the handle, or a box on the wall. */
  post?: "middle" | "low" | "upright" | "box";
  bell?: "video" | "videoSlim" | "push";
  /** Which side of the door the bell is on, seen from outdoors. Missing means by the handle. */
  bellSide?: "left" | "right";
  knocker?: "ring" | "bar" | "urn";
  peephole?: boolean;
  lock?: "latch" | "keypad";
  /** The house number, such as 12A. */
  number?: string;
  /** Missing means figures on the door. */
  numberAt?: "door" | "wall" | "plaque";
  kickPlate?: boolean;
}
/** The metal of door and window handles. */
export type FittingFinish = "nickel" | "chrome" | "brass" | "bronze" | "blackMetal";
/** How a window opens: on hinges, two halves that slide past each other, or not at all. */
export type WindowOpening = "casement" | "sash" | "fixed";

/** How a garage door gets out of the way. */
export type GarageDoorOpening = "sectional" | "upAndOver" | "roller";
/** What the outside of a garage door looks like. A roller door is always slats. */
export type GarageDoorLook = "ribbed" | "boarded" | "georgian" | "smooth";

export interface GarageDoor {
  opens: GarageDoorOpening;
  look: GarageDoorLook;
  /** A row of frosted panes near the top. */
  windows?: boolean;
}

export type DoorGlazing = "none" | "top" | "half" | "full" | "strip" | "pairTop" | "pair" | "pairLong" | "squares" | "slots";

/** What a glazed opening is: a window, glass doors, or a fixed glass wall. */
export type GlazingStyle = "window" | "frenchDoors" | "slidingDoors" | "glassWall";

export type SillFinish = "painted" | "oak" | "stone";

/** How wide the frame of a window is. */
export type FrameWeight = "slim" | "wide";
/** What the glass is like: darkened, blurred for privacy, or in small diamonds held by lead. */
export type GlassKind = "tinted" | "frosted" | "leaded";
/** Lines on glass (see lib/glassLines.ts): panes in rows, small panes across the top, a border, level or upright ones, diamonds, or rays. */
export type GlassLinePattern = "grid" | "top" | "border" | "level" | "upright" | "diamond" | "sunburst";
export interface GlassLines {
  pattern: GlassLinePattern;
  /** How many on each framed piece of glass. Missing means what suits its size. */
  across?: number;
  down?: number;
  /** Bars shaped like the frame and in its colour, or thin flat strips. Missing means strips for diamonds and rays. */
  made?: "bars" | "strips";
  weight?: "thin" | "thick";
  /** The strips' colour. Missing means lead. */
  color?: string;
}
/** Choices a window has whatever its kind. */
interface Glazed {
  /** The wood the frame is made of. Missing means painted. */
  finish?: SurfaceFinishId;
  /** The frame is aluminium, in any colour. */
  metal?: boolean;
  /** Missing means the usual width. */
  frame?: FrameWeight;
  /** Missing means clear. */
  glass?: GlassKind;
  /** Lines on the glass. Missing means only the bars its panes make. */
  lines?: GlassLines;
  handleFinish?: FittingFinish;
}

export interface WindowFeature extends FeatureBase, Glazed {
  type: "window";
  /** Missing means a plain window. */
  style?: GlazingStyle;
  /** French doors: one or a pair of glazed leaves. Sliding doors: number of panels (2-4). */
  leaves?: number;
  /** French doors: which way the leaves open. */
  swing?: "inward" | "outward";
  /** French doors: 0 = closed, 90 = fully open. Sliding doors: per cent open. Windows: see lib/doorSwing.ts. */
  openAngleDeg?: number;
  /** Plain windows: how they open. Missing means on hinges. */
  opens?: WindowOpening;
  /** Vertical glazing bars. */
  paneColumns: number;
  /** Horizontal glazing bars. */
  paneRows: number;
  /** How far the interior window board projects beyond the wall face. */
  sillDepthCm: number;
  /** Pushed back into an alcove: from the wall's face to the front of the frame. Missing or 0: in the wall as usual. Plain windows only (see lib/windowAlcove.ts). */
  alcoveCm?: number;
  /** What the windowsill of an alcove is made of; painted when missing. */
  sillFinish?: SillFinish;
  frameColor: string;
  dressing?: WindowDressing;
}

export interface BayWindowFeature extends FeatureBase, Glazed {
  type: "bayWindow";
  /** How far the bay projects outward beyond the wall's interior face. */
  projectionCm: number;
  opens?: WindowOpening;
  /** How far the windows at its sides are open (see lib/doorSwing.ts). */
  openAngleDeg?: number;
  frameColor: string;
  dressing?: WindowDressing;
}

export interface RadiatorFeature extends FeatureBase {
  type: "radiator";
  depthCm: number;
  style: "panel" | "column";
  color: string;
  /** A wooden or painted cabinet boxed round the radiator. */
  cover?: RadiatorCover;
}

export type RadiatorCoverStyle = "slatted" | "lattice" | "shaker";
export interface RadiatorCover {
  style: RadiatorCoverStyle;
  color: string;
  finish?: SurfaceFinishId;
  /** Overall size of the cover; it stands on the floor against the wall. */
  widthCm: number;
  heightCm: number;
  depthCm: number;
}

export interface CupboardFeature extends FeatureBase {
  type: "cupboard";
  depthCm: number;
  doors: number;
  color: string;
}

export interface ChimneyBreastFeature extends FeatureBase {
  type: "chimneyBreast";
  depthCm: number;
  hasFireplace: boolean;
  fireplaceWidthCm: number;
  fireplaceHeightCm: number;
}

/** A recess cut into the wall (niche / alcove). */
export interface AlcoveFeature extends FeatureBase {
  type: "alcove";
  depthCm: number;
}

/** Pillars, pipe boxing, beams and other structural protrusions. */
export interface StructuralFeature extends FeatureBase {
  type: "structural";
  depthCm: number;
}

export interface SocketFeature extends FeatureBase {
  type: "socket";
  kind: "socket" | "switch" | "data";
  gangs: 1 | 2;
}

/** The look of a rail that belongs to no staircase: the same choices a staircase's own rail has. */
export interface RailDress {
  /** Posts. */
  accentColor: string;
  finish?: FurniturePlacement["finish"];
  params: ProceduralParams;
}

/**
 * A stretch of wall that isn't there: open from floor to ceiling, with a
 * handrail along it (the open side of a landing, over the stairs). heightCm is
 * the rail's height.
 */
export interface RailingFeature extends FeatureBase {
  type: "railing";
  rail: RailDress;
  /** It is open to the outdoors, so daylight comes in. Missing means it looks into the house. */
  outside?: boolean;
}

/** A balcony on the outside of a wall. The way out to it is a door of its own. heightCm is its rail's height. */
export interface BalconyFeature extends FeatureBase {
  type: "balcony";
  /** How far it stands out from the wall. Too shallow to stand on, it is only a rail across the doors (a Juliet balcony). */
  depthCm: number;
  /** What its floor is made of, by colour. */
  floorColor: string;
  rail: RailDress;
}

export type ArchitecturalFeature =
  | DoorFeature
  | WindowFeature
  | BayWindowFeature
  | RadiatorFeature
  | CupboardFeature
  | ChimneyBreastFeature
  | AlcoveFeature
  | StructuralFeature
  | SocketFeature
  | RailingFeature
  | BalconyFeature;

export interface ReferencePhoto {
  id: string;
  /** Key of the image blob in IndexedDB (Supabase Storage path in Phase 5). */
  imageKey: string;
  name: string;
}

export interface FloorPlanReference {
  imageKey: string;
  name: string;
  /** Real-world width the full image represents, used to scale it. */
  widthCm: number;
  /** Position of the image's top-left corner relative to the room's north-west interior corner. */
  offsetXCm: number;
  offsetZCm: number;
  opacity: number;
  showIn3D: boolean;
}

/* -------------------------------- Furniture -------------------------------- */

export type FurnitureCategory =
  | "sofa"
  | "armchair"
  | "coffeeTable"
  | "sideTable"
  | "tvUnit"
  | "tv"
  | "sideboard"
  | "diningTable"
  | "diningChair"
  | "barStool"
  | "bed"
  | "bedsideTable"
  | "wardrobe"
  | "chestOfDrawers"
  | "shelf"
  | "bookcase"
  | "cabinet"
  | "dressingRoom"
  | "household"
  | "garageStorage"
  | "kitchenBase"
  | "kitchenWall"
  | "kitchenTall"
  | "worktop"
  | "rug"
  | "lighting"
  | "mirror"
  | "mirrorCabinet"
  | "wallArt"
  | "curtains"
  | "plant"
  | "decoration"
  | "person"
  | "desk"
  | "officeChair"
  | "dressingTable"
  | "footstool"
  | "bench"
  | "bin"
  | "doormat"
  | "cushion"
  | "monitor"
  | "laptop"
  | "appliance"
  | "bathroomSink"
  | "toilet"
  | "bath"
  | "shower"
  | "mediaWall"
  | "tvPanel"
  | "staircase"
  | "garden"
  | "gardenArea"
  | "car"
  | "gardenWall"
  | "other";

/**
 * How the piece is represented in 3D. Phase 2 only generates procedural models;
 * "manufacturer" (a real GLB/GLTF) and "image" arrive with product import.
 * The UI always labels procedural models as approximate.
 */
export type ModelKind = "procedural" | "manufacturer" | "image";

/** Light fittings with a design of their own. */
/** Lamp shades: see lib/furniture/shades.ts. */
export type LampShadeStyle =
  | "drum" | "cone" | "coolie" | "pleated" | "bell" | "scalloped" | "square" | "tiered" | "fringed"
  | "paper" | "origami" | "rattan"
  | "metalDome" | "petals" | "slatted" | "cage"
  | "globe" | "dome" | "ribbed" | "tulip" | "glassBell"
  | "none";
export type LightStyle = "chandelier" | "cluster" | "row" | "bar" | "flush" | "track" | "upDown" | "swing" | "arc" | "tripod" | "reading" | "desk" | "mushroom" | "ring";
/** Lights on a dressing table's mirror. */
export type MirrorLights = "none" | "bulbs" | "strips";
/** Dressing table designs (see lib/furniture/dressingTable.ts). */
export type DressingTableDesign = "classic" | "hollywood" | "french" | "deco" | "curved" | "scandi" | "floating" | "liftUp" | "kidney" | "shelves" | "steel";
/** How a dressing table's mirror is cut. "triple" has a wing hinged to each side. */
export type TableMirrorShape = "rect" | "round" | "arch" | "triple";
export type PictureLightFinish = "brass" | "black" | "chrome" | "white";

/** The look of a TV panel (see lib/furniture/tvPanel.ts). */
export type PanelStyle = "slats" | "fluted" | "slabs" | "shaker" | "padded" | "plain";

/** Something kept in storage: a kind from lib/furniture/stuff.ts, in its usual colours unless given one. */
export interface StoredThing {
  kind: string;
  color?: string;
  /** Put there by "Fill it for me", which may swap it for something else. */
  auto?: boolean;
}

/** One shelf, rail or drawer: a label in your own words, and the things drawn in it. */
export interface SpaceContents {
  label?: string;
  things?: StoredThing[];
}

/** Shape options for the procedural generators. Every field is optional. */
/** Parts of a piece that can have a colour and material of their own (see lib/furniture/parts.ts for which pieces have which). */
export type PartId = "legs" | "handles" | "fronts" | "top" | "shelf" | "cushions" | "scatter" | "throw" | "headboard" | "pillows" | "back" | "basin" | "inside" | "feature" | "duvet" | "reverse" | "sheet" | "euros" | "frontCushion" | "valance" | "trim" | "lining" | "grout" | "seat";
export interface PartLook {
  color: string;
  finish?: SurfaceFinishId;
  polish?: Polish;
  /** Bedding: a printed or woven pattern, and its colour. */
  print?: BedPrint;
  printColor?: string;
}

/** Patterns bedding comes in (drawn in viewport/furniture/bedding/prints.ts). */
export type BedPrint = "stripe" | "ticking" | "gingham" | "windowpane" | "spots" | "stars" | "floral" | "leaves" | "scallops" | "lattice";

/** How a bed is made up (see lib/furniture/bedding.ts). Every field is optional; colours and fabrics are in `parts`. */
export interface BedLinen {
  /** What lies on top: a duvet, a stitched quilt, or a blanket with the sheet turned down over it. */
  cover?: "duvet" | "quilt" | "blanket" | "none";
  /** Pulled up smooth, turned down at the top, one corner folded back, folded at the foot, casual, or just got out of. */
  made?: "neat" | "turned" | "corner" | "folded" | "relaxed" | "unmade";
  fill?: "light" | "medium" | "plump";
  /** How the sides end: tucked in, just over the mattress, or hanging down over the frame. */
  drop?: "tucked" | "short" | "long";
  crease?: "pressed" | "soft" | "rumpled";
  pillows?: "flat" | "stacked" | "propped";
  /** The edges of the pillowcases and the duvet cover. */
  edge?: "plain" | "oxford" | "piped" | "frill";
  /** Big square pillows at the back. */
  euros?: boolean;
  cushions?: "none" | "one" | "pair" | "trio" | "five";
  throw?: "none" | "foot" | "half" | "corner";
  tassels?: boolean;
  /** A pleated skirt round the base, down to the floor. */
  valance?: boolean;
}

export type LegStyle = "tapered" | "block" | "metal" | "plinth" | "none" | "hairpin" | "splayed" | "turned" | "sled";

/** The moulding of a mirror's, picture's or photo's frame (see lib/furniture/frames.ts). */
export type FrameDesign = "plain" | "rounded" | "bevelled" | "scooped" | "stepped" | "gallery" | "reeded" | "beaded" | "rope" | "ornate" | "scalloped" | "bamboo" | "rustic" | "sculptural" | "panes" | "sunburst" | "floating";

/** Shelf lights: under each shelf glowing down, on top of it glowing up, or both. */
export type ShelfGlow = "below" | "above" | "both";

export type RugMade = "pile" | "loop" | "flat" | "jute";

export interface ProceduralParams {
  /** Curtains: what they hang from (left out, a pole). */
  curtainRail?: "pole" | "track";
  /** Separate curtains: how the top is made (left out, pinched pleats). */
  curtainHeading?: CurtainHeading;
  /** Parts given their own colour and material. A part left out follows the piece's main or second colour. */
  parts?: Partial<Record<PartId, PartLook>>;
  /** Sofas and armchairs: the back (loose cushions unless set), the shape of the arms, scatter cushions, and a throw over the arm or seat. */
  backStyle?: "cushions" | "smooth" | "buttoned" | "channelled";
  armStyle?: "square" | "round" | "rolled";
  scatter?: number;
  throwOver?: boolean;
  /** Where that throw lies (left out: the left arm, or the seat of a sofa without arms), and whether it is knitted. */
  throwAt?: "left" | "right" | "seat";
  throwKnit?: boolean;
  /** Sofas made of separate units pushed together. (Cord sewn into the seams is `piping`.) */
  modular?: boolean;
  /** Tables: what holds the top up (left out: legs, or a pedestal under a round top), its thickness, its corners, and a shelf underneath. */
  tableBase?: "legs" | "pedestal" | "tulip" | "drum" | "trestle" | "cross";
  topThickness?: "thin" | "standard" | "chunky";
  corners?: "square" | "rounded";
  lowerShelf?: boolean;
  /** Storage: how the top sits on the body. */
  topStyle?: "flush" | "overhang" | "thick" | "cornice";
  /** Beds: how it is made up, and how many pillows. `bedCushions` and `bedThrow` are from before `linen` said which. */
  linen?: BedLinen;
  pillowCount?: number;
  bedCushions?: boolean;
  bedThrow?: boolean;
  /** Mirrors: how wide the frame is. Pictures: the same, with "standard" as each frame's own width. */
  frameWidth?: "none" | "slim" | "standard" | "wide";
  /** Frames: the design (left out, a plain one), an exact thickness (over `frameWidth`), and how deep it is on pieces that lean or stand. */
  frameDesign?: FrameDesign;
  frameCm?: number;
  frameDepthCm?: number;
  /** Mirrors: glass with a sloping polished edge. */
  bevelledGlass?: boolean;
  /** Frames: how far the corners are rounded off, and how two sides meet (left out, mitred). */
  cornerCm?: number;
  frameJoint?: "straight" | "blocks";
  /** Pictures: how wide the mount is, a thin border inside the frame, and what is in front (left out, clear glass). */
  mountCm?: number;
  innerBorder?: string;
  pictureGlass?: "soft" | "none";
  /** Pictures hung together as one gallery wall share this. */
  gallery?: string;
  /** Rugs: tassels at the short ends, and a deep pile. */
  fringe?: boolean;
  shaggy?: boolean;
  /** Curtains that are pieces of their own: how far they are drawn, and thin see-through fabric. */
  drawn?: "open" | "half" | "closed";
  sheer?: boolean;
  /** Cushions: the shape, and a trimmed edge in the second colour. */
  cushionShape?: "square" | "round" | "bolster";
  piping?: boolean;
  /** Office chairs: a headrest. */
  headrest?: boolean;
  /** Footstools: buttons on the top. */
  buttoned?: boolean;
  /** Table lamps: the shape of the base. */
  lampBase?: "ball" | "column" | "bottle" | "cone" | "block";
  /** People: standing, seated (on a sofa, chair or stool) or walking round the room. */
  pose?: "stand" | "sit" | "walk";
  /** People sitting: height of the seat they sit on (cm). */
  sitCm?: number;
  /** People: a girl or a guy (left out, a guy), and the colours of their skin and hair. Their clothes take the piece's two colours. */
  figure?: "girl" | "guy";
  /** A plain grey figure, to judge sizes by. */
  plain?: boolean;
  skin?: string;
  hair?: string;
  /** Sofa / armchair arms. */
  arms?: "both" | "left" | "right" | "none";
  /** Sofa chaise end, as you face the sofa (left = the piece's -X end). */
  chaise?: "none" | "left" | "right";
  /** Width of the chaise (straight sofas). */
  chaiseWidthCm?: number;
  /** Corner (L-shaped) sofa: which end turns forward, as you face the sofa. The overall width and depth are the two outside lengths. */
  corner?: "none" | "left" | "right";
  /** Corner sofas: the forward-facing end finishes with an arm or open (a chaise end). */
  returnEnd?: "arm" | "open";
  /** Back-to-front depth of a seating run (the "depth" retailers quote for chaise and corner sofas). */
  seatDepthCm?: number;
  /** Usable depth of the seat cushion, front edge to the back cushion. */
  cushionDepthCm?: number;
  seatHeightCm?: number;
  armWidthCm?: number;
  armHeightCm?: number;
  /** Height of the legs (foot height). */
  legHeightCm?: number;
  /** Seats that recline, by index (left to right along the back, then along the corner return). */
  recliners?: number[];
  /** Show recliners open, footrests out. */
  reclined?: boolean;
  /** Overall depth of a seating run with its recliners open. */
  openDepthCm?: number;
  /** Tables, rugs, mirrors. Only mirrors can be arched. */
  shape?: "rect" | "round" | "oval" | "arch" | "organic";
  /** Cabinets: "doors" | "drawers" | "mixed" | "open". */
  fronts?: "doors" | "drawers" | "mixed" | "open";
  /** Number of doors or drawer columns. */
  sections?: number;
  /** Lighting fixture style. */
  lamp?: "floor" | "table" | "pendant" | "wall" | "ceiling" | "spot" | "strip" | "picture" | "mirror" | "screenBar" | "bollard" | "lantern" | "festoon" | "firePit" | "fenceLight" | "pathLight" | "uplight" | "plantLight" | "pergolaLight" | "canopy" | "stringLights" | "floodlight" | "coachLight" | "stepLight" | "deckLight" | "lampPost";
  /** Light fittings: a particular design (left out, the plain one of its kind). See lib/furniture/lights.ts. */
  lampStyle?: LightStyle;
  /** Mirrors: hung on the wall, or standing on the floor leaning against it. Cabinets: "wall" hangs them on the wall. */
  mount?: "wall" | "leaning";
  /** TVs: screen diagonal in inches (16:9), on a stand or wall bracket, and whether it is switched on. */
  screenInches?: number;
  tvMount?: "wall" | "stand";
  tvOn?: boolean;
  /** Anything else with a screen or a light in it: whether it is switched on (left out, as that kind of thing usually is). See lib/furniture/switches.ts. */
  on?: boolean;
  /** Projectors: the size of the picture (its diagonal, in inches) and how high its middle is on the wall. Left out: as big as it comes from there, at eye level. See lib/furniture/projection.ts. */
  pictureInches?: number;
  pictureMidCm?: number;
  /** Computer monitors: an ultrawide screen (21:9), and a light bar along the top (its bulb is the piece's `light`). */
  screenWide?: boolean;
  lightBar?: boolean;
  /** TVs on the wall: on a bracket that pulls out, whether it is out now, and how far out (wall to the back of the screen) and round it then goes. See lib/furniture/tvArm.ts. */
  tvArm?: boolean;
  tvPulled?: boolean;
  tvOutCm?: number;
  tvTurnDeg?: number;
  /** Lamp shade on a light fitting. */
  shade?: LampShadeStyle;
  /** Rugs: what the top is (left out, cut wool pile; `shaggy` is a long one), and its edge (left out, bound in its own colour). */
  rugMade?: RugMade;
  rugEdge?: "bound" | "contrast" | "none";
  /** Rugs: woven pattern (main colour is the ground, accent the pattern). */
  rugPattern?: RugPattern;
  legs?: LegStyle;
  /** Dining chairs and stools: the design (left out, the original plain one). See lib/furniture/seating.ts. */
  seating?: SeatingKind;
  /** What their seat and back are made of. Fabric takes the piece's main colour, wood the colour of the legs. */
  seatCover?: SeatCover;
  backCover?: BackCover;
  seatLegs?: SeatLegs;
  seatArms?: boolean;
  /** How the padding is finished. */
  seatDetail?: SeatDetail;
  /** Tall stools: somewhere to put your feet. */
  footrest?: Footrest;
  /** Appliances: which machine. */
  appliance?: ApplianceKind;
  /** Appliances: a particular design (left out, the plain one of its kind). See lib/furniture/kitchenware.ts. */
  kitchenDesign?: KitchenDesign;
  /** Kitchen sinks in a design: the tap on them. */
  tap?: TapStyle;
  /** Fitted kitchen units: an oven, fridge or other appliance built in. */
  builtIn?: KitchenBuiltIn;
  /** Cabinet and wardrobe handles (kitchen units use bar, knob or none). */
  handle?: DoorHandle;
  /** Sinks: bowls. */
  bowls?: 1 | 2;
  /** Media walls: the TV the recess is cut for (inches), 0 for no TV recess. */
  recessInches?: number;
  /** Media walls: an electric fire set into the wall below the TV. */
  fire?: boolean;
  /** Media walls: open shelves either side, or closed panels. */
  sideShelves?: boolean;
  /** Media walls: each side on its own (left out, `sideShelves` says): shelves, shelves over a cupboard, or a tall cupboard. How wide the sides are, and arched tops. */
  mediaLeft?: MediaSide;
  mediaRight?: MediaSide;
  mediaSideCm?: number;
  sideArch?: boolean;
  /** Media walls: columns of shelves at each side (one unless set). */
  mediaColumns?: number;
  /** Media walls: its shape from above (rounded ends, or the middle standing forward of its sides like a chimney breast), held off the floor, and lines of light up its front. */
  mediaShape?: "square" | "curved" | "chimney";
  mediaFloat?: boolean;
  mediaLines?: boolean;
  /** Media walls: how high up the TV recess starts (cm). */
  recessBottomCm?: number;
  /** Media walls: drawers or cupboards along the bottom of the middle, and what the middle is faced with. */
  lowUnit?: "none" | "drawers" | "doors";
  mediaFace?: "plain" | "slats" | "fluted" | "boards" | "slabs" | "panelled" | "brick" | "stone";
  /** Media walls: the fire's width, open round the ends of the wall, what burns in it, the colour of its flames, and a beam over it. */
  fireWide?: boolean;
  fireWrap?: boolean;
  fireBed?: "ribbon" | "logs" | "crystals";
  flame?: "amber" | "blue" | "violet";
  mantel?: boolean;
  /** Media walls: LED strip lighting in the recesses. */
  led?: boolean;
  /** The colour of those lights, or of the ones over the shelves of a shelf, bookcase or cabinet (which are off unless `led`). */
  ledColor?: string;
  /** Which side of each shelf those lights glow from (left out, below it). */
  ledGlow?: ShelfGlow;
  /** TV panels: the style, which way its strips run, wider strips, and light glowing round the edge. */
  panelStyle?: PanelStyle;
  panelAcross?: boolean;
  panelWide?: boolean;
  panelGlow?: "off" | "warm" | "cool";
  /** Staircases: straight, straight with a landing half way, or turning a quarter or half turn at a landing (to the left or right as you go up). */
  stairShape?: "straight" | "landing" | "turnLeft" | "turnRight" | "halfLeft" | "halfRight";
  /** Staircases: how many steps up, counting the last one onto the floor above (left out, as many as the height needs). */
  stairSteps?: number;
  /** Staircases: no rail round the opening in the floor above. */
  noLandingRail?: boolean;
  /** Staircases: tread width in cm (the flight's width). */
  stairWidthCm?: number;
  /** Staircases: open risers (gaps between treads). */
  openRisers?: boolean;
  /** Staircases: a cupboard in the space under the first flight. */
  understairs?: "open" | "cupboard";
  /** Staircases: which side has a banister, as you go up. */
  banister?: "left" | "right" | "both" | "none";
  /** Staircases: what fills the banister (left out, square spindles), and its height above the steps' front edges (cm). */
  railStyle?: RailStyle;
  railHeightCm?: number;
  /** Staircases: the handrail's profile, colour and finish. The posts take the accent colour, and so does a handrail with no colour of its own. */
  railShape?: "square" | "round" | "flat";
  railColor?: string;
  railFinish?: SurfaceFinishId;
  /** Staircases: spindle or bar colour, when it isn't the style's own. */
  barColor?: string;
  /** Staircases: the top of the banister's posts. */
  postTop?: "plain" | "cap" | "ball";
  /** Staircases: a handrail on the wall, on the sides with no banister. */
  wallHandrail?: boolean;
  /** Desks and dressing tables: a bank of drawers, and on which side (as you face it). */
  pedestal?: "none" | "left" | "right" | "both";
  /** Dressing tables: which design (left out, the classic one on four legs). */
  tableDesign?: DressingTableDesign;
  /** Dressing tables: the mirror's shape, when it isn't the design's own. */
  tableMirror?: TableMirrorShape;
  /** Dressing tables: a mirror on top. */
  withMirror?: boolean;
  /** Dressing tables: lights on the mirror's frame (their bulb is the piece's `light`). */
  mirrorLights?: MirrorLights;
  /** Benches and footstools: an upholstered top. */
  upholstered?: boolean;
  /** Wall art: one of the ready-made designs, or your own photo (an image key in the image store, which wins when set). */
  artDesign?: ArtDesign;
  artImageKey?: string;
  /** Wall art: a thin frame, a deep box frame, or an unframed canvas (wrapped edges). */
  artFrame?: "thin" | "box" | "canvas";
  /** Wall art: a white card mount (passe-partout) around the picture. */
  artMount?: boolean;
  /** Wall art: a light of its own above the picture (its bulb is the piece's `light`), and what the fitting is made of. */
  pictureLight?: boolean;
  pictureLightFinish?: PictureLightFinish;
  /** Manufacturer models: turn the file within its footprint if its front isn't facing +Z. */
  modelYawDeg?: 0 | 90 | 180 | 270;
  /** Plants: which plant (left out, the original generic floor plant). */
  plantSpecies?: PlantSpecies;
  /** Plants: the size it was chosen at, for the size buttons. Dimensions stay editable. */
  plantSize?: PlantSize;
  /** Plants: pot shape and its width (cm). */
  potStyle?: PotStyle;
  potCm?: number;
  /** Plants: hangs from the ceiling in a basket on ropes. */
  hanging?: boolean;
  /** Home items (decoration): what the thing is. Left out, a plain vase. */
  decor?: DecorKind;
  /** Vases and flowers, candles, ornaments, fruit bowls: which one (left out, the first of each list in lib/furniture/ornaments.ts). */
  vaseShape?: VaseShape;
  flowerKind?: FlowerKind;
  candleKind?: CandleKind;
  /** Candles that stand in a row: how many. */
  candleCount?: number;
  ornament?: OrnamentKind;
  /** Little boxes with a hinge: the lid stands open. */
  lidOpen?: boolean;
  bowlFill?: BowlFill;
  /** Books: how a row of them stands, and how many are in a stack. */
  bookLay?: BookLay;
  bookCount?: number;
  /** Things for every room of the house (household): what the piece is. */
  household?: HouseholdKind;
  /** Garage storage: which kind (see lib/furniture/garage.ts). Its bays, lockers or bikes across are `sections`, its shelves or drawers high `shelves`. */
  garage?: GarageStorageKind;
  /** Garage wall units: what each section is, left to right. */
  bays?: GarageBay[];
  /** Garage racking: what the shelves are made of. */
  deck?: "board" | "wire" | "steel";
  /** Tool walls, and the board above a workbench: the kind of board, and which tools hang on it. */
  toolBoard?: ToolBoardStyle;
  toolSet?: ToolSet;
  /** Workbenches: what is under the top, a board behind it, and a vice on it. */
  benchUnder?: "open" | "shelf" | "drawers" | "cupboards" | "mixed";
  benchBack?: "none" | "board";
  vice?: boolean;
  /** Workbenches and tool chests: on wheels. */
  castors?: boolean;
  /** Cars: which one (see lib/furniture/cars.ts). */
  car?: CarKind;
  /** Wall clocks: the design (left out, the plain round one) and what marks the hours. */
  clock?: ClockStyle;
  clockFace?: ClockFace;
  /** Bathroom pieces: which kind (see lib/furniture/bathroom.ts). */
  basin?: BasinKind;
  toilet?: ToiletKind;
  bath?: BathKind;
  shower?: ShowerKind;
  /** Walk-in showers: everything chosen about them (see lib/furniture/walkIn.ts). */
  walkIn?: WalkIn;
  /** Baths: a glass shower screen and shower over the bath. */
  showerScreen?: boolean;
  /** Built-in baths: a shelf level with the rim, built in at the end with the taps or the other one, and how wide it is. It comes out of the bath's own length. */
  endShelf?: "taps" | "far";
  endShelfCm?: number;
  /** Baths and showers: the end with the taps and shower, or the side with the glass, as you face it. */
  fittingSide?: "left" | "right";
  /** Wardrobes: doors that swing open, doors that slide, or no doors (an open clothes rail). Corner wardrobes set `corner`. */
  wardrobeDoors?: "hinged" | "sliding" | "open";
  /** Wardrobes: the look of every door, and doors (numbered from 0, left to right) that are mirrors whatever the style. */
  doorStyle?: DoorStyle;
  mirrorDoors?: number[];
  /** Wardrobes, cabinets, chests, sideboards and kitchen units: show the doors and drawers open, with what is inside. */
  doorsOpen?: boolean;
  /** Cupboards and wardrobes: parts whose shelves are out to make room for a TV (see lib/furniture/tvPlaces.ts). */
  noShelves?: string[];
  /** Storage: what is kept in each part of it, by the part's key (see lib/furniture/storage.ts). */
  contents?: Record<string, SpaceContents>;
  /** Wardrobes: drawers below the doors (0 to 3). */
  drawers?: number;
  /** Wardrobes: a moulded cornice round the top. */
  cornice?: boolean;
  /** Corner wardrobes: depth of each arm of the L (cm). */
  armDepthCm?: number;
  /** Wall shelves, bookcases and cabinets: which kind (see lib/furniture/shelving.ts and cabinets.ts). */
  shelf?: ShelfKind;
  bookcase?: BookcaseKind;
  cabinet?: CabinetKind;
  /** Dressing room pieces: which one (see lib/furniture/dressing.ts). */
  dressing?: DressingKind;
  /** Shelving: boards on a wall shelf, or spaces one above another in a bookcase. */
  shelves?: number;
  /** Shelving: how the space is shared between the shelves; "own" takes `shelfGaps`, lowest first (cm, in proportion). */
  shelfSpacing?: "even" | "tallBottom" | "tallTop" | "own";
  shelfGaps?: number[];
  /** Shelving: how thick the boards are, and what is behind the shelves (left out, what that kind has). Cabinets: the back you see inside. */
  boardThickness?: "thin" | "standard" | "chunky";
  backPanel?: "none" | "plain" | "boarded";
  /** Bookcases and cube units: doors, drawers and baskets in some of the spaces, by the space's key (s0c1: bottom row, second along). */
  cells?: Record<string, CellFront>;
  /** Shelves on brackets: the brackets' shape. */
  bracketStyle?: "strut" | "angle" | "gallows" | "curved";
  /** Bookcases with a cupboard, and media walls with cupboards at the sides: the cupboard's height (cm). */
  cupboardCm?: number;
  /** Cabinets: drawers above the doors rather than below, and a second tier of doors above the first (or open shelves). */
  drawersAt?: "bottom" | "top";
  upperDoors?: DoorStyle | "open";
  /** Shelving: shown with books and ornaments on it. Dressing room pieces: with clothes and shoes (on unless false). */
  filled?: boolean;
  /** Beds: the headboard, and what the mattress sits on. */
  headboard?: "panel" | "buttoned" | "wingback" | "channelled" | "arched" | "slatted" | "rattan" | "metalBars" | "fourPoster" | "none";
  bedBase?: "frame" | "divan" | "drawers";
  /** Garden items: what the thing is (see lib/garden/items.ts). */
  garden?: GardenKind;
  /** Garden areas: what the ground is made of (a patio's paving, a deck's boards). */
  ground?: FloorMaterialId;
  /** Garden areas: planted up (flower beds) or water (ponds) rather than plain ground. */
  area?: GardenAreaKind;
  /** How a garden area's paving, boards or grass is laid. */
  laying?: Laying;
  /** What holds a flower bed's edge. */
  bedEdge?: BedEdge;
  bedEdgeColor?: string;
  /** A piece of fence or wall: what it's made of, and its height at the far end. */
  boundaryFinish?: BoundaryFinish;
  endHeightCm?: number;
  /** Garden items: what has been chosen about it (see lib/garden/options.ts). */
  look?: Record<string, string | number | boolean>;
  /** Garden plants planted many at once: which of a few shapes this one grows in, instead of one all its own. */
  seed?: number;
  /** Garden areas drawn to a shape of their own. Without one, `shape` says whether it is straight or round. */
  outline?: AreaOutline;
  /** Garden areas: this is the driveway, so the kerb is lowered where it meets the road. */
  drive?: boolean;
  /** Garden walls and fences standing on their own: the same styles as a garden's sides. */
  boundary?: BoundaryStyle;
  /** Garden areas that aren't flat on the lawn (see lib/garden/terrain.ts). */
  terrain?: AreaTerrain;
  /** Garden areas: what holds up the sides of a raised, sunken or sloping one, and its colour. */
  sideWall?: SideWall;
  sideWallColor?: string;
  /** Garden steps: how many. Without one, as many as make comfortable risers. */
  stepCount?: number;
}

/** What holds the ground up at the side of a garden area. */
export type SideWall = "none" | "brick" | "stone" | "render" | "sleepers";

/** How a garden area's surface lies, on top of its own thickness. Heights at its corners are on the outline's points. */
export interface AreaTerrain {
  /** Dug down this far below the ground round it, instead of standing on it. */
  sunkCm?: number;
  /** One straight slope. `towardsDeg`: the way up, in the piece's frame, clockwise from its back. */
  slope?: { riseCm: number; towardsDeg: number };
  /** The outer strip of it is a grassy bank this wide, running smoothly down (or up) to the ground round it. */
  bankCm?: number;
}

/** A corner of a garden area's own outline, in the piece's frame. `bowCm`: how far the middle of the side after it curves out (negative: in). */
export interface AreaPoint {
  xCm: number;
  zCm: number;
  bowCm?: number;
  /** The ground is this much higher here than the rest of the area (negative: lower). In between it runs smoothly. */
  upCm?: number;
}

/** A garden area drawn to a shape of its own (see lib/geometry/areaShape.ts). */
export interface AreaOutline {
  points: AreaPoint[];
  /** One flowing curve through every point, instead of a side from each to the next. */
  smooth?: boolean;
  /** The points are the middle of a path this wide, not a closed edge. */
  pathCm?: number;
}

export type GardenAreaKind = "plain" | "flowerBed" | "steppingStones" | "pond" | "steps";

/** Trees and plants for the garden: one entry each in lib/garden/plants.ts. */
export type GardenPlantKind =
  // shade
  | "oak"
  | "copperBeech"
  | "weepingWillow"
  | "sweetgum"
  | "rowan"
  | "pleachedTree"
  // blossom
  | "cherryBlossom"
  | "magnolia"
  | "crabApple"
  | "hawthorn"
  | "laburnum"
  // fruit trees
  | "pearTree"
  | "plumTree"
  | "cherryTree"
  | "figTree"
  | "lemonTree"
  | "espalierApple"
  // evergreen
  | "scotsPine"
  | "blueSpruce"
  | "italianCypress"
  | "hollyTree"
  | "oliveTree"
  | "eucalyptus"
  | "bayTree"
  // exotic
  | "fanPalm"
  | "datePalm"
  | "treeFern"
  | "bananaPlant"
  | "bamboo"
  | "monkeyPuzzle"
  | "cordyline"
  | "yucca"
  | "agave"
  // shrubs
  | "roseBush"
  | "standardRose"
  | "rhododendron"
  | "camellia"
  | "buddleia"
  | "lilac"
  | "ceanothus"
  | "forsythia"
  | "photinia"
  | "fuchsia"
  | "dogwood"
  // topiary
  | "topiaryCone"
  | "topiarySpiral"
  | "cloudTree"
  | "lowHedge"
  // flowers
  | "tulips"
  | "daffodils"
  | "bluebells"
  | "irises"
  | "alliums"
  | "peonies"
  | "foxgloves"
  | "delphiniums"
  | "lupins"
  | "hollyhocks"
  | "agapanthus"
  | "daisies"
  | "coneflowers"
  | "dahlias"
  | "sunflowers"
  | "poppies"
  | "sedum"
  | "wildflowers"
  // leaves
  | "pampasGrass"
  | "featherGrass"
  | "blueFescue"
  | "fern"
  | "hosta"
  | "heuchera"
  | "gunnera"
  // climbers
  | "climbingRose"
  | "wisteria"
  | "clematis"
  | "jasmine"
  | "honeysuckle"
  | "bougainvillea"
  | "ivy"
  | "virginiaCreeper"
  // edible
  | "tomatoes"
  | "runnerBeans"
  | "strawberries"
  | "raspberries"
  | "blueberry"
  | "pumpkins"
  | "sweetcorn"
  | "grapevine"
  | "rosemary"
  | "herbPlanter"
  // pots
  | "flowerPot"
  | "barrelPlanter"
  | "potGroup"
  | "hangingBasket"
  | "windowBox";

/** Things that go in a garden: one entry each in lib/garden/items.ts, or lib/garden/plants.ts. */
export type GardenKind =
  | GardenPlantKind
  // trees and planting
  | "tree"
  | "birch"
  | "appleTree"
  | "acer"
  | "conifer"
  | "shrub"
  | "hydrangea"
  | "lavender"
  | "topiaryBall"
  | "tallGrass"
  | "flowers"
  | "raisedBed"
  | "planter"
  // seating and eating
  | "outdoorSofa"
  | "outdoorChair"
  | "lounger"
  | "diningSet"
  | "bistroSet"
  | "gardenBench"
  | "parasol"
  | "swingSeat"
  | "gardenSofa"
  | "gardenTable"
  | "gardenDiningChair"
  | "gardenCoffeeTable"
  // buildings
  | "shed"
  | "greenhouse"
  | "summerHouse"
  | "pergola"
  | "arch"
  | "gazebo"
  | "classicSummerHouse"
  // cooking and warmth
  | "bbq"
  | "kettleBbq"
  | "pizzaOven"
  | "outdoorKitchen"
  // play and water
  | "hotTub"
  | "trampoline"
  | "swingSet"
  | "slide"
  | "sandpit"
  | "birdBath"
  | "fountain"
  | "waterWall"
  // useful things
  | "washingLine"
  | "waterButt"
  | "wheelieBin"
  | "compostBin"
  | "bicycle"
  | "storageBox"
  | "logStore"
  // tech
  | "robotMower"
  | "gardenSpeaker"
  | "securityCamera"
  | "evCharger"
  | "heatPump"
  | "solarPanel";

/** Dining chairs and stools: the first three have no back. */
export type SeatingKind = "round" | "square" | "saddle" | "panel" | "curved" | "tall" | "wing" | "tub" | "shell" | "wishbone" | "spindle" | "ladder" | "cross" | "cafe";
export type SeatCover = "fabric" | "wood" | "woven";
export type BackCover = "fabric" | "wood" | "cane";
export type SeatLegs = "tapered" | "square" | "turned" | "slim" | "hairpin" | "sled" | "cantilever" | "swivel";
export type SeatDetail = "plain" | "piped" | "buttoned" | "channels";
export type Footrest = "bars" | "ring" | "none";

/** Shelves that go up on a wall. */
export type ShelfKind = "floating" | "ledge" | "bracket" | "hooks" | "cube" | "tiered" | "rails" | "pipe" | "corner";
/** Shelving that stands on the floor. */
export type BookcaseKind = "classic" | "cubes" | "ladder" | "frame" | "cupboard";
export type CabinetKind = "cupboard" | "display" | "arched" | "curved" | "niche" | "modular" | "shoe" | "drawers";

/** Wardrobe and cabinet door looks. */
export type DoorStyle = "flat" | "shaker" | "slimShaker" | "raised" | "beaded" | "fluted" | "louvred" | "glass" | "barred" | "reeded" | "mirror" | "rattan";
/** Door and drawer handles: a short bar, a long bar, a knob, a ring pull, a cup pull, an edge pull along the top, a cut-out for your fingers, a leather loop, a big round plate, or none (push to open). */
export type DoorHandle = "bar" | "long" | "knob" | "ring" | "cup" | "edge" | "finger" | "leather" | "disc" | "none";

/** What is on the front of one space of a bookcase or cube unit. */
export type CellFront = "door" | "glass" | "drawer" | "drawers" | "basket";
/** Media walls: what is at one side. */
export type MediaSide = "plain" | "shelves" | "cupboard" | "doors" | "logs";

export type BasinKind = "pedestal" | "vanity" | "wallVanity" | "cloakroom";
export type ToiletKind = "closeCoupled" | "backToWall" | "wallHung";
export type BathKind = "builtIn" | "freestanding";
export type ShowerKind = "enclosure" | "quadrant" | "walkIn";

/** How a walk-in shower is made up. Anything left out is as it was before there was a choice. */
export interface WalkIn {
  /** Where the glass is: one panel in front, one with a short turned end, front and end, one each side of the way in, or none (a wet room). */
  layout?: "panel" | "turned" | "corner" | "pair" | "open";
  /** Length of the front glass (of each, in a pair). Left out, it fits the shower. */
  panelCm?: number;
  glass?: "clear" | "band" | "frosted" | "fluted" | "smoked" | "bronze";
  /** Nothing but clips, a slim channel along the floor, a frame all round, or a frame with bars like a steel window. */
  frame?: "none" | "slim" | "full" | "grid";
  /** What steadies the free edge of the glass. */
  brace?: "wall" | "ceiling" | "none";
  /** A towel rail on the outside of the glass. */
  towelRail?: boolean;
  tray?: "low" | "level" | "step";
  drain?: "back" | "end" | "square" | "round";
  /** Timber slats to stand on. */
  slats?: boolean;
  /** Which walls have panels or tiles of the shower's own. */
  lining?: "none" | "back" | "both";
  tiles?: "slab" | "large" | "metro" | "upright" | "square";
  store?: "none" | "niche" | "corner" | "ledge";
  bottles?: boolean;
  seat?: "none" | "bench" | "fold" | "stool";
  /** The shower itself: valve on the wall, controls set into the wall, water from the ceiling, a hand shower on a rail, or a column with jets. */
  set?: "bar" | "hidden" | "ceiling" | "hand" | "column";
  head?: "round" | "square";
  headCm?: number;
  /** The wall it is on: the long one behind, or the closed end. */
  at?: "back" | "end";
}

/** Small things that fill a home: see lib/furniture/decor.ts. */
export type DecorKind =
  | "recordPlayer"
  | "records"
  | "speaker"
  | "smartSpeaker"
  | "radio"
  | "booksStack"
  | "booksRow"
  | "photoFrame"
  | "vase"
  | "ornament"
  | "flowers"
  | "candles"
  | "bowl"
  | "clock"
  | "throw"
  | "basket"
  | "gamesConsole"
  | "soundbar"
  | "router"
  | "smartHub"
  | "indoorCamera"
  | "energyDisplay"
  | "airMonitor"
  | "extensionLead"
  | "smartDisplay"
  | "projector"
  | "portableProjector"
  | "robotVacuum"
  // little boxes to stand on things: see lib/furniture/littleBoxes.ts
  | "trinketBox"
  | "leatherBox"
  | "inlayBox"
  | "glassBox"
  | "ringBox"
  | "marbleBox"
  | "roundBox"
  | "nestBoxes"
  | "bookBox"
  | "wovenBox"
  | "linenBox"
  | "tissueBox"
  | "valetTray"
  | "airPurifier"
  | "towerFan"
  // clothes and accessories
  | "heels"
  | "trainers"
  | "ankleBoots"
  | "handbag"
  | "hat"
  | "hatBoxes"
  | "shoeBoxes"
  | "suitcases"
  | "foldedClothes"
  // jewellery and make-up
  | "jewelleryBox"
  | "necklaceStand"
  | "watchBox"
  | "perfume"
  | "makeupBrushes"
  | "makeupOrganiser"
  | "vanityMirror"
  | "hairDryer"
  // kitchen worktop
  | "standMixer"
  | "airFryer"
  | "blender"
  | "knifeBlock"
  | "utensils"
  | "choppingBoards"
  | "breadBin"
  | "kitchenRoll"
  | "dishRack"
  | "casserole"
  | "teaTray"
  | "wineGlasses"
  | "placeSetting"
  | "cakeStand"
  | "foodProcessor"
  | "slowCooker"
  | "juicer"
  | "storageJars"
  | "spiceRack"
  | "saucepans"
  | "fryingPan"
  | "mugTree"
  | "platesBowls"
  | "oilBottles"
  | "fruitStand"
  | "herbPots"
  | "kitchenScales"
  | "cafetiere"
  | "cookbookStand"
  | "saltPepper"
  // bathroom
  | "towels"
  | "soapSet"
  | "bathroomScales"
  | "toiletBrush"
  // desk
  | "printer"
  | "keyboardMouse"
  | "deskTidy"
  | "globe"
  | "sewingMachine"
  // garage
  | "toolBox"
  | "cordlessDrill"
  | "paintTins"
  | "petrolCan"
  | "extensionReel"
  | "benchVice"
  | "benchGrinder"
  | "sprayCans"
  | "motorOil"
  | "carBattery"
  | "washBucket"
  | "bikeHelmet"
  | "football"
  | "storageBox"
  | "screwOrganiser"
  | "workRadio"
  | "trafficCone"
  | "skateboard"
  | "wateringCan"
  // pets, games and Christmas
  | "fishTank"
  | "petBowls"
  | "chessSet"
  | "presents";

/** Cars for the driveway and the garage: see lib/furniture/cars.ts. */
export type CarKind = "cClass" | "golf";

/** Bigger things for every room of the house: see lib/furniture/household.ts. */
export type HouseholdKind =
  // switches, heating, smart home, loft hatches (lib/furniture/homeSystems.ts)
  | "lightSwitch"
  | "lightSwitchDouble"
  | "lightSwitchTriple"
  | "dimmerSwitch"
  | "toggleSwitch"
  | "smartSwitch"
  | "pullCord"
  | "plugSocket"
  | "plugSocketDouble"
  | "plugSocketUsb"
  | "smartPlug"
  | "shaverSocket"
  | "cookerSwitch"
  | "dataSocket"
  | "thermostat"
  | "dialThermostat"
  | "heatingTimer"
  | "waterCylinder"
  | "waterHeater"
  | "instantHeater"
  | "panelHeater"
  | "storageHeater"
  | "loftTank"
  | "waterSoftener"
  | "airCon"
  | "portableAirCon"
  | "ceilingFan"
  | "extractorFan"
  | "ceilingVent"
  | "dehumidifier"
  | "waterCooler"
  | "smartPanel"
  | "videoIntercom"
  | "doorChime"
  | "alarmPanel"
  | "motionSensor"
  | "domeCamera"
  | "smokeAlarm"
  | "coAlarm"
  | "loftHatch"
  | "loftHatchPanelled"
  | "loftLadder"
  | "wallCharger"
  | "homeBattery"
  | "meterBox"
  | "outdoorSocket"
  | "outdoorTap"
  | "alarmBox"
  // living room
  | "woodStove"
  | "fireSurround"
  | "drinksTrolley"
  | "consoleTable"
  | "nestTables"
  | "rockingChair"
  | "beanbag"
  | "roomDivider"
  // music and games
  | "piano"
  | "guitar"
  | "poolTable"
  | "dartboard"
  // children
  | "cot"
  | "changingUnit"
  | "highChair"
  | "pram"
  | "bunkBed"
  | "toyStorage"
  | "kidsTable"
  | "teepee"
  | "rockingHorse"
  | "dollsHouse"
  // fitness
  | "treadmill"
  | "exerciseBike"
  | "dumbbellRack"
  | "gymBall"
  | "rowingMachine"
  | "crossTrainer"
  | "airBike"
  | "walkingPad"
  | "miniTrampoline"
  | "powerRack"
  | "weightBench"
  | "benchPress"
  | "cableMachine"
  | "multiGym"
  | "pullUpTower"
  | "barbell"
  | "plateTree"
  | "kettlebells"
  | "adjustableDumbbells"
  | "medicineBalls"
  | "reformer"
  | "plyoBox"
  | "aerobicStep"
  | "foamRollers"
  | "wallBars"
  | "pullUpBar"
  | "resistanceBands"
  | "wallPunchBag"
  // pets
  | "dogBed"
  | "catTree"
  // kitchen and bathroom
  | "kitchenTrolley"
  | "wineRack"
  | "islandShaker"
  | "islandWaterfall"
  | "islandFarmhouse"
  | "islandCurved"
  | "butcherBlock"
  | "potRail"
  | "plateRack"
  | "splashMetro"
  | "splashHerringbone"
  | "splashSlab"
  | "towelRail"
  | "toiletRollStand"
  // laundry and cleaning
  | "clothesAirer"
  | "stickVacuum"
  | "mopBucket"
  | "stepladder"
  // home office
  | "filingCabinet"
  // hallway and walls
  | "umbrellaStand"
  | "keyHooks"
  | "wallClock"
  | "noticeboard"
  // garage
  | "bicycle"
  | "kidsBike"
  | "scooter"
  | "extensionLadder"
  | "lawnmower"
  | "wheelbarrow"
  | "pressureWasher"
  | "shopVac"
  | "airCompressor"
  | "tableSaw"
  | "pillarDrill"
  | "trestles"
  | "generator"
  | "sackTruck"
  | "tyreStack"
  | "trolleyJack"
  | "carRamps"
  | "chestFreezer"
  | "recyclingBoxes"
  | "campingGear"
  | "golfBag"
  | "surfboard"
  | "skis"
  | "roofBox"
  | "punchBag"
  | "tableTennis"
  | "hoseReel"
  | "fireExtinguisher"
  | "boiler"
  | "fuseBox"
  // Christmas
  | "christmasTree"
  | "wreath"
  // designer pieces
  | "swivelTub"
  | "swivelWing"
  | "swivelCocoon"
  | "loungeChair"
  | "loungeStool"
  | "steelChair"
  | "curvedSofa"
  | "daybed"
  | "pebbleTables"
  | "sculptedTable"
  | "archConsole"
  | "stackedTable"
  | "ribbonTable";

/** Wall clock designs, and what shows the hours: see lib/furniture/clocks.ts. */
export type ClockStyle = "classic" | "station" | "porthole" | "skeleton" | "sunburst" | "ballSpoke" | "disc" | "hoop" | "square" | "pendulum" | "stickOn" | "digital";
export type ClockFace = "marks" | "numbers" | "roman" | "dots" | "plain";

/** Garage storage: see lib/furniture/garage.ts. */
export type GarageStorageKind = "racking" | "wallSystem" | "workbench" | "toolWall" | "toolChest" | "lockers" | "totes" | "overhead" | "bikeHooks" | "bikeStand" | "binWall" | "wallRack";
export type GarageBay = "tall" | "broom" | "cupboards" | "drawers" | "desk" | "shelves" | "tools" | "boxes";
export type ToolBoardStyle = "peg" | "slat" | "rail" | "mesh" | "plain";
export type ToolSet = "hand" | "power" | "garden" | "sports" | "mixed";

/** Things that furnish a dressing room: see lib/furniture/dressing.ts. */
export type DressingKind =
  | "unitLong"
  | "unitDouble"
  | "unitShelves"
  | "unitDrawers"
  | "unitShoes"
  | "island"
  | "wallRail"
  | "pegRail"
  | "shoeRack"
  | "jewelleryCabinet"
  | "coatStand"
  | "chaise"
  | "ottoman"
  | "vanityChair"
  | "valetStand"
  | "valetTable"
  | "valetTableHanger"
  | "valetTableRound"
  | "valetChest"
  | "dressForm"
  | "laundryBasket"
  | "steamer"
  | "ironingBoard";

export type PlantSpecies =
  | "fiddleLeafFig"
  | "monstera"
  | "snakePlant"
  | "peaceLily"
  | "zzPlant"
  | "rubberPlant"
  | "birdOfParadise"
  | "calathea"
  | "pothos"
  | "stringOfPearls"
  | "bostonFern"
  | "kentiaPalm"
  | "yucca"
  | "olive"
  | "bonsai"
  | "succulents"
  | "cactus";
export type PlantSize = "small" | "medium" | "tall";
export type PotStyle = "cylinder" | "tapered" | "ribbed" | "rounded" | "square" | "footed" | "terracotta" | "basket" | "bowl" | "tray";
export type VaseShape = "classic" | "bottle" | "cylinder" | "globe" | "urn" | "ribbed";
export type FlowerKind = "roses" | "tulips" | "daisies" | "eucalyptus" | "pampas";
export type CandleKind =
  | "pillars"
  | "dinner"
  | "jars"
  | "tealights"
  | "single"
  | "cluster"
  | "twisted"
  | "bubble"
  | "threeWick"
  | "tins"
  | "hurricane"
  | "lantern"
  | "floorLanterns"
  | "candelabra"
  | "chamberstick"
  | "floating"
  | "tealightBlock"
  | "wreath";
export type OrnamentKind = "knot" | "arches" | "stones" | "birds" | "ball";
export type BowlFill = "mixed" | "apples" | "lemons" | "empty";
/** A row of books: all upright, leaning here and there, or with a few lying flat among them. */
export type BookLay = "upright" | "leaning" | "mixed";
/** Ready-made wall art pictures. */
export type ArtDesign = "abstract" | "botanical" | "landscape" | "geometric" | "lineArt" | "sunsetArch" | "coastal" | "brushwork" | "mistyHills" | "sunsetSea" | "dunes" | "moon";

export type ApplianceKind = "washer" | "dryer" | "dishwasher" | "fridgeFreezer" | "microwave" | "coffeeMachine" | "kettle" | "toaster" | "hob" | "sink" | "extractor" | "cooker" | "wineCooler";

/** Appliances in a particular design: one entry each in lib/furniture/kitchenware.ts. */
export type KitchenDesign =
  | "rangeClassic"
  | "rangeSteel"
  | "heatStore"
  | "cookerSlim"
  | "gasHob"
  | "gasWide"
  | "ventedHob"
  | "dominoHob"
  | "mantelHood"
  | "angledHood"
  | "curvedHood"
  | "slimHood"
  | "islandHood"
  | "tubeHood"
  | "belfastSink"
  | "belfastDouble"
  | "drainerSink"
  | "graniteSink"
  | "undermountSink"
  | "roundSink"
  | "americanFridge"
  | "frenchFridge"
  | "retroFridge"
  | "retroSmall"
  | "wineCooler"
  | "wineTower"
  | "retroMicrowave"
  | "whistlingKettle"
  | "gooseneckKettle"
  | "glassKettle"
  | "domeKettle"
  | "fourSliceToaster"
  | "retroToaster"
  | "espressoMachine"
  | "podMachine"
  | "filterMachine"
  | "mokaPot";

/** Kitchen taps. */
export type TapStyle = "swan" | "bridge" | "pullOut" | "square";

/** What is built into a fitted kitchen unit, behind or instead of its doors. */
export type KitchenBuiltIn = "none" | "oven" | "doubleOven" | "ovenMicrowave" | "dishwasher" | "washer" | "fridge" | "fridgeFreezer";

/** How a library product is shown in 3D. */
export type ProductModel =
  /** Generated from the product's dimensions (an approximation). */
  | { kind: "procedural" }
  /** The manufacturer's own 3D file: a GLB/glTF link from the product page, or one the user uploaded. */
  | { kind: "manufacturer"; url?: string; fileKey?: string; fileName?: string };

/** A product in the library. Imported once, placeable in any room or design. */
export interface Product {
  id: string;
  name: string;
  retailer: string;
  brand?: string;
  /** Product page; kept so the retailer can be revisited. */
  url?: string;
  price?: { amount: number; currency: string };
  description?: string;
  /** Remote image URLs (first is the main image). */
  images: string[];
  /** Images the user uploaded, stored in this browser (IndexedDB keys). */
  imageKeys: string[];
  /** Which image to show and sample colours from: "url:<index>" or "key:<index>". */
  mainImage?: string;
  widthCm: number;
  depthCm: number;
  heightCm: number;
  category: FurnitureCategory;
  colours: string[];
  materials: string[];
  notes: string;
  /** Colours of the generated model. */
  color: string;
  accentColor: string;
  params: ProceduralParams;
  model: ProductModel;
  /** Put the product photo on the generated model where that is meaningful (rugs, prints). */
  usePhotoTexture: boolean;
  /** You've bought it: wherever it's placed it counts as owned, so it's kept in the starter room. */
  owned?: boolean;
  /** How the details were obtained, for honesty in the UI. */
  source: { kind: "imported"; status: "ok" | "partial" | "blocked" | "failed" | "notProduct"; fetchedAt: string; fieldsFromPage: string[] } | { kind: "manual" };
  createdAt: string;
  updatedAt: string;
}

/** One piece of furniture placed in a room. Position is the centre of its footprint. */
export interface FurniturePlacement {
  id: string;
  name: string;
  category: FurnitureCategory;
  modelKind: ModelKind;
  /** Library product this was placed from (Phase 3). */
  productId?: string;
  /** Centre of the footprint, room plan coordinates (cm). */
  xCm: number;
  zCm: number;
  /** Height of the bottom of the piece above the floor. */
  elevationCm: number;
  /** Clockwise rotation seen from above, degrees. 0 = front faces south (+Z). */
  rotationDeg: number;
  widthCm: number;
  depthCm: number;
  heightCm: number;
  /** Main colour (fabric, carcass, top). */
  color: string;
  /** Secondary colour (legs, frame, handles). */
  accentColor: string;
  params: ProceduralParams;
  /** Surface finishes of the generated model's main and accent parts. */
  finish?: { main?: SurfaceFinishId; accent?: SurfaceFinishId; mainPolish?: Polish; accentPolish?: Polish };
  /** Light fittings only. */
  light?: LightSettings;
  /** Pieces with the same one are a group: they are moved, copied and deleted together. */
  groupId?: string;
  locked?: boolean;
  /** Already bought: kept in the starter room and carried into new designs. */
  owned?: boolean;
  /** Alternatives being compared for this spot (e.g. three TV units). The active one is `options[optionIndex]`. */
  options?: PieceOption[];
  optionIndex?: number;
}

/** One alternative for a piece: everything except where it stands. */
export interface PieceOption {
  id: string;
  name: string;
  category: FurnitureCategory;
  modelKind: ModelKind;
  productId?: string;
  widthCm: number;
  depthCm: number;
  heightCm: number;
  color: string;
  accentColor: string;
  params: ProceduralParams;
  finish?: FurniturePlacement["finish"];
}

/** What changes between designs of one room. Architecture and dimensions are shared. */
export interface DesignContent {
  furniture: FurniturePlacement[];
  floorMaterial: FloorMaterialId;
  /** How a garden's own ground is laid. */
  floorLaying?: Laying;
  wallFinish: WallFinish;
  wallFinishes: Partial<Record<WallId, WallFinish>>;
  ceilingColor: string;
  skirtingColor: string;
  skirtingProfile: SkirtingProfile;
  lighting: RoomLighting;
  /** Gardens: what stands along each side. A side without an entry follows `boundary`. */
  boundary?: Boundary;
  boundaries?: Partial<Record<WallId, Boundary>>;
}

export interface RoomDesign extends DesignContent {
  id: string;
  name: string;
  /** What this design is trying out, in your words. */
  description?: string;
  /** The starter room: architecture plus what you already own. New designs start from it. */
  isBase?: boolean;
  /** Realistic AI pictures of this design, newest first. */
  mockups?: Mockup[];
  /** Account that made it, when signed in (households show whose design is whose). */
  createdBy?: string;
  /**
   * Accounts of the people in the household whose design it is, when someone
   * has said so. Until then it belongs to whoever made it; an empty list is
   * nobody's.
   */
  owners?: string[];
  /**
   * Account that locked it. Only that person can change or delete a locked
   * design; everyone else in the household can look and make their own copy.
   */
  lockedBy?: string;
  createdAt: string;
  updatedAt: string;
}

/** A realistic picture of a design made by an AI from the 3D view. */
export interface Mockup {
  id: string;
  /** The finished picture, in IndexedDB (and the account's photo folder when signed in). */
  imageKey: string;
  /** The 3D view it was made from. */
  sourceKey?: string;
  /** Where it was seen from, in words, such as "Facing the north wall". */
  angle: string;
  /** Who made it. */
  maker: "flux" | "gemini" | "other";
  prompt: string;
  createdAt: string;
}

/** Where a room sits in the house plan: its interior north-west corner, turned in quarter turns. */
export interface HousePlacement {
  xCm: number;
  zCm: number;
  rotationDeg: 0 | 90 | 180 | 270;
  /** Storey: 0 = ground floor. */
  level: number;
}

/** A staircase between two floors, as seen from one of the rooms it joins. Everything is in that room's own plan (cm). */
export interface Stairwell {
  /** The staircase, stood where it is in this room's plan and at its full height. From the room above, it starts `riseCm` below the floor. */
  stair: FurniturePlacement;
  /** The room it stands in. */
  roomId: string;
  /** From the floor it stands on to the floor above. */
  riseCm: number;
  /** The ceiling of the room it stands in. */
  ceilingCm: number;
  /** The opening, as convex pieces that meet edge to edge, and its outline. */
  parts: { x: number; z: number }[][];
  outline: { x: number; z: number }[];
  /** The edge you step off onto the floor above, and the way you are going (a unit vector). */
  arrival: { a: { x: number; z: number }; b: { x: number; z: number }; dir: { x: number; z: number } };
  /** How far on from there the floor of the room you arrive in begins. */
  gapCm: number;
  /** Where the other rooms it joins stand in this room's plan: their middles, and how far round they are turned and how far up they are. */
  others: { roomId: string; x: number; z: number; y: number; turnDeg: number }[];
  /** The room you step off into, if there is one. */
  arrivesIn?: string;
  /** With no room over it but a railing upstairs looking down on it: the walls of the space they share, facing into it, and the bits of floor round the opening. */
  hall?: { walls: [{ x: number; z: number }, { x: number; z: number }][]; lid: { x: number; z: number }[]; ledge: { x: number; z: number }[][]; floorOf: string };
  /** Nothing upstairs covers the opening: it is a shaft of its own. */
  uncovered: boolean;
  /** A room upstairs with a wall across the opening. */
  crossedBy?: string;
}

export interface RoomWells {
  /** Stairs coming up through this room's floor, or into it through a wall. */
  up: Stairwell[];
  /** This room's own stairs, on their way to the floor above. */
  down: Stairwell[];
  /** Openings in this room's walls where stairs arrive through them, along each wall. */
  gaps: { stairId: string; wall: WallId; x0: number; x1: number; heightCm: number }[];
  /** Railings in this room's walls that look down on stairs, along each wall. */
  over: { stairId: string; featureId: string; wall: WallId; x0: number; x1: number }[];
}

export interface Room {
  id: string;
  projectId: string;
  name: string;
  /** A garden: open to the sky, lit by the sun, with fences and walls along its sides. Missing means an ordinary room. */
  kind?: "garden";
  /** What this place outside is. A front garden and a driveway are gardens; a garage is an ordinary room. Missing on a garden means the back garden. */
  outside?: OutsidePlace;
  /** The road and pavement past a front garden or driveway. */
  street?: Street;
  /** A garden: how its plants are shown. */
  plantView?: PlantView;
  /** A garden: what you've been quoted for its materials, in pounds for one of each (see lib/garden/quantities.ts). Every design uses the same ones. */
  prices?: Record<string, number>;
  /**
   * The floor outline, for rooms that aren't a plain rectangle. Without it the
   * room is the rectangle lengthCm x widthCm. With it, lengthCm and widthCm are
   * the outline's overall extent (its bounding box), kept in step by the store.
   */
  shape?: RoomShape;
  /** Your own names for walls ("Garden wall"), by wall id. */
  wallNames?: Record<WallId, string>;
  /** Interior length, west wall to east wall (X axis). */
  lengthCm: number;
  /** Interior width, north wall to south wall (Z axis). */
  widthCm: number;
  ceilingHeightCm: number;
  wallThicknessCm: number;
  skirtingHeightCm: number;
  floorMaterial: FloorMaterialId;
  /** How a garden's own ground is laid. */
  floorLaying?: Laying;
  /** Default finish for every wall. */
  wallFinish: WallFinish;
  /** Per-wall overrides of the default finish. */
  wallFinishes: Partial<Record<WallId, WallFinish>>;
  ceilingColor: string;
  skirtingColor: string;
  skirtingProfile: SkirtingProfile;
  lighting: RoomLighting;
  boundary?: Boundary;
  boundaries?: Partial<Record<WallId, Boundary>>;
  views: SavedView[];
  features: ArchitecturalFeature[];
  furniture: FurniturePlacement[];
  photos: ReferencePhoto[];
  floorPlan?: FloorPlanReference;
  /**
   * Saved designs of this room. The active design's content lives on the room
   * itself (furniture, finishes, lighting); the entry here is refreshed when you
   * switch away from it.
   */
  designs: RoomDesign[];
  activeDesignId: string;
  /** Which way the room faces: the compass bearing one wall looks out towards (0 = north, 90 = east). */
  compass?: RoomCompass;
  /** Layout suggestions you've dismissed (by notice key, lib/geometry/notices.ts); listed at the bottom of the room's details. */
  dismissedChecks?: string[];
  /** The stairs that come up into this room or leave it. Worked out from the house each time (lib/stairwells.ts), never saved. */
  wells?: RoomWells;
  house: HousePlacement;
  createdAt: string;
  updatedAt: string;
}

export interface Project {
  id: string;
  name: string;
  /** Rooms in the house view stay where they are: no dragging, turning or moving floors. */
  houseLocked?: boolean;
  /** How the house looks from outside, one entry per scheme. Missing means it has never been chosen (see lib/exterior/design.ts). */
  exteriors?: ExteriorScheme[];
  activeExteriorId?: string;
  createdAt: string;
  updatedAt: string;
}

/** A saved inspiration post (Pinterest, Instagram, any page, or an uploaded screenshot). */
export interface InspirationPin {
  id: string;
  /** Home it belongs to. */
  projectId: string;
  /** Room it's for, or null for the whole home. */
  roomId: string | null;
  /** Link to the original post; empty for a plain upload. */
  url: string;
  source: "pinterest" | "instagram" | "web" | "upload";
  title?: string;
  author?: string;
  note?: string;
  /** Our own copy of the picture in IndexedDB, so it survives the post's image link expiring. */
  imageKey?: string;
  /** The post's picture address, used only if no copy could be saved. */
  imageUrl?: string;
  createdAt: string;
}

export interface RoomCompass {
  wall: WallId;
  /** Bearing the wall faces, looking out of the room, degrees clockwise from north. */
  bearingDeg: number;
}

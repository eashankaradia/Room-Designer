import { OUTDOOR_LAMPS } from "@/lib/garden/lamps";
import { LampWallDown, AlignHorizontalJustifyCenter, PanelsLeftRight, StairsArrowUpRight, Armchair as _A, BookOpen, Briefcase, Footprints, Laptop, Microwave, MonitorSmartphone, Square, RectangleEllipsis, Refrigerator, Trash2, WashingMachine, Amphora, Archive, Armchair, BedDouble, Blinds, Box, Columns2, Columns3, Container, Cylinder, Frame, LampCeiling, LampDesk, LampFloor, LampWallUp, Lightbulb, Monitor, PersonStanding, RectangleHorizontal, Sofa, Spotlight, Sprout, Table, Tv } from "lucide-react";
import { Bath, ShowerHead, Toilet, Droplet } from "lucide-react";
import { Image as ImageIcon, Disc3, Speaker, Radio, Library, BookCopy, Flower2, Flame, Apple, Clock, ShoppingBasket, Layers } from "lucide-react";
import { AlignVerticalSpaceAround, DoorClosed, Drill, Hammer, Wrench } from "lucide-react";
import { Brush, Gem, Shapes, Handbag, HatGlasses, Luggage, Package, Shirt, SprayCan, Watch } from "lucide-react";
import { AirVent, Bike, Bot, BrickWall, Camera, Droplets, Fan, Fence, FlameKindling, Flower, Gamepad2, LayoutGrid, Leaf, Pizza, PlugZap, Projector, Router, SolarPanel, Speaker as SoundBar, Sun, Tablet, ToyBrick, Trees, TreeDeciduous, TreePine, Umbrella, Volume2, Warehouse, Waves, Wind } from "lucide-react";
import { Baby, CakeSlice, CarFront, Cat, ChefHat, Circle, Coffee, CookingPot, Dog, Dumbbell, Fish, Gift, Globe, Guitar, House, Key, Keyboard, PenTool, Piano, Printer, Scissors, Target, Tent, Utensils, Wine } from "lucide-react";
import { Carrot, Cherry, Citrus, Grape, LeafyGreen, Rose, Shrub, TreePalm, Wheat } from "lucide-react";
import { GARDEN_BY_KIND, type GardenGroup } from "@/lib/garden/items";
import type { PlantHeading } from "@/lib/garden/plants";
import { boundaryDef } from "@/lib/garden/boundaries";
import type { GardenKind } from "@/lib/types";
import type { FurnitureCategory, ProceduralParams } from "@/lib/types";

const ICONS: Record<FurnitureCategory, React.ElementType> = {
  sofa: Sofa,
  armchair: Armchair,
  coffeeTable: Table,
  sideTable: Table,
  tvUnit: Tv,
  tv: Monitor,
  sideboard: Columns3,
  diningTable: Table,
  diningChair: Armchair,
  barStool: Cylinder,
  bed: BedDouble,
  bedsideTable: Archive,
  wardrobe: Container,
  chestOfDrawers: Archive,
  shelf: AlignVerticalSpaceAround,
  bookcase: Library,
  cabinet: DoorClosed,
  garageStorage: Warehouse,
  dressingRoom: Shirt,
  household: House,
  kitchenBase: Columns2,
  kitchenWall: Columns2,
  kitchenTall: Refrigerator,
  worktop: RectangleHorizontal,
  rug: RectangleHorizontal,
  lighting: LampFloor,
  mirror: Frame,
  mirrorCabinet: Columns2,
  wallArt: ImageIcon,
  curtains: Blinds,
  plant: Sprout,
  decoration: Amphora,
  person: PersonStanding,
  desk: Briefcase,
  officeChair: _A,
  dressingTable: BookOpen,
  footstool: Footprints,
  bench: RectangleEllipsis,
  bin: Trash2,
  doormat: RectangleHorizontal,
  cushion: Square,
  monitor: MonitorSmartphone,
  laptop: Laptop,
  appliance: WashingMachine,
  bathroomSink: Droplet,
  toilet: Toilet,
  bath: Bath,
  shower: ShowerHead,
  mediaWall: PanelsLeftRight,
  tvPanel: AlignHorizontalJustifyCenter,
  staircase: StairsArrowUpRight,
  garden: Trees,
  gardenArea: LayoutGrid,
  gardenWall: Fence,
  car: CarFront,
  other: Box,
};

/** Garden items show their group's icon unless they have one of their own. */
const GARDEN_GROUP_ICONS: Record<GardenGroup, React.ElementType> = {
  trees: TreeDeciduous,
  plants: Shrub,
  seating: Armchair,
  cooking: FlameKindling,
  structures: Warehouse,
  play: ToyBrick,
  useful: Box,
  tech: PlugZap,
};
/** Trees and plants show their heading's icon. */
const PLANT_ICONS: Record<PlantHeading, React.ElementType> = {
  shade: TreeDeciduous,
  blossom: Flower,
  fruitTrees: Apple,
  evergreen: TreePine,
  exotic: TreePalm,
  shrubs: Shrub,
  topiary: TreeDeciduous,
  flowers: Flower2,
  leaves: Leaf,
  climbers: Sprout,
  edible: Carrot,
  pots: Amphora,
};
const GARDEN_ICONS: Partial<Record<GardenKind, React.ElementType>> = {
  lemonTree: Citrus,
  cherryTree: Cherry,
  oliveTree: TreeDeciduous,
  bayTree: TreeDeciduous,
  hydrangea: Flower,
  roseBush: Rose,
  standardRose: Rose,
  climbingRose: Rose,
  grapevine: Grape,
  herbPlanter: LeafyGreen,
  pampasGrass: Wheat,
  tallGrass: Wheat,
  featherGrass: Wheat,
  blueFescue: Wheat,
  diningSet: Table,
  bistroSet: Table,
  parasol: Umbrella,
  pizzaOven: Pizza,
  hotTub: Waves,
  birdBath: Droplets,
  fountain: Droplets,
  washingLine: Wind,
  waterButt: Cylinder,
  wheelieBin: Trash2,
  compostBin: Trash2,
  bicycle: Bike,
  robotMower: Bot,
  gardenSpeaker: Volume2,
  securityCamera: Camera,
  heatPump: Fan,
  solarPanel: SolarPanel,
};

const DECOR_ICONS: Partial<Record<NonNullable<ProceduralParams["decor"]>, React.ElementType>> = {
  recordPlayer: Disc3,
  records: Library,
  speaker: Speaker,
  smartSpeaker: Speaker,
  radio: Radio,
  booksStack: BookCopy,
  booksRow: Library,
  photoFrame: ImageIcon,
  vase: Amphora,
  ornament: Shapes,
  flowers: Flower2,
  candles: Flame,
  bowl: Apple,
  clock: Clock,
  throw: Layers,
  basket: ShoppingBasket,
  gamesConsole: Gamepad2,
  soundbar: SoundBar,
  router: Router,
  smartDisplay: Tablet,
  projector: Projector,
  portableProjector: Projector,
  robotVacuum: Bot,
  airPurifier: AirVent,
  towerFan: Fan,
  heels: Footprints,
  trainers: Footprints,
  ankleBoots: Footprints,
  handbag: Handbag,
  hat: HatGlasses,
  hatBoxes: Package,
  shoeBoxes: Package,
  suitcases: Luggage,
  foldedClothes: Shirt,
  jewelleryBox: Gem,
  necklaceStand: Gem,
  watchBox: Watch,
  perfume: SprayCan,
  makeupBrushes: Brush,
  makeupOrganiser: Brush,
  vanityMirror: Frame,
  hairDryer: Wind,
  standMixer: ChefHat,
  airFryer: Microwave,
  blender: ChefHat,
  knifeBlock: ChefHat,
  utensils: Utensils,
  choppingBoards: RectangleEllipsis,
  breadBin: Archive,
  kitchenRoll: Cylinder,
  dishRack: Utensils,
  casserole: CookingPot,
  teaTray: Coffee,
  wineGlasses: Wine,
  placeSetting: Utensils,
  cakeStand: CakeSlice,
  foodProcessor: ChefHat,
  slowCooker: CookingPot,
  juicer: ChefHat,
  storageJars: Cylinder,
  spiceRack: Library,
  saucepans: CookingPot,
  fryingPan: CookingPot,
  mugTree: Coffee,
  platesBowls: Utensils,
  oilBottles: Amphora,
  fruitStand: Apple,
  herbPots: Leaf,
  kitchenScales: ChefHat,
  cafetiere: Coffee,
  cookbookStand: BookCopy,
  saltPepper: Utensils,
  towels: Layers,
  soapSet: Droplet,
  bathroomScales: Square,
  toiletBrush: Brush,
  printer: Printer,
  keyboardMouse: Keyboard,
  deskTidy: PenTool,
  globe: Globe,
  sewingMachine: Scissors,
  fishTank: Fish,
  petBowls: Dog,
  chessSet: LayoutGrid,
  presents: Gift,
};

const DRESSING_ICONS: Partial<Record<NonNullable<ProceduralParams["dressing"]>, React.ElementType>> = {
  unitShelves: AlignVerticalSpaceAround,
  unitDrawers: Archive,
  unitShoes: Footprints,
  island: Archive,
  pegRail: Handbag,
  shoeRack: Footprints,
  jewelleryCabinet: Gem,
  chaise: Sofa,
  ottoman: RectangleEllipsis,
  vanityChair: Armchair,
  dressForm: PersonStanding,
  laundryBasket: ShoppingBasket,
  steamer: Wind,
  ironingBoard: Table,
};

const HOUSEHOLD_ICONS: Partial<Record<NonNullable<ProceduralParams["household"]>, React.ElementType>> = {
  woodStove: FlameKindling,
  fireSurround: Flame,
  drinksTrolley: Wine,
  consoleTable: Table,
  nestTables: Table,
  rockingChair: Armchair,
  beanbag: Armchair,
  roomDivider: Columns3,
  piano: Piano,
  guitar: Guitar,
  poolTable: Table,
  dartboard: Target,
  cot: Baby,
  changingUnit: Baby,
  highChair: Baby,
  pram: Baby,
  bunkBed: BedDouble,
  toyStorage: ToyBrick,
  kidsTable: Table,
  teepee: Tent,
  rockingHorse: ToyBrick,
  dollsHouse: House,
  treadmill: Dumbbell,
  exerciseBike: Bike,
  dumbbellRack: Dumbbell,
  gymBall: Circle,
  dogBed: Dog,
  catTree: Cat,
  kitchenTrolley: ChefHat,
  wineRack: Wine,
  islandShaker: Table,
  islandWaterfall: Table,
  islandFarmhouse: Table,
  islandCurved: Table,
  butcherBlock: ChefHat,
  potRail: CookingPot,
  plateRack: Utensils,
  splashMetro: BrickWall,
  splashHerringbone: BrickWall,
  splashSlab: Square,
  towelRail: Bath,
  toiletRollStand: Toilet,
  clothesAirer: Shirt,
  stickVacuum: Wind,
  mopBucket: Droplets,
  stepladder: AlignVerticalSpaceAround,
  filingCabinet: Archive,
  umbrellaStand: Umbrella,
  keyHooks: Key,
  wallClock: Clock,
  noticeboard: ImageIcon,
  bicycle: Bike,
  kidsBike: Bike,
  scooter: Bike,
  lawnmower: Leaf,
  extensionLadder: AlignVerticalSpaceAround,
  trestles: Table,
  tableSaw: Hammer,
  pillarDrill: Drill,
  shopVac: Wind,
  pressureWasher: Droplets,
  tyreStack: Disc3,
  chestFreezer: Refrigerator,
  recyclingBoxes: Archive,
  campingGear: Tent,
  punchBag: Dumbbell,
  tableTennis: Table,
  hoseReel: Droplets,
  fireExtinguisher: Flame,
  boiler: Flame,
  fuseBox: PlugZap,
  christmasTree: TreePine,
  wreath: Leaf,
  swivelTub: Armchair,
  swivelWing: Armchair,
  swivelCocoon: Armchair,
  loungeChair: Armchair,
  loungeStool: RectangleEllipsis,
  steelChair: Armchair,
  curvedSofa: Sofa,
  daybed: Sofa,
  pebbleTables: Table,
  sculptedTable: Table,
  archConsole: Table,
  stackedTable: Table,
  ribbonTable: Table,
};

const GARAGE_ICONS: Partial<Record<NonNullable<ProceduralParams["garage"]>, React.ElementType>> = {
  racking: Library,
  wallSystem: Columns3,
  workbench: Hammer,
  toolWall: Wrench,
  toolChest: Archive,
  lockers: DoorClosed,
  totes: Package,
  overhead: Package,
  bikeHooks: Bike,
  bikeStand: Bike,
  binWall: LayoutGrid,
  wallRack: AlignVerticalSpaceAround,
};

export function FurnitureIcon({ category, params, className }: { category: FurnitureCategory; params?: ProceduralParams; className?: string }) {
  let Icon = ICONS[category];
  if (category === "lighting" && params?.lamp === "table") Icon = LampDesk;
  if (category === "lighting" && (params?.lamp === "pendant" || params?.lamp === "ceiling")) Icon = LampCeiling;
  if (category === "lighting" && params?.lamp === "spot") Icon = Spotlight;
  if (category === "lighting" && params?.lamp === "wall") Icon = LampWallUp;
  if (category === "lighting" && params?.lamp === "picture") Icon = LampWallDown;
  if (category === "lighting" && params?.lamp === "strip") Icon = Lightbulb;
  if (category === "appliance" && (params?.appliance === "hob" || params?.appliance === "sink" || params?.appliance === "extractor")) Icon = Square;
  if (category === "appliance" && params?.appliance === "fridgeFreezer") Icon = Refrigerator;
  if (category === "appliance" && params?.appliance === "cooker") Icon = CookingPot;
  if (category === "appliance" && params?.appliance === "wineCooler") Icon = Wine;
  if (category === "appliance" && params?.appliance === "sink" && params.kitchenDesign) Icon = Droplet;
  if (category === "appliance" && params?.appliance === "hob" && params.kitchenDesign) Icon = Flame;
  if (category === "appliance" && params?.appliance === "extractor" && params.kitchenDesign) Icon = AirVent;
  if (category === "appliance" && (params?.appliance === "microwave" || params?.appliance === "coffeeMachine" || params?.appliance === "kettle" || params?.appliance === "toaster")) Icon = Microwave;
  if (category === "appliance" && params?.kitchenDesign && (params.appliance === "coffeeMachine" || params.appliance === "kettle")) Icon = Coffee;
  if (category === "dressingRoom" && params?.dressing) Icon = DRESSING_ICONS[params.dressing] ?? Icon;
  if (category === "household" && params?.household) Icon = HOUSEHOLD_ICONS[params.household] ?? Icon;
  if (category === "garageStorage" && params?.garage) Icon = GARAGE_ICONS[params.garage] ?? Icon;
  if (category === "decoration" && params?.decor) Icon = DECOR_ICONS[params.decor] ?? Icon;
  if (category === "garden" && params?.garden) {
    const item = GARDEN_BY_KIND[params.garden];
    Icon = GARDEN_ICONS[params.garden] ?? (item?.heading ? PLANT_ICONS[item.heading] : GARDEN_GROUP_ICONS[item?.group]) ?? Icon;
  }
  if (category === "gardenArea" && params?.area === "pond") Icon = Waves;
  if (category === "gardenArea" && params?.area === "flowerBed") Icon = Flower2;
  if (category === "gardenWall" && params?.boundary) {
    const group = boundaryDef(params.boundary).group;
    if (group === "Walls") Icon = BrickWall;
    if (group === "Hedges") Icon = Leaf;
  }
  if (category === "lighting" && params?.lamp === "firePit") Icon = FlameKindling;
  if (category === "lighting" && params?.lamp !== "firePit" && OUTDOOR_LAMPS.has(params?.lamp ?? "")) Icon = Sun;
  return <Icon className={className} strokeWidth={1.75} />;
}

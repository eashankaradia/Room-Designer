import { PanelsLeftRight, StairsArrowUpRight, Armchair as _A, BookOpen, Briefcase, Footprints, Laptop, Microwave, MonitorSmartphone, Square, RectangleEllipsis, Refrigerator, Trash2, WashingMachine, Amphora, Archive, Armchair, BedDouble, Blinds, Box, Columns2, Columns3, Container, Cylinder, Frame, LampCeiling, LampDesk, LampFloor, LampWallUp, Lightbulb, Monitor, PersonStanding, RectangleHorizontal, Sofa, Spotlight, Sprout, Table, Tv } from "lucide-react";
import { Bath, ShowerHead, Toilet, Droplet } from "lucide-react";
import { Image as ImageIcon, Disc3, Speaker, Radio, Library, BookCopy, Flower2, Flame, Apple, Clock, ShoppingBasket, Layers } from "lucide-react";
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
  staircase: StairsArrowUpRight,
  other: Box,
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
  flowers: Flower2,
  candles: Flame,
  bowl: Apple,
  clock: Clock,
  throw: Layers,
  basket: ShoppingBasket,
};

export function FurnitureIcon({ category, params, className }: { category: FurnitureCategory; params?: ProceduralParams; className?: string }) {
  let Icon = ICONS[category];
  if (category === "lighting" && params?.lamp === "table") Icon = LampDesk;
  if (category === "lighting" && (params?.lamp === "pendant" || params?.lamp === "ceiling")) Icon = LampCeiling;
  if (category === "lighting" && params?.lamp === "spot") Icon = Spotlight;
  if (category === "lighting" && params?.lamp === "wall") Icon = LampWallUp;
  if (category === "lighting" && params?.lamp === "strip") Icon = Lightbulb;
  if (category === "appliance" && params?.appliance === "fridgeFreezer") Icon = Refrigerator;
  if (category === "appliance" && (params?.appliance === "hob" || params?.appliance === "sink" || params?.appliance === "extractor")) Icon = Square;
  if (category === "appliance" && (params?.appliance === "microwave" || params?.appliance === "coffeeMachine" || params?.appliance === "kettle" || params?.appliance === "toaster")) Icon = Microwave;
  if (category === "decoration" && params?.decor) Icon = DECOR_ICONS[params.decor] ?? Icon;
  return <Icon className={className} strokeWidth={1.75} />;
}

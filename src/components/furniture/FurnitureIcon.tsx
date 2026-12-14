import { Amphora, Archive, Armchair, BedDouble, Blinds, Box, Columns2, Columns3, Container, Cylinder, Frame, LampCeiling, LampDesk, LampFloor, LampWallUp, Lightbulb, Monitor, PersonStanding, RectangleHorizontal, Sofa, Spotlight, Sprout, Table, Tv } from "lucide-react";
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
  rug: RectangleHorizontal,
  lighting: LampFloor,
  mirror: Frame,
  mirrorCabinet: Columns2,
  curtains: Blinds,
  plant: Sprout,
  decoration: Amphora,
  person: PersonStanding,
  other: Box,
};

export function FurnitureIcon({ category, params, className }: { category: FurnitureCategory; params?: ProceduralParams; className?: string }) {
  let Icon = ICONS[category];
  if (category === "lighting" && params?.lamp === "table") Icon = LampDesk;
  if (category === "lighting" && (params?.lamp === "pendant" || params?.lamp === "ceiling")) Icon = LampCeiling;
  if (category === "lighting" && params?.lamp === "spot") Icon = Spotlight;
  if (category === "lighting" && params?.lamp === "wall") Icon = LampWallUp;
  if (category === "lighting" && params?.lamp === "strip") Icon = Lightbulb;
  return <Icon className={className} strokeWidth={1.75} />;
}

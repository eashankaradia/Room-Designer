import { Amphora, Archive, Armchair, BedDouble, Blinds, Box, Columns3, Container, Frame, LampCeiling, LampDesk, LampFloor, RectangleHorizontal, Sofa, Sprout, Table, Tv } from "lucide-react";
import type { FurnitureCategory, ProceduralParams } from "@/lib/types";

const ICONS: Record<FurnitureCategory, React.ElementType> = {
  sofa: Sofa,
  armchair: Armchair,
  coffeeTable: Table,
  tvUnit: Tv,
  sideboard: Columns3,
  diningTable: Table,
  diningChair: Armchair,
  bed: BedDouble,
  bedsideTable: Archive,
  wardrobe: Container,
  chestOfDrawers: Archive,
  rug: RectangleHorizontal,
  lighting: LampFloor,
  mirror: Frame,
  curtains: Blinds,
  plant: Sprout,
  decoration: Amphora,
  other: Box,
};

export function FurnitureIcon({ category, params, className }: { category: FurnitureCategory; params?: ProceduralParams; className?: string }) {
  let Icon = ICONS[category];
  if (category === "lighting" && params?.lamp === "table") Icon = LampDesk;
  if (category === "lighting" && params?.lamp === "pendant") Icon = LampCeiling;
  return <Icon className={className} strokeWidth={1.75} />;
}

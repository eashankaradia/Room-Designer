import { Archive, BrickWall, Columns2, DoorOpen, Fence, Flame, Grid2x2, Plug, PanelTop, RectangleHorizontal, Thermometer } from "lucide-react";
import type { FeatureType } from "@/lib/types";

const ICONS: Record<FeatureType, React.ElementType> = {
  door: DoorOpen,
  window: PanelTop,
  bayWindow: Columns2,
  radiator: Thermometer,
  cupboard: Archive,
  chimneyBreast: Flame,
  alcove: RectangleHorizontal,
  structural: BrickWall,
  socket: Plug,
  railing: Fence,
  balcony: Grid2x2,
};

export function FeatureIcon({ type, className }: { type: FeatureType; className?: string }) {
  const Icon = ICONS[type];
  return <Icon className={className} strokeWidth={1.75} />;
}

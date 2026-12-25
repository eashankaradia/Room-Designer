"use client";

import * as React from "react";
import type { FurniturePlacement } from "@/lib/types";
import { KITCHEN_DESIGN_BY_ID, isWorktopThing, readCuts } from "@/lib/furniture/kitchenware";
import { Parts, fill, type DressingMats } from "../dressing/DressingModel";
import { dressKit } from "../dressing/shapes";
import { worktopTo } from "../household/kitchen";
import { buildKitchen } from "./buildKitchen";
import { KitchenFit } from "./fit";

/** An appliance in one of the designs in lib/furniture/kitchenware.ts. */
export function KitchenModel({ p, m }: { p: FurniturePlacement; m: DressingMats }) {
  const { widthCm, depthCm, heightCm, color } = p;
  const { kitchenDesign: design, tap } = p.params;
  const set = React.useContext(KitchenFit) === "in";
  const parts = React.useMemo(() => {
    const built = buildKitchen(design!, { widthCm, depthCm, heightCm, color, params: { tap } }, set);
    return isWorktopThing(KITCHEN_DESIGN_BY_ID[design!].appliance) ? fill(built, widthCm, depthCm, heightCm) : built;
  }, [design, tap, widthCm, depthCm, heightCm, color, set]);
  return <Parts parts={parts} m={m} />;
}

/** A worktop, with holes where sinks and cookers are set into it. */
export function WorktopModel({ p, m }: { p: FurniturePlacement; m: DressingMats }) {
  const { widthCm: w, depthCm: d, heightCm: h } = p;
  const fit = React.useContext(KitchenFit);
  const parts = React.useMemo(() => {
    const k = dressKit(1);
    worktopTo(k, "main", { x0: -w / 2, x1: w / 2, z0: -d / 2, z1: d / 2 }, 0, h, readCuts(fit));
    return k.merged();
  }, [w, d, h, fit]);
  return <Parts parts={parts} m={m} />;
}

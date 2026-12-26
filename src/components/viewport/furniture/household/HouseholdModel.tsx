"use client";

import * as React from "react";
import type { FurniturePlacement } from "@/lib/types";
import { householdDef } from "@/lib/furniture/household";
import { readCuts } from "@/lib/furniture/kitchenware";
import { KitchenFit } from "../kitchen/fit";
import { Parts, fill, type DressingMats } from "../dressing/DressingModel";
import { buildHousehold } from "./buildHousehold";
import { buildSmall, type SmallKind } from "./buildSmall";

/** Household pieces: built once for their size, then stretched the last little way to fill it. */
export function HouseholdModel({ p, m }: { p: FurniturePlacement; m: DressingMats }) {
  const { widthCm: w, depthCm: d, heightCm: h } = p;
  const { household, filled, clock, clockFace } = p.params;
  const fit = React.useContext(KitchenFit);
  const parts = React.useMemo(() => {
    const piece = { category: "household" as const, params: { household, filled, clock, clockFace }, widthCm: w, depthCm: d, heightCm: h };
    const built = buildHousehold(piece, readCuts(fit));
    // wall pieces hang from the top of their size, and are shorter with nothing on them
    return householdDef(piece)?.wallAtCm ? built : fill(built, w, d, h);
  }, [household, filled, clock, clockFace, w, d, h, fit]);
  return <Parts parts={parts} m={m} flames={household === "woodStove" || household === "fireSurround"} />;
}

/** The small things for the kitchen, the bathroom, the desk, pets, games and Christmas. */
export function SmallModel({ p, m, kind }: { p: FurniturePlacement; m: DressingMats; kind: SmallKind }) {
  const { widthCm: w, depthCm: d, heightCm: h } = p;
  const parts = React.useMemo(() => fill(buildSmall(kind, { w, d, h }), w, d, h), [kind, w, d, h]);
  return <Parts parts={parts} m={m} />;
}

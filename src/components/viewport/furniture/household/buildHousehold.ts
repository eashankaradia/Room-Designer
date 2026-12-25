"use client";

import type { FurniturePlacement, HouseholdKind } from "@/lib/types";
import type { Cut } from "@/lib/furniture/kitchenware";
import { householdDef } from "@/lib/furniture/household";
import { dressKit } from "../dressing/shapes";
import { FAMILY } from "./family";
import { KITCHEN } from "./kitchen";
import { LIVING } from "./living";
import type { Recipe } from "./parts";
import { USEFUL } from "./useful";

/** The 3D models of household pieces: one recipe each, filling w x d x h (cm, base on y = 0, front to +Z). */
const RECIPES: Record<HouseholdKind, Recipe> = { ...LIVING, ...FAMILY, ...USEFUL, ...KITCHEN };

/** Everything a piece is made of, one part per material. */
export function buildHousehold(p: Pick<FurniturePlacement, "category" | "params" | "widthCm" | "depthCm" | "heightCm">, cuts: Cut[] = []) {
  const kind = householdDef(p)?.kind ?? "consoleTable";
  const k = dressKit(kind.length * 7 + 3);
  RECIPES[kind](k, { w: p.widthCm, d: p.depthCm, h: p.heightCm, full: p.params.filled !== false, cuts });
  return k.merged();
}

"use client";

import type { FurniturePlacement, HouseholdKind } from "@/lib/types";
import { householdDef } from "@/lib/furniture/household";
import { dressKit } from "../dressing/shapes";
import { FAMILY } from "./family";
import { GARAGE_THINGS } from "./garage";
import { LIVING } from "./living";
import type { Recipe } from "./parts";
import { USEFUL } from "./useful";

/** The 3D models of household pieces: one recipe each, filling w x d x h (cm, base on y = 0, front to +Z). */
const RECIPES: Record<HouseholdKind, Recipe> = { ...LIVING, ...FAMILY, ...USEFUL, ...GARAGE_THINGS };

/** Everything a piece is made of, one part per material. */
export function buildHousehold(p: Pick<FurniturePlacement, "category" | "params" | "widthCm" | "depthCm" | "heightCm">) {
  const kind = householdDef(p)?.kind ?? "consoleTable";
  const k = dressKit(kind.length * 7 + 3);
  RECIPES[kind](k, { w: p.widthCm, d: p.depthCm, h: p.heightCm, full: p.params.filled !== false });
  return k.merged();
}

"use client";

import * as React from "react";
import type { FoldPlane } from "@/lib/geometry/plantWalls";

/** The walls the plant being drawn has to fold its leaves back from, in its own frame. */
export const FoldWalls = React.createContext<string>("[]");

export function useFoldPlanes(): FoldPlane[] {
  const key = React.useContext(FoldWalls);
  return React.useMemo(() => JSON.parse(key) as FoldPlane[], [key]);
}

"use client";

import * as React from "react";
import type { RoomLighting } from "@/lib/types";
import { defaultRoomLighting } from "@/lib/lighting";

export interface SceneLighting {
  room: RoomLighting;
  /** Light fittings allowed to cast shadows (high quality only; shadows from many lights are expensive). */
  shadowIds: Set<string>;
}

export const LightingContext = React.createContext<SceneLighting>({ room: defaultRoomLighting(), shadowIds: new Set() });
export const useSceneLighting = () => React.useContext(LightingContext);

/** Name of the ground outside, so mirrors can find it (see MirrorGlass). */
export const OUTDOOR_GROUND = "outdoor-ground";

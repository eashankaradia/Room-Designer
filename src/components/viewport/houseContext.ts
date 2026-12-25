"use client";

import * as React from "react";
import type * as THREE from "three";
import type { Room, WallId } from "@/lib/types";

/**
 * Set when a room is drawn as part of the whole-house view: the room is
 * display-only, and clicking anything in it opens that room.
 */
export interface HouseRoomContextValue {
  onOpen: () => void;
  /** The room next door seen through a doorway: drawn with its own realistic daylight. */
  lit?: boolean;
  /** With `lit`: the room you're looking from, whose own doorway needs no backing. */
  viewFrom?: string;
  /** Walls drawn thicker (cm) so the floors of the house line up. */
  walls?: Record<WallId, number>;
  /** How far the walls carry on above the ceiling to meet the floor above (cm). */
  riseCm?: number;
}
export const HouseRoomContext = React.createContext<HouseRoomContextValue | null>(null);
export const useHouseRoom = () => React.useContext(HouseRoomContext);

/** The room's root group, used to put the camera into room coordinates for the wall cut-away. */
export const RoomRootContext = React.createContext<React.RefObject<THREE.Group | null> | null>(null);

/** The room being drawn, for pieces that need to know about the whole room (a mirror's glow). */
export const SceneRoomContext = React.createContext<Room | null>(null);

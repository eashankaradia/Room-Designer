"use client";

import * as React from "react";
import type * as THREE from "three";

/**
 * Set when a room is drawn as part of the whole-house view: the room is
 * display-only, and clicking anything in it opens that room.
 */
export interface HouseRoomContextValue {
  onOpen: () => void;
}
export const HouseRoomContext = React.createContext<HouseRoomContextValue | null>(null);
export const useHouseRoom = () => React.useContext(HouseRoomContext);

/** The room's root group, used to put the camera into room coordinates for the wall cut-away. */
export const RoomRootContext = React.createContext<React.RefObject<THREE.Group | null> | null>(null);

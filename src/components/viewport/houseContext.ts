"use client";

import * as React from "react";
import type * as THREE from "three";
import type { WallBack } from "@/lib/outsideWalls";
import type { Selection } from "@/lib/store/uiStore";
import type { Room, WallId } from "@/lib/types";

/**
 * Set when a room is drawn as part of the whole-house view: the room is
 * display-only, and clicking anything in it opens that room.
 */
export interface HouseRoomContextValue {
  onOpen: () => void;
  /** Take what was tapped in the room, instead of only opening it. */
  onPick?: (what: Selection) => void;
  /** With `cutaway`: everything outside is drawn as one place (see lib/garden/wholeOutside), the house whole. */
  wholeOutside?: boolean;
  /** The room next door seen through a doorway: drawn with its own realistic daylight. */
  lit?: boolean;
  /** With `lit`: the room you're looking from, whose own doorway needs no backing. */
  viewFrom?: string;
  /** Walls drawn thicker (cm) so the floors of the house line up. */
  walls?: Record<WallId, number>;
  /** How far the walls carry on above the ceiling to meet the floor above (cm). */
  riseCm?: number;
  /** Which stretches of the room's walls are on the outside of the house, with every room round it drawn too. */
  backs?: Record<WallId, WallBack>;
  /**
   * On a floor that isn't being looked at. Nothing of the room is seen, but its lights
   * stay in the scene at no brightness, so changing floor never builds the shaders again (see redraw.tsx).
   */
  away?: boolean;
  /** With `lit`: a garden drawn beside the one you're in, whose fences also step out of the way as you turn it. */
  cutaway?: boolean;
  /** With `lit`: the outside of the house is drawn already, so a garden leaves out its own house wall. */
  houseDrawn?: boolean;
  /**
   * How stairs to other floors are drawn. "whole": the other floor is there too, so only what joins them is
   * needed. "alone": this floor is on its own, and the other is seen through the opening. Left out, neither is
   * drawn: the opening just looks into the dark.
   */
  stairs?: "whole" | "alone";
  /** With `stairs` "alone", in the whole-house view: the daylight the house stands in. */
  sun?: Room;
  /**
   * The whole house has a few lights of its own, one for each room (see HouseLamps). Lamps, screens and
   * mirrors look lit but throw no light: every light in a scene is worked out for every spot of the
   * picture, and a furnished house has dozens, which made phones give up drawing it.
   */
  sharedLight?: boolean;
  /** One room on its own, for a still picture of a design: always furnished, whatever is hidden in the room view. */
  still?: boolean;
}
export const HouseRoomContext = React.createContext<HouseRoomContextValue | null>(null);
/** Something in a room of the house was tapped. */
export const openFrom = (house: HouseRoomContextValue, what: Selection) => (house.onPick ? house.onPick(what) : house.onOpen());
export const useHouseRoom = () => React.useContext(HouseRoomContext);

/** The room's root group, used to put the camera into room coordinates for the wall cut-away. */
export const RoomRootContext = React.createContext<React.RefObject<THREE.Group | null> | null>(null);

/** The room being drawn, for pieces that need to know about the whole room (a mirror's glow). */
export const SceneRoomContext = React.createContext<Room | null>(null);

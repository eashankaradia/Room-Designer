import type { WallId } from "../types";

/** What has been tapped on the outside of the house. */
export type ExteriorPick = { kind: "wall"; roomId: string; wall: WallId; /** How far up it was tapped, cm above the ground. */ y: number } | { kind: "opening"; roomId: string; featureId: string } | { kind: "roof"; roomId: string };

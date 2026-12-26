import type { Room } from "../types";
import { analyseLayout, type SpatialIssue } from "./furniture";
import { validateFeatures, type FeatureWarning } from "./validation";

/** Something in the room that may want a look. Only ever a suggestion, and each one can be dismissed. */
export interface Notice {
  /** Stays the same while it's about the same pieces and the same kind of problem. */
  key: string;
  severity: SpatialIssue["severity"];
  message: string;
  /** What to select to see it. */
  target: { kind: "furniture" | "feature"; id: string };
}

/** How dismissals were first saved: without saying which door or window a piece was in the way of. */
const olderKey = (i: SpatialIssue) => `${i.kind}:${[...i.ids].sort().join(",")}`;
const issueKey = (i: SpatialIssue) => (i.featureId ? `${olderKey(i)}@${i.featureId}` : olderKey(i));
/** An overlap warns both features, but it's one thing to dismiss. */
const warningKey = (w: FeatureWarning) => `feature-${w.kind}:${[w.featureId, ...(w.otherId ? [w.otherId] : [])].sort().join(",")}`;

const issueOff = (off: Set<string>, i: SpatialIssue) => off.has(issueKey(i)) || off.has(olderKey(i));

/** The layout checks still showing: everything except the ones you've dismissed. */
export function activeIssues(room: Room): SpatialIssue[] {
  const off = new Set(room.dismissedChecks);
  return analyseLayout(room).filter((i) => !issueOff(off, i));
}

/** The door, window and other architecture warnings still showing. */
export function activeWarnings(room: Room): FeatureWarning[] {
  const off = new Set(room.dismissedChecks);
  return validateFeatures(room).filter((w) => !off.has(warningKey(w)));
}

/** Everything worth a look in the room, split into what's showing and what's been dismissed. */
export function roomNotices(room: Room): { showing: Notice[]; dismissed: Notice[] } {
  const off = new Set(room.dismissedChecks);
  const showing: Notice[] = [];
  const dismissed: Notice[] = [];
  const seen = new Set<string>();
  const add = (n: Notice, isOff: boolean) => {
    if (seen.has(n.key)) return;
    seen.add(n.key);
    (isOff ? dismissed : showing).push(n);
  };
  for (const w of validateFeatures(room)) {
    const key = warningKey(w);
    add({ key, severity: w.severity, message: w.message, target: { kind: "feature", id: w.featureId } }, off.has(key));
  }
  for (const i of analyseLayout(room)) {
    add({ key: issueKey(i), severity: i.severity, message: i.message, target: { kind: "furniture", id: i.ids[0] } }, issueOff(off, i));
  }
  return { showing, dismissed };
}

/** The room's saved dismissals with these notices dismissed too. */
export const withDismissed = (room: Room, notices: Notice[]) => [...new Set([...(room.dismissedChecks ?? []), ...notices.map((n) => n.key)])];

/** The room's saved dismissals with one notice showing again. */
export const withRestored = (room: Room, n: Notice) => {
  const older = n.key.split("@")[0];
  // an older dismissal covered every door or window: keep the others it covers dismissed
  const others = room.dismissedChecks?.includes(older) ? roomNotices(room).dismissed.map((d) => d.key).filter((k) => k.startsWith(`${older}@`)) : [];
  return [...new Set([...(room.dismissedChecks ?? []), ...others])].filter((k) => k !== n.key && k !== older);
};

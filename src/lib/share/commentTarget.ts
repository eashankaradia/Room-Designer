import { FEATURE_META } from "../defaults";
import { designContent } from "../designs";
import { CATEGORY_META, typeName } from "../furniture/catalog";
import { featureDepth, wallFrame, wallToPlan } from "../geometry/room";
import { wallById, wallName } from "../geometry/shape";
import type { Room } from "../types";
import type { Selection } from "../store/uiStore";
import type { CommentTarget, RoomComment } from "./comments";

const lower = (l: string) => (/^[A-Z][a-z]/.test(l) ? l[0].toLowerCase() + l.slice(1) : l);

/** What's selected, as something to comment on. */
export function targetOf(selection: Selection): CommentTarget {
  if (!selection || selection.kind === "room") return { kind: "room", id: null };
  return selection.kind === "wall" ? { kind: "wall", id: selection.wall } : { kind: selection.kind, id: selection.id };
}

export function selectionOf(t: CommentTarget): Selection {
  if (t.kind === "room" || !t.id) return null;
  return t.kind === "wall" ? { kind: "wall", wall: t.id } : { kind: t.kind, id: t.id };
}

/** The furniture of the design a comment was left on (the one on screen if that design has gone). */
const furnitureIn = (room: Room, designId: string | null) => ((designId && designContent(room, designId)) || room).furniture;

/** "the sofa", "the north wall", "the room"; null when it isn't there any more. */
export function targetName(room: Room, t: CommentTarget, designId: string | null = null): string | null {
  if (t.kind === "room") return room.kind === "garden" ? "the garden" : "the room";
  if (t.kind === "wall") return wallById(room, t.id!) ? `the ${lower(wallName(room, t.id!))}` : null;
  if (t.kind === "feature") {
    const f = room.features.find((x) => x.id === t.id);
    return f ? `the ${lower(FEATURE_META[f.type].label)}` : null;
  }
  const p = furnitureIn(room, designId).find((x) => x.id === t.id);
  return p ? `the ${CATEGORY_META[p.category].label === "Home item" ? lower(p.name) : typeName(p.category)}` : null;
}

export interface CommentPin {
  key: string;
  target: CommentTarget;
  count: number;
  /** Room centimetres. */
  at: [number, number, number];
}

/** Where to mark comments in the room: one pin for each thing commented on in the design on screen. */
export function commentPins(room: Room, comments: RoomComment[]): CommentPin[] {
  const pins = new Map<string, CommentPin>();
  for (const c of comments) {
    if (c.roomId !== room.id || c.target.kind === "room") continue;
    // furniture belongs to one design; walls, doors and windows are in all of them
    if (c.target.kind === "furniture" && c.designId && c.designId !== room.activeDesignId) continue;
    const key = `${c.target.kind}:${c.target.id}`;
    const have = pins.get(key);
    if (have) {
      have.count++;
      continue;
    }
    const at = spotOf(room, c.target);
    if (at) pins.set(key, { key, target: c.target, count: 1, at });
  }
  return [...pins.values()];
}

function spotOf(room: Room, t: CommentTarget): [number, number, number] | null {
  if (t.kind === "furniture") {
    const p = room.furniture.find((x) => x.id === t.id);
    return p ? [p.xCm, p.elevationCm + p.heightCm + 12, p.zCm] : null;
  }
  const f = t.kind === "feature" ? room.features.find((x) => x.id === t.id) : undefined;
  const wall = t.kind === "wall" ? t.id! : f?.wall;
  if (!wall || !wallById(room, wall)) return null;
  const frame = wallFrame(room, wall);
  const { x, z } = wallToPlan(frame, f ? f.offsetCm + f.widthCm / 2 : frame.length / 2, f ? Math.max(4, featureDepth(f)) : 4);
  return [x, f ? f.elevationCm + f.heightCm / 2 : room.ceilingHeightCm * 0.6, z];
}

/** "just now", "5 min ago", "3 hours ago", then the date. */
export function whenSaid(at: string, now = Date.now()): string {
  const min = Math.floor((now - new Date(at).getTime()) / 60000);
  if (min < 1) return "just now";
  if (min < 60) return `${min} min ago`;
  const h = Math.floor(min / 60);
  if (h < 24) return h === 1 ? "an hour ago" : `${h} hours ago`;
  return new Date(at).toLocaleDateString(undefined, { day: "numeric", month: "short", ...(now - new Date(at).getTime() > 300 * 86400000 ? { year: "numeric" } : {}) });
}

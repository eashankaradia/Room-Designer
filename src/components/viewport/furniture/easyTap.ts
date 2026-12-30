import * as THREE from "three";
import { CM_PER_UNIT } from "@/lib/units";

/** A fingertip reaches this far from the middle of what it means to tap (px). */
const REACH_PX = 22;

export interface EasyHit extends THREE.Intersection {
  /** Hit near a small piece, not on it: how far off its middle (m). */
  near?: number;
}

const box = new THREE.Box3();
const ray = new THREE.Ray();
const back = new THREE.Matrix4();
const mid = new THREE.Vector3();
const at = new THREE.Vector3();

/**
 * Makes a small piece (a candle, a lamp across the room) as easy to tap as a
 * button: its group also catches taps that land close by. For `raycast` on the
 * piece's group, whose origin is the middle of its foot.
 */
export function easyRaycast(group: THREE.Group, size: { widthCm: number; heightCm: number; depthCm: number }, heightPx: number, cmPerPixel: (at: THREE.Vector3) => number, raycaster: THREE.Raycaster, hits: THREE.Intersection[]) {
  if (!heightPx || group.userData.cutParts?.length) return;
  mid.set(0, size.heightCm / 2, 0).applyMatrix4(group.matrixWorld);
  const reach = REACH_PX * cmPerPixel(mid);
  const [w, h, d] = [size.widthCm / 2, size.heightCm / 2, size.depthCm / 2];
  // big enough already
  if (w >= reach && h >= reach) return;
  const [x, y, z] = [Math.max(w, reach), Math.max(h, reach), Math.max(d, reach)];
  box.min.set(-x, h - y, -z);
  box.max.set(x, h + y, z);
  ray.copy(raycaster.ray).applyMatrix4(back.copy(group.matrixWorld).invert());
  if (!ray.intersectsBox(box)) return;
  const along = Math.max(0, raycaster.ray.direction.dot(at.copy(mid).sub(raycaster.ray.origin)));
  const point = raycaster.ray.at(along, new THREE.Vector3());
  // a little nearer than it is, so the table it stands on doesn't get the tap; what stands well in front of it does
  hits.push({ distance: Math.max(0, along - reach / CM_PER_UNIT), point, object: group, near: point.distanceTo(mid) } as EasyHit);
}

const NAME = /^furniture-(.+)$/;
function pieceOf(o: THREE.Object3D | null): string | null {
  for (; o; o = o.parent) {
    const id = NAME.exec(o.name)?.[1];
    if (id) return id;
  }
  return null;
}

/** Of everything under a tap (nearest first), the piece it was meant for and the height it was hit at, in the scene. */
export function meant(hits: EasyHit[], hasSwitch: (id: string) => boolean): { id: string; y: number | null } | null {
  const first = hits[0];
  if (!first) return null;
  const on = hits.find((h) => h.near === undefined);
  const id = on && pieceOf(on.object);
  // right on something with a switch, or on something in front of everything else
  if (id && (first.near === undefined || hasSwitch(id))) return { id, y: on.point.y };
  const upTo = on ? hits.indexOf(on) : hits.length;
  const close = hits.slice(0, upTo).reduce<EasyHit | null>((best, h) => (!best || h.near! < best.near! ? h : best), null);
  const nearId = close && pieceOf(close.object);
  return nearId ? { id: nearId, y: null } : null;
}

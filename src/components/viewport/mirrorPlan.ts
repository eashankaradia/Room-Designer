import * as THREE from "three";

/* The parts of mirrorPass that need no canvas: what changed, which mirrors share a picture, and when to draw it. */

let stamp = 0;
/** Something in the scene changed: mirrors must draw what they show again (see mirrorPass). */
export const stirMirrors = () => void (stamp += 1);
export const mirrorsStirred = () => stamp;

const _p = new THREE.Vector3();
const _n = new THREE.Vector3();

/** The plane a glass lies in, to the millimetre. */
export function planeKey(glass: THREE.Object3D): string {
  _p.setFromMatrixPosition(glass.matrixWorld);
  _n.setFromMatrixColumn(glass.matrixWorld, 2).normalize();
  // + 0 turns -0 into 0
  return [_n.x, _n.y, _n.z, _n.dot(_p)].map((v) => Math.round(v * 1000) + 0).join();
}

/**
 * What to do with a picture in this frame. Only one is drawn per frame, so
 * however many mirrors a room has a frame costs the room and one reflection:
 * the others keep the picture they have, a frame or two behind.
 */
export function planPicture(
  p: { drawn: boolean; full: boolean; fresh: boolean; next: boolean },
  c: { still: boolean; taken: boolean; turn: boolean },
): "keep" | "quick" | "full" {
  if (!p.drawn) return c.still ? "full" : "quick";
  if (c.taken) return "keep";
  if (!c.still) return !p.fresh && p.next ? "quick" : "keep";
  // all done: still draw one now and then, in case something in it finished loading without saying so
  return p.fresh && p.full && !c.turn ? "keep" : "full";
}

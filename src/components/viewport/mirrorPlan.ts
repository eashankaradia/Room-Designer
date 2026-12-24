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

/** What to do with a picture in this frame. */
export function planPicture(p: { drawn: boolean; full: boolean; fresh: boolean }, c: { still: boolean; fullTaken: boolean; turn: boolean }): "keep" | "quick" | "full" {
  if (!p.drawn || !p.fresh || !c.still) return "quick";
  if (c.fullTaken) return "keep";
  // all done: still draw one now and then, in case something in it finished loading without saying so
  return p.full && !c.turn ? "keep" : "full";
}

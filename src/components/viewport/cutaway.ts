import type * as THREE from "three";

/**
 * Walls (and everything on them) that are cut away or hidden by hand are only
 * hidden from the camera: a mirror still sees them. Code that hides an object
 * because of a cut-away records it here, and each mirror shows these objects
 * again (and hides the short wall stubs drawn in their place) while it draws
 * its reflection.
 */
const hidden = new Set<THREE.Object3D>();
const stubs = new Set<THREE.Object3D>();

/** Record whether `obj` is hidden by a cut-away right now. */
export function markCutaway(obj: THREE.Object3D | null, isHidden: boolean) {
  if (!obj) return;
  if (isHidden) hidden.add(obj);
  else hidden.delete(obj);
}

/** Record the stand-in stub drawn where a wall is cut away (hidden again in reflections). */
export function markStub(obj: THREE.Object3D | null, shown: boolean) {
  if (!obj) return;
  if (shown) stubs.add(obj);
  else stubs.delete(obj);
}

/** Forget an object that is unmounting. */
export function forgetCutaway(obj: THREE.Object3D | null) {
  if (!obj) return;
  hidden.delete(obj);
  stubs.delete(obj);
}

/** Run `draw` with every cut-away object shown and every stub hidden, then put them back. */
export function withCutawayShown(draw: () => void) {
  if (hidden.size === 0 && stubs.size === 0) return draw();
  const shown: THREE.Object3D[] = [];
  const unstubbed: THREE.Object3D[] = [];
  for (const o of hidden) {
    if (!o.parent) {
      hidden.delete(o);
      continue;
    }
    if (!o.visible) {
      o.visible = true;
      shown.push(o);
    }
  }
  for (const o of stubs) {
    if (!o.parent) {
      stubs.delete(o);
      continue;
    }
    if (o.visible) {
      o.visible = false;
      unstubbed.push(o);
    }
  }
  try {
    draw();
  } finally {
    for (const o of shown) o.visible = false;
    for (const o of unstubbed) o.visible = true;
  }
}

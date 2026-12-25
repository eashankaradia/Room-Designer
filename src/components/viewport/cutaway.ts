import type * as THREE from "three";
import { touchShadows } from "./redraw";

/** Layer only the sun's shadow camera sees: things on it cast shadows but are never drawn or clicked. */
export const SHADOW_ONLY_LAYER = 2;

/** Layer nothing looks at: things on it are not drawn, cast no shadow and can't be clicked. */
const AWAY_LAYER = 3;

/**
 * Put everything of a room out of sight, or back, except its lights: their number must stay
 * the same (see cutAway). Safe to call every frame, which also catches models that load meanwhile.
 */
export function putAway(obj: THREE.Object3D, away: boolean) {
  const from = away ? 0 : AWAY_LAYER;
  const to = away ? AWAY_LAYER : 0;
  obj.traverse((o) => {
    if (!(o as THREE.Light).isLight && o.layers.mask === 1 << from) o.layers.set(to);
  });
}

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
  // what is out of view casts no shadow, so the sun's shadows need drawing again
  if (isHidden !== hidden.has(obj)) touchShadows();
  if (isHidden) hidden.add(obj);
  else hidden.delete(obj);
}

const holdsLight = (o: THREE.Object3D): boolean => (o as THREE.Light).isLight === true || o.children.some(holdsLight);

/** Hide what is drawn of `obj`, but not the lights in it. */
function hideDrawn(obj: THREE.Object3D, parts: THREE.Object3D[]) {
  for (const c of obj.children) {
    if ((c as THREE.Light).isLight) continue;
    // a light's own holder stays; the shade and stand beside it go
    if (!(c as THREE.Mesh).isMesh && holdsLight(c)) hideDrawn(c, parts);
    else if (c.visible) {
      c.visible = false;
      parts.push(c);
      markCutaway(c, true);
    }
  }
}

/**
 * Hide a piece along with the wall behind it. A lamp, TV or mirror leaves its
 * light on: the room stays lit the same as you turn it, and the number of
 * lights doesn't change. When it does, every shader in the room is built
 * again, which froze a phone in the middle of a turn.
 */
export function cutAway(obj: THREE.Object3D, isHidden: boolean) {
  const parts: THREE.Object3D[] = (obj.userData.cutParts ??= []);
  if (isHidden) {
    const lit = holdsLight(obj);
    obj.visible = lit;
    markCutaway(obj, !lit);
    if (lit) hideDrawn(obj, parts);
    return;
  }
  obj.visible = true;
  markCutaway(obj, false);
  for (const c of parts) {
    c.visible = true;
    markCutaway(c, false);
  }
  parts.length = 0;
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

/**
 * Hide something from view but leave its shadow: outdoors, a fence you look
 * over still shades the lawn behind it.
 */
export function hideButKeepShadow(obj: THREE.Object3D | null, isHidden: boolean) {
  if (!obj) return;
  // nothing to do while it's in view and was already
  if (!isHidden && !obj.userData.shadowOnly) return;
  obj.userData.shadowOnly = isHidden;
  obj.traverse((o) => o.layers.set(isHidden ? SHADOW_ONLY_LAYER : 0));
}

import type * as THREE from "three";
import { events as createPointerEvents } from "@react-three/fiber";
import type { RootStore } from "@react-three/fiber";
import { walker } from "@/lib/store/walkStore";

/** Is the object drawn right now: it and every parent visible? */
export function drawn(object: THREE.Object3D | null) {
  for (let o = object; o; o = o.parent) if (!o.visible) return false;
  return true;
}

/**
 * Pointer events that only reach what's on screen. three.js raycasts hidden
 * objects too, so a wall cut away for the view (and the doors, windows and
 * pieces on it) would still catch clicks meant for the room behind it.
 */
export function visiblePointerEvents(store: RootStore) {
  const base = createPointerEvents(store);
  const handlers = base.handlers && {
    ...base.handlers,
    // Working out what is under the finger means testing the whole room, for every movement. While turning or panning
    // the view nothing needs it: only a hovering mouse does, or a piece being dragged (which holds the pointer).
    onPointerMove: (event: Event) => {
      const e = event as PointerEvent;
      // on a walk WalkHands looks out for what is under the mouse
      if (walker.tap && !store.getState().internal.capturedMap.has(e.pointerId)) return;
      const turning = e.pointerType === "touch" || e.buttons !== 0;
      if (turning && !store.getState().internal.capturedMap.has(e.pointerId)) return;
      base.handlers!.onPointerMove(event);
    },
    // and works the lights, doors and curtains; anything else is picked out as usual
    onClick: (event: Event) => {
      if (walker.tap?.(event as MouseEvent)) return;
      base.handlers!.onClick(event);
    },
  };
  return { ...base, handlers, filter: (hits: THREE.Intersection[]) => hits.filter((h) => drawn(h.object)) };
}

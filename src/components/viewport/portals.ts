import * as THREE from "three";

/*
 * What is seen through doorways and windows is a scene of its own, drawn for
 * the main view into a picture the size of the screen. Anyone drawing the room
 * from another angle needs that picture drawn again from there.
 */

/** Name of the panes in the openings stairs go through. */
export const STAIR_PANE = "stair-pane";

/** drei's portal material: the picture, and the size of what it is shown on. */
type PaneMaterial = THREE.ShaderMaterial & { map: THREE.Texture | null; resolution: THREE.Vector2 };

export interface Portal {
  /** The pane it is seen through, in the room. */
  pane: React.RefObject<THREE.Mesh | null>;
  inside: THREE.Scene;
  /** Show every pane that could be seen by turning, not only those in the main view. */
  widen?: (camera: THREE.Camera) => void;
}

const portals = new Set<Portal>();
export function addPortal(p: Portal) {
  portals.add(p);
  return () => void portals.delete(p);
}

const _frustum = new THREE.Frustum();
const _m = new THREE.Matrix4();

const within = (o: THREE.Object3D, root: THREE.Object3D) => {
  let shown = true;
  let top: THREE.Object3D = o;
  for (; top.parent; top = top.parent) shown &&= top.visible;
  return shown && top === root;
};

/** The scene seen through a pane, if it is one. */
export const insideOf = (pane: THREE.Object3D): THREE.Scene | undefined => [...portals].find((p) => p.pane.current === pane)?.inside;

/** Pictures through the panes of a scene, for a camera beside the main one. */
export class PortalPictures {
  private readonly targets = new Map<Portal, THREE.WebGLRenderTarget>();

  /** Draw what each pane in this camera's view shows, then the room with those in place. */
  draw(gl: THREE.WebGLRenderer, root: THREE.Scene, camera: THREE.Camera, width: number, height: number, render: (scene: THREE.Scene, linear: boolean) => void, target: THREE.WebGLRenderTarget) {
    _frustum.setFromProjectionMatrix(_m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const restore: (() => void)[] = [];
    for (const [p, t] of this.targets)
      if (!portals.has(p)) {
        t.dispose();
        this.targets.delete(p);
      }
    for (const p of portals) {
      p.widen?.(camera);
      const pane = p.pane.current;
      const material = pane?.material as PaneMaterial | undefined;
      if (!pane || !material?.resolution || !within(pane, root) || !_frustum.intersectsObject(pane)) continue;
      let t = this.targets.get(p);
      // the same kind of picture as the main view's, so no new shaders are needed
      if (!t) this.targets.set(p, (t = new THREE.WebGLRenderTarget(width, height, { type: THREE.HalfFloatType })));
      if (t.width !== width || t.height !== height) t.setSize(width, height);
      gl.setRenderTarget(t);
      render(p.inside, true);
      const { map } = material;
      const size = material.resolution.clone();
      material.map = t.texture;
      material.resolution.set(width, height);
      restore.push(() => {
        material.map = map;
        material.resolution.copy(size);
      });
    }
    gl.setRenderTarget(target);
    render(root, false);
    restore.forEach((f) => f());
  }

  dispose() {
    this.targets.forEach((t) => t.dispose());
    this.targets.clear();
  }
}

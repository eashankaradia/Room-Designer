import * as THREE from "three";
import type { RootState } from "@react-three/fiber";
import { SIGHT } from "@/lib/walk";
import { useWalkStore, walker } from "@/lib/store/walkStore";
import { drawAside, snapshotAside } from "./mirrorPass";
import { mirrorsStirred } from "./mirrorPlan";
import { PortalPictures } from "./portals";

/*
 * Everything you can see without moving your head, laid out in one picture
 * over the walk: 200 degrees across, in true proportion, where the main view
 * shows perhaps 40 on a phone. No flat picture can hold that much, so it is
 * taken as three (ahead, and round to each side) and laid out by angle: as far
 * across the picture is as far round from straight ahead.
 *
 * To stay light one of the three is drawn in each frame, and they are shown
 * once all three are there, so it follows a frame or three behind as you move.
 * Once you are still, and nothing in the room changes, none is drawn.
 */

const RAD = Math.PI / 180;
/** Each picture covers a third of the way across, and a little over. */
const EACH = (2 * SIGHT.side) / 3;
const HALF = Math.tan((EACH / 2 + 1) * RAD);
const upAt = (side: number, most: number) => Math.tan(most * RAD * Math.sqrt(Math.max(0, 1 - (side / SIGHT.side) ** 2)));
/** How far up or down (as a tangent) one of the three has to reach for what is in sight. */
function reach(middle: number, most: number) {
  let far = 0;
  for (let a = -EACH / 2; a <= EACH / 2; a += EACH / 20) far = Math.max(far, upAt(middle + a, most) / Math.cos(a * RAD));
  return far * 1.03;
}
const MIDDLES = [-EACH, 0, EACH];
const UP = MIDDLES.map((m) => reach(m, SIGHT.up));
const DOWN = MIDDLES.map((m) => reach(m, SIGHT.down));

/** Drawn a little larger than shown, which smooths edges. */
const FINER = 1.4;

const newTarget = () => {
  const t = new THREE.WebGLRenderTarget(64, 64, { type: THREE.UnsignedByteType, colorSpace: THREE.SRGBColorSpace });
  // three.js's word for "this stands in for the screen": the same colours, and so the same shaders (see mirrorPass)
  (t as unknown as { isXRRenderTarget: boolean }).isXRRenderTarget = true;
  return t;
};

const SHADER = {
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = vec4(position.xy, 0.0, 1.0);
    }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D toLeft;
    uniform sampler2D toFront;
    uniform sampler2D toRight;
    uniform vec3 up;
    uniform vec3 down;
    uniform vec2 inView;
    varying vec2 vUv;
    const float RAD = ${RAD};
    vec2 place(float side, float rise, float middle, float u, float d) {
      float a = (side - middle) * RAD;
      return vec2(0.5 + 0.5 * tan(a) / ${HALF.toFixed(6)}, (tan(rise * RAD) / cos(a) + d) / (u + d));
    }
    void main() {
      float side = mix(-${SIGHT.side.toFixed(1)}, ${SIGHT.side.toFixed(1)}, vUv.x);
      float rise = mix(-${SIGHT.down.toFixed(1)}, ${SIGHT.up.toFixed(1)}, vUv.y);
      vec3 c;
      if (side < -${(EACH / 2).toFixed(6)}) c = texture2D(toLeft, place(side, rise, -${EACH.toFixed(6)}, up.x, down.x)).rgb;
      else if (side < ${(EACH / 2).toFixed(6)}) c = texture2D(toFront, place(side, rise, 0.0, up.y, down.y)).rgb;
      else c = texture2D(toRight, place(side, rise, ${EACH.toFixed(6)}, up.z, down.z)).rgb;
      // out of sight
      vec2 e = vec2(side / ${SIGHT.side.toFixed(1)}, rise / (rise > 0.0 ? ${SIGHT.up.toFixed(1)} : ${SIGHT.down.toFixed(1)}));
      c = mix(c, vec3(0.09, 0.085, 0.08), smoothstep(0.96, 1.0, length(e)));
      // the edge of the main view
      float front = cos(rise * RAD) * cos(side * RAD);
      vec2 n = abs(vec2(cos(rise * RAD) * sin(side * RAD), sin(rise * RAD)) / max(front, 0.001)) / inView;
      float m = max(n.x, n.y);
      float line = front > 0.2 && length(e) < 0.97 ? 1.0 - smoothstep(0.8, 1.8, abs(m - 1.0) / max(fwidth(m), 0.0001)) : 0.0;
      gl_FragColor = vec4(mix(c, vec3(1.0), line * 0.9), 1.0);
    }`,
};

export class SideVision {
  /** The three being drawn, and the three on show. */
  private next = [newTarget(), newTarget(), newTarget()];
  private shown = [newTarget(), newTarget(), newTarget()];
  private readonly portals = new PortalPictures();
  private readonly camera = new THREE.PerspectiveCamera();
  /** Which of the three comes next, and whether there is anything to show yet. */
  private at = 0;
  private ready = false;
  /** Where the three being drawn, and the last three drawn, were seen from, and after which change. */
  private readonly from = new THREE.Matrix4();
  private stamp = -1;
  private seen = -1;
  private done: { view: THREE.Matrix4; stamp: number; size: string } | null = null;
  private readonly quad: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly stage = new THREE.Scene();

  constructor() {
    const material = new THREE.ShaderMaterial({
      ...SHADER,
      uniforms: { toLeft: { value: null }, toFront: { value: null }, toRight: { value: null }, up: { value: new THREE.Vector3(...UP) }, down: { value: new THREE.Vector3(...DOWN) }, inView: { value: new THREE.Vector2(1, 1) } },
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
    this.quad.frustumCulled = false;
    this.stage.add(this.quad);
  }

  /** Call straight after the main view has been drawn: goes over it, in the box the page keeps for it. */
  draw({ gl, scene, camera, invalidate }: RootState) {
    const box = walker.sideBox;
    if (!box || useWalkStore.getState().sideVision === "folded" || !(camera instanceof THREE.PerspectiveCamera)) return;
    const page = gl.domElement.getBoundingClientRect();
    const b = box.getBoundingClientRect();
    if (b.width < 20) return;
    const width = b.width * gl.getPixelRatio() * FINER;
    // dots for each degree straight ahead, where the picture is densest
    const dots = width / (2 * SIGHT.side) / RAD;
    const size = `${Math.round(width)}`;
    const elsewhere = !this.done || this.done.size !== size || !this.done.view.equals(camera.matrixWorld);
    const stale = elsewhere || this.done?.stamp !== mirrorsStirred();
    // people walking about ask for their own pictures, fewer than the screen can show: go along with those
    const busy = this.seen !== mirrorsStirred();
    this.seen = mirrorsStirred();
    if (stale || this.at > 0) {
      if (this.at === 0) {
        this.from.copy(camera.matrixWorld);
        this.stamp = mirrorsStirred();
      }
      this.picture(gl, scene, camera, dots);
      this.at += 1;
      if (this.at === 3) {
        [this.next, this.shown] = [this.shown, this.next];
        this.at = 0;
        this.ready = true;
        this.done = { view: this.from.clone(), stamp: this.stamp, size };
        // a mirror off to the side that has never been looked at: see what is in it, and draw again
        if (this.stamp === mirrorsStirred() && this.done.view.equals(camera.matrixWorld) && snapshotAside(gl, scene, camera)) this.done = null;
      }
      if (elsewhere || !busy) invalidate();
    }
    if (this.ready) this.show(gl, camera, b.left - page.left, page.bottom - b.bottom, b.width, b.height);
  }

  private picture(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, dots: number) {
    const i = this.at;
    const c = this.camera;
    this.from.decompose(c.position, c.quaternion, c.scale);
    c.rotateY(-MIDDLES[i] * RAD);
    c.updateMatrixWorld();
    const { near, far } = camera;
    c.projectionMatrix.makePerspective(-HALF * near, HALF * near, UP[i] * near, -DOWN[i] * near, near, far);
    c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
    const most = Math.min(2048, gl.capabilities.maxTextureSize);
    const w = Math.min(most, Math.max(32, Math.round(2 * HALF * dots)));
    const h = Math.min(most, Math.max(32, Math.round((UP[i] + DOWN[i]) * dots)));
    const target = this.next[i];
    if (target.width !== w || target.height !== h) target.setSize(w, h);
    const before = { target: gl.getRenderTarget(), shadows: gl.shadowMap.autoUpdate };
    // the shadows are the main view's
    gl.shadowMap.autoUpdate = false;
    this.portals.draw(gl, scene, c, w, h, (s, linear) => drawAside(gl, s, c, linear), target);
    gl.shadowMap.autoUpdate = before.shadows;
    gl.setRenderTarget(before.target);
  }

  private show(gl: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera, x: number, y: number, w: number, h: number) {
    const u = this.quad.material.uniforms;
    [u.toLeft.value, u.toFront.value, u.toRight.value] = this.shown.map((t) => t.texture);
    const tall = Math.tan((camera.fov * RAD) / 2);
    u.inView.value.set(tall * camera.aspect, tall);
    const clear = gl.autoClear;
    const view = gl.getViewport(new THREE.Vector4());
    gl.autoClear = false;
    gl.setViewport(x, y, w, h);
    gl.render(this.stage, this.flat);
    gl.setViewport(view);
    gl.autoClear = clear;
  }

  dispose() {
    [...this.next, ...this.shown].forEach((t) => t.dispose());
    this.portals.dispose();
    this.quad.geometry.dispose();
    this.quad.material.dispose();
  }
}

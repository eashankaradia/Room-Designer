import * as THREE from "three";

/**
 * A soft line round the thing you point at on a walk. The thing's own meshes
 * are drawn once more in plain white into a small picture, and a line is drawn
 * over the screen wherever that picture has an edge. Nothing is added to the
 * room's scene, so no shader of the room is ever built again for it.
 */

const VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }`;
const FRAGMENT = /* glsl */ `
  uniform sampler2D shape;
  uniform vec2 dot1;
  uniform vec3 line;
  uniform float strength;
  varying vec2 vUv;
  float ring(float r) {
    float most = 0.0;
    for (int i = 0; i < 12; i++) {
      float a = float(i) * 0.5235988;
      most = max(most, texture2D(shape, vUv + vec2(cos(a), sin(a)) * r * dot1).r);
    }
    return most;
  }
  void main() {
    float in01 = texture2D(shape, vUv).r;
    float near = ring(1.6) * (1.0 - in01);
    float far = ring(3.6) * (1.0 - in01);
    // a light line with a dark one outside it shows on pale walls and dark ones
    float a = max(near * 0.95, far * 0.3);
    vec3 c = mix(vec3(0.1, 0.08, 0.06), line, near);
    // and the thing itself a touch lighter
    gl_FragColor = in01 > 0.5 ? vec4(line, 0.05 * strength) : vec4(c, a * strength);
  }`;

// drawn straight to the screen, so the colours are the screen's own
const HOVER = new THREE.Color("#ffffff");
const PICKED = new THREE.Color("#ffcf96").convertLinearToSRGB();
const FADE_MS = 140;

export class Outline {
  private readonly target = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
  private readonly white = new THREE.MeshBasicMaterial({ color: "#ffffff", side: THREE.DoubleSide, depthTest: false, depthWrite: false, toneMapped: false });
  private readonly shapes = new THREE.Scene();
  private readonly stage = new THREE.Scene();
  private readonly flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly quad: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  /** Stand-ins that borrow the geometry of what is outlined, used again from picture to picture. */
  private readonly plain: THREE.Mesh[] = [];
  private readonly many: THREE.InstancedMesh[] = [];
  private key = "";
  private since = 0;

  constructor() {
    this.shapes.matrixWorldAutoUpdate = false;
    const material = new THREE.ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      uniforms: { shape: { value: this.target.texture }, dot1: { value: new THREE.Vector2() }, line: { value: HOVER }, strength: { value: 0 } },
      transparent: true,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
    this.quad.frustumCulled = false;
    this.stage.add(this.quad);
  }

  /** Draw a line round `thing`, over the picture just drawn. True while it is still coming up. */
  draw(gl: THREE.WebGLRenderer, camera: THREE.Camera, thing: THREE.Object3D, key: string, picked: boolean): boolean {
    if (key !== this.key) {
      this.key = key;
      this.since = performance.now();
    }
    this.gather(thing);
    if (!this.shapes.children.length) return false;
    const strength = Math.min(1, (performance.now() - this.since) / FADE_MS + 0.15);
    const size = gl.getSize(new THREE.Vector2());
    // one dot of it to one of the page's: fine enough for a line, and cheap
    const [w, h] = [Math.max(1, Math.round(size.x)), Math.max(1, Math.round(size.y))];
    if (this.target.width !== w || this.target.height !== h) this.target.setSize(w, h);
    const before = { target: gl.getRenderTarget(), clear: gl.autoClear, alpha: gl.getClearAlpha(), colour: gl.getClearColor(new THREE.Color()), shadows: gl.shadowMap.autoUpdate };
    gl.shadowMap.autoUpdate = false;
    gl.autoClear = true;
    gl.setClearColor(0x000000, 0);
    gl.setRenderTarget(this.target);
    gl.render(this.shapes, camera);
    gl.setRenderTarget(before.target);
    gl.setClearColor(before.colour, before.alpha);
    const u = this.quad.material.uniforms;
    u.dot1.value.set(1 / w, 1 / h);
    u.line.value = picked ? PICKED : HOVER;
    u.strength.value = strength * (picked ? 1 : 0.85);
    gl.autoClear = false;
    gl.render(this.stage, this.flat);
    gl.autoClear = before.clear;
    gl.shadowMap.autoUpdate = before.shadows;
    this.shapes.clear();
    return strength < 1;
  }

  /** Nothing pointed at: the next line fades in from nothing. */
  rest() {
    this.key = "";
  }

  private gather(thing: THREE.Object3D) {
    this.shapes.clear();
    let one = 0;
    let lots = 0;
    thing.traverseVisible((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || !m.geometry) return;
      const mat = Array.isArray(m.material) ? m.material[0] : m.material;
      // flames, glows and panes that are all but clear have no outline of their own
      if (!mat || !mat.visible || (mat as THREE.ShaderMaterial).isShaderMaterial || (mat.transparent && mat.opacity < 0.05)) return;
      const inst = o as THREE.InstancedMesh;
      let to: THREE.Mesh;
      if (inst.isInstancedMesh) {
        const x = (this.many[lots++] ??= stand(new THREE.InstancedMesh(inst.geometry, this.white, 0)));
        x.instanceMatrix = inst.instanceMatrix;
        x.count = inst.count;
        to = x;
      } else to = this.plain[one++] ??= stand(new THREE.Mesh(m.geometry, this.white));
      to.geometry = m.geometry;
      to.matrixWorld.copy(m.matrixWorld);
      this.shapes.add(to);
    });
  }

  dispose() {
    this.shapes.clear();
    this.target.dispose();
    this.white.dispose();
    this.quad.geometry.dispose();
    this.quad.material.dispose();
  }
}

function stand<T extends THREE.Mesh>(m: T): T {
  m.matrixAutoUpdate = false;
  m.matrixWorldAutoUpdate = false;
  m.frustumCulled = false;
  return m;
}

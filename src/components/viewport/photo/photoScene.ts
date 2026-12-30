import * as THREE from "three";
import type { Room } from "@/lib/types";
import { CANDELA_TO_SCENE, kelvinToHex } from "@/lib/lighting";
import { GLASS_T, apertures, daylightSetup, windowLuminance, type SkyKind } from "@/lib/realisticLight";
import { floorMaterial } from "@/lib/materials/floors";
import { wallFrame } from "@/lib/geometry/room";
import { STAIR_PANE, insideOf } from "../portals";
import { withCutawayShown } from "../cutaway";
import { OUTDOOR_GROUND } from "../lightingContext";
import { type Axis, longestAxis, shiftAt, softenedBox, unitCm, withSizedUv } from "./photoGeometry";
import { WEAVE_CM, weaveDepth, weaveTexture } from "../furniture/rugSurface";
import { SurfaceStore, drawnRelief } from "./photoTextures";
import { dress, finishOf, flameInPhoto, hintsOf, mirrorMaterial, nextRoom, nightGlass, photoMaterial } from "./photoMaterials";
import { outsideTexture } from "./outside";

/** Below this much sky (lux) the windows are dark and show the room instead of the view. */
const DARK_LUX = 1500;
/**
 * Sunlight, compared with what it really is. In full sun a photographer waits
 * for thin cloud or blends exposures, or the patch on the floor burns out.
 */
const SUN_SHARE = 0.3;
/** How far away the sun is put, and how wide it is (m): the soft edge of light through thin haze. */
const SUN_M = 60;
const SUN_RADIUS_M = 0.55;
/** Share of the light reaching a shade that glows through it. */
const SHADE_LETS_BY = 0.42;
const BULB_CM = 3;

const LAMP_NEAR_M = 1.2;

/** What the photo is taken of: a copy of the room for the ray tracer, which can be thrown away afterwards. */
export interface PhotoScene {
  scene: THREE.Scene;
  dispose: () => void;
}

interface Lamp {
  at: THREE.Vector3;
  color: THREE.Color;
  /** Scene candela. */
  intensity: number;
}

/** Everything in view, whatever is cut away on screen: a photo is taken from inside a whole room. */
function seen(root: THREE.Object3D, visit: (o: THREE.Object3D) => void) {
  const walk = (o: THREE.Object3D) => {
    if (o.name === "ceiling") return visit(o);
    if (!o.visible || o.name === OUTDOOR_GROUND || o.name === "realistic-daylight") return;
    // the floor the stairs lead to is right there, not a picture on a pane
    const beyond = o.name === STAIR_PANE ? insideOf(o) : undefined;
    if (beyond) {
      beyond.updateMatrixWorld(true);
      return beyond.children.forEach(walk);
    }
    visit(o);
    o.children.forEach(walk);
  };
  withCutawayShown(() => walk(root));
}

/**
 * Copies the room as it is drawn for editing into one for tracing light through:
 * edges are softened, patterns are laid on at their real size with the grain
 * along each board, windows and bulbs become lights of their real size and
 * strength, and whatever only helps editing is left out.
 */
export async function buildPhotoScene(live: THREE.Scene, room: Room, sky: SkyKind, small = false): Promise<PhotoScene> {
  const scene = new THREE.Scene();
  const made: Array<{ dispose: () => void }> = [];
  const keep = <T extends { dispose: () => void }>(x: T) => (made.push(x), x);
  const setup = daylightSetup(room, room.lighting, sky);
  const dark = setup.skyLux < DARK_LUX;
  const dusk = Math.min(1, room.lighting.daylight / 0.06);

  live.updateMatrixWorld(true);
  const surfaces = keep(new SurfaceStore(small));
  const rugs = new Map<THREE.Material, { map: THREE.Texture; bump: THREE.Texture } | null>();
  {
    const wanted = new Set<string>();
    const loading: Promise<unknown>[] = [];
    seen(live, (o) => {
      for (const m of [(o as THREE.Mesh).material ?? []].flat()) {
        const f = finishOf(m);
        if (f) wanted.add(f);
        const h = hintsOf(m);
        const map = (m as THREE.MeshStandardMaterial).map;
        if (h.pileCm && map && !rugs.has(m)) {
          rugs.set(m, null);
          loading.push(surfaces.rug(map, h.pileCm, h.weave && h.weave !== "pile" ? { heights: weaveTexture(h.weave).image as HTMLCanvasElement, cm: WEAVE_CM } : undefined).then((r) => rugs.set(m, r)));
        }
      }
    });
    await Promise.all([surfaces.load(wanted, room.floorMaterial), ...loading]);
  }

  const mats = new Map<THREE.Material, THREE.MeshPhysicalMaterial>();
  const tiles = new Map<THREE.Material, number>();
  const matOf = (m: THREE.Material, structure: boolean) => {
    let p = mats.get(m);
    if (p) return p;
    mats.set(m, (p = keep(photoMaterial(m))));
    const { floor, tileCm, weave } = hintsOf(m);
    const finish = finishOf(m);
    const s = floor ? surfaces.floor(floor) : finish ? surfaces.finish(finish) : undefined;
    const rug = rugs.get(m);
    if (rug) {
      p.map = rug.map;
      p.bumpMap = rug.bump;
      p.bumpScale = weave && weave !== "pile" ? weaveDepth(weave) : 0.5;
    } else if (s) {
      if (floor) p.color.set(floorMaterial(room.floorMaterial).swatch);
      dress(p, s, floor ? "floor" : finish!);
      // walls, floors and ceilings already carry their size in centimetres
      if (structure) for (const k of ["map", "bumpMap", "roughnessMap"] as const) p[k] = p[k] && keep(repeated(p[k]!, s.tileCm, floor ? floorMaterial(room.floorMaterial).rotation : 0));
      else {
        tiles.set(m, s.tileCm);
        // the weave brings its own relief, at its own scale
        p.normalMap = null;
      }
    } else if (tileCm && !structure) {
      tiles.set(m, tileCm);
      const relief = finish ? drawnRelief(finish) : undefined;
      if (relief) {
        p.bumpMap = p.map;
        p.bumpScale = relief;
      }
    }
    return p;
  };
  const geos = new Map<string, THREE.BufferGeometry>();
  const posed = new Map<THREE.Mesh, THREE.BufferGeometry>();
  const lamps: Lamp[] = [];
  const shades: THREE.Mesh[] = [];

  seen(live, (o) => {
    const light = o as THREE.PointLight & THREE.SpotLight & THREE.RectAreaLight;
    if (light.isLight) return addLamp(light);
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry?.getAttribute("position")) return;
    // things only the sun's shadows see, or nothing does
    if (o.name !== "ceiling" && !(o.layers.mask & 1)) return;
    const source = mesh.material;
    const first = Array.isArray(source) ? source[0] : source;
    if (!first || first.colorWrite === false || first.visible === false || first.depthTest === false) return;

    const structure = o.name.startsWith("wall-") || o.name === "floor" || o.name === "ceiling";
    let material: THREE.Material | THREE.Material[];
    if ((o as { isReflector?: boolean }).isReflector) material = keep(mirrorMaterial());
    else if (hintsOf(first).flame) material = keep(flameInPhoto());
    else if ((first as THREE.ShaderMaterial).isShaderMaterial) {
      // a doorway into the next room; nothing else drawn this way belongs in a photo
      if (!(first as { blur?: number } & THREE.Material).type?.includes("Portal") && (first as unknown as { resolution?: unknown }).resolution === undefined) return;
      material = keep(nextRoom());
    } else if (hintsOf(first).bulb) return;
    else if (hintsOf(first).pane) {
      if (!dark) return;
      material = keep(nightGlass(dusk));
    } else material = Array.isArray(source) ? source.map((m) => matOf(m, structure)) : matOf(source, structure);

    const cm = unitCm(o.matrixWorld);
    if ((o as THREE.SkinnedMesh).isSkinnedMesh) posed.set(mesh, keep(asPosed(o as THREE.SkinnedMesh)));
    const tileCm = tiles.get(first);
    let geometry = posed.get(mesh) ?? mesh.geometry;
    let matrix = o.matrixWorld;
    const inst = o as THREE.InstancedMesh;
    if (!inst.isInstancedMesh) {
      if (!structure) {
        const key = `${geometry.uuid}|${cm.x.toFixed(2)}`;
        let soft = geos.get(key);
        if (!soft) {
          const s = softenedBox(geometry, cm);
          geos.set(key, (soft = s ? keep(s) : geometry));
        }
        geometry = soft;
      }
      if (tileCm) {
        mesh.geometry.computeBoundingBox();
        const size = mesh.geometry.boundingBox!.getSize(new THREE.Vector3()).multiply(cm);
        // no two boards show the same grain
        geometry = keep(withSizedUv(geometry, cm, tileCm, hintsOf(first).grain ?? (mesh.geometry.getAttribute("grain")?.getX(0) as Axis | undefined) ?? longestAxis(size), shiftAt(o.matrixWorld)));
        // relief is measured in centimetres, so the mesh has to be as well
        geometry.scale(cm.x, cm.y, cm.z);
        matrix = o.matrixWorld.clone().scale(new THREE.Vector3(1 / cm.x, 1 / cm.y, 1 / cm.z));
      }
    } else if (tileCm) geometry = keep(withSizedUv(geometry, cm, tileCm, 0, [0, 0]));

    let copy: THREE.Mesh;
    if (inst.isInstancedMesh) {
      const c = new THREE.InstancedMesh(geometry, material, inst.count);
      c.instanceMatrix = inst.instanceMatrix;
      if (inst.instanceColor) c.instanceColor = inst.instanceColor;
      copy = c;
    } else copy = new THREE.Mesh(geometry, material);
    copy.name = o.name;
    copy.matrixAutoUpdate = false;
    copy.matrix.copy(matrix);
    copy.matrixWorld.copy(matrix);
    if (o.name === "ceiling") for (const m of [material].flat()) m.side = THREE.DoubleSide;
    if (hintsOf(first).shade) shades.push(copy);
    scene.add(copy);
  });

  function addLamp(l: THREE.PointLight & THREE.SpotLight & THREE.RectAreaLight) {
    if (!l.userData.bulb || !(l.intensity > 0)) return;
    if (l.isPointLight) {
      lamps.push({ at: new THREE.Vector3().setFromMatrixPosition(l.matrixWorld), color: l.color.clone(), intensity: l.intensity });
      return;
    }
    let copy: THREE.Light;
    if (l.isSpotLight) {
      const s = new THREE.SpotLight(l.color, l.intensity, 0, l.angle, Math.max(l.penumbra, 0.6), 2);
      s.radius = 0.02;
      s.target.position.setFromMatrixPosition(l.target.matrixWorld);
      scene.add(s.target);
      copy = s;
      s.position.setFromMatrixPosition(l.matrixWorld);
    } else {
      const r = new THREE.RectAreaLight(l.color, l.intensity, l.width, l.height);
      l.matrixWorld.decompose(r.position, r.quaternion, new THREE.Vector3());
      copy = r;
    }
    copy.visibleToCameraRays = false;
    scene.add(copy);
  }

  scene.updateMatrixWorld(true);
  lightLamps(scene, lamps, shades, keep);
  addDaylight(scene, room, setup, keep);
  const view = keep(outsideTexture(setup, dark, dusk));
  scene.background = view;
  scene.updateMatrixWorld(true);
  return { scene, dispose: () => made.forEach((x) => x.dispose()) };
}

/** People and other jointed things, frozen as they stand. */
function asPosed(o: THREE.SkinnedMesh) {
  const g = o.geometry.clone();
  const at = g.getAttribute("position");
  const p = new THREE.Vector3();
  const n = new THREE.Vector3();
  const from = g.getAttribute("normal");
  // the normals turn with the bones: working them out afresh would show a seam wherever the pictures have one
  const normal = new Float32Array(at.count * 3);
  for (let i = 0; i < at.count; i++) {
    n.fromBufferAttribute(from, i).multiplyScalar(0.01).add(p.fromBufferAttribute(at, i));
    o.applyBoneTransform(i, n);
    o.applyBoneTransform(i, p);
    at.setXYZ(i, p.x, p.y, p.z);
    n.sub(p).normalize().toArray(normal, i * 3);
  }
  g.setAttribute("normal", new THREE.BufferAttribute(normal, 3));
  // only what is drawn
  if (g.index && g.drawRange.count < g.index.count) {
    g.setIndex(new THREE.BufferAttribute(g.index.array.slice(0, g.drawRange.count), 1));
    g.setDrawRange(0, Infinity);
  }
  return g;
}

/** A texture for surfaces whose coordinates are centimetres. */
function repeated(t: THREE.Texture, tileCm: number, rotation = 0) {
  const c = t.clone();
  c.repeat.set(1 / tileCm, 1 / tileCm);
  c.rotation = rotation;
  c.needsUpdate = true;
  return c;
}

const DIRECTIONS = Array.from({ length: 96 }, (_, i) => {
  const y = 1 - (2 * (i + 0.5)) / 96;
  const a = i * 2.39996;
  const r = Math.sqrt(1 - y * y);
  return new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
});

/** The area (m²) of one side of a mesh. */
function areaM2(mesh: THREE.Mesh) {
  const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry;
  const p = g.getAttribute("position");
  const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  let sum = 0;
  for (let i = 0; i + 2 < p.count; i += 3) {
    a.fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld);
    b.fromBufferAttribute(p, i + 1).applyMatrix4(mesh.matrixWorld);
    c.fromBufferAttribute(p, i + 2).applyMatrix4(mesh.matrixWorld);
    sum += b.sub(a).cross(c.sub(a)).length() / 2;
  }
  return sum;
}

/**
 * Bulbs become small glowing balls, so their shadows are as soft as real ones.
 * A shade round one blocks its light, except for what leaves through the open
 * top and bottom, and glows with a share of what lands on it.
 */
function lightLamps(scene: THREE.Scene, lamps: Lamp[], shades: THREE.Mesh[], keep: <T extends { dispose: () => void }>(x: T) => T) {
  const ball = keep(new THREE.IcosahedronGeometry(BULB_CM / 100, 1));
  const ray = new THREE.Raycaster();
  ray.near = 0.001;
  const glow = new Map<THREE.Mesh, THREE.Color>();
  for (const s of shades) for (const m of [s.material].flat()) (m as THREE.MeshPhysicalMaterial).side = THREE.DoubleSide;
  for (const l of lamps) {
    const L = l.intensity / (Math.PI * (BULB_CM / 100) ** 2);
    const m = keep(new THREE.MeshPhysicalMaterial({ color: "#000000", emissive: l.color, emissiveIntensity: L, roughness: 1 }));
    const bulb = new THREE.Mesh(ball, m);
    bulb.position.copy(l.at);
    scene.add(bulb);
    for (const s of shades) {
      ray.far = LAMP_NEAR_M;
      const caught = DIRECTIONS.filter((d) => (ray.set(l.at, d), ray.intersectObject(s, false).length > 0)).length / DIRECTIONS.length;
      if (!caught) continue;
      const lit = glow.get(s) ?? new THREE.Color(0, 0, 0);
      // light through the fabric leaves evenly from its outside
      const nits = (4 * Math.PI * l.intensity * caught * SHADE_LETS_BY) / (Math.PI * areaM2(s));
      glow.set(s, lit.add(l.color.clone().multiplyScalar(nits)));
    }
  }
  for (const s of shades) {
    const mats = [s.material].flat().map((x) => {
      const m = keep((x as THREE.MeshPhysicalMaterial).clone());
      const c = glow.get(s);
      m.emissiveIntensity = c ? 1 : 0;
      if (c) m.emissive.copy(c).multiply(tint(m.color));
      m.emissiveMap = m.map;
      return m;
    });
    s.material = mats.length === 1 ? mats[0] : mats;
  }
}
/** A shade colours the light through it, more gently than its own paint. */
const tint = (c: THREE.Color) => c.clone().lerp(new THREE.Color(1, 1, 1), 0.35);

/** The sky in every pane of glass, as a panel of light just outside it, and the sun beyond. */
function addDaylight(scene: THREE.Scene, room: Room, setup: ReturnType<typeof daylightSetup>, keep: <T extends { dispose: () => void }>(x: T) => T) {
  void keep;
  const place = new THREE.Matrix4().makeTranslation(-room.lengthCm / 200, 0, -room.widthCm / 200).scale(new THREE.Vector3(0.01, 0.01, 0.01));
  const luminance = windowLuminance(setup.skyLux) * CANDELA_TO_SCENE;
  if (luminance > 0)
    for (const a of apertures(room)) {
      const f = wallFrame(room, a.wall);
      const { x0, x1, y0, y1 } = a.rect;
      const at = new THREE.Vector3((x0 + x1) / 2, (y0 + y1) / 2, -room.wallThicknessCm - 8 - (a.setBackCm ?? 0));
      const m = new THREE.Matrix4().makeTranslation(f.originX, 0, f.originZ).multiply(new THREE.Matrix4().makeRotationY(f.rotationY));
      at.applyMatrix4(m).applyMatrix4(place);
      const l = new THREE.RectAreaLight(kelvinToHex(6200), luminance, (x1 - x0) / 100, (y1 - y0) / 100);
      l.position.copy(at);
      l.rotation.set(0, f.rotationY + Math.PI, 0);
      l.visibleToCameraRays = false;
      scene.add(l);
    }
  if (setup.sunLux > 0) {
    const e = setup.sunLux * GLASS_T * SUN_SHARE * CANDELA_TO_SCENE;
    const reach = Math.hypot(room.lengthCm, room.widthCm, room.ceilingHeightCm) / 200 + 1;
    const sun = new THREE.SpotLight(kelvinToHex(room.lighting.sunKelvin), e * SUN_M * SUN_M, 0, Math.atan(reach / SUN_M) * 1.3, 0.15, 2);
    sun.radius = SUN_RADIUS_M;
    sun.visibleToCameraRays = false;
    sun.position.set(...setup.sunDir).multiplyScalar(SUN_M);
    scene.add(sun, sun.target);
  }
}

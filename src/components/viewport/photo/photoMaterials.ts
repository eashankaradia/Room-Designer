import * as THREE from "three";
import { CANDELA_TO_SCENE } from "@/lib/lighting";
import { likelyFinish } from "@/lib/materials/likely";
import { takesPolish } from "@/lib/materials/surfaces";
import type { SurfaceFinishId } from "@/lib/types";
import type { RugMade } from "@/lib/types";
import type { Surface } from "./photoTextures";

/** Things some materials say about themselves, for the photo to use (see `userData`). */
export interface PhotoHints {
  /** The finish's pattern covers this much (cm), laid on by position rather than by the mesh's own texture coordinates. */
  tileCm?: number;
  /** Tinted window glass: how far its colour gives way to clear, rather than the usual 0.75. */
  tint?: number;
  /** The fabric or glass round a bulb: light glows through it. */
  shade?: boolean;
  /** The bulb itself. */
  bulb?: boolean;
  /** Glass to the outside. */
  pane?: boolean;
  /** The finish chosen for it, "plain" for none. */
  finish?: string;
  /** The floor it is. */
  floor?: string;
  /** The top of a rug, this big (cm). */
  pileCm?: [number, number];
  /** The axis its grain runs along (0 x, 1 y, 2 z), when that isn't the way it is longest. */
  grain?: 0 | 1 | 2;
  /** Its vertex colours are shade in the folds, which real light makes by itself. */
  foldShade?: boolean;
  /** What it is made of (see rugSurface). */
  weave?: RugMade | "shaggy";
  /** A candle flame, drawn by a shader of its own. */
  flame?: boolean;
  /** Matt, satin or gloss, when it was chosen. */
  polish?: string;
  /** A lit screen: its white, in nits. */
  nits?: number;
}
export const hintsOf = (m: THREE.Material): PhotoHints => m.userData as PhotoHints;

type Any = THREE.MeshPhysicalMaterial & THREE.MeshBasicMaterial;

/** A material as the light in a photo should see it: every kind becomes a physically based one. */
export function photoMaterial(source: THREE.Material): THREE.MeshPhysicalMaterial {
  const s = source as Any;
  const out = new THREE.MeshPhysicalMaterial();
  out.name = s.name;
  out.side = s.side;
  out.userData = { ...s.userData };
  if (s.color) out.color.copy(s.color);
  for (const k of ["map", "normalMap", "roughnessMap", "metalnessMap", "bumpMap", "emissiveMap", "alphaMap"] as const) if (s[k]) out[k] = s[k];
  if (s.normalScale) out.normalScale.copy(s.normalScale);
  if (s.bumpMap) out.bumpScale = s.bumpScale;
  out.vertexColors = s.vertexColors && !hintsOf(s).foldShade;
  out.flatShading = !!s.flatShading;
  out.alphaTest = s.alphaTest;
  if (s.isMeshBasicMaterial) {
    out.roughness = 1;
    return out;
  }
  out.roughness = s.roughness ?? 0.9;
  out.metalness = s.metalness ?? 0;
  if (s.emissive) {
    out.emissive.copy(s.emissive);
    out.emissiveIntensity = s.emissiveIntensity;
  }
  const nits = hintsOf(s).nits;
  if (nits && out.emissiveIntensity > 0) out.emissiveIntensity = nits * CANDELA_TO_SCENE;
  if (s.isMeshPhysicalMaterial) {
    out.sheen = s.sheen;
    out.sheenColor.copy(s.sheenColor);
    out.sheenRoughness = s.sheenRoughness;
    out.clearcoat = s.clearcoat;
    out.clearcoatRoughness = s.clearcoatRoughness;
    out.transmission = s.transmission;
    out.ior = s.ior;
    out.thickness = s.thickness;
  }
  if (s.transparent && s.opacity < 0.999) {
    if (s.roughness !== undefined && s.roughness < 0.3 && !s.map) {
      // see-through and shiny is glass: thin panes and vessels that bend nothing but still reflect
      out.transmission = 1;
      out.thickness = 0;
      out.roughness = Math.min(0.03, s.roughness);
      out.metalness = 0;
      out.color.lerp(new THREE.Color(1, 1, 1), hintsOf(s).tint ?? 0.75);
    } else {
      out.transparent = true;
      out.opacity = s.opacity;
    }
  }
  return out;
}

/** The surface this material should have in a photo. */
export function finishOf(m: THREE.Material): string | null {
  const id = hintsOf(m).finish;
  if (id !== "plain") return id ?? null;
  const s = m as Any;
  return s.map ? null : likelyFinish(s.color, s.roughness, s.metalness);
}

/** Lays a surface on: its own colours with the chosen one as their average, its relief, and where it shines. */
export function dress(out: THREE.MeshPhysicalMaterial, s: Surface, finish: string) {
  const own = { roughness: out.roughness, clearcoat: out.clearcoat };
  out.map = s.map;
  if (s.map) out.color.multiplyScalar(s.gain);
  out.bumpMap = s.bump;
  out.bumpScale = s.reliefCm;
  if (s.roughnessMap) out.roughnessMap = s.roughnessMap;
  // paint keeps the sheen it was given; its relief only breaks up the shine
  if (finish === "brushmarks" || finish === "paint") out.roughnessMap = null;
  else out.roughness = s.roughness;
  if (finish === "velvet" || finish === "corduroy" || finish === "suede" || finish === "chenille") {
    out.sheen = finish === "velvet" ? 1 : 0.5;
    out.sheenRoughness = finish === "velvet" ? 0.35 : 0.6;
    out.sheenColor.copy(out.color).multiplyScalar(1 / s.gain).lerp(new THREE.Color(1, 1, 1), 0.25);
  }
  if (finish.toLowerCase().includes("marble") || finish === "granite" || finish === "terrazzo") {
    out.clearcoat = 0;
    out.roughness = 1;
  }
  // finished matt, satin or gloss: that shine, rather than the material's own
  if (hintsOf(out).polish && takesPolish(finish as SurfaceFinishId)) {
    out.roughnessMap = null;
    out.roughness = own.roughness;
    out.clearcoat = own.clearcoat;
  }
}

export const mirrorMaterial = () => new THREE.MeshPhysicalMaterial({ color: new THREE.Color(0.93, 0.945, 0.94), metalness: 1, roughness: 0.005 });
/** Window glass once it is dark out: it shows the room, over the deep blue of the evening (as a camera set for lamplight sees it, which turns this grey blue). `dusk` is 1 soon after sunset and 0 at night. */
export const nightGlass = (dusk: number) =>
  new THREE.MeshPhysicalMaterial({ color: "#05070b", roughness: 0.01, metalness: 0, side: THREE.DoubleSide, emissive: new THREE.Color(0.0048, 0.0042, 0.0032), emissiveIntensity: 0.05 + 0.95 * dusk });
/** A still candle flame: about 12 lumens from something the size of a fingertip. */
export const flameInPhoto = () => new THREE.MeshPhysicalMaterial({ color: "#000000", roughness: 1, emissive: "#ffb765", emissiveIntensity: 8000 * CANDELA_TO_SCENE });
export const nextRoom = () => new THREE.MeshPhysicalMaterial({ color: "#6f675e", roughness: 1, side: THREE.DoubleSide });

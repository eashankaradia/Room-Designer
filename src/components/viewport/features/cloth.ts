import * as THREE from "three";
import type { SurfaceFinishId } from "@/lib/types";
import { CURTAIN_FABRICS } from "@/lib/joineryChoices";
import { surfaceMaterial } from "../surfaceMaterials";

/* Hanging cloth that light comes through. */

/**
 * Shadows are looked up a little way out from a surface along its normal. For
 * light from behind that has to be the back, or the cloth would be in its own
 * shadow and never glow. A shadow camera looks along its light, so its matrix
 * tells which side that is.
 */
export const SHADOW_SIDE = THREE.ShaderChunk.shadowmap_vertex.replace(
  "shadowWorldNormal * directionalLightShadows[ i ].shadowNormalBias",
  "shadowWorldNormal * ( dot( shadowWorldNormal, vec3( directionalShadowMatrix[ i ][ 0 ].z, directionalShadowMatrix[ i ][ 1 ].z, directionalShadowMatrix[ i ][ 2 ].z ) ) > 0.0 ? - 1.0 : 1.0 ) * directionalLightShadows[ i ].shadowNormalBias",
);

/** Share of the light behind it that woven cloth lets glow through. */
const GLOW = 0.3;

/**
 * Makes a material hang like cloth: light from behind glows through it, and the
 * folds are darker inside (`pleatGeometry` colours them). Thin cloth also looks
 * denser where a fold turns away and you look along it.
 */
export function asCloth<M extends THREE.MeshStandardMaterial>(m: M, { sheer = false, glow = GLOW, folds = true } = {}): M {
  const before = m.onBeforeCompile;
  const key = m.customProgramCacheKey();
  m.side = THREE.DoubleSide;
  m.vertexColors = folds;
  m.userData = { ...m.userData, foldShade: folds };
  const through = { value: glow };
  m.onBeforeCompile = (shader, renderer) => {
    before.call(m, shader, renderer);
    shader.uniforms.uGlow = through;
    shader.vertexShader = shader.vertexShader.replace("#include <shadowmap_vertex>", SHADOW_SIDE);
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <lights_physical_pars_fragment>",
        `#include <lights_physical_pars_fragment>
        uniform float uGlow;
        void RE_Direct_Cloth( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
          RE_Direct_Physical( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
          reflectedLight.directDiffuse += uGlow * saturate( - dot( geometryNormal, directLight.direction ) ) * directLight.color * BRDF_Lambert( material.diffuseContribution );
        }
        #undef RE_Direct
        #define RE_Direct RE_Direct_Cloth`,
      )
      .replace(
        "#include <opaque_fragment>",
        sheer
          ? `float clothFacing = abs(dot(normal, isOrthographic ? vec3(0.0, 0.0, 1.0) : normalize(vViewPosition)));
          diffuseColor.a = 1.0 - pow(1.0 - diffuseColor.a, 1.0 / max(clothFacing, 0.22));
          #include <opaque_fragment>`
          : "#include <opaque_fragment>",
      );
  };
  m.customProgramCacheKey = () => `${key} cloth${sheer ? " sheer" : ""}`;
  return m;
}

/** Woven cloth, or voile thin enough to see through. */
export function clothMaterial(color: string, { finish, ...o }: { sheer?: boolean; glow?: number; folds?: boolean; finish?: SurfaceFinishId } = {}) {
  if (o.sheer) return asCloth(new THREE.MeshStandardMaterial({ color, roughness: 0.95, transparent: true, opacity: 0.42, depthWrite: false }), { glow: 0.6, ...o });
  const id = finish ?? "linen";
  return asCloth(surfaceMaterial(color, id, { roughness: 0.95 }), { ...o, glow: o.glow ?? CURTAIN_FABRICS.find((f) => f.value === id)?.glow });
}

/** The same material as something else is made of, hanging as cloth. */
export function hungFrom(source: THREE.MeshStandardMaterial) {
  const m = source.clone();
  m.onBeforeCompile = source.onBeforeCompile;
  m.customProgramCacheKey = source.customProgramCacheKey;
  return asCloth(m);
}

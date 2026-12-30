"use client";

import * as React from "react";
import * as THREE from "three";
import type { FurniturePlacement } from "@/lib/types";
import { foldPlant } from "@/lib/furniture/plantFold";
import { plantTexture, veinsOf } from "@/lib/furniture/plantTextures";
import type { PlantSpecies } from "@/lib/types";
import { useFoldPlanes } from "./foldWalls";
import { buildPlant, cactusGeometry, isGlossy, leafGeometry, leafSpecOf, plumpLeafGeometry, potGeometry, seedOf, soilGeometry, sphereGeometry, stemGeometry, type PlantGeom, type PlantMat, type PlantPart } from "@/lib/furniture/plantModel";

/**
 * A leaf's material: its veins over the colours of its shape, and a paler,
 * duller underside, which is what tells a real leaf from a painted one.
 */
function leafMaterial(species: PlantSpecies, roughness: number, veined = true) {
  const veins = veined ? plantTexture(veinsOf(species)) : null;
  const m = new THREE.MeshStandardMaterial({ color: veined ? new THREE.Color(1.18, 1.18, 1.18) : "#ffffff", map: veins, bumpMap: veins, bumpScale: 0.0012, vertexColors: true, roughness, side: THREE.DoubleSide });
  m.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <color_fragment>", "#include <color_fragment>\nif (!gl_FrontFacing) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1))) * vec3(1.05, 1.2, 0.95), 0.4) * 1.15;")
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nif (!gl_FrontFacing) roughnessFactor = 0.8;")
      // light soaks through a leaf, so its shaded side is never black
      .replace("#include <lights_fragment_end>", "#include <lights_fragment_end>\nreflectedLight.indirectDiffuse *= 1.7;");
  };
  m.customProgramCacheKey = () => "leaf";
  return m;
}

/**
 * A plant from the plant library: its pot (the accent material) plus instanced
 * leaves, stems and the rest, fitted to the placement's exact dimensions, with
 * the leaves folded back from any wall it stands against.
 */
export function PlantModel({ p, pot }: { p: FurniturePlacement; pot: THREE.MeshStandardMaterial }) {
  const species = p.params.plantSpecies ?? "fiddleLeafFig";
  const planes = useFoldPlanes();
  const free = React.useMemo(
    () =>
      buildPlant({
        species,
        size: p.params.plantSize,
        widthCm: p.widthCm,
        depthCm: p.depthCm,
        heightCm: p.heightCm,
        potStyle: p.params.potStyle,
        potCm: p.params.potCm,
        hanging: p.params.hanging,
        seed: seedOf(p.id),
      }),
    [species, p.params.plantSize, p.widthCm, p.depthCm, p.heightCm, p.params.potStyle, p.params.potCm, p.params.hanging, p.id],
  );
  const model = React.useMemo(() => foldPlant(free, species, p.heightCm, planes), [free, species, p.heightCm, planes]);

  const geoms = React.useMemo(() => {
    const g: Record<PlantGeom, THREE.BufferGeometry> = {
      leaf: leafGeometry(leafSpecOf(species, "leaf"), p.color),
      leaf2: leafGeometry(leafSpecOf(species, "leaf2"), "#f3f1e8"),
      cyl: stemGeometry(),
      sphere: species === "succulents" ? plumpLeafGeometry(p.color) : sphereGeometry(),
      column: cactusGeometry("column"),
      barrel: cactusGeometry("barrel"),
    };
    return g;
  }, [species, p.color]);
  React.useEffect(() => () => Object.values(geoms).forEach((g) => g.dispose()), [geoms]);

  const mats = React.useMemo(() => {
    const foliage = new THREE.Color(p.color);
    const stem = "#" + foliage.clone().lerp(new THREE.Color("#6b5a3a"), 0.35).getHexString();
    const m: Record<PlantMat, THREE.MeshStandardMaterial> = {
      leaf: leafMaterial(species, isGlossy(species) ? 0.38 : 0.66),
      blob: new THREE.MeshStandardMaterial({ color: species === "succulents" ? "#ffffff" : p.color, vertexColors: species === "succulents", roughness: species === "stringOfPearls" ? 0.4 : species === "succulents" ? 0.6 : 0.8 }),
      stem: new THREE.MeshStandardMaterial({ color: stem, roughness: 0.8 }),
      bark: new THREE.MeshStandardMaterial({ color: species === "olive" ? "#8f8474" : "#7c6450", map: plantTexture("bark"), roughness: 0.95 }),
      flower: leafMaterial(species, 0.55, false),
      spadix: new THREE.MeshStandardMaterial({ color: "#e6d9a2", roughness: 0.8 }),
      bloom: new THREE.MeshStandardMaterial({ color: "#d9708f", roughness: 0.7 }),
      sheath: new THREE.MeshStandardMaterial({ color: "#8b3b35", roughness: 0.6 }),
      moss: new THREE.MeshStandardMaterial({ color: "#5c6a38", roughness: 1 }),
      rope: new THREE.MeshStandardMaterial({ color: "#cbb894", roughness: 0.95 }),
      pebble: new THREE.MeshStandardMaterial({ color: "#a9a397", roughness: 0.95 }),
    };
    return m;
  }, [p.color, species]);
  React.useEffect(() => () => Object.values(mats).forEach((m) => m.dispose()), [mats]);

  const groups = React.useMemo(() => {
    const by = new Map<string, PlantPart[]>();
    for (const part of model.parts) {
      const k = `${part.g}|${part.m}`;
      const list = by.get(k);
      if (list) list.push(part);
      else by.set(k, [part]);
    }
    return [...by.entries()];
  }, [model]);

  const potGeom = React.useMemo(() => potGeometry(model.pot.style), [model.pot.style]);
  React.useEffect(() => () => potGeom.dispose(), [potGeom]);
  const dressing = React.useMemo(() => {
    const kind = model.topDressing;
    return new THREE.MeshStandardMaterial({ color: kind === "gravel" ? "#cfc5b2" : kind === "moss" ? "#7d8f4c" : "#5d4a3b", map: plantTexture(kind), roughness: 1 });
  }, [model.topDressing]);
  React.useEffect(() => () => dressing.dispose(), [dressing]);
  const soilGeom = React.useMemo(() => soilGeometry(model.topDressing === "soil" ? 1 : 0.6), [model.topDressing]);
  React.useEffect(() => () => soilGeom.dispose(), [soilGeom]);

  // clay and basket are matt whatever they are painted; a chosen finish keeps its own look
  const style = model.pot.style;
  const potMat = React.useMemo(() => {
    const plain = pot.userData.finish === "plain";
    if (!plain || (style !== "terracotta" && style !== "basket")) return pot;
    const c = pot.clone();
    c.roughness = 0.92;
    c.metalness = 0;
    if (style === "basket") {
      c.map = plantTexture("weave");
      c.color.multiplyScalar(1.25);
    }
    return c;
  }, [pot, style]);
  React.useEffect(() => () => void (potMat !== pot && potMat.dispose()), [potMat, pot]);

  const { pot: pt } = model;
  const square = pt.style === "tray" || pt.style === "square";
  const soilY = pt.y0 + pt.heightCm * (pt.style === "bowl" ? 0.76 : pt.style === "tray" ? 0.8 : pt.style === "footed" ? 0.925 : 0.885);
  const across = pt.style === "tray" ? 0.93 : pt.style === "square" ? 0.895 : pt.style === "rounded" ? 0.8 : pt.style === "bowl" ? 0.875 : 0.9;
  return (
    <group>
      <mesh geometry={potGeom} material={potMat} position={[pt.x, pt.y0, pt.z]} scale={[pt.widthCm, pt.heightCm, pt.depthCm]} castShadow receiveShadow />
      {square ? (
        <mesh material={dressing} position={[pt.x, soilY, pt.z]} receiveShadow>
          <boxGeometry args={[pt.widthCm * across, 0.6, pt.depthCm * across]} />
        </mesh>
      ) : (
        <mesh geometry={soilGeom} material={dressing} position={[pt.x, soilY, pt.z]} scale={[pt.widthCm * across, pt.widthCm * across, pt.depthCm * across]} receiveShadow />
      )}
      {groups.map(([k, parts]) => {
        const [g, m] = k.split("|") as [PlantGeom, PlantMat];
        return <Instances key={k + parts.length} geometry={geoms[g]} material={mats[m]} parts={parts} />;
      })}
    </group>
  );
}

function Instances({ geometry, material, parts }: { geometry: THREE.BufferGeometry; material: THREE.Material; parts: PlantPart[] }) {
  const ref = React.useRef<THREE.InstancedMesh>(null);
  React.useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const c = new THREE.Color();
    parts.forEach((part, i) => {
      mesh.setMatrixAt(i, part.matrix);
      if (part.tint) mesh.setColorAt(i, c.setRGB(...part.tint));
      else mesh.setColorAt(i, c.setRGB(1, 1, 1));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
    mesh.computeBoundingBox();
  }, [parts]);
  return <instancedMesh ref={ref} args={[geometry, material, parts.length]} castShadow receiveShadow />;
}

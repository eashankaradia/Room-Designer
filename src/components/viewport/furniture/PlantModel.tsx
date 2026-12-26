"use client";

import * as React from "react";
import * as THREE from "three";
import type { FurniturePlacement } from "@/lib/types";
import { foldPlant } from "@/lib/furniture/plantFold";
import { useFoldPlanes } from "./foldWalls";
import { buildPlant, cactusGeometry, isGlossy, leafGeometry, leafSpecOf, potGeometry, seedOf, sphereGeometry, stemGeometry, type PlantGeom, type PlantMat, type PlantPart } from "@/lib/furniture/plantModel";

/**
 * A plant from the plant library: its pot (the accent material) plus instanced
 * leaves, stems and the rest, fitted to the placement's exact dimensions, with
 * the leaves folded back from any wall it stands against.
 */
export function PlantModel({ p, pot, soil }: { p: FurniturePlacement; pot: THREE.Material; soil: THREE.Material }) {
  const species = p.params.plantSpecies!;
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
      sphere: sphereGeometry(),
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
      leaf: new THREE.MeshStandardMaterial({ color: "#ffffff", vertexColors: true, roughness: isGlossy(species) ? 0.42 : 0.72, side: THREE.DoubleSide }),
      blob: new THREE.MeshStandardMaterial({ color: p.color, roughness: species === "stringOfPearls" ? 0.45 : 0.8, flatShading: species === "bonsai" }),
      stem: new THREE.MeshStandardMaterial({ color: stem, roughness: 0.8 }),
      bark: new THREE.MeshStandardMaterial({ color: species === "olive" ? "#7a7064" : "#6a5443", roughness: 0.95 }),
      flower: new THREE.MeshStandardMaterial({ color: "#ffffff", vertexColors: true, roughness: 0.6, side: THREE.DoubleSide }),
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
  const dressing = React.useMemo(
    () => (model.topDressing === "soil" ? soil : new THREE.MeshStandardMaterial({ color: model.topDressing === "gravel" ? "#bcb19c" : "#5f6e3a", roughness: 1 })),
    [model.topDressing, soil],
  );
  React.useEffect(() => () => void (dressing !== soil && dressing.dispose()), [dressing, soil]);

  const { pot: pt } = model;
  const soilY = pt.y0 + pt.heightCm * (pt.style === "bowl" ? 0.75 : pt.style === "tray" ? 0.8 : 0.88);
  const square = pt.style === "tray";
  return (
    <group>
      <mesh geometry={potGeom} material={pot} position={[pt.x, pt.y0, pt.z]} scale={[pt.widthCm, pt.heightCm, pt.depthCm]} castShadow receiveShadow />
      {square ? (
        <mesh material={dressing} position={[pt.x, soilY, pt.z]}>
          <boxGeometry args={[pt.widthCm * 0.9, 0.6, pt.depthCm * 0.9]} />
        </mesh>
      ) : (
        <mesh material={dressing} position={[pt.x, soilY, pt.z]} receiveShadow>
          <cylinderGeometry args={[pt.widthCm * 0.45, pt.widthCm * 0.45, 0.6, 28]} />
        </mesh>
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

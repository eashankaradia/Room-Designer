"use client";

import * as React from "react";
import * as THREE from "three";
import { useLoader } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import type { FurniturePlacement, Product } from "@/lib/types";
import { useProjectStore } from "@/lib/store/projectStore";
import { useUIStore } from "@/lib/store/uiStore";
import { getModelUrl } from "@/lib/modelFiles";
import { proxiedModel } from "@/lib/products/library";
import { useProductImage } from "@/components/products/ProductImage";
import { FurnitureModel } from "./models";

/**
 * Chooses how a placed piece is drawn:
 * - "manufacturer": the product's own GLB, scaled to the placement's dimensions;
 * - "image": the generated model with the product photo applied;
 * - otherwise the generated (procedural) model.
 * Anything that fails to load falls back to the generated model, and the
 * reason is recorded so the inspector can explain it.
 */
export function PieceModel({ p, ceilingCm }: { p: FurniturePlacement; ceilingCm: number }) {
  const product = useProjectStore((s) => (p.productId ? s.products.find((x) => x.id === p.productId) : undefined));
  const fallback = <FurnitureModel p={p} ceilingCm={ceilingCm} />;
  if (p.modelKind === "manufacturer" && product?.model.kind === "manufacturer") {
    return <ManufacturerModel p={p} product={product} fallback={fallback} />;
  }
  if (p.modelKind === "image" && product && (p.category === "rug" || p.category === "decoration")) {
    return <PhotoModel p={p} product={product} ceilingCm={ceilingCm} fallback={fallback} />;
  }
  return fallback;
}

class LoadBoundary extends React.Component<{ fallback: React.ReactNode; onError: (e: Error) => void; resetKey: string; children: React.ReactNode }, { failed: boolean; key: string }> {
  state = { failed: false, key: this.props.resetKey };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  static getDerivedStateFromProps(props: { resetKey: string }, state: { failed: boolean; key: string }) {
    return props.resetKey !== state.key ? { failed: false, key: props.resetKey } : null;
  }
  componentDidCatch(e: Error) {
    this.props.onError(e);
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

function useModelUrl(product: Product): string | null {
  const model = product.model.kind === "manufacturer" ? product.model : null;
  const [blob, setBlob] = React.useState<string | null>(null);
  React.useEffect(() => {
    let live = true;
    if (model?.fileKey) getModelUrl(model.fileKey).then((u) => live && setBlob(u));
    return () => {
      live = false;
    };
  }, [model?.fileKey]);
  if (!model) return null;
  if (model.fileKey) return blob;
  return model.url ? proxiedModel(model.url) : null;
}

function ManufacturerModel({ p, product, fallback }: { p: FurniturePlacement; product: Product; fallback: React.ReactNode }) {
  const url = useModelUrl(product);
  const setError = useUIStore((s) => s.setModelError);
  React.useEffect(() => {
    if (product.model.kind === "manufacturer" && !product.model.url && !product.model.fileKey) setError(p.id, "No 3D file has been added to this product.");
  }, [product.model, p.id, setError]);
  if (!url) return <>{fallback}</>;
  return (
    <LoadBoundary resetKey={url} fallback={fallback} onError={(e) => setError(p.id, `The 3D file couldn't be loaded (${e.message.slice(0, 120)}).`)}>
      <React.Suspense fallback={fallback}>
        <ScaledGLB url={url} p={p} onLoaded={() => setError(p.id, null)} />
      </React.Suspense>
    </LoadBoundary>
  );
}

/** Loads a GLB and scales it so its bounding box matches the placement's width, height and depth. */
function ScaledGLB({ url, p, onLoaded }: { url: string; p: FurniturePlacement; onLoaded: () => void }) {
  const gltf = useGLTF(url);
  const yaw = p.params.modelYawDeg ?? 0;
  const object = React.useMemo(() => {
    const inner = gltf.scene.clone(true);
    inner.rotation.y = THREE.MathUtils.degToRad(-yaw);
    const wrapper = new THREE.Group();
    wrapper.add(inner);
    wrapper.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(wrapper);
    const size = box.getSize(new THREE.Vector3());
    const centre = box.getCenter(new THREE.Vector3());
    const sx = size.x > 1e-6 ? p.widthCm / size.x : 1;
    const sy = size.y > 1e-6 ? p.heightCm / size.y : 1;
    const sz = size.z > 1e-6 ? p.depthCm / size.z : 1;
    inner.position.set(-centre.x, -box.min.y, -centre.z);
    const outer = new THREE.Group();
    outer.scale.set(sx, sy, sz);
    outer.add(wrapper);
    outer.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
    return outer;
  }, [gltf.scene, p.widthCm, p.heightCm, p.depthCm, yaw]);
  React.useEffect(onLoaded, [onLoaded, object]);
  return <primitive object={object} />;
}

function PhotoModel({ p, product, ceilingCm, fallback }: { p: FurniturePlacement; product: Product; ceilingCm: number; fallback: React.ReactNode }) {
  const url = useProductImage(product);
  const setError = useUIStore((s) => s.setModelError);
  if (!url) return <>{fallback}</>;
  return (
    <LoadBoundary resetKey={url} fallback={fallback} onError={() => setError(p.id, "The product photo couldn't be loaded, so plain colours are shown.")}>
      <React.Suspense fallback={fallback}>
        <Textured url={url} p={p} ceilingCm={ceilingCm} />
      </React.Suspense>
    </LoadBoundary>
  );
}

function Textured({ url, p, ceilingCm }: { url: string; p: FurniturePlacement; ceilingCm: number }) {
  const texture = useLoader(THREE.TextureLoader, url);
  React.useMemo(() => {
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8;
  }, [texture]);
  return <FurnitureModel p={p} ceilingCm={ceilingCm} photo={texture} />;
}

"use client";

import * as React from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import type { FurniturePlacement } from "@/lib/types";
import type { Agent } from "@/lib/people/life";
import { figureOf, isChild, type FigureName } from "@/lib/people/figure";
import { Body, figureNow, loadFigure, type Figure } from "./body";
import { CrowdContext } from "./crowd";
import { drawFrames } from "../redraw";

function useFigure(name: FigureName): Figure | null {
  const [, again] = React.useReducer((n: number) => n + 1, 0);
  React.useEffect(() => {
    if (figureNow(name)) return;
    let gone = false;
    loadFigure(name).then(
      () => !gone && again(),
      () => {},
    );
    return () => void (gone = true);
  }, [name]);
  return figureNow(name);
}

const seedOf = (id: string) => [...id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 997, 7);

/** Someone on their own, outside any room (a preview). */
const alone = (p: FurniturePlacement): Agent => ({
  id: p.id, heightCm: p.heightCm, child: isChild(p), still: true, x: 0, z: 0, heading: 0, pace: 0, strides: 0,
  sit: p.params.pose === "sit" ? 1 : 0, seatCm: p.params.sitCm ?? 45, frontCm: 25, soft: false, lie: 0, y: 0, knees: 0, covered: false, gone: false, act: p.params.pose === "sit" ? "sit" : "stand", actFor: 9, look: null, hand: null,
});

/** A person: their body, posed by what the room's crowd has them doing. Units are cm, feet on the floor at the origin. */
export function PersonBody({ p }: { p: FurniturePlacement }) {
  const figure = useFigure(figureOf(p));
  const crowd = React.useContext(CrowdContext);
  const get = useThree((s) => s.get);
  const body = React.useMemo(() => (figure ? new Body(figure, { skin: p.params.skin, hair: p.params.hair, top: p.color, bottom: p.accentColor, plain: p.params.plain }, seedOf(p.id)) : null), [figure, p.id]); // eslint-disable-line react-hooks/exhaustive-deps
  React.useEffect(() => () => body?.dispose(), [body]);
  React.useEffect(() => {
    body?.recolour({ skin: p.params.skin, hair: p.params.hair, top: p.color, bottom: p.accentColor, plain: p.params.plain });
    drawFrames(get(), 2);
  }, [body, p.params.skin, p.params.hair, p.params.plain, p.color, p.accentColor, get]);

  const posed = React.useRef<Body | null>(null);
  useFrame((_, seconds) => {
    if (!body) return;
    const a = crowd?.current?.get(p.id) ?? alone(p);
    if (a.gone) return;
    body.update(a, Math.min(seconds, 0.1), posed.current !== body || !crowd?.current?.lively);
    posed.current = body;
  });

  const H = p.heightCm;
  return (
    <>
      {body && <primitive object={body.mesh} scale={H} dispose={null} />}
      {/* what the pointer finds: a plain shape, because testing a posed body means working out all of it */}
      <mesh position={[0, p.params.pose === "sit" ? 0.38 * H : 0.5 * H, 0]}>
        <capsuleGeometry args={[0.13 * H, (p.params.pose === "sit" ? 0.76 : 1) * H - 0.26 * H, 3, 8]} />
        <meshBasicMaterial visible={false} />
      </mesh>
    </>
  );
}

/** Someone who walks about the room. Only the scene moves: where they were put isn't changed. */
export function Walker({ p, onSelect }: { p: FurniturePlacement; onSelect: () => void }) {
  const group = React.useRef<THREE.Group>(null);
  const crowd = React.useContext(CrowdContext);
  useFrame(() => {
    const a = crowd?.current?.get(p.id);
    if (!a || !group.current) return;
    group.current.visible = !a.gone;
    group.current.position.set(a.x, a.y, a.z);
    // lying down is tipping over backwards about the heels
    group.current.rotation.set(-0.5 * Math.PI * a.lie, a.heading, 0, "YXZ");
  });
  return (
    <group
      ref={group}
      position={[p.xCm, p.params.pose === "sit" ? 0 : p.elevationCm, p.zCm]}
      name={`furniture-${p.id}`}
      onClick={(e) => {
        if (e.delta > 4) return;
        e.stopPropagation();
        onSelect();
      }}
    >
      <PersonBody p={p} />
    </group>
  );
}

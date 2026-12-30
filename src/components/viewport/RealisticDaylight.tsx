"use client";

import * as React from "react";
import * as THREE from "three";
import { openCorner } from "@/lib/wallRail";
import type { DoorFeature, Room } from "@/lib/types";
import { cornerPostQuads, outerCorners, outline, wallsOf } from "@/lib/geometry/shape";
import { wallFrame, type Rect } from "@/lib/geometry/room";
import { decomposeWall } from "@/lib/geometry/walls";
import { CANDELA_TO_SCENE, kelvinToHex } from "@/lib/lighting";
import { apertures, daylightSetup, uncoveredRect, windowLuminance, type Aperture } from "@/lib/realisticLight";
import { BOX_CM, wallBackAt } from "@/lib/windowAlcove";
import { useUIStore } from "@/lib/store/uiStore";
import { useProjectStore } from "@/lib/store/projectStore";
import { SHADOW_ONLY_LAYER } from "./cutaway";
import { useHouseRoom } from "./houseContext";
import { useClosing } from "./features/doorMotion";

// both sides go into the shadow map: by default only back faces do, which would put the
// ceiling's shadow at its underside and leave the cut tops of the walls in the sun
const shellMaterial = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, shadowSide: THREE.DoubleSide });
const onShadowLayer = (o: THREE.Object3D | null) => {
  o?.layers.set(SHADOW_ONLY_LAYER);
};

/**
 * Realistic daylight, in the room's centimetres:
 *  - a shell of walls and ceiling that stays in place for the sun's shadows
 *    even when walls are cut away or the ceiling is hidden, with holes only
 *    where there's glass (and smaller where curtains or blinds are drawn), so
 *    the sun only gets in through the windows and the glass in doors;
 *  - a soft panel of sky light over every pane of glass, facing into the room.
 */
export function RealisticDaylight({ room }: { room: Room }) {
  const sky = useUIStore((s) => s.settings.sky);
  const aps = React.useMemo(() => apertures(room), [room]);
  const setup = daylightSetup(room, room.lighting, sky);
  const luminance = windowLuminance(setup.skyLux);
  return (
    <group name="realistic-daylight">
      <ShadowShell room={room} aps={aps} />
      <NextRooms room={room} />
      {/* kept when dark or covered, at no brightness: a change in the number of lights rebuilds every shader */}
      {aps.map((a, i) => <SkyPanel key={`${a.featureId}-${i}`} room={room} a={a} luminance={luminance} />)}
    </group>
  );
}

function SkyPanel({ room, a, luminance }: { room: Room; a: Aperture; luminance: number }) {
  const f = wallFrame(room, a.wall);
  const intensity = Math.max(0, luminance * a.openness * CANDELA_TO_SCENE);
  const { x0, x1, y0, y1 } = a.rect;
  return (
    <group position={[f.originX, 0, f.originZ]} rotation={[0, f.rotationY, 0]}>
      {/* rect area lights face -Z; turned round to face into the room (+Z here). Sizes are in metres. */}
      <rectAreaLight position={[(x0 + x1) / 2, (y0 + y1) / 2, 0.5 - (a.setBackCm ?? 0)]} rotation={[0, Math.PI, 0]} width={(x1 - x0) / 100} height={(y1 - y0) / 100} intensity={intensity} color={kelvinToHex(5600)} />
    </group>
  );
}

function ShadowShell({ room, aps }: { room: Room; aps: Aperture[] }) {
  const t = room.wallThicknessCm;
  const H = room.ceilingHeightCm;
  const walls = React.useMemo(
    () =>
      wallsOf(room).map((w) => {
        const f = wallFrame(room, w.id);
        const holes = aps.filter((a) => a.wall === w.id).map(uncoveredRect).filter((r): r is Rect => r !== null);
        // round an alcove that is boxed out behind the wall
        const boxes = room.features.flatMap((x) => {
          const back = x.wall === w.id ? wallBackAt(x, t) : t;
          if (back <= t) return [];
          const r = { x0: x.offsetCm, x1: x.offsetCm + x.widthCm, y0: x.elevationCm, y1: x.elevationCm + x.heightCm };
          const outer = { x0: r.x0 - BOX_CM, x1: r.x1 + BOX_CM };
          return [{ x0: outer.x0, x1: r.x0, y0: r.y0, y1: r.y1 }, { x0: r.x1, x1: outer.x1, y0: r.y0, y1: r.y1 }, { ...outer, y0: r.y1, y1: r.y1 + BOX_CM }, { ...outer, y0: r.y0 - BOX_CM, y1: r.y0 }].map((b) => ({ ...b, back }));
        });
        return { id: w.id, f, solids: decomposeWall(0, f.length, H, holes), boxes };
      }),
    [room, aps, H, t],
  );
  const key = JSON.stringify([outline(room), t, H, cornerPostQuads(room, t).map(({ walls: [a, b] }) => openCorner(room, a, b))]);
  const { ceiling, posts } = React.useMemo(() => {
    const pts = outerCorners(room, t);
    const c = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map((p) => new THREE.Vector2(p.x, -p.z))), { depth: 12, bevelEnabled: false });
    c.rotateX(-Math.PI / 2);
    c.translate(0, H, 0);
    const p = cornerPostQuads(room, t).filter(({ walls: [a, b] }) => !openCorner(room, a, b)).map(({ quad }) => {
      const g = new THREE.ExtrudeGeometry(new THREE.Shape(quad.map((q) => new THREE.Vector2(q.x, -q.z))), { depth: H, bevelEnabled: false });
      g.rotateX(-Math.PI / 2);
      return g;
    });
    return { ceiling: c, posts: p };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  React.useEffect(() => () => [ceiling, ...posts].forEach((g) => g.dispose()), [ceiling, posts]);
  return (
    <group name="daylight-shell">
      <mesh ref={onShadowLayer} geometry={ceiling} material={shellMaterial} castShadow />
      {posts.map((g, i) => (
        <mesh key={i} ref={onShadowLayer} geometry={g} material={shellMaterial} castShadow />
      ))}
      {walls.map(({ id, f, solids, boxes }) => (
        <group key={id} position={[f.originX, 0, f.originZ]} rotation={[0, f.rotationY, 0]}>
          {boxes.map((b, i) => (
            <mesh key={`b${i}`} ref={onShadowLayer} position={[(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, -(t + b.back) / 2]} material={shellMaterial} castShadow>
              <boxGeometry args={[b.x1 - b.x0, b.y1 - b.y0, b.back - t]} />
            </mesh>
          ))}
          {solids.map((r, i) => (
            <mesh key={i} ref={onShadowLayer} position={[(r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2, -t / 2]} material={shellMaterial} castShadow>
              <boxGeometry args={[r.x1 - r.x0, r.y1 - r.y0, t]} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}

/** What's seen through a doorway or the glass of a door into the rest of the house: a dim hall or room. */
const nextRoomMaterial = new THREE.MeshStandardMaterial({ color: "#6f675e", roughness: 1 });

/**
 * Behind every door that leads into the house, a dim surface faces the room, so
 * its glass (or the gap when it's open) shows the next room rather than the
 * bright sky. It faces into the room only, so from outside it can't be seen.
 */
function NextRooms({ room }: { room: Room }) {
  const t = room.wallThicknessCm;
  // a door shared with another room shows that room instead (NextDoor)
  // (the next room seen through a doorway keeps its own dim backings, except on the doorway you're looking through)
  const rooms = useProjectStore((s) => s.rooms);
  const house = useHouseRoom();
  const closing = useClosing((s) => s.ids);
  const showsRoom = (f: DoorFeature) => {
    if (!f.sharedId) return false;
    if (house) return !!house.viewFrom && !!rooms.find((r) => r.id === house.viewFrom)?.features.some((x) => x.sharedId === f.sharedId);
    return rooms.some((r) => r.id !== room.id && r.features.some((x) => x.sharedId === f.sharedId));
  };
  const doors = room.features.filter((f): f is DoorFeature => f.type === "door" && !(f.leadsOutside && !f.sharedId) && !showsRoom(f));
  return (
    <>
      {doors.map((d) => {
        const f = wallFrame(room, d.wall);
        // clear of a leaf that swings outwards
        const deg = closing.includes(d.sharedId ?? d.id) ? 90 : d.openAngleDeg;
        const out = d.swing === "outward" ? (d.widthCm / d.leaves) * Math.sin((Math.min(90, deg) * Math.PI) / 180) : 0;
        return (
          <group key={d.id} position={[f.originX, 0, f.originZ]} rotation={[0, f.rotationY, 0]}>
            <mesh position={[d.offsetCm + d.widthCm / 2, d.elevationCm + d.heightCm / 2, -t - 2 - out]} material={nextRoomMaterial} raycast={() => null}>
              <planeGeometry args={[d.widthCm + 20, d.heightCm + 10]} />
            </mesh>
          </group>
        );
      })}
    </>
  );
}

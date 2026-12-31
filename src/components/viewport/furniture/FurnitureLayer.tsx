"use client";

import { SceneLabel } from "../SceneLabel";

import * as React from "react";
import { SwivelRing } from "./SwivelRing";
import { swivels, turnOnBase } from "@/lib/furniture/swivel";
import * as THREE from "three";
import { createPortal, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import {TransformControls } from "@react-three/drei";
import type { FurniturePlacement, Room } from "@/lib/types";
import { footprintParts, partsGap, round, snapPosition, nearestClearances, type SpatialIssue } from "@/lib/geometry/furniture";
import { CATEGORY_META } from "@/lib/furniture/catalog";
import { settleTvWalls } from "@/lib/furniture/mediaWallTv";
import { canChangeRoom, useProjectStore } from "@/lib/store/projectStore";
import { useUIStore } from "@/lib/store/uiStore";
import { CM_PER_UNIT } from "@/lib/units";
import { PieceModel } from "./PieceModel";
import { Projections } from "./Projections";
import { standingOn } from "@/lib/furniture/placeOn";
import { sillUnder, withSills } from "@/lib/windowAlcove";
import { hasDressingShelves } from "@/lib/furniture/dressing";
import { hasInside, standingAnywhere, takenRows } from "@/lib/geometry/shelves";
import { isShelving } from "@/lib/furniture/shelving";
import { easyRaycast, meant } from "./easyTap";
import { justLooking, switchAt, tapSwitch } from "@/lib/tapSwitch";
import { isViewOnly } from "@/lib/share/viewOnly";
import { Contents, Standing } from "./storage/Contents";
import { useFillingStorage } from "../../furniture/StorageSection";
import { StorageTags } from "./storage/StorageTags";
import { kitchenFit } from "@/lib/furniture/kitchenware";
import { KitchenFit } from "./kitchen/fit";
import { foldPlanes } from "@/lib/geometry/plantWalls";
import { FoldWalls } from "./foldWalls";
import { TakenRows } from "./dressing/DressingModel";
import { dragPlacement, type DragResult, isTopPiece, isWallPiece } from "@/lib/geometry/drag";
import { needsSupport, restHeight } from "@/lib/geometry/rest";
import { Walker } from "../people/Person";
import { myChair, walker } from "@/lib/store/walkStore";
import { CrowdContext, CrowdLife } from "../people/crowd";
import { openFrom, RoomRootContext, useHouseRoom, useWholeFloor } from "../houseContext";
import { openBeside } from "../openPlace";
import { planAcross, roomUnder, spotAcross } from "@/lib/floorView";
import { activeLockedForMe } from "@/lib/designs";
import { wallHidden } from "../RoomScene";
import { cutAway, forgetCutaway } from "../cutaway";
import { SafeBoundary } from "@/components/ui/SafeBoundary";
import { alongWall } from "@/lib/views";
import { wallById, type Wall } from "@/lib/geometry/shape";
import { alongWith, together } from "@/lib/furniture/groups";
import { flatDrag, gapsOf, onWallForFlat, wallContext } from "@/lib/geometry/wallNeighbours";
import { useDesignLock } from "../../household/Whose";

/** The room with the in-progress drag applied, so warnings and measurements update live. */
export function useLiveRoom(room: Room): Room {
  const preview = useUIStore((s) => s.preview);
  const picked = useUIStore((s) => s.picked);
  return React.useMemo(() => {
    // a piece on the move in another room of the floor changes nothing here
    if (!preview || !room.furniture.some((f) => f.id === preview.id)) return room;
    const { params, ...pos } = preview;
    const furniture = room.furniture.map((f) => (f.id === preview.id ? { ...f, ...pos, ...(params ? { params } : {}) } : f));
    const was = room.furniture.find((f) => f.id === preview.id);
    // a chair turning on its base takes whoever and whatever is on it round with it
    if (was && swivels(was) && was.xCm === preview.xCm && was.zCm === preview.zCm) return { ...room, furniture: turnOnBase(room.furniture, preview.id, preview.rotationDeg) };
    // a TV panel or media wall takes the TV along as it is dragged
    const moved = settleTvWalls(room.furniture, furniture, preview.id);
    // and a group goes along with the one being dragged (they settle on the ground when it is let go)
    const mates = alongWith(room.furniture, preview.id, preview, picked);
    return { ...room, furniture: Object.keys(mates).length ? moved.map((f) => (mates[f.id] ? { ...f, ...mates[f.id] } : f)) : moved };
  }, [room, preview, picked]);
}

export function issueSeverityById(issues: SpatialIssue[]) {
  const map = new Map<string, SpatialIssue["severity"]>();
  const rank = { info: 0, warning: 1, error: 2 } as const;
  for (const i of issues) for (const id of i.ids) if (!map.has(id) || rank[i.severity] > rank[map.get(id)!]) map.set(id, i.severity);
  return map;
}

const normDeg = (d: number) => Math.round((((d % 360) + 360) % 360) * 10) / 10;

/** How many centimetres one screen pixel covers at a point in the scene, so snapping feels the same at any zoom. */
function cmPerPixel(camera: THREE.Camera, at: THREE.Vector3, heightPx: number) {
  if (camera instanceof THREE.OrthographicCamera) return ((camera.top - camera.bottom) / camera.zoom / Math.max(1, heightPx)) * CM_PER_UNIT;
  const cam = camera as THREE.PerspectiveCamera;
  const dist = cam.position.distanceTo(at);
  return ((2 * dist * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2))) / Math.max(1, heightPx)) * CM_PER_UNIT;
}

/**
 * Furniture in the 3D scene (inside the room's centimetre group).
 * Select a piece to get its move arrows; drag a selected piece to slide it on
 * the floor; use the gizmo to move on any axis, rotate or resize.
 */
export function FurnitureLayer({ room }: { room: Room }) {
  const show = useUIStore((s) => s.showFurniture || s.live);
  const live = useLiveRoom(room);
  const house = useHouseRoom();
  const showPeople = useUIStore((s) => s.showPeople || s.live);
  const filling = useFillingStorage(room);
  const flatId = useUIStore((s) => s.wallFlat?.wall ?? null);
  // looking at a wall flat: only what's on that wall, so nothing in the room stands in the way
  const flatWall = React.useMemo(() => (flatId && !house ? (wallById(room, flatId) ?? null) : null), [flatId, house, room]);
  if (!show && !house?.still) return null;
  // a wall seen flat has nobody walking in front of it
  const people = showPeople && !flatWall;
  return (
    <CrowdLife room={room} show={people}>
    <group>
      {live.furniture
        .filter((p) => people || p.category !== "person")
        .filter((p) => !flatWall || onWallForFlat(room, flatWall, p))
        .map((p) => (
          <Piece key={p.id} p={p} room={room} />
        ))}
      <Projections room={live} only={flatWall?.id} />
      {!house && <Guides />}
      {/* drei <Html> labels must stay mounted (unmounting them mid-render breaks the page): they hide instead */}
      {!house && <Measurements room={live} hidden={!!flatWall || filling} />}
      {!house && <FlatGaps room={live} wall={flatWall} />}
    </group>
    </CrowdLife>
  );
}

/** A line on the ground round each of several pieces that go together. */
function MateRing({ w, d }: { w: number; d: number }) {
  const line = React.useMemo(() => {
    const [x, z] = [w / 2 + 3, d / 2 + 3];
    const r = Math.min(x, z) * 0.35;
    const outer = new THREE.Shape();
    const round = (s: THREE.Shape | THREE.Path, x: number, z: number, r: number) => {
      s.moveTo(-x + r, -z);
      s.lineTo(x - r, -z).quadraticCurveTo(x, -z, x, -z + r);
      s.lineTo(x, z - r).quadraticCurveTo(x, z, x - r, z);
      s.lineTo(-x + r, z).quadraticCurveTo(-x, z, -x, z - r);
      s.lineTo(-x, -z + r).quadraticCurveTo(-x, -z, -x + r, -z);
    };
    round(outer, x, z, r);
    const hole = new THREE.Path();
    round(hole, x - 2, z - 2, Math.max(0.5, r - 2));
    outer.holes.push(hole);
    return new THREE.ShapeGeometry(outer, 5);
  }, [w, d]);
  React.useEffect(() => () => line.dispose(), [line]);
  return (
    <mesh geometry={line} rotation={[-Math.PI / 2, 0, 0]} position={[0, 1.5, 0]} raycast={() => null}>
      <meshBasicMaterial color="#c8683f" side={THREE.DoubleSide} toneMapped={false} />
    </mesh>
  );
}

/** Stands in for a piece that can't be drawn, at its real size, so it can still be selected, changed or removed. */
function BrokenPiece({ p }: { p: FurniturePlacement }) {
  return (
    <mesh position={[0, p.heightCm / 2, 0]}>
      <boxGeometry args={[p.widthCm, p.heightCm, p.depthCm]} />
      <meshStandardMaterial color={p.color} roughness={0.9} />
    </mesh>
  );
}

/** Choose a piece, or, choosing several (or with Shift), add it to them or leave it out. */
export function tapPiece(id: string, shift = false) {
  const ui = useUIStore.getState();
  if (shift || ui.picking) ui.pick(id);
  else ui.select({ kind: "furniture", id });
}

/** Memoised: dragging one piece leaves the others alone. */
const Piece = React.memo(function Piece({ p, room }: { p: FurniturePlacement; room: Room }) {
  const ref = React.useRef<THREE.Group>(null!);
  const house = useHouseRoom();
  const selectedInUi = useUIStore((s) => s.selection?.kind === "furniture" && s.selection.id === p.id);
  const selected = !house && selectedInUi;
  // one of several that go together with the selected one
  const mate = useUIStore((s) => {
    if (house || s.selection?.kind !== "furniture" || isViewOnly()) return false;
    if (s.picked.includes(p.id) && s.picked.length > 1) return true;
    const id = s.selection.id;
    return !!p.groupId && room.furniture.some((f) => f.groupId === p.groupId && (f.id === id || (s.picked.includes(id) && s.picked.includes(f.id)))) && room.furniture.some((f) => f.groupId === p.groupId && f.id !== p.id);
  });
  const viewMode = useUIStore((s) => s.viewMode);
  const designLocked = useDesignLock(room).locked;
  const gizmo = useUIStore((s) => s.gizmo);
  const floating = useUIStore((s) => s.settings.floating);
  const { controls, scene, size, get } = useThree();
  const wholeFloor = useWholeFloor();
  const floor = !!wholeFloor;
  const drag = React.useRef<{ dx: number; dz: number; moved: boolean; plane: THREE.Plane; /** Over another room of the floor: where it would go in there. */ into?: { room: Room; at: DragResult } | null; flat?: { wall: Wall; du: number; dy: number } } | null>(null);
  // small lights and screens catch a tap close by
  const easy = React.useMemo(() => {
    if (house || !switchAt(p)) return undefined;
    return function (this: THREE.Object3D, raycaster: THREE.Raycaster, hits: THREE.Intersection[]) {
      if (justLooking() || walker.tap) easyRaycast(this as THREE.Group, p, size.height, (at) => cmPerPixel(raycaster.camera, at, size.height), raycaster, hits);
    };
  }, [house, p, size.height]);
  /** A tap while only looking round. True if it worked a switch and there is nothing else to do with it. */
  const tapped = (e: ThreeEvent<MouseEvent>): boolean => {
    if (!justLooking()) return false;
    const find = (id: string) => room.furniture.find((f) => f.id === id);
    const hit = meant(e.intersections, (id) => !!find(id) && !!switchAt(find(id)!));
    const it = hit && find(hit.id);
    if (!it) return false;
    if (!tapSwitch(room.id, it.id, hit.y === null ? undefined : hit.y * CM_PER_UNIT - it.elevationCm)) return false;
    // a visitor can still say something about it
    if (isViewOnly()) useUIStore.getState().select({ kind: "furniture", id: it.id });
    return true;
  };
  const [target, setTarget] = React.useState<THREE.Group | null>(null);
  React.useEffect(() => setTarget(ref.current), []);

  const taken = React.useMemo(() => (hasDressingShelves(p) ? takenRows(p, room.furniture) : ""), [p, room.furniture]);
  // where their own things stand on its shelves, so what is drawn there makes room
  const standing = React.useMemo(() => (isShelving(p) || hasInside(p) || p.params.contents ? standingAnywhere(p, room.furniture) : ""), [p, room.furniture]);
  // worktops open up for the sinks and cookers set into them
  const fit = React.useMemo(() => kitchenFit(p, room.furniture), [p, room.furniture]);
  // a plant up against a wall folds its leaves back from it (as text, so a plant that stays put isn't rebuilt)
  const folds = React.useMemo(() => JSON.stringify(foldPlanes(room, p)), [p, room]);

  // Tall pieces backed onto a wall disappear with that wall when it's cut away, so they don't block the view.
  const root = React.useContext(RoomRootContext);
  // Things standing on one (a vase on a shelf) go with it.
  // With the whole floor there, tall pieces stay, to see everything that is in it.
  const backWall = React.useMemo(() => {
    // a car fills a garage wall to wall: it stays when a wall in front of it goes
    if (p.category === "car") return null;
    let base = p;
    for (let i = 0; i < 4; i++) {
      const sill = sillUnder(room, base);
      if (sill) return sill.wall;
      const under = standingOn(base, room);
      if (!under) break;
      base = under;
    }
    return CATEGORY_META[base.category].wallMounted || isWallPiece(base) || (!floor && base.elevationCm + base.heightCm >= 110) ? (alongWall(room, base)?.wall ?? null) : null;
  }, [room, p, floor]);
  // a chair someone has pulled out: only shown, where it was put isn't changed
  const crowd = React.useContext(CrowdContext);
  const slid = React.useRef<THREE.Group>(null);
  useFrame(() => {
    const g = slid.current;
    if (!g) return;
    const by = useUIStore.getState().preview?.id === p.id ? undefined : (house ? undefined : myChair.get(p.id)) ?? crowd?.current?.slides.get(p.id);
    if (!by) return void (g.position.lengthSq() && g.position.set(0, 0, 0));
    const a = THREE.MathUtils.degToRad(p.rotationDeg);
    g.position.set(by.x * Math.cos(a) + by.z * Math.sin(a), 0, by.z * Math.cos(a) - by.x * Math.sin(a));
  });
  useFrame(({ camera }) => {
    if (!ref.current) return;
    if (!backWall) {
      cutAway(ref.current, false);
      return;
    }
    const hide = !selected && wallHidden(camera, root, room, backWall, house?.floor ?? !!house);
    // hidden with its wall, but still seen by mirrors
    cutAway(ref.current, hide);
  });
  React.useEffect(() => {
    const g = ref.current;
    return () => {
      if (g) cutAway(g, false);
      forgetCutaway(g);
    };
  }, []);

  const editable = !house && !p.locked && !designLocked && viewMode !== "walk";
  const flatMode = useUIStore((s) => !!s.wallFlat);
  const toPlan = (v: THREE.Vector3) => ({ x: v.x * CM_PER_UNIT + room.lengthCm / 2, z: v.z * CM_PER_UNIT + room.widthCm / 2 });

  const snap = (x: number, z: number, free: boolean) => {
    const ui = useUIStore.getState();
    if (!ui.settings.snapping || free) return { xCm: round(x), zCm: round(z), guides: [] };
    const others = useProjectStore.getState().rooms.find((r) => r.id === room.id)?.furniture ?? [];
    return snapPosition({ ...p, xCm: x, zCm: z }, room, others.filter((o) => o.id !== p.id && !CATEGORY_META[o.category].underlay === !CATEGORY_META[p.category].underlay));
  };

  const commit = (patch: Partial<FurniturePlacement>) => {
    const ui = useUIStore.getState();
    ui.setPreview(null);
    ui.setGuides([]);
    useProjectStore.getState().updateFurniture(room.id, p.id, patch);
  };

  const onPointerDown = (e: ThreeEvent<PointerEvent>) => {
    if (e.button !== 0 || !selected || !editable) return;
    e.stopPropagation();
    const ui0 = useUIStore.getState();
    const fw = ui0.wallFlat ? wallById(room, ui0.wallFlat.wall) : undefined;
    if (fw && wallContext(room, p, fw.id)?.wall.id === fw.id) {
      // flat against the wall: drag along it (and up and down for hung pieces) in the wall's own plane
      const n = new THREE.Vector3(fw.normal.x, 0, fw.normal.z);
      const onFace = new THREE.Vector3((fw.a.x - room.lengthCm / 2) / CM_PER_UNIT, 0, (fw.a.z - room.widthCm / 2) / CM_PER_UNIT);
      const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(n, onFace);
      const hit = new THREE.Vector3();
      if (!e.ray.intersectPlane(plane, hit)) return;
      const h = toPlan(hit);
      const u = (h.x - fw.a.x) * fw.dir.x + (h.z - fw.a.z) * fw.dir.z;
      const pu = (p.xCm - fw.a.x) * fw.dir.x + (p.zCm - fw.a.z) * fw.dir.z;
      drag.current = { dx: 0, dz: 0, moved: false, plane, flat: { wall: fw, du: pu - u, dy: p.elevationCm - hit.y * CM_PER_UNIT } };
      (e.target as Element).setPointerCapture?.(e.pointerId);
      if (controls) (controls as unknown as { enabled: boolean }).enabled = false;
      return;
    }
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -p.elevationCm / CM_PER_UNIT);
    const hit = new THREE.Vector3();
    if (!e.ray.intersectPlane(plane, hit)) return;
    const h = toPlan(hit);
    drag.current = { dx: p.xCm - h.x, dz: p.zCm - h.z, moved: false, plane };
    (e.target as Element).setPointerCapture?.(e.pointerId);
    if (controls) (controls as unknown as { enabled: boolean }).enabled = false;
  };
  const onPointerMove = (e: ThreeEvent<PointerEvent>) => {
    const d = drag.current;
    if (!d) return;
    e.stopPropagation();
    const hit = new THREE.Vector3();
    if (!e.ray.intersectPlane(d.plane, hit)) return;
    const h = toPlan(hit);
    const ui = useUIStore.getState();
    const live = useProjectStore.getState().rooms.find((r) => r.id === room.id) ?? room;
    if (d.flat) {
      const { wall: fw, du, dy } = d.flat;
      const u = (h.x - fw.a.x) * fw.dir.x + (h.z - fw.a.z) * fw.dir.z + du;
      const hangs = isWallPiece(p) || !needsSupport(p) || (ui.settings.floating && p.elevationCm > 0);
      const f0 = flatDrag(live, fw, p, u, hit.y * CM_PER_UNIT + dy, { hangs, tolCm: Math.max(2, 10 * cmPerPixel(e.camera, hit, size.height)), free: e.altKey || !ui.settings.snapping });
      // without floating, a standing piece settles on what is under it where it is slid to
      const f = hangs || ui.settings.floating ? f0 : { ...f0, elevationCm: restHeight({ ...p, xCm: f0.xCm, zCm: f0.zCm }, withSills(live).filter((o) => o.id !== p.id)) };
      d.moved = true;
      ui.setPreview({ id: p.id, xCm: f.xCm, zCm: f.zCm, elevationCm: f.elevationCm, rotationDeg: p.rotationDeg });
      return;
    }
    // those going along with it aren't there to line up with
    const mates = together(live.furniture, p.id, ui.picked).slice(1).map((f) => f.id);
    const s = dragPlacement(p, mates.length ? { ...live, furniture: live.furniture.filter((f) => !mates.includes(f.id)) } : live, h.x + d.dx, h.z + d.dz, { pxToCm: cmPerPixel(e.camera, hit, size.height), free: e.altKey || !ui.settings.snapping, floating: ui.settings.floating });
    d.moved = true;
    // out of this room and into the next: it goes where it would in there
    const over = wholeFloor && !mates.length && canChangeRoom(p) ? roomUnder(live, wholeFloor.rooms, { x: h.x + d.dx, z: h.z + d.dz }) : null;
    if (over && !activeLockedForMe(over)) {
      const there = spotAcross(live, over, { ...p, xCm: h.x + d.dx, zCm: h.z + d.dz });
      const at = dragPlacement(there, over, there.xCm, there.zCm, { pxToCm: cmPerPixel(e.camera, hit, size.height), free: e.altKey || !ui.settings.snapping, floating: ui.settings.floating });
      d.into = { room: over, at };
      const seen = spotAcross(over, live, at);
      ui.setPreview({ id: p.id, xCm: seen.xCm, zCm: seen.zCm, elevationCm: seen.elevationCm, rotationDeg: seen.rotationDeg, params: seen.params });
      ui.setGuides(at.guides.map((g) => ({ a: planAcross(over, live, g.a), b: planAcross(over, live, g.b) })));
      return;
    }
    d.into = null;
    ui.setPreview({ id: p.id, xCm: s.xCm, zCm: s.zCm, elevationCm: s.elevationCm, rotationDeg: s.rotationDeg, params: s.params });
    ui.setGuides(s.guides);
  };
  const onPointerUp = (e: ThreeEvent<PointerEvent>) => {
    const d = drag.current;
    if (!d) return;
    e.stopPropagation();
    drag.current = null;
    (e.target as Element).releasePointerCapture?.(e.pointerId);
    if (controls) (controls as unknown as { enabled: boolean }).enabled = true;
    const pv = useUIStore.getState().preview;
    if (d.into && pv) {
      const { room: to, at } = d.into;
      useUIStore.getState().setPreview(null);
      useUIStore.getState().setGuides([]);
      const { xCm, zCm, elevationCm, rotationDeg, params } = at;
      if (useProjectStore.getState().moveToRoom(room.id, p.id, to.id, { xCm, zCm, elevationCm, rotationDeg, ...(params ? { params } : {}) })) openBeside(get, room, to, { kind: "furniture", id: p.id });
    } else if (d.moved && pv) commit({ xCm: pv.xCm, zCm: pv.zCm, elevationCm: pv.elevationCm, rotationDeg: pv.rotationDeg, ...(pv.params ? { params: pv.params } : {}) });
    else useUIStore.getState().setPreview(null);
  };

  // Gizmo: the object is moved directly, then the result is committed on release.
  const onGizmoChange = () => {
    const g = ref.current;
    if (!g) return;
    if (gizmo === "move") {
      const x = g.position.x;
      const z = g.position.z;
      const s = snap(x, z, false);
      g.position.x = s.xCm;
      g.position.z = s.zCm;
      const ui = useUIStore.getState();
      if (ui.settings.floating || !needsSupport(p)) g.position.y = Math.max(0, round(g.position.y));
      else {
        // the up arrow is hidden: it rests on whatever is under it here
        const live = useProjectStore.getState().rooms.find((r) => r.id === room.id) ?? room;
        g.position.y = restHeight({ ...p, xCm: s.xCm, zCm: s.zCm }, withSills(live).filter((o) => o.id !== p.id), { climb: isTopPiece(p) });
      }
      useUIStore.getState().setGuides(s.guides);
      useUIStore.getState().setPreview({ id: p.id, xCm: s.xCm, zCm: s.zCm, elevationCm: g.position.y, rotationDeg: p.rotationDeg });
    } else if (gizmo === "rotate") {
      useUIStore.getState().setPreview({ id: p.id, xCm: p.xCm, zCm: p.zCm, elevationCm: p.elevationCm, rotationDeg: normDeg(-THREE.MathUtils.radToDeg(g.rotation.y)) });
    }
  };
  const onGizmoUp = () => {
    const g = ref.current;
    if (!g) return;
    if (gizmo === "resize") {
      const s = g.scale;
      const patch = {
        widthCm: round(p.widthCm * Math.abs(s.x)),
        heightCm: round(p.heightCm * Math.abs(s.y)),
        depthCm: round(p.depthCm * Math.abs(s.z)),
      };
      g.scale.set(1, 1, 1);
      commit(patch);
    } else {
      const pv = useUIStore.getState().preview;
      if (pv) commit({ xCm: pv.xCm, zCm: pv.zCm, elevationCm: pv.elevationCm, rotationDeg: pv.rotationDeg });
    }
  };

  if (p.category === "person" && p.params.pose === "walk" && !selected) {
    return <Walker p={p} onSelect={() => (house ? openFrom(house, { kind: "furniture", id: p.id }) : useUIStore.getState().select({ kind: "furniture", id: p.id }))} />;
  }

  // no box drawn round pieces: the toolbar and the move arrows show what is selected

  return (
    <>
      <group
        ref={ref}
        {...(easy ? { raycast: easy } : {})}
        name={`furniture-${p.id}`}
        position={[p.xCm, p.elevationCm, p.zCm]}
        rotation={[0, -THREE.MathUtils.degToRad(p.rotationDeg), 0]}
        onClick={(e) => {
          if (e.delta > 4) return;
          e.stopPropagation();
          if (house) openFrom(house, { kind: "furniture", id: p.id });
          else if (!tapped(e)) tapPiece(p.id, e.nativeEvent.shiftKey);
        }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerOver={(e) => {
          e.stopPropagation();
          document.body.style.cursor = selected && editable ? "move" : "pointer";
        }}
        onPointerOut={() => (document.body.style.cursor = "")}
      >
        <group ref={slid}>
        {/* one piece that can't be drawn mustn't take the whole room with it */}
        <SafeBoundary name={`Piece ${p.name}`} resetKey={JSON.stringify([p.category, p.modelKind, p.params])} fallback={() => <BrokenPiece p={p} />}>
          <TakenRows.Provider value={taken}>
            <Standing.Provider value={standing}>
              <KitchenFit.Provider value={fit}>
                <FoldWalls.Provider value={folds}>
                  <PieceModel p={p} ceilingCm={room.ceilingHeightCm} />
                  <Contents p={p} ceilingCm={room.ceilingHeightCm} />
                </FoldWalls.Provider>
              </KitchenFit.Provider>
            </Standing.Provider>
          </TakenRows.Provider>
        </SafeBoundary>
        {mate && <MateRing w={p.widthCm} d={p.depthCm} />}
        {!house && <StorageTags p={p} selected={selected} />}
        </group>
      </group>
      {/* turns on its base: a ring to take hold of, instead of the arrows (it is moved by dragging the piece itself) */}
      {selected && editable && !flatMode && swivels(p) && gizmo !== "resize" && <SwivelRing room={room} p={p} />}
      {/* The gizmo lives at the scene root: inside the room's centimetre group it would be drawn 100× too small. */}
      {selected && editable && !flatMode && target && !(swivels(p) && gizmo !== "resize") && createPortal(
        <TransformControls
          object={target}
          mode={gizmo === "move" ? "translate" : gizmo === "rotate" ? "rotate" : "scale"}
          showX={gizmo !== "rotate"}
          showY={!(gizmo === "move" && !floating && needsSupport(p))}
          showZ={gizmo !== "rotate"}
          rotationSnap={useUIStore.getState().settings.snapping ? THREE.MathUtils.degToRad(15) : null}
          size={1.1}
          onObjectChange={onGizmoChange}
          onMouseUp={onGizmoUp}
        />,
        scene,
      )}
    </>
  );
});

function Segment({ a, b, y, color, dashed }: { a: { x: number; z: number }; b: { x: number; z: number }; y: number; color: string; dashed?: boolean }) {
  const geometry = React.useMemo(() => new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(a.x, y, a.z), new THREE.Vector3(b.x, y, b.z)]), [a.x, a.z, b.x, b.z, y]);
  const ref = React.useRef<THREE.Line>(null);
  React.useEffect(() => {
    if (dashed) ref.current?.computeLineDistances();
  }, [geometry, dashed]);
  React.useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    // @ts-expect-error: R3F's <line> is THREE.Line, not the SVG element
    <line ref={ref} geometry={geometry} renderOrder={11} raycast={() => null}>
      {dashed ? <lineDashedMaterial toneMapped={false} color={color} dashSize={6} gapSize={4} depthTest={false} transparent /> : <lineBasicMaterial toneMapped={false} color={color} depthTest={false} transparent />}
    </line>
  );
}

function Guides() {
  const guides = useUIStore((s) => s.guides);
  return (
    <group>
      {guides.map((g, i) => (
        <Segment key={i} a={g.a} b={g.b} y={1} color="#b07a3e" dashed />
      ))}
    </group>
  );
}

/** A straight line between two points in room centimetres. */
function Line3({ a, b, color }: { a: [number, number, number]; b: [number, number, number]; color: string }) {
  const geometry = React.useMemo(() => new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(...a), new THREE.Vector3(...b)]), [a, b]);
  React.useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    // @ts-expect-error: R3F's <line> is THREE.Line, not the SVG element
    <line geometry={geometry} renderOrder={11} raycast={() => null}>
      <lineBasicMaterial toneMapped={false} color={color} depthTest={false} transparent />
    </line>
  );
}

/**
 * Flat wall view: the gaps from the selected piece to whatever is beside it on
 * the wall (or the corners), and under it, measured on the wall and updated
 * live while dragging.
 */
const FLAT_SLOTS = ["left", "right", "below"] as const;

function FlatGaps({ room, wall }: { room: Room; wall: Wall | null }) {
  const selection = useUIStore((s) => s.selection);
  const p = selection?.kind === "furniture" ? room.furniture.find((f) => f.id === selection.id) : undefined;
  const dims = React.useMemo(() => {
    if (!p || !wall) return [];
    const ctx = wallContext(room, p, wall.id);
    if (!ctx || ctx.wall.id !== wall.id) return [];
    const g = gapsOf(ctx);
    const n = p.depthCm + 2;
    const at = (u: number, y: number): [number, number, number] => [wall.a.x + wall.dir.x * u + wall.normal.x * n, y, wall.a.z + wall.dir.z * u + wall.normal.z * n];
    const { x0, x1, y0, y1 } = ctx.self;
    const ym = Math.min(y1 - 4, Math.max(y0 + 4, (y0 + y1) / 2));
    const out: { a: [number, number, number]; b: [number, number, number]; d: number; key: string }[] = [];
    if (g.left > 0.5) out.push({ key: "left", a: at(x0 - g.left, ym), b: at(x0, ym), d: g.left });
    if (g.right > 0.5) out.push({ key: "right", a: at(x1, ym), b: at(x1 + g.right, ym), d: g.right });
    if (y0 > 0.5) {
      // down to the top of whatever is below it, or the floor
      const um = (x0 + x1) / 2;
      let floor = 0;
      for (const t of ctx.things) if (t.x0 < x1 - 1 && t.x1 > x0 + 1 && t.y1 <= y0 + 0.5 && t.y1 > floor) floor = t.y1;
      if (y0 - floor > 0.5) out.push({ key: "below", a: at(um, floor), b: at(um, y0), d: y0 - floor });
    }
    return out;
  }, [p, room, wall]);
  return (
    <group>
      {FLAT_SLOTS.map((k) => {
        const l = dims.find((x) => x.key === k);
        return (
          <group key={k}>
            {l && <Line3 a={l.a} b={l.b} color="#4f7a8c" />}
            <SceneLabel position={l ? [(l.a[0] + l.b[0]) / 2, (l.a[1] + l.b[1]) / 2, (l.a[2] + l.b[2]) / 2] : [0, 0, 0]} zIndex={19} style={{ pointerEvents: "none", display: l ? undefined : "none" }}>
              <div data-testid={`flat-gap-${k}`} className="whitespace-nowrap rounded-full border border-[#c9dbe2] bg-[#f2f8fa] px-1.5 py-px text-[10.5px] font-semibold tabular-nums text-[#3f6878] shadow-soft">
                {l ? `${Math.round(l.d)} cm` : ""}
              </div>
            </SceneLabel>
          </group>
        );
      })}
    </group>
  );
}

const SLOTS = ["w0", "w1", "w2", "w3", "nearest"] as const;

/** Distances from the selected piece to each wall and to its nearest neighbour. */
function Measurements({ room, hidden }: { room: Room; hidden?: boolean }) {
  const selection = useUIStore((s) => s.selection);
  const viewMode = useUIStore((s) => s.viewMode);
  const p = selection?.kind === "furniture" ? room.furniture.find((f) => f.id === selection.id) : undefined;
  const lines = React.useMemo(() => {
    const out: Partial<Record<(typeof SLOTS)[number], { a: { x: number; z: number }; b: { x: number; z: number }; d: number }>> = {};
    if (!p) return out;
    // the four nearest walls level with the piece (all four in a plain rectangle)
    nearestClearances(p, room, 4).forEach(([, c], i) => (out[SLOTS[i]] = { a: c.from, b: c.to, d: c.distance }));
    const mine = footprintParts(p);
    let best: { a: { x: number; z: number }; b: { x: number; z: number }; d: number } | undefined;
    for (const o of room.furniture) {
      if (o.id === p.id || CATEGORY_META[o.category].underlay || CATEGORY_META[p.category].underlay) continue;
      const g = partsGap(mine, footprintParts(o));
      if (g.distance > 0.5 && (!best || g.distance < best.d)) best = { a: g.from, b: g.to, d: g.distance };
    }
    if (best) out.nearest = best;
    return out;
  }, [p, room]);
  const visible = !!p && !hidden && viewMode !== "walk" && viewMode !== "plan";
  return (
    <group>
      {SLOTS.map((k) => {
        const l = lines[k];
        const show = visible && !!l && l.d > 0.5;
        return (
          <group key={k}>
            {show && <Segment a={l!.a} b={l!.b} y={2} color={k === "nearest" ? "#4f7a8c" : "#8f8173"} />}
            <SceneLabel position={l ? [(l.a.x + l.b.x) / 2, 4, (l.a.z + l.b.z) / 2] : [0, 0, 0]} zIndex={19} style={{ pointerEvents: "none", display: show ? undefined : "none" }}>
              <div className={`whitespace-nowrap rounded-full border px-1.5 py-px text-[10.5px] font-semibold tabular-nums shadow-soft ${k === "nearest" ? "border-[#c9dbe2] bg-[#f2f8fa] text-[#3f6878]" : "border-line bg-surface/95 text-ink-soft"}`}>
                {l ? `${Math.round(l.d)} cm` : ""}
              </div>
            </SceneLabel>
          </group>
        );
      })}
    </group>
  );
}

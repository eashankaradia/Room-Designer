"use client";

import * as React from "react";
import * as THREE from "three";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";
import { createPortal, useFrame, useThree } from "@react-three/fiber";
import { useUIStore } from "@/lib/store/uiStore";
import type { FurniturePlacement } from "@/lib/types";
import { CANDELA_TO_SCENE, defaultRoomLighting, isLight, kelvinToHex, lightOf } from "@/lib/lighting";
import { emittersOf } from "@/lib/lightMap";
import { MAX_IMAGES, mirrorGlow, type MirrorImage, type MirrorPose } from "@/lib/mirrorGlow";
import { archOutline, archShare, type MirrorShape } from "@/lib/furniture/mirrorShape";
import { OUTDOOR_GROUND, useSceneLighting } from "../lightingContext";
import { RoomRootContext, SceneRoomContext, useHouseRoom } from "../houseContext";
import { withCutawayShown } from "../cutaway";
import { useViewProgress } from "../progress";

/**
 * The glass sits this far (cm) in front of where it is placed, so the frame or
 * door behind it is clearly behind the mirror's plane and never drawn into its
 * own reflection (it showed as a flat wedge of frame colour across the glass).
 */
const GLASS_PROUD = 0.3;

const plain = new THREE.MeshStandardMaterial({ color: "#dfe5e6", roughness: 0.03, metalness: 1 });
applyGlassOffset(plain);

function applyGlassOffset(m: THREE.Material) {
  m.polygonOffset = true;
  m.polygonOffsetFactor = -2;
  m.polygonOffsetUnits = -8;
}

/**
 * Mirror glass facing +Z, w × h cm, centred at the origin. With reflections on
 * it is a true planar mirror (the room is drawn again from the mirror's side,
 * including walls that are cut away or hidden from the camera), otherwise a
 * shiny metal stand-in. Either way it throws some of the room's light back
 * out, as a soft panel of light. `shape` cuts the glass round (or oval) or arched.
 */
export function MirrorGlass({ w, h, shape = "rect" }: { w: number; h: number; shape?: MirrorShape }) {
  const on = useUIStore((s) => s.settings.mirrorReflections);
  const gl = useThree((s) => s.gl);
  const size = useThree((s) => s.size);
  const dpr = useThree((s) => s.viewport.dpr);
  const reflector = React.useMemo(() => {
    if (!on) return null;
    const geo = glassGeometry(w, h, shape);
    const [tw, th] = reflectionSize(gl);
    const r = new Reflector(geo, {
      // The shader overlay-blends this tint, where 0.5 (linear) leaves the
      // reflection exactly as bright as the room: just under that, because good
      // mirror glass gives back about 92% of the light, with a faint cool cast.
      color: new THREE.Color().setRGB(0.462, 0.47, 0.472, THREE.LinearSRGBColorSpace),
      textureWidth: tw,
      textureHeight: th,
      // The reflection is cut exactly at the glass, so the mirror's own backing
      // (3 mm behind, see GLASS_PROUD) stays out of it. No bias: three.js scales
      // the bias by the camera's distance in the orthographic view, which moved
      // the cut metres behind the glass, so the mirror showed the wall it hangs on.
      clipBias: 0,
      multisample: 0,
    });
    r.scale.set(w, h, 1);
    // Pull the glass forward in the depth buffer by a few of its smallest steps.
    // Phones often have a coarse depth buffer (16 bits), where a few millimetres
    // at room distance is less than one step: the frame behind the glass then
    // won the depth test and the mirror showed as a flat panel of frame colour.
    applyGlassOffset(r.material as THREE.Material);
    // Draw the reflection with cut-away walls (and what hangs on them) put back,
    // so a mirror shows the opposite wall even when the camera can't.
    const draw = r.onBeforeRender.bind(r);
    r.onBeforeRender = (...args: Parameters<THREE.Object3D["onBeforeRender"]>) => {
      withCutawayShown(() => withDisplayColoursLinear(args[0], args[1], () => draw(...args)));
      r.userData.drawn = true;
    };
    return r;
  }, [on, w, h, shape, gl]);

  // The reflection is the whole view drawn again from behind the glass, and the
  // mirror shows the part of it that falls inside its frame. So the picture has
  // to be as sharp as the screen, in the screen's shape: sized to the mirror it
  // came out blocky, worst of all on a tall phone screen.
  React.useEffect(() => {
    if (!reflector) return;
    const [tw, th] = reflectionSize(gl);
    reflector.getRenderTarget().setSize(tw, th);
  }, [reflector, gl, size.width, size.height, dpr]);

  // the corner badge counts mirrors until each has drawn its first reflection
  const frames = React.useRef(0);
  const counted = React.useRef(false);
  React.useEffect(() => {
    if (!reflector) return;
    const p = useViewProgress.getState();
    p.mirrorAdded();
    counted.current = true;
    frames.current = 0;
    return () => {
      if (counted.current) useViewProgress.getState().mirrorRemoved(false);
      counted.current = false;
      reflector.geometry.dispose();
      reflector.dispose();
    };
  }, [reflector]);
  useFrame(() => {
    if (!reflector || !counted.current) return;
    frames.current += 1;
    // off-screen or facing away, a mirror draws nothing: stop waiting for it
    if (reflector.userData.drawn || frames.current > 3) {
      counted.current = false;
      useViewProgress.getState().mirrorDrawn();
    }
  });

  return (
    <>
      {reflector ? (
        <primitive object={reflector} position={[0, 0, GLASS_PROUD]} />
      ) : (
        <PlainGlass w={w} h={h} shape={shape} />
      )}
      <MirrorBounce w={w} h={h} shape={shape} />
    </>
  );
}

/** The glass, 1 × 1 and centred (it is scaled to w × h; an arch needs the real size to keep its curve a half circle). */
function glassGeometry(w: number, h: number, shape: MirrorShape): THREE.BufferGeometry {
  if (shape === "round") return new THREE.CircleGeometry(0.5, 48);
  if (shape === "arch") return new THREE.ShapeGeometry(new THREE.Shape(archOutline(w, h).map(([x, y]) => new THREE.Vector2(x / w, y / h))));
  return new THREE.PlaneGeometry(1, 1);
}

/** Shiny metal stand-in for when reflections are off. */
function PlainGlass({ w, h, shape }: { w: number; h: number; shape: MirrorShape }) {
  const geometry = React.useMemo(() => glassGeometry(w, h, shape), [w, h, shape]);
  React.useEffect(() => () => geometry.dispose(), [geometry]);
  return <mesh scale={[w, h, 1]} geometry={geometry} material={plain} />;
}

/** The rectangle of light standing in for the glass: its size, and how far below the glass's centre it sits, cm. */
function glowPanel(w: number, h: number, shape: MirrorShape) {
  if (shape === "round") return { w: w * 0.82, h: h * 0.82, drop: 0 };
  const share = shape === "arch" ? archShare(w, h) : 1;
  return { w, h: h * share, drop: (h * (1 - share)) / 2 };
}

/**
 * The reflection is drawn without tone mapping and the mirror's own shader
 * tone-maps it, so things that skip tone mapping on screen (the sky colour
 * behind the windows and the ground outside) would be darkened twice: by the
 * exposure (low under realistic lighting) and the curve. Undo the exposure
 * for them while the reflection is drawn, so a window in a mirror looks as
 * bright as the window itself.
 */
function withDisplayColoursLinear(gl: THREE.WebGLRenderer, scene: THREE.Scene, draw: () => void) {
  const k = gl.toneMapping === THREE.NoToneMapping ? 1 : 1 / Math.max(0.05, gl.toneMappingExposure);
  if (k === 1) return draw();
  const bg = scene.background instanceof THREE.Color ? scene.background : null;
  const ground = outdoorGround(scene);
  const gm = ground && (ground.material as THREE.Material).toneMapped === false ? (ground.material as THREE.MeshBasicMaterial) : null;
  const bgWas = bg?.clone();
  const gWas = gm?.color.clone();
  bg?.multiplyScalar(k);
  gm?.color.multiplyScalar(k);
  try {
    draw();
  } finally {
    if (bg && bgWas) bg.copy(bgWas);
    if (gm && gWas) gm.color.copy(gWas);
  }
}

let groundCache: { scene: THREE.Scene; mesh: THREE.Mesh | undefined } | null = null;
function outdoorGround(scene: THREE.Scene) {
  if (!groundCache || groundCache.scene !== scene || !groundCache.mesh || !groundCache.mesh.parent) {
    groundCache = { scene, mesh: scene.getObjectByName(OUTDOOR_GROUND) as THREE.Mesh | undefined };
  }
  return groundCache.mesh;
}

/** Size of a mirror's reflection picture: the canvas, at most 2048 px on its long side. */
function reflectionSize(gl: THREE.WebGLRenderer): [number, number] {
  const v = gl.getDrawingBufferSize(new THREE.Vector2());
  const k = Math.min(1, 2048 / Math.max(v.x, v.y, 1));
  return [Math.max(64, Math.round(v.x * k)), Math.max(64, Math.round(v.y * k))];
}

/**
 * The light a mirror sends back into the room. Under realistic lighting it is
 * worked out from the light actually falling on the glass (see mirrorGlow);
 * otherwise a soft panel as bright as the room it faces.
 */
function MirrorBounce({ w, h, shape }: { w: number; h: number; shape: MirrorShape }) {
  const realistic = useUIStore((s) => s.settings.realisticLighting);
  const room = React.useContext(SceneRoomContext);
  const house = useHouseRoom();
  if (realistic && room && !house) return <RealisticMirrorGlow w={w} h={h} shape={shape} />;
  return <ViewMirrorBounce w={w} h={h} shape={shape} />;
}

const _p = new THREE.Vector3();
const _n = new THREE.Vector3();
const _inv = new THREE.Matrix4();

/**
 * Realistic lighting: 92% of the light reaching the glass goes back into the
 * room. The even light bounced round the room comes back as a soft panel the
 * size of the glass; the bright things the mirror faces (windows, lamps, the
 * sun) come back as lights where their reflections appear, behind the glass,
 * each shining out through the glass only. So a mirror opposite a window
 * throws a second, softer pool of daylight, and one in the sun throws a patch
 * of sunlight onto the wall or ceiling.
 */
function RealisticMirrorGlow({ w, h, shape }: { w: number; h: number; shape: MirrorShape }) {
  const room = React.useContext(SceneRoomContext)!;
  const root = React.useContext(RoomRootContext);
  const sky = useUIStore((s) => s.settings.sky);
  const anchor = React.useRef<THREE.Group>(null);
  const [pose, setPose] = React.useState<MirrorPose | null>(null);
  // where the glass is in the room (plan cm) and the way it faces; follows drags
  useFrame(() => {
    const g = anchor.current;
    const r = root?.current;
    if (!g || !r) return;
    _inv.copy(r.matrixWorld).invert();
    g.getWorldPosition(_p).applyMatrix4(_inv);
    _n.set(0, 0, 1).transformDirection(g.matrixWorld).transformDirection(_inv);
    const next: MirrorPose = { x: Math.round(_p.x), y: Math.round(_p.y), z: Math.round(_p.z), n: [round2(_n.x), round2(_n.y), round2(_n.z)], w, h };
    if (!pose || next.x !== pose.x || next.y !== pose.y || next.z !== pose.z || next.n.some((v, i) => v !== pose.n[i])) setPose(next);
  });
  const glow = React.useMemo(() => (pose ? mirrorGlow(room, sky, pose) : null), [room, sky, pose]);
  // room for every lamp, screen, window and sunbeam it could show, lit or not
  const slots = React.useMemo(
    () => Math.min(MAX_IMAGES, lightCount(room.furniture) + 2 * room.features.filter((f) => f.type === "window" || f.type === "bayWindow").length),
    [room.furniture, room.features],
  );
  const area = (w * h) / 10000;
  const big = area >= 0.02;
  const intensity = glow && big ? glow.diffuseLuminance * CANDELA_TO_SCENE : 0;
  const color = React.useMemo(() => new THREE.Color().setRGB(...(glow?.diffuseRgb ?? [1, 1, 1]), THREE.LinearSRGBColorSpace), [glow]);
  const target = root?.current;
  const panel = glowPanel(w, h, shape);
  return (
    <group ref={anchor} userData={{ mirrorLux: glow?.lux ?? 0 }}>
      {/* its lights stay in the scene when dark, so switching a lamp never changes how many there are (see redraw.tsx) */}
      {big && (
        // area lights shine towards -Z, so turn it round to face the room
        <rectAreaLight position={[0, -panel.drop, 0.6]} rotation={[0, Math.PI, 0]} width={panel.w / 100} height={panel.h / 100} intensity={intensity} color={color} />
      )}
      {big && target && pose && glow && createPortal(
        <>
          {Array.from({ length: Math.max(slots, glow.images.length) }, (_, i) => (
            <ImageLight key={i} image={glow.images[i] ?? DARK} at={[pose.x, pose.y, pose.z]} />
          ))}
        </>,
        target,
      )}
    </group>
  );
}
/** How many lights a mirror could show with everything switched on (a spotlight track is three, a light bar several). */
function lightCount(pieces: FurniturePlacement[]) {
  const furniture = pieces
    .filter((f) => isLight(f) || f.category === "tv")
    .map((f) => (f.category === "tv" ? { ...f, params: { ...f.params, tvOn: true } } : { ...f, light: { ...lightOf(f), on: true, lumens: 1 } }));
  return emittersOf({ furniture }, { ...defaultRoomLighting(), fixtures: 1, overhead: true }).length;
}
const DARK: MirrorImage = { kind: "lamp", pos: [0, 0, 0], candela: 0, angle: 0.5, kelvin: 2900 };
const round2 = (v: number) => Math.round(v * 100) / 100;

/** One reflected light: a spot at the reflection, aimed through the glass, its cone just filling it. Room cm. */
function ImageLight({ image, at }: { image: MirrorImage; at: [number, number, number] }) {
  const ref = React.useRef<THREE.SpotLight>(null);
  const aim = React.useMemo(() => new THREE.Object3D(), []);
  React.useLayoutEffect(() => {
    if (ref.current) ref.current.target = aim;
  }, [aim]);
  const intensity = image.candela * CANDELA_TO_SCENE;
  return (
    <>
      <primitive object={aim} position={at} />
      <spotLight
        ref={ref}
        position={image.pos}
        intensity={intensity}
        color={kelvinToHex(image.kelvin)}
        angle={image.angle}
        penumbra={0.35}
        distance={0}
        decay={2}
      />
    </>
  );
}

/**
 * The light a mirror sends back into the room: a soft panel of light the size
 * of the glass, as bright as the room it faces (daylight, lamps and bounce
 * light), coloured like the light falling on it.
 */
function ViewMirrorBounce({ w, h, shape }: { w: number; h: number; shape: MirrorShape }) {
  const L = useSceneLighting().room;
  const area = (w * h) / 10000;
  if (area < 0.02) return null;
  const day = Math.min(1, L.daylight);
  const lamps = Math.min(1.2, L.fixtures) * (L.overhead ? 1 : 0.6);
  // in scene units an area light of ~7.7 is a lit TV (220 nits); a well-lit room's walls are a fraction of that
  const intensity = 0.9 * (2.4 * day + 1.1 * lamps + 0.5 * L.ambient);
  const color = new THREE.Color(kelvinToHex(day >= lamps * 0.5 ? Math.max(L.sunKelvin, 5000) : 2900));
  const panel = glowPanel(w, h, shape);
  // area lights shine towards -Z, so turn it round to face the room
  return <rectAreaLight position={[0, -panel.drop, 0.6]} rotation={[0, Math.PI, 0]} width={panel.w / 100} height={panel.h / 100} intensity={intensity} color={color} />;
}

# Architecture

## Principles

1. **Centimetres are the source of truth.** Every stored length is in cm, exactly as the user entered it.
   The 3D scene works in metres (1 unit = 1 m). The room is drawn inside a group scaled by 1/100, so
   geometry code works directly in centimetres and conversion happens in one place (`src/lib/units.ts`).
2. **Never change the user's architecture.** Validation produces warnings; nothing is clamped, moved or
   resized automatically.
3. **Pure geometry, thin rendering.** Wall frames, opening rectangles, wall decomposition and validation
   are pure TypeScript in `src/lib/geometry` and unit tested. React Three Fiber components only map that
   data to meshes.
4. **Storage-agnostic state.** A single Zustand store holds projects and rooms. Phase 1 persists it to
   localStorage; Phase 5 swaps in Supabase with the same actions. Types mirror the SQL schema.

## Coordinate system

Plan view, looking down. The room's north-west interior corner is (0, 0).
X runs west to east along the room **length**; Z runs north to south along the **width**; Y is up.

Each wall has a local frame as seen standing inside the room facing it: `u` runs from the wall's left
corner to its right corner, `n` points into the room. Feature positions (`offsetCm`) are measured along
`u` from the left corner; the inspector also accepts "from right corner".

## Walls with real openings

`decomposeWall()` slices a wall elevation at every opening edge, merges the openings that span each
strip, and emits the remaining solid rectangles, then merges neighbouring strips. Each rectangle becomes a
box of the wall's thickness. This gives true holes for any number of doors and windows per wall, handles
overlapping openings, needs no CSG library, and is cheap to rebuild on every edit. North and south walls
extend by the wall thickness at each end to close the corners.

### Furniture

A `FurniturePlacement` stores its footprint **centre** (`xCm`, `zCm`), `elevationCm`, and
`rotationDeg` (clockwise seen from above, so the 3D rotation is `-deg` about Y and the SVG plan uses
`rotate(deg)`). Its model's local origin is bottom-centre: X is width, Z is depth, and the front faces +Z.
`modelKind` is `procedural` for generated approximations; `manufacturer` is reserved for real product
models so the two can never be confused.

While dragging, the live transform lives in `uiStore.preview` and is committed to the document once on
release, which keeps a drag to a single undo step. The TransformControls gizmo is portalled to the scene
root (the room group is scaled 1/100, which would shrink the gizmo).

### Sofas

`lib/furniture/sofa.ts` turns a sofa's size and parameters into a layout in its local frame: footprint
parts (one rectangle, or two for an L), arms, backs, bases and seats (each facing front or toward a return,
with a recliner flag) and the footrest area of open recliners. Left and right are as you face the sofa
(left is -X). The 3D model, the plan drawing and `footprintParts` (used for collisions, gaps and free-space
placement) all read this one layout.

### Materials and lighting

Wall finishes resolve per wall (`resolveWallFinish`) and are drawn to canvases at real scale
(`lib/materials/walls.ts`); wall boxes carry UVs in centimetres so `repeat = 1 / tile size`. Panelled
walls are split at the panel height with a rail. Furniture finishes use object-space triplanar mapping, so
procedural pieces need no UVs. Light fittings convert lumens to candela (point, spot, area) with one scene
factor; `effectiveLevel` applies each light's switch, the overhead switch and the room's fittings level.
The render mode mounts an `EffectComposer` (N8AO and ACES tone mapping) only while rendering, raises the
pixel ratio, enables shadows for the four brightest lights and captures after a few frames.

### Product import

`POST /api/products/extract { url }` (or `GET ?url=`) fetches the page server-side with `safeFetch`, which
rejects non-http(s) links, credentials, unusual ports and any host resolving to a private, loopback,
link-local or metadata address, re-checking every redirect hop, with a time and size limit. `extractFromHtml`
is a pure function (tested against fixture HTML) returning an `ExtractionResult` with a status
(`ok`, `partial`, `blocked`, `notProduct`, `failed`), per-field sources and plain-language notes.
`/api/proxy/image` and `/api/proxy/model` stream remote photos and GLB files through the same guard, so they
can be drawn into canvases and WebGL without CORS problems.

Products live in `projectStore.products`, shared by every project. A placement copies the product's size,
colours and shape when placed and keeps `productId`; deleting a product never changes a room.

## Source layout

```
src/lib/
  types.ts            domain model (Room, ArchitecturalFeature, Project…)
  units.ts            cm <-> scene units
  defaults.ts         room/feature factories, input limits and validation
  geometry/room.ts    wall frames, opening rectangles, areas
  geometry/walls.ts   wall decomposition, skirting runs
  geometry/validation.ts  advisory warnings
  geometry/furniture.ts   footprints, SAT overlap, gaps, snapping, layout checks
  furniture/catalog.ts    categories and the generic preset library
  products/               extraction (extract, dimensions, retailers), safe fetching, library helpers
  materials/          procedural, seamlessly tiling floor textures at true scale
  store/              projectStore (data, undo/redo, persistence), uiStore (view state)
  images.ts           reference images in IndexedDB
src/components/
  layout/             app shell, top bar, left sidebar, workspace, right inspector
  viewport/           R3F canvas, cameras and controls, room scene, feature meshes
  viewport/furniture/ procedural furniture models, selection, drag, gizmo, measurements
  furniture/          library panel, inspector, icons
  plan/               measured 2D floor plan (SVG in centimetres)
  room/, reference/   panels and forms
  ui/                 component kit on Radix primitives
supabase/migrations/  relational schema for Phase 5
tests/                unit tests (Vitest) and a headless-Chrome smoke test
```

## Decisions

- **Next.js 16 App Router, client-rendered editor.** The editor needs WebGL, IndexedDB and localStorage,
  so it loads with `next/dynamic({ ssr: false })`. Server routes will host product URL extraction (Phase 3)
  and Supabase calls.
- **OrbitControls + custom walk controls.** Orbit, dollhouse and top views use Drei's OrbitControls.
  The walkthrough uses drag-to-look (no pointer lock, so it works on touch and inside iframes) and clamps
  the viewer inside the room.
- **Dollhouse cut-away** hides any wall whose interior face points away from the camera and draws a
  low stub in its place, so the floor plan footprint stays readable.
- **Procedural textures** are drawn on canvases at a known real-world size per tile, so plank widths and
  tile sizes stay true to scale. They need no asset downloads.
- **Radix primitives + a small in-house kit** instead of a heavier component library, to keep the
  warm, minimal look without fighting defaults.
- **Zundo** provides undo/redo over document data only (not camera or selection).

## Phase plan

| Phase | Adds |
| --- | --- |
| 2 | Procedural furniture, placement with TransformControls, snapping, collisions, clearances |
| 3 | Add Product: server-side extraction (JSON-LD, Open Graph, microdata), manual fallback, library |
| 4 | Wall/floor materials library, lighting design and presets, high-quality render mode |
| 5 | Supabase auth, storage and autosave, designs and versions |
| 6 | AI design assistant, layout suggestions, design comparison |

## Known limitations

- Rooms are rectangular. L-shaped and irregular rooms need a polygon wall model; the wall-frame
  abstraction was written so walls can later be arbitrary segments.
- Bay windows use 45° sides.
- Data lives in one browser until Supabase arrives in Phase 5. Use Settings › Export to back up.
- Generated furniture models are approximate shapes, always labelled as such.
- Collision checks use footprint rectangles (two for L-shaped sofas), so a piece tucked under a table
  top is still reported as an overlap. Warnings never block you.
- The render is a rasterised still with ambient occlusion, not a path-traced image; reflections come from
  a generic environment, not the room.
- Many large retailers block requests from cloud servers, so their pages need manual entry. A browser
  extension or the retailer's own product feed would be the way around that.
- Uploaded photos and GLB files are stored in this browser only until Supabase Storage arrives (Phase 5),
  and aren't included in project exports.
- Only self-contained `.glb` files are supported; a `.gltf` with separate texture files is not.
- The image and model proxies are open endpoints on the deployment. They refuse private addresses and
  cap sizes, but should be rate-limited or put behind sign-in once accounts arrive (Phase 5).
- Snapping uses each piece's axis-aligned bounds, so pieces at odd angles snap by their outer box.

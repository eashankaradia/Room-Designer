# Room Designer

A 3D interior design and room planner. Recreate a real room from its measurements, add its architecture,
and explore it in an interactive 3D viewport. Built with Next.js, TypeScript, Tailwind CSS and
Three.js via React Three Fiber and Drei.

Phases 1 (room builder), 2 (furniture and placement) and 3 (product URL import) are built. See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for
how it is put together and what each later phase adds.

## Run it locally

You need Node.js 20.9 or newer (22 LTS recommended).

```bash
npm install
npm run dev
```

Open http://localhost:3000. For a production build:

```bash
npm run build
npm start
```

Your work is saved automatically in the browser (localStorage for room data, IndexedDB for reference
images). Supabase persistence and accounts arrive in Phase 5; the schema is already designed in
`supabase/migrations/0001_initial_schema.sql`.

## Checks

The product browser test needs fixture pages, because real shops aren't reachable from CI:

```bash
node tests/e2e/fixtures/server.mjs 3200 &
ROOM_DESIGNER_TEST_ALLOW_LOCAL_FETCH=1 npx next start -p 3100 &
node tests/e2e/products.mjs http://localhost:3100 http://127.0.0.1:3200
```

`ROOM_DESIGNER_TEST_ALLOW_LOCAL_FETCH` lets the importer fetch 127.0.0.1 for that test only. It is ignored on
Vercel; never set it in production.


```bash
npm run typecheck   # TypeScript
npm run lint        # ESLint
npm test            # unit tests: geometry, units, validation, texture tiling
npm run test:e2e    # browser smoke test against a running server on :3000 (needs Chrome; set CHROME_PATH if it isn't /usr/bin/google-chrome)
```

## What Phase 1 does

- **Rooms from real measurements.** Length, width, ceiling height, wall thickness and skirting height in
  centimetres. These are interior (finished surface) dimensions. Out-of-range values are rejected, never
  silently changed.
- **Architecture.** Doors (single/double, hinge side, swing direction, shown-open angle), windows (pane
  layout, window board), bay windows, radiators (panel/column), built-in cupboards, chimney breasts with
  an optional fireplace, alcoves/recesses, pillars and boxing, and sockets/switches. Every feature has
  editable width, height, height from floor and position, measured from either corner of its wall.
- **Real openings.** Doors, windows, bays and alcoves cut actual holes in the wall geometry. You can see
  through windows and walk to a door.
- **Warnings, not corrections.** Features that run past a wall end, through the ceiling, or overlap each
  other are flagged. Nothing is moved or resized automatically.
- **Views.** 3D orbit, dollhouse (walls nearest the camera cut away), top-down orthographic, eye-level
  walkthrough (drag to look, WASD to walk), and a measured 2D floor plan with dimension chains.
  Perspective/orthographic toggle, per-wall visibility, ceiling toggle, reset view and PNG screenshots.
- **Finishes.** Procedural floor textures at true scale (oak, dark oak, walnut, herringbone, carpets,
  limestone, porcelain, concrete), wall colour per wall, ceiling and joinery colours.
- **References.** Upload photos of the real room and show them beside the 3D view or overlaid on it.
  Upload a floor plan image, calibrate its real-world width and position, and trace over it in the 2D plan
  or on the 3D floor.
- **Projects and rooms.** Multiple projects, rooms per project, duplicate and delete, undo/redo
  (Ctrl+Z / Ctrl+Shift+Z), JSON export/import.

## What Phase 2 adds

- **Furniture library.** 27 generic pieces with typical UK sizes: sofas (including a chaise sofa),
  armchairs, coffee, dining and bedside tables, dining chairs, beds, wardrobes, chests of drawers,
  sideboards, TV units, rugs, lamps (floor, table, pendant), mirrors, curtains, plants and decoration.
  Each is an **approximate procedural model** drawn from its dimensions and clearly labelled as such;
  none claims to be a manufacturer's model. Real products arrive in Phase 3.
- **Placement.** Add from the Furniture Library or the Add furniture menu. Click a piece to select it,
  then drag it across the floor (3D or plan). The Move / Rotate / Resize gizmo works on any axis; rotation
  steps in 15° while snapping is on. Every value can also be typed: width, depth, height, X/Z position,
  height off the floor and rotation, plus shape options (arms, chaise side, table shape, fronts, legs…).
- **Snapping.** Pieces snap to wall faces, the room's centre lines and other pieces' edges and centres,
  with guides drawn while dragging. Hold Alt to place freely, or switch snapping off.
- **Measurements.** The selected piece shows its distance to every wall and to its nearest neighbour,
  in 3D and on the plan.
- **Layout checks (warnings only).** Overlapping pieces, pieces through a wall or too big for the room,
  blocked door swings, windows, radiators and built-ins, and gaps under 60 cm between large pieces.
  Nothing is ever moved for you; every warning can be ignored.
- **Editing.** Duplicate, delete, lock, against-the-nearest-wall, centre, drop to floor. Every change is
  one undo step, including a whole drag.
- **2D plan.** Furniture drawn at true scale with its front edge marked, drag-to-move with snapping,
  and the same warnings and measurements.

## What Phase 3 adds

- **Add Product.** Paste a product link from any retailer. The server fetches the page and reads
  schema.org JSON-LD (including `@graph`, ProductGroup variants, offers and QuantitativeValue sizes),
  microdata, Open Graph / product meta tags, and specification tables or text such as
  "H55 x W200 x D40cm", "Width: 120 cm" or "Length 118 cm". You get the name, retailer, brand, price,
  description, photos, dimensions, colours, materials and a suggested category, each marked as found on
  the page, and the text the dimensions were read from.
- **Check before saving.** Every field is editable. Missing values stay empty rather than guessed; unusual
  sizes (wrong units, swapped width/depth) are flagged but never changed.
- **Blocked pages.** Retailers that refuse automated requests (in testing from Vercel: Amazon, Wayfair,
  Next, DFS, Furniture Village and La Redoute) are reported as such, and you enter the details yourself.
  The link is always kept. John Lewis, IKEA, Dunelm and Habitat were read successfully.
- **Product library** (Product Collections): search, filter, edit, delete, open on the retailer's site,
  and place any product in any room as often as you like without importing it again. Editing a product
  can optionally update the copies already placed.
- **3D representation, always labelled:** the manufacturer's GLB (linked from the page, pasted, or
  uploaded) scaled to the product's dimensions; or an approximate model generated from the dimensions,
  coloured from the product photo, with the photo laid on rugs and prints. A file that fails to load falls
  back to the generated model and says why.
- **Free-space placement.** New pieces drop into the nearest clear floor instead of on top of others.

## Keyboard

| Key | Action |
| --- | --- |
| 1 – 5 | 3D, Dollhouse, Top, Walk, Plan |
| F | Reset the view |
| W A S D / arrows | Walk (walk mode), Shift to hurry |
| Ctrl+Z, Ctrl+Shift+Z | Undo, redo |
| Delete | Delete the selected feature or furniture (unless locked) |
| Arrows | Nudge the selected furniture 1 cm (Shift: 10 cm) |
| R / Shift+R | Rotate the selected furniture 90° clockwise / anticlockwise |
| G / S | Move / resize gizmo |
| Ctrl+D | Duplicate the selected furniture |
| Alt (while dragging) | Ignore snapping |
| Esc | Clear selection |

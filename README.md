# Room Designer

A 3D interior design and room planner. Recreate a real room from its measurements, add its architecture,
and explore it in an interactive 3D viewport. Built with Next.js, TypeScript, Tailwind CSS and
Three.js via React Three Fiber and Drei.

Phases 1 (room builder), 2 (furniture and placement), 3 (product URL import) and 4 (materials, lighting and rendering) are built. See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for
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

## Adding things to choose from

Each kind of thing is one list. Add an entry and the Add menu, search, properties panel, plan and saving follow.

| To add | Edit | Draw it in |
| --- | --- | --- |
| An accessory or home tech | `src/lib/furniture/decor.ts` (`DECOR`, group `tech` for tech) | `src/components/viewport/furniture/DecorModel.tsx` |
| Garage storage | `src/lib/furniture/garage.ts` (`garageLayout` says where every shelf, door and tool board is; `GARAGE` is what the Add menu offers) | `src/components/viewport/furniture/garage`; its controls are in `src/components/furniture/GarageFields.tsx` |
| Shelf, bookcase, cabinet and media wall designs | `shelvingLayout`, `cabinetLayout` and `mediaWallLayout` in `src/lib/furniture` say where every board, door and drawer is; the choices are optional settings in `ProceduralParams` | `ShelvingModel.tsx`, `CabinetModel.tsx`, `MediaWallModel.tsx` and shared `StorageParts.tsx`; the controls are in `src/components/furniture/StorageDesign.tsx` |
| A ready-made media wall | `src/lib/furniture/mediaWallDesigns.ts` (offered in the Add menu and as "Design" in the panel); a new facing for its middle goes in `mediaFacing.ts` | nothing, unless it has a new part |
| "Fill it for me" | `THEMES` and `SUITS` in `src/lib/furniture/autofill.ts`: what goes in, and which rooms it is offered in | None: the things come from `stuff.ts` |
| A material (fabric, wood, metal, stone) | `src/lib/materials/surfaces.ts` (`SURFACE_FINISHES`), and a maker in `scripts/materials/make.py` for its grain or weave, colour and relief. Then `node scripts/materials/swatches.mjs` draws its picture for the picker | `surfaceMaterial()` in `src/components/viewport/surfaceMaterials.ts` draws them all: use it (or `sharedSurface()` for many small things) rather than a plain colour. Grain runs along the longest side of each part; `userData.grain` on the shape (0, 1 or 2 for x, y or z) says otherwise |
| Something new to check in the test room | `src/lib/testRoom/rooms.ts` (`TEST_ROOMS`). `/test-room?room=living&light=warmEvening&view=close` opens it, saving nothing; `node tests/e2e/test-room.mjs` photographs every room | nothing |
| A part that can have its own colour | `src/lib/furniture/parts.ts` (`partsOf`) | read it with `m.part(id, fallback)` in the piece's model |
| A ready-made bed | `MADE_BEDS` in `src/lib/furniture/bedding.ts`, which also says where pillows and cushions go; the controls are in `src/components/furniture/BedSection.tsx` | nothing; a new layer or fold goes in `src/components/viewport/furniture/bedding` |
| A bedding pattern | `BedPrint` in `src/lib/types.ts` and `PRINTS` in `src/components/viewport/furniture/bedding/prints.ts` | `drawPrint` in the same file |
| A frame design (mirrors, pictures, photo frames) | `FrameDesign` in `src/lib/types.ts` and `FRAMES` in `src/lib/furniture/frames.ts` (its shape across and along, used for the model and for its little picture in the panel) | nothing, unless it needs loose parts: `src/components/viewport/furniture/frame/Frame.tsx` |
| A gallery wall layout | `GALLERY_LAYOUTS` in `src/lib/furniture/gallery.ts` | nothing |
| A ready-made look | `src/lib/furniture/looks.ts` (`LOOKS`; what each kind of piece is made of is `MADE_OF`) | nothing |
| A choice, or a ready-made design, for walk-in showers | `src/lib/furniture/walkIn.ts` (`WALK_IN_OPTIONS`, `WALK_IN_DESIGNS`; `walkInLayout` says where everything is, for the model and the plan) and `WalkIn` in `src/lib/types.ts` | `src/components/viewport/furniture/WalkInShower.tsx`; the controls are in `src/components/furniture/WalkInSection.tsx` |
| A choice of design for a kind of piece | `src/components/furniture/designRows.tsx`, stored in `ProceduralParams` | the piece's model |
| A dressing table design | `src/lib/furniture/dressingTable.ts` (`TABLE_DESIGNS`, `dressingTablePresets`; its mirror, side shelves and outline from above are there too) | `src/components/viewport/furniture/dressing/buildDressingTable.ts` |
| A light fitting | `src/lib/furniture/lights.ts` (`LIGHT_STYLES`, and where its light comes from in `styledSources`) | `src/components/viewport/furniture/StyledLamp.tsx` |
| A TV panel style or material | `src/lib/furniture/tvPanel.ts` (`PANEL_STYLES`, `PANEL_LOOKS`) | `src/components/viewport/furniture/TvPanelModel.tsx` |
| A cooker, hob, hood, sink, fridge or other kitchen appliance design | `src/lib/furniture/kitchenware.ts` (`KITCHEN_DESIGNS`) | `src/components/viewport/furniture/kitchen/buildKitchen.ts` |
| Something for the garden | `src/lib/garden/items.ts` (`GARDEN_ITEMS`) | `src/components/viewport/garden/buildItem.ts` |
| A tree or plant for the garden | `src/lib/garden/plants.ts` (`GARDEN_PLANTS`) | `src/components/viewport/garden/buildPlant.ts` |
| A patio, bed, path or pond | `src/lib/garden/items.ts` (`GARDEN_AREAS`) | nothing, unless it needs a new shape (`AreaModel.tsx`) |
| A fence, wall or hedge | `src/lib/garden/boundaries.ts` (`BOUNDARIES`) | `src/components/viewport/garden/buildBoundary.ts` |
| A ground covering | `src/lib/materials/grounds.ts` | the same entry |
| A car | `src/lib/furniture/cars.ts` (`CARS`) and its lines in `scripts/cars/cars.py` | `public/cars`, made by `scripts/cars` |

The Add menu's sections and the headings inside them are in `src/lib/furniture/addMenu.ts`. A new piece shows up under
its category or home item group by itself; a whole new category or group shows under "Everything else" until it is given a
section there.

See every model at once in `npm run dev` at `/plants-preview?cat=garden`, `?cat=gardenArea`, `?cat=gardenWall`, `?cat=car`,
`?cat=decoration` or `?cat=appliance&group=sink,hob`.

The cars are original shapes, built from the makers' published measurements and lines drawn for this app, so there is no
outside model or licence to keep track of. To change one, edit `scripts/cars/cars.py` and run:

```
pip install numpy scipy matplotlib scikit-image && npm i --no-save meshoptimizer
mkdir -p /tmp/cars && python scripts/cars/build.py /tmp/cars && node scripts/cars/pack.mjs /tmp/cars public/cars
```

Add `&tries=[{"params":{"legs":"hairpin"}},{"look":"boho"}]` (and `&only=sofa-3` for one piece) to see a piece once for each change.

A garden is a room with `kind: "garden"`. Outdoors the sun is one light with real shadows, placed by the date, the time and
the way the garden faces (`src/lib/garden/outdoorLight.ts`).

Every piece needs a picture (`public/previews`), or `tests/previews.test.ts` fails. With the app running, `node scripts/previews/make.mjs` draws the ones that are missing or whose size, colours or design changed. After changing how a model itself is drawn, name its pieces: `node scripts/previews/make.mjs sofa-3 armchair`.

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

## What Phase 4 adds

- **Wall finishes**, for all walls or each wall on its own: paint (matt, eggshell, satin), seven
  wallpapers, four panelling styles at dado, 120 cm, full or custom height with its own colour above, and
  plaster and tile (limewash, microcement, Venetian plaster, brick, metro tile). Patterns repeat at their
  real size in centimetres.
- **Floors, skirting and ceiling**: oak, dark oak, walnut, herringbone, carpets and stone/tile with surface
  relief; square, bullnose or ogee skirting.
- **Furniture finishes**: fabrics (linen, bouclé, velvet, wool), leather, oak, walnut, dark oak, ash,
  lacquer, brass, black metal, chrome, marble, travertine and rattan, for the main and accent parts.
- **Curtains and blinds** for each window or bay: curtains, sheers, roman, roller and venetian blinds,
  with length and how far they are drawn. Curtains hang from a pole or a track, as wide as the window, a bit
  wider, wall to wall or any width you type, and you choose how much each one covers when open.
- **Rugs** with patterns. **Saved schemes** store a floor, wall, ceiling and skirting combination you can
  apply to any room; they never touch dimensions or furniture.
- **Lighting**: ceiling lights, pendants, spotlights, wall lights, table and floor lamps and LED strips,
  each with on/off, brightness in lumens, colour temperature, beam and direction, plus lampshades.
  Presets (Daylight, Bright daytime, Warm evening, Ambient evening), sun direction and height, fill light,
  an overhead-lights switch and exposure. Lights are physically based, so a 2700 K lamp looks warm.
- **Sofas**: straight, chaise (left or right) and corner sofas with an arm or open chaise end, set up with
  real seat height, cushion depth, arm and foot sizes; any seats can be recliners, shown open or closed.
  The plan, the 3D model and the collision footprint come from one layout, so they always agree, and the
  floor inside an L is free.
- **New pieces**: TVs from 32" to 98" on the wall or on a stand (screen on or off), leaning floor mirrors,
  arched mirrors, bar stools, side tables and bathroom mirror cabinets. "Onto…" sets a piece on the unit below it.
- **On-screen toolbar** for the selected piece: light or TV switch, lock, duplicate, delete, gizmos.
- **Views**: realistic 3D, dollhouse, top, eye-level walk and 2D plan; save camera views per room.
- **Render**: a still at 1–3× resolution with ambient occlusion and shadows from the brightest
  fittings, downloadable as PNG. Screenshots are still one click.

## Homes, designs and options

- **House view** (key 6): every room of the home on one plan. Drag rooms into place; they snap so
  neighbouring rooms share a wall. Turn rooms 90°, put them on other floors, and see all the rooms
  together in 3D. Moving a room in the house never changes its size.
- **Room designs**: each room has a starter room (its architecture plus what you already own) and as many
  designs as you like. A new design starts from the starter (only owned pieces) or copies the current one.
  Switch designs from the breadcrumb, and compare up to three side by side with plans and the cost of the
  new pieces.
- **All designs together**: the grid icon beside the design arrows opens every design as a picture, for one room
  or the whole home. Pictures are drawn on the device and kept until the design changes (`lib/designSnapshots.ts`).
- **Owners**: a design can belong to one or more people in the household (`RoomDesign.owners`), shown as name tags,
  with a filter by person. Until someone chooses, it belongs to whoever made it; a starter room is nobody's.
- **I already own this** on any piece marks it as owned.
- **Options to compare**: put several TV units, coffee tables or sofas in one spot and flick between them with
  the arrows on the toolbar. Each option keeps the spot's back edge, so wall pieces stay on the wall.
- **Pull-out TV brackets**: a wall TV can hang flat or on a bracket that pulls out and turns, up to where its corner would meet the wall. The room's checks, the plan and the light it gives follow it.
- **TV wall mounting**: one button mounts a TV on the wall above its unit, centred and at a sensible height.

## Snapping, people and inspiration

- **Snapping while dragging** (plan and 3D): pieces pull flush to a wall when close, and line up with the edges and centres of nearby pieces. Hold Alt to drag freely. Wall pieces (wall-mounted TVs, wall lamps, cabinets) slide along the wall they are on; a TV or table lamp dropped on a unit sits on top of it.
- **Against a wall**: the inspector has one button per wall (north, east, south, west), so you choose the wall.
- **People**: add a standing, walking or child figure from the furniture library. Drop one on a sofa, chair, stool or bed to sit them there, or use "Sit on ..." in the inspector. Walking people wander the free floor. "Hide people" / "Show people" toggles them. People are ignored by layout warnings. "Plain figure, for scale" makes one all grey.
  Their shapes and pictures (public/people) are built from public domain MakeHuman data by `scripts/people/build.py`; how to run it is at its top.
- **Clothes**: `viewport/furniture/dressing/garments.ts` draws anything hung, draped over a bar or folded, and `shoes.ts` shoes. Wardrobes, dressing room units, storage and laundry pieces all use them.
- **Labels**: hover a button with a mouse, or long-press it on a phone, to see what it does.
- **Inspiration**: paste a Pinterest, Instagram or web link to save the post's picture, title and author (a copy of the picture is kept in this browser). Instagram usually hides posts from servers; add a screenshot instead and the link is kept. Tag a pin to a room, add a note, open the board, or use a pin as a room reference image.

## Playing the house through its day

The play button (bottom right of a room, or at the top of the House view) shows the home live, for looking at only. An hour passes every half minute or so: the sun goes round, curtains close and lamps come on when it gets dark, the TV plays while somebody watches it, and everyone in the home gets something else to do each hour. Pick a vibe (cosy, film night, friends over, bedtime) or drag the clock.

- `lib/live/day.ts` is the clock and the vibes, `cast.ts` decides who does what and where, `house.ts` makes copies of the rooms as they are at that hour, and `liveStore.ts` plays them. Nothing is written to the project.
- To add something for people to do: a `Doing` in `cast.ts` (with what it needs and when they fancy it), how it goes in `lib/people/day.ts`, and its pose in `viewport/people/body.ts`.
- The number of lights and materials must stay the same from hour to hour, or phones freeze while shaders are built: `node tests/e2e/live-day.mjs` checks it.

## Home page and product library page

- **Home page** (Home in the menu, or the logo): quick links to your rooms and your furniture and products.
- **Starter room = what you own**: anything added to the starter room counts as owned. Ticking "I already own this" in another design adds the piece to the starter room too. Older starter rooms with unowned pieces get a prompt to move them into a new design (nothing is lost) or mark them as owned.
- **Design descriptions**: add a note to each room design; it shows on the list, the home page and Compare.
- **Furniture & products**: one menu section with your saved products and the generic furniture. "Full page" opens a full-screen library with filters (type, shop, placed or not, 3D model, maximum price), sorting, grouping (type, shop, room) and a detail view for each product.
- Materials and Lighting say which room (and design) they change, with a room switcher.

## Light, sun and curtains

- **Lights and curtains** (bulb button above the view): switch each light or TV on and off, or all at once, and open or close the curtains and blinds. A TV that is on shows a made-up streaming menu being scrolled through (`src/lib/art/streamingMenu.ts`). Switching a light on in daylight turns the room's fittings up so you can see it.
- **Light map**: colours the floor (or table height) by how many lux land there, in 3D and on the plan, with average, darkest and brightest figures and a guide to what each level suits. It's worked out from each bulb's lumens and distance (inverse-square law), a lit TV screen, and light bounced off pale walls. The legend also gives an estimate of the daylight coming in.
- **Sunlight**: pick a season and a time of day (UK, with British Summer Time). The sun's direction, height, brightness and colour follow. The detailed sliders are under "Fine-tune the sun".
- **Which way the room faces**: set the compass bearing of a wall (for example the main window wall faces 30°). The sun then comes in on the right side, and the plan shows a north arrow.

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

## Comments on view-only links

- Anyone with a view-only link can comment on a piece, a door or window, a wall or the whole room, without an account. They
  still can't change anything. You and your household see the comments in the room and can delete any of them.
- A link can reach strangers, so comments are plain text with a limit on length and on how many a link takes, and the speech
  bubble beside a link in Share switches comments off for it.
- The rules live in the database (`supabase/migrations/0005_room_designer_comments.sql`). `bash tests/sql/comments.sh` checks
  them on a throwaway local Postgres; `node tests/e2e/comments.mjs` checks the screens. Until that migration has run, the app
  hides comments.

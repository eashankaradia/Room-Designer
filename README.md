# Room Designer

A 3D interior design and room planner. Recreate a real room from its measurements, add its architecture,
and explore it in an interactive 3D viewport. Built with Next.js, TypeScript, Tailwind CSS and
Three.js via React Three Fiber and Drei.

This is **Phase 1: foundation and room builder**. See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for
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

## Keyboard

| Key | Action |
| --- | --- |
| 1 – 5 | 3D, Dollhouse, Top, Walk, Plan |
| F | Reset the view |
| W A S D / arrows | Walk (walk mode), Shift to hurry |
| Ctrl+Z, Ctrl+Shift+Z | Undo, redo |
| Delete | Delete the selected feature (unless locked) |
| Esc | Clear selection |

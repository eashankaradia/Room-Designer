// Designing the outside of the house: tapping a wall or window, finishes that reach a wall, a side or the
// whole house, schemes that keep each other safe, and the same finish on the rooms in 3D.
// Usage: node tests/e2e/exterior.mjs [baseUrl]   PHONE=1 for phone size, SHOTS=<folder> for the pictures,
// PRESENT=Day|"Golden hour"|Night only takes pictures of the house shown off then, ROOFS=1 only takes pictures of roofs, HALVES=1 of a different top and bottom (SIDES=1 from every side), WINDOWS=1 of window frames and glass, DETAIL=1 of lines on the glass, shutters, boxes and surrounds, TRIMS=1 of sills, surrounds, canopies and garage doors, LOOKS=1 only takes a picture of every side in every ready-made scheme.
import { chromium } from "playwright-core";
import { kitchenHome } from "./helpers.mjs";

const base = process.argv[2] ?? "http://localhost:3000";
const shots = process.env.SHOTS ?? "/tmp";
const phone = process.env.PHONE === "1";
const looks = process.env.LOOKS === "1";
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/opt/pw-browsers/chromium", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"] });
const check = (c, m) => {
  if (!c) throw new Error("FAILED: " + m);
  console.log("ok -", m);
};
const page = await browser.newPage({ viewport: phone ? { width: 390, height: 780 } : { width: 1200, height: 700 } });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
page.setDefaultTimeout(12000);
await kitchenHome(page, base);

await page.evaluate(() => {
  const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
  const k = raw.state.rooms[0];
  const win = (id, wall, offsetCm, widthCm, elevationCm, heightCm, extra = {}) => ({ type: "window", id, wall, label: id, offsetCm, widthCm, elevationCm, heightCm, paneColumns: 2, paneRows: 1, sillDepthCm: 4, frameColor: "#f4f3ef", ...extra });
  const blank = { ...k, shape: undefined, furniture: [], designs: [], activeDesignId: "", views: [], wallThicknessCm: 12, ceilingHeightCm: 240 };
  const room = (id, name, lengthCm, widthCm, xCm, zCm, level, features) => ({ ...structuredClone(blank), id, name, lengthCm, widthCm, house: { xCm, zCm, rotationDeg: 0, level }, features });
  raw.state.rooms = [
    room("living", "Living room", 420, 380, 0, 0, 0, [win("Living window", "south", 110, 200, 70, 140, { paneColumns: 3 })]),
    room("hall", "Hall", 200, 380, 432, 0, 0, [{ type: "door", id: "front", label: "Front door", wall: "south", offsetCm: 55, widthCm: 90, heightCm: 205, elevationCm: 0, leaves: 1, hinge: "left", swing: "inward", openAngleDeg: 0, color: "#2f4a3e", glazing: "half", leadsOutside: true }]),
    room("kitchen", "Kitchen", 632, 340, 0, -352, 0, [win("Patio doors", "north", 80, 240, 0, 210, { style: "slidingDoors" }), win("Kitchen window", "east", 100, 120, 100, 100)]),
    room("bed", "Bedroom", 420, 380, 0, 0, 1, [win("Bedroom window", "south", 120, 180, 85, 120, { paneColumns: 3 })]),
    room("small", "Small bedroom", 200, 380, 432, 0, 1, [win("Small window", "south", 40, 110, 95, 110)]),
    room("bath", "Bathroom", 420, 340, 0, -352, 1, [win("Bathroom window", "north", 150, 100, 100, 90)]),
  ];
  raw.state.activeRoomId = "living";
  localStorage.setItem("room-designer:v1", JSON.stringify(raw));
});
await page.reload();
await page.locator("canvas").first().waitFor();
await page.getByRole("button", { name: "House", exact: true }).first().click();
await page.getByRole("radio", { name: "Exterior" }).click();
const canvas = page.getByTestId("exterior-canvas").locator("canvas");
await canvas.waitFor();
const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem("room-designer:v1")).state);
const project = async () => (await saved()).projects.find((p, _, all) => p.exteriors || all.length === 1);
const design = async () => { const p = await project(); return p.exteriors.find((x) => x.id === p.activeExteriorId); };
const feature = async (id) => (await saved()).rooms.flatMap((r) => r.features).find((f) => f.id === id);
const settle = (ms = 1800) => page.waitForTimeout(ms);
const from = async (name) => { await page.getByRole("group", { name: "Look from" }).getByRole("button", { name, exact: true }).click(); await settle(2600); };
const shot = (name) => canvas.screenshot({ path: `${shots}/exterior-${phone ? "phone-" : ""}${name}.png` });
const panel = page.getByTestId("exterior-panel");
await settle(3000);

const roofFold = async () => { const f = panel.getByRole("button", { name: /^Roof$/i }).first(); if (!(await page.getByTestId("exterior-roof").count())) await f.click(); };
if (process.env.ROOFS === "1") {
  const roof = page.getByTestId("exterior-roof");
  await roofFold();
  for (const [shape, tile, front] of [["Gable", "Plain clay tiles", ["Corner", "Front", "Right", "Back", "Everything"]], ["Hipped", "Natural slate", ["Corner", "Everything"]], ["Flat", "Green roof", ["Everything"]]]) {
    await roof.getByRole("radio", { name: shape }).click();
    await roof.getByRole("button", { name: tile }).click();
    if (shape !== "Flat") await roof.getByRole("radio", { name: shape === "Gable" ? "Two" : "One", exact: true }).click();
    await settle(2500);
    for (const f of front) { await from(f); await shot(`roof-${shape.toLowerCase()}-${f.toLowerCase()}`); }
  }
  check(!errors.length, "no errors on the page" + errors.slice(0, 2).join());
  await browser.close();
  process.exit(0);
}
if (process.env.HALVES === "1") {
  // a different top and bottom, corner stones and a base
  const sets = [
    { wall: { material: "redBrick", color: "#a4553c" }, upper: { material: "smoothRender", color: "#eceae3" }, corners: { style: "stone" }, roof: { shape: "gable", covering: "slate" } },
    { wall: { material: "multiBrick", color: "#9a5b45" }, upper: { material: "tudorFrame", color: "#ece5d3" }, band: { style: "timber" }, roof: { shape: "gable" }, plinth: { style: "brick", heightCm: 40 } },
    { wall: { material: "flint", color: "#7d7f80" }, upper: { material: "smoothRender", color: "#b9c8cf" }, splitCm: 120, band: { style: "brick" }, corners: { style: "brick" }, plinth: { style: "painted", heightCm: 30 } },
    { wall: { material: "smoothRender", color: "#c8c8c4" }, upper: { material: "timberSlats", color: "#a8744a" }, splitCm: 370, band: { style: "stone" }, plinth: { style: "stone", heightCm: 45 } },
    // on the front only, and the others in the bottom's finish or one of their own
    { wall: { material: "redBrick", color: "#a4553c" }, upper: { material: "smoothRender", color: "#eceae3" }, splitSides: ["south"], roof: { shape: "gable", covering: "slate" }, band: { style: "stone" } },
    { wall: { material: "redBrick", color: "#a4553c" }, upper: { material: "smoothRender", color: "#b9c8cf" }, rest: { material: "buffBrick", color: "#c9a878" }, splitSides: ["south", "north"], splitCm: 120 },
  ];
  for (const [i, s] of sets.entries()) {
    if (process.env.SIDES === "1" && i !== 0 && i < 4) continue;
    await page.evaluate((s) => {
      const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
      const p = raw.state.projects.find((x) => x.id === raw.state.rooms[0].projectId);
      p.exteriors = [{ id: "t", name: "Halves", createdAt: "", design: { front: "south", ...s } }];
      p.activeExteriorId = "t";
      localStorage.setItem("room-designer:v1", JSON.stringify(raw));
    }, s);
    await page.reload();
    await settle(2500);
    if (!(await page.getByTestId("exterior-canvas").count())) {
      await page.getByRole("button", { name: "House", exact: true }).first().click();
      await page.getByRole("radio", { name: "Exterior" }).click();
    }
    await settle(3500);
    await shot(`halves-${i}-corner`);
    await from(i % 2 ? "Left" : "Front");
    await shot(`halves-${i}-flat`);
    if (process.env.SIDES === "1") for (const s of ["Front", "Back", "Left", "Right"]) { await from(s); await shot(`halves-${i}-${s}`); }
  }
  check(!errors.length, "no errors on the page" + errors.slice(0, 2).join());
  await browser.close();
  process.exit(0);
}
if (process.env.TRIMS === "1") {
  const sets = [
    { wall: "redBrick", color: "#a4553c", band: { style: "stone" }, roof: { shape: "gable", covering: "slate" }, windowTrim: { sill: "stone", head: "keystone" }, trims: { front: { canopy: "porch", head: "stone" } }, look: "georgian" },
    { wall: "buffBrick", color: "#c7a977", band: { style: "brick" }, roof: { shape: "hip" }, windowTrim: { sill: "brick", head: "soldier" }, trims: { front: { canopy: "pitched", head: "soldier" } }, look: "boarded" },
    { wall: "smoothRender", color: "#eceae3", windowTrim: { sill: "slate", surround: "band", surroundColor: "#a5a39d" }, trims: { front: { surround: "pilasters", canopy: "none" } }, look: "ribbed" },
    { wall: "redBrick", color: "#a4553c", windowTrim: { sill: "timber", head: "timber" }, trims: { front: { canopy: "flat", canopyColor: "#383e42" } }, look: "smooth" },
  ];
  for (const [i, s] of sets.entries()) {
    await page.evaluate((s) => {
      const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
      const { rooms, projects } = raw.state;
      const { wall, color, look, ...design } = s;
      const p = projects.find((x) => x.id === rooms[0].projectId);
      p.exteriors = [{ id: "t", name: "Trims", createdAt: "", design: { wall: { material: wall, color }, front: "south", ...design } }];
      p.activeExteriorId = "t";
      const living = rooms.find((r) => r.id === "living");
      living.features = [{ type: "door", id: "garage", label: "Garage door", wall: "south", offsetCm: 80, widthCm: 240, heightCm: 210, elevationCm: 0, leaves: 1, hinge: "left", swing: "inward", openAngleDeg: 0, color: "#e6e4dd", garage: { opens: "sectional", look, windows: look === "georgian" }, leadsOutside: true }];
      localStorage.setItem("room-designer:v1", JSON.stringify(raw));
    }, s);
    await page.reload();
    await settle(2500);
    if (!(await page.getByTestId("exterior-canvas").count())) {
      await page.getByRole("button", { name: "House", exact: true }).first().click();
      await page.getByRole("radio", { name: "Exterior" }).click();
    }
    await settle(3500);
    await shot(`trims-${i}-corner`);
    await from("Front");
    await shot(`trims-${i}-front`);
  }
  check(!errors.length, "no errors on the page" + errors.slice(0, 2).join());
  await browser.close();
  process.exit(0);
}
if (process.env.DETAIL === "1") {
  // lines on the glass, and what goes round windows on the wall
  const sets = [
    { wall: { material: "redBrick", color: "#a4553c" }, trims: [{ shutters: "louvred", head: "fanned" }, { shutters: "panelled", head: "pediment", shutterColor: "#263248" }, { shutters: "boarded", head: "hood", box: true, shutterColor: "#8a2f2a" }], lines: ["grid", "top", "sunburst"] },
    { wall: { material: "smoothRender", color: "#eceae3" }, trims: [{ surround: "brick", box: true }, { surround: "blocks", head: "keystone" }, { surround: "moulded", surroundCm: 14, surroundColor: "#8f9d86" }], lines: ["diamond", "border", "level"] },
  ];
  for (const [i, s] of sets.entries()) {
    await page.evaluate((s) => {
      const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
      const { rooms, projects } = raw.state;
      const p = projects.find((x) => x.id === rooms[0].projectId);
      const w = (id, offsetCm, n) => ({ ...rooms.find((r) => r.id === "small").features[0], id, label: id, offsetCm, widthCm: 80, elevationCm: 80, heightCm: 115, paneColumns: 1, paneRows: 1, frameColor: "#f4f3ef", lines: { pattern: s.lines[n] } });
      rooms.find((r) => r.id === "living").features = [w("a", 55, 0), w("b", 285, 1)];
      rooms.find((r) => r.id === "bed").features = [w("c", 55, 2), w("d", 285, 0)];
      p.exteriors = [{ id: "t", name: "Detail", createdAt: "", design: { wall: s.wall, front: "south", trims: { a: s.trims[0], b: s.trims[1], c: s.trims[2], d: s.trims[1] } } }];
      p.activeExteriorId = "t";
      localStorage.setItem("room-designer:v1", JSON.stringify(raw));
    }, s);
    await page.reload();
    await settle(2500);
    if (!(await page.getByTestId("exterior-canvas").count())) {
      await page.getByRole("button", { name: "House", exact: true }).first().click();
      await page.getByRole("radio", { name: "Exterior" }).click();
    }
    await settle(3000);
    await shot(`detail-${i}-corner`);
    await from("Front");
    const b = await canvas.boundingBox();
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    for (let n = 0; n < 5; n++) await page.mouse.wheel(0, -400);
    await settle(2500);
    await shot(`detail-${i}-front`);
  }
  check(!errors.length, "no errors on the page" + errors.slice(0, 2).join());
  await browser.close();
  process.exit(0);
}
if (process.env.WINDOWS === "1") {
  // window and door choices as they look from outside
  await page.evaluate(() => {
    const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
    const { rooms, projects } = raw.state;
    const p = projects.find((x) => x.id === rooms[0].projectId);
    p.exteriors = [{ id: "t", name: "Windows", createdAt: "", design: { wall: { material: "redBrick", color: "#a4553c" }, front: "south" } }];
    p.activeExteriorId = "t";
    const of = (id) => rooms.find((r) => r.id === id);
    const w = (id, offsetCm, more) => ({ ...of("small").features[0], id, label: id, offsetCm, widthCm: 110, elevationCm: 80, heightCm: 130, frameColor: "#f4f3ef", ...more });
    of("living").features = [w("slim", 20, { frame: "slim", metal: true, frameColor: "#383e42" }), w("oak", 155, { frame: "wide", finish: "oak", frameColor: "#c19a6b", glass: "frosted" }), w("leaded", 290, { glass: "leaded" })];
    of("bed").features = [w("georgian", 20, { paneColumns: 4, paneRows: 3 }), w("sash", 155, { opens: "sash", paneColumns: 1, paneRows: 2 }), w("tinted", 290, { glass: "tinted", opens: "fixed", paneColumns: 1 })];
    Object.assign(of("hall").features[0], { design: "six", finish: "oak", color: "#a87a4c", handle: "knob", handleFinish: "brass", glazing: "top", glass: "leaded" });
    localStorage.setItem("room-designer:v1", JSON.stringify(raw));
  });
  await page.reload();
  await settle(2500);
  if (!(await page.getByTestId("exterior-canvas").count())) {
    await page.getByRole("button", { name: "House", exact: true }).first().click();
    await page.getByRole("radio", { name: "Exterior" }).click();
  }
  await settle(3500);
  await from("Front");
  const b = await canvas.boundingBox();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  for (let i = 0; i < 4; i++) await page.mouse.wheel(0, -400);
  await settle(2500);
  await shot("windows-front");
  await from("Back");
  await shot("windows-back");
  check(!errors.length, "no errors on the page" + errors.slice(0, 2).join());
  await browser.close();
  process.exit(0);
}
if (process.env.PRESENT) {
  // PRESENT=<moment> takes the pictures at that time of day only
  await page.evaluate(() => {
    const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
    const p = raw.state.projects.find((x) => x.id === raw.state.rooms[0].projectId);
    p.exteriors = [{ id: "t", name: "Shown", createdAt: "", design: { wall: { material: "redBrick", color: "#a4553c", pattern: "flemish" }, front: "south", roof: { shape: "gable", covering: "slate", chimneys: 1 }, windowTrim: { head: "stone" }, trims: { front: { canopy: "porch" } } } }];
    p.activeExteriorId = "t";
    localStorage.setItem("room-designer:v1", JSON.stringify(raw));
  });
  await page.reload();
  await settle(2500);
  if (!(await page.getByTestId("exterior-canvas").count())) {
    await page.getByRole("button", { name: "House", exact: true }).first().click();
    await page.getByRole("radio", { name: "Exterior" }).click();
  }
  await page.getByRole("button", { name: "Present", exact: true }).click();
  const bar = page.getByTestId("house-present-bar");
  await bar.getByRole("radio", { name: process.env.PRESENT }).click();
  await settle(3000);
  for (const s of ["Corner", "Front", "Front door", "Back", "From above"]) {
    await bar.getByRole("button", { name: s, exact: true }).click();
    await settle(3000);
    await shot(`present-${process.env.PRESENT}-${s}`.toLowerCase().replaceAll(" ", "-"));
  }
  check(!errors.length, "no errors on the page" + errors.slice(0, 2).join());
  await browser.close();
  process.exit(0);
}
if (looks) {
  for (const s of phone ? ["Front", "Left"] : ["Front", "Back", "Left", "Right"]) { await from(s); await shot(`plain-${s.toLowerCase()}`); }
  await from("Corner");
  for (const b of await panel.locator("button", { has: page.locator(".h-14") }).all()) {
    const name = (await b.innerText()).trim();
    await b.click();
    await settle(3500);
    await shot(name.toLowerCase().replace(/\W+/g, "-"));
  }
  console.log("pictures in", shots);
  await browser.close();
  process.exit(0);
}

await page.screenshot({ path: `${shots}/exterior-${phone ? "phone-" : ""}page.png` });
await from("Front");
await shot("front");
const box = await canvas.boundingBox();
/** Taps across the front until the panel names what is wanted. */
const tapUntil = async (re, places) => {
  for (const [u, v] of places) {
    await page.mouse.click(box.x + box.width * u, box.y + box.height * v);
    await page.waitForTimeout(500);
    if (re.test(await panel.innerText())) return true;
  }
  return false;
};
const grid = [0.5, 0.45, 0.55, 0.4, 0.6].flatMap((v) => [0.5, 0.42, 0.35, 0.58, 0.65, 0.28, 0.72].map((u) => [u, v]));
check(await tapUntil(/Front wall, /i, grid), "tapping a wall opens its choices, named by its side and room");
const [, roomName] = (await panel.innerText()).match(/Front wall, (.+)/i);
const seen = (await saved()).rooms.find((r) => r.name.toLowerCase() === roomName.toLowerCase());
await panel.getByRole("radio", { name: "This wall" }).click();
await panel.getByRole("tab", { name: "Render" }).click();
await panel.getByRole("button", { name: /Smooth render/i }).click();
await settle();
let d = await design();
check(JSON.stringify(Object.keys(d.design.walls)) === JSON.stringify([`${seen.id}/south`]) && d.design.walls[`${seen.id}/south`].material === "smoothRender", "a finish for this wall changes that wall only");
await panel.getByRole("radio", { name: "This side" }).click();
await panel.getByRole("tab", { name: "Brick" }).click();
await panel.getByRole("button", { name: /Buff/i }).first().click();
await settle();
d = await design();
check(Object.keys(d.design.walls).length === 4 && Object.keys(d.design.walls).every((k) => k.endsWith("/south")), "for this side, every wall of the front on both floors changes");
await shot("one-side");
await panel.getByRole("button", { name: "Reset" }).click();
check(!(await design()).design.walls, "reset puts them back to the rest of the house's");

check(await tapUntil(/(window|door), (living|hall|bed|small)/i, grid), "tapping a window or door opens its colour");
check(await tapUntil(/window, (living|bed|small)/i, grid), "a window can be tapped");
await panel.getByRole("group", { name: "Frame colour" }).getByRole("button", { name: "Anthracite grey", exact: true }).click();
await panel.getByRole("button", { name: "Use this frame on every window" }).click();
await settle(600);
check((await feature("Bathroom window")).frameColor === "#383e42" && (await feature("Living window")).frameColor === "#383e42", "a frame colour can go on every window");
await panel.getByRole("combobox", { name: "Material" }).click();
await page.getByRole("option", { name: "Aluminium" }).click();
await panel.getByRole("radio", { name: "Slim" }).click();
await panel.getByRole("radio", { name: "Frosted" }).click();
await panel.getByRole("button", { name: "Use this frame on every window" }).click();
await settle(600);
const bathroom = await feature("Bathroom window");
check(bathroom.metal === true && bathroom.frame === "slim" && !bathroom.glass, "so can its material and thickness, while its glass stays its own");
const lines = page.getByTestId("glass-lines");
await lines.getByRole("button", { name: "Diamonds", exact: true }).click();
await lines.getByRole("button", { name: "White", exact: true }).click();
await settle(600);
await shot("lines");
await page.screenshot({ path: `${shots}/exterior-${phone ? "phone-" : ""}lines-page.png` });
await lines.getByRole("button", { name: "Use these lines on every window" }).click();
await settle(600);
const living = (await feature("Living window")).lines;
check(living?.pattern === "diamond" && living.color === "#f4f3ef" && !(await feature("front")).lines, "lines on the glass can go on every window, and not the doors");
const details = page.getByTestId("exterior-details");
await details.getByRole("radiogroup", { name: "Shutters" }).getByRole("radio", { name: "Slatted" }).click();
await details.getByRole("switch", { name: "Window box" }).click();
await details.getByLabel("Surround", { exact: true }).click();
await page.getByRole("option", { name: "Moulded" }).click();
await settle(800);
await page.screenshot({ path: `${shots}/exterior-${phone ? "phone-" : ""}dressed-page.png` });
const dressed = Object.values((await design()).design.trims).find((t) => t.shutters);
check(dressed?.shutters === "louvred" && dressed.box && dressed.surround === "moulded", "a window can have shutters, a box and a surround");
for (const [name, choice] of [["Above it", "Upright bricks"], ["Outside sill", "Brick on edge"]]) {
  await details.getByLabel(name).click();
  await page.getByRole("option", { name: choice }).click();
}
await panel.getByRole("button", { name: "Use these details on every window" }).click();
await settle(600);
check((await design()).design.windowTrim.head === "soldier" && (await design()).design.windowTrim.sill === "brick", "bricks over a window and a brick sill can go on every window");
check(await tapUntil(/front door, hall/i, [0.7, 0.65, 0.6, 0.75].flatMap((v) => [0.65, 0.7, 0.6, 0.75].map((u) => [u, v]))), "the front door can be tapped");
await details.getByRole("radio", { name: "Porch" }).click();
await settle(600);
check((await design()).design.trims.front.canopy === "porch" && !(await design()).design.trims["Living window"], "a porch goes on that door only");
await shot("porch");
const first = await design();

await panel.getByRole("button", { name: /Light render/i }).click();
await settle();
d = await design();
check(d.id !== first.id && d.design.wall.material !== first.design.wall.material && (await project()).exteriors.length === 2, "a ready-made scheme is added beside the one there was");
await shot("render");
await panel.getByTestId("exterior-schemes").getByRole("button", { name: first.name, exact: true }).click();
await settle(800);
check((await design()).id === first.id && (await feature("Living window")).frameColor === "#383e42", "going back brings the walls and windows back as they were");
await page.keyboard.press("Control+z");
await settle(600);
check((await design()).id === d.id, "undo works out here too");

const fold = async (id, name) => { if (!(await page.getByTestId(id).count())) await panel.getByRole("button", { name }).first().click(); };
await fold("exterior-halves", /^Top and bottom$/i);
const halves = page.getByTestId("exterior-halves");
await halves.getByRole("switch", { name: /Different top and bottom/ }).click();
await halves.getByRole("tab", { name: "Tiles and panels" }).click();
await halves.getByRole("button", { name: /Hung clay tiles/ }).click();
await settle();
d = await design();
check(d.design.upper.material === "tileHanging" && d.design.wall.material === "smoothRender", "the top can be finished differently from the bottom");
await shot("halves");
await halves.getByRole("radio", { name: "Some sides" }).click();
await halves.getByRole("button", { name: "Back", exact: true }).click();
await halves.getByRole("button", { name: "Other sides" }).click();
await halves.getByRole("tab", { name: "Brick" }).click();
await halves.getByRole("button", { name: /Buff brick/ }).click();
await settle();
d = await design();
check(d.design.splitSides.join() === "south,north" && d.design.rest.material === "buffBrick" && d.design.upper.material === "tileHanging", "some sides can have the two, and the others one of their own");
await page.screenshot({ path: `${shots}/exterior-${phone ? "phone-" : ""}sides-page.png` });
await halves.getByRole("radio", { name: "All the way round" }).click();
await halves.getByRole("radio", { name: "At a height" }).click();
await halves.getByRole("radio", { name: "Stone", exact: true }).click();
await settle(800);
d = await design();
check(d.design.splitCm > 100 && d.design.band.style === "stone", "they can meet at a height, with a band");
await fold("exterior-corners", /^Corners and base$/i);
await page.getByTestId("exterior-corners").getByRole("group", { name: "Corners" }).or(page.getByTestId("exterior-corners").getByRole("radiogroup", { name: "Corners" })).getByRole("radio", { name: "Stone" }).click();
await settle(800);
check((await design()).design.corners.style === "stone", "corners can have stones");
await page.screenshot({ path: `${shots}/exterior-${phone ? "phone-" : ""}halves-page.png` });

await roofFold();
const roof = page.getByTestId("exterior-roof");
await roof.getByRole("radio", { name: "Gable" }).click();
await roof.getByRole("button", { name: "Natural slate" }).click();
await settle();
d = await design();
check(d.design.roof.shape === "gable" && d.design.roof.covering === "slate", "the roof can be given a shape and slates");
for (const s of ["Back", "Left", "Right", "Everything"]) { await from(s); await shot(s.toLowerCase()); }
const kept = JSON.stringify((await saved()).rooms);
await page.getByRole("button", { name: "Present", exact: true }).click();
const bar = page.getByTestId("house-present-bar");
await bar.waitFor();
check((await panel.count()) === 0 && (await page.getByRole("radio", { name: "Exterior" }).isVisible()) === false, "presenting leaves only the house and its own buttons");
await bar.getByRole("radio", { name: "Night" }).click();
await bar.getByRole("button", { name: "Front door", exact: true }).click();
await settle(3000);
await page.screenshot({ path: `${shots}/exterior-${phone ? "phone-" : ""}present.png` });
const [file] = await Promise.all([page.waitForEvent("download"), bar.getByRole("button", { name: "Save a picture" }).click()]);
check(/\.jpg$/.test(file.suggestedFilename()), "a picture of the view can be saved");
await page.keyboard.press("Escape");
await panel.waitFor();
check(JSON.stringify((await saved()).rooms) === kept, "Escape goes back to designing, and nothing about the home has changed");
await page.getByRole("radio", { name: "All rooms in 3D" }).click();
await settle(9000);
await page.screenshot({ path: `${shots}/exterior-${phone ? "phone-" : ""}rooms.png` });
await page.reload();
await settle(2500);
check((await design()).id === d.id, "the scheme is kept after a reload");
check(!errors.length, "no errors on the page" + (errors.length ? `: ${errors.slice(0, 3).join(" | ")}` : ""));
await browser.close();

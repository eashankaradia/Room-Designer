// Designing the outside of the house: tapping a wall or window, finishes that reach a wall, a side or the
// whole house, schemes that keep each other safe, and the same finish on the rooms in 3D.
// Usage: node tests/e2e/exterior.mjs [baseUrl]   PHONE=1 for phone size, SHOTS=<folder> for the pictures,
// ROOFS=1 only takes pictures of roofs, LOOKS=1 only takes a picture of every side in every ready-made scheme.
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
await panel.getByRole("button", { name: "Use on every window" }).click();
await settle(600);
check((await feature("Bathroom window")).frameColor === "#383e42" && (await feature("Living window")).frameColor === "#383e42", "a frame colour can go on every window");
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

await roofFold();
const roof = page.getByTestId("exterior-roof");
await roof.getByRole("radio", { name: "Gable" }).click();
await roof.getByRole("button", { name: "Natural slate" }).click();
await settle();
d = await design();
check(d.design.roof.shape === "gable" && d.design.roof.covering === "slate", "the roof can be given a shape and slates");
for (const s of ["Back", "Left", "Right", "Everything"]) { await from(s); await shot(s.toLowerCase()); }
await page.getByRole("radio", { name: "All rooms in 3D" }).click();
await settle(9000);
await page.screenshot({ path: `${shots}/exterior-${phone ? "phone-" : ""}rooms.png` });
await page.reload();
await settle(2500);
check((await design()).id === d.id, "the scheme is kept after a reload");
check(!errors.length, "no errors on the page" + (errors.length ? `: ${errors.slice(0, 3).join(" | ")}` : ""));
await browser.close();

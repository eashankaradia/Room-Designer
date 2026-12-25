// Designer pieces: a swivel armchair is found by searching, and turned by its toolbar control, by
// the ring round it in 3D and by the ring on the plan, each saved as one step; a wall clock changes
// design and hours; a designer cabinet takes other doors and handles. Then rooms are photographed
// and the chair is turned on a phone.
// Usage: node tests/e2e/designer.mjs [baseUrl]
import { chromium } from "playwright-core";
import { openPieceDetails, toView } from "./helpers.mjs";

const base = process.argv[2] ?? "http://localhost:3000";
const shots = process.env.SHOTS ?? "/tmp";
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/opt/pw-browsers/chromium", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"] });
const check = (c, m) => {
  if (!c) throw new Error("FAILED: " + m);
  console.log("ok -", m);
};
const page = await browser.newPage({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: Number(process.env.SHOT_SCALE ?? 1), hasTouch: true });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
const furniture = () => page.evaluate(() => JSON.parse(localStorage.getItem("room-designer:v1")).state.rooms[0].furniture);
const last = async () => (await furniture()).at(-1);
const add = async (search, name) => {
  await page.getByRole("button", { name: "Add furniture or a product" }).click();
  await page.getByRole("textbox", { name: "Search products and furniture" }).fill(search);
  await page.getByRole("menuitem").filter({ hasText: name }).first().click();
  await page.waitForTimeout(400);
  return last();
};

await page.goto(base);
await page.getByRole("heading", { name: "Start with a real room." }).waitFor();
await page.getByLabel("Room name").fill("Living room");
await page.getByRole("button", { name: "Create room" }).click();
await page.getByRole("button", { name: "Next: doors and windows" }).click();
await page.getByRole("button", { name: "Next: furniture" }).click();
await page.locator("canvas").waitFor();

/* ---- a swivel armchair ---- */
const chair = await add("swivel armchair", "Swivel tub armchair");
check(chair.params.household === "swivelTub", "a swivel armchair is found by searching and added");
const angle = async () => (await furniture()).find((f) => f.id === chair.id).rotationDeg;
const apart = (a, b) => Math.abs(((a - b + 540) % 360) - 180);
const control = page.getByTestId("turn-control");
await control.getByRole("button", { name: "Turn it clockwise" }).click();
await page.waitForTimeout(200);
check(apart(await angle(), chair.rotationDeg + 15) < 0.1, "a tap on the arrow turns it 15 degrees");

const dragBy = async (x, y, dx, dy, steps = 8) => {
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y + dy, { steps });
  await page.mouse.up();
  await page.waitForTimeout(300);
};
const slider = async () => {
  const b = await control.getByRole("slider").boundingBox();
  return [b.x + b.width / 2, b.y + b.height / 2];
};
let was = await angle();
await dragBy(...(await slider()), 90, 0);
check(apart(await angle(), was + 90) <= 2.5, `dragging the control spins it (${was} to ${await angle()})`);
await page.keyboard.press("Control+z");
await page.waitForTimeout(300);
check((await angle()) === was, "one undo puts it back");

// the ring in 3D: look for it along a line from the middle of the room, by the hand the pointer turns into
const ringSpot = async (box) => {
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  for (let y = cy - 220; y < cy + 260; y += 20)
    for (let x = cx - 260; x < cx + 260; x += 12) {
      await page.mouse.move(x, y);
      if (await page.evaluate(() => document.querySelector("canvas").style.cursor === "grab")) return [x, y];
    }
  return null;
};
await toView(page, "top");
await page.waitForTimeout(4000);
const spot = await ringSpot(await page.locator("canvas").first().boundingBox());
check(spot, `the ring round it can be taken hold of in 3D (${spot})`);
was = await angle();
const before = (await furniture()).find((f) => f.id === chair.id);
await dragBy(...spot, 60, 70, 10);
const after = (await furniture()).find((f) => f.id === chair.id);
check(apart(after.rotationDeg, was) > 15, `dragging the ring turns it (${was} to ${after.rotationDeg})`);
check(after.xCm === before.xCm && after.zCm === before.zCm, "and it stays where it stands");
check(after.rotationDeg % 5 === 0, "it settles on the nearest 5 degrees");
await toView(page, "dollhouse");
await page.waitForTimeout(3000);
await page.screenshot({ path: `${shots}/designer-ring.png` });

await page.keyboard.press("5");
const knob = page.locator("[data-turn] circle").last();
await knob.waitFor();
was = await angle();
const kb = await knob.boundingBox();
await dragBy(kb.x + kb.width / 2, kb.y + kb.height / 2, 70, -70);
check(apart(await angle(), was) > 15, `the ring on the plan turns it too (${was} to ${await angle()})`);
await page.screenshot({ path: `${shots}/designer-plan-ring.png` });

/* ---- clocks and cabinets ---- */
await toView(page, "dollhouse");
const clock = await add("wall clock", "Sunburst wall clock");
check(clock.params.clock === "sunburst" && clock.params.mount === "wall", "a sunburst clock goes up on the wall");
await openPieceDetails(page);
await page.waitForTimeout(500);
await page.screenshot({ path: `${shots}/designer-clock-panel.png` });
await page.getByRole("combobox", { name: "Clock design" }).click();
await page.getByRole("option", { name: /Pendulum/ }).click();
await page.waitForTimeout(300);
const swapped = (await furniture()).find((f) => f.id === clock.id);
check(swapped.params.clock === "pendulum" && swapped.heightCm === 66, "its design changes in its panel, size and all");

const cab = await add("curved sideboard", /[Cc]urved/);
check(cab.params.cabinet === "curved", "a curved cabinet is found and added");
check(errors.length === 0, `no page errors ${errors.join(" | ")}`);

/* ---- rooms to look at ---- */
const furnish = async (list) => {
  await page.evaluate((items) => {
    const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
    raw.state.rooms[0].furniture = items;
    localStorage.setItem("room-designer:v1", JSON.stringify(raw));
  }, list);
  await page.reload();
  await page.locator("canvas").waitFor();
};
const { L, W } = await page.evaluate(() => {
  const r = JSON.parse(localStorage.getItem("room-designer:v1")).state.rooms[0];
  return { L: r.lengthCm, W: r.widthCm };
});
let n = 0;
const piece = (category, params, x, z, rot, y, [w, d, h], color, accentColor, finish = {}) => ({ id: `p${n++}`, name: params.household ?? params.cabinet, category, modelKind: "procedural", xCm: x, zCm: z, rotationDeg: rot, widthCm: w, depthCm: d, heightCm: h, elevationCm: y, color, accentColor, finish, params });
const h = (kind, ...a) => piece("household", { household: kind }, ...a);
const clk = (style, x, y, size, ...a) => piece("household", { household: "wallClock", mount: "wall", clock: style }, x, size[1] / 2, 0, y, size, ...a);
const living = [
  h("curvedSofa", L * 0.4, W * 0.45, 0, 0, [240, 118, 74], "#e6ded0", "#c08a5a", { main: "boucle" }),
  h("pebbleTables", L * 0.4, W * 0.45 + 115, 0, 0, [130, 84, 40], "#d8c8b0", "#6b4630", { main: "travertine", accent: "walnut" }),
  h("swivelTub", L * 0.4 - 95, W - 70, 215, 0, [80, 80, 76], "#5f6f5c", "#b8934f", { main: "velvet" }),
  h("swivelCocoon", L - 70, W * 0.6, 60, 0, [90, 82, 118], "#b5583a", "#f1eee8", { main: "wool", accent: "lacquer" }),
  h("stackedTable", L - 60, W * 0.6 - 85, 0, 0, [42, 42, 50], "#efece6", "#2d2a27", { main: "marble" }),
  piece("cabinet", { cabinet: "curved", doors: 2, doorStyle: "fluted", handle: "none" }, L * 0.35, 24, 0, 0, [160, 45, 78], "#b58d62", "#2d2a27", { main: "oak" }),
  clk("sunburst", L * 0.35, 130, [75, 5, 75], "#b8934f", "#f7f4ec", { main: "brass" }),
  h("archConsole", L - 90, 20, 0, 0, [130, 36, 80], "#d8c8b0", "#d8c8b0", { main: "travertine", accent: "travertine" }),
];
const clocks = [["classic", [40, 5, 40], "#2d2a27", "#f7f4ec"], ["station", [45, 9, 45], "#2d2a27", "#fbfaf6"], ["porthole", [36, 8, 36], "#b8934f", "#f7f4ec", { main: "brass" }], ["skeleton", [80, 4, 80], "#2d2a27", "#b8934f", { main: "blackMetal", accent: "brass" }], ["sunburst", [75, 5, 75], "#b8934f", "#f7f4ec", { main: "brass" }], ["ballSpoke", [48, 7, 48], "#c2553a", "#b8934f", { accent: "brass" }], ["disc", [35, 5, 35], "#5d3d29", "#dcc188", { main: "walnut" }], ["hoop", [60, 4, 60], "#2d2a27", "#d8c8b0", { main: "blackMetal", accent: "travertine" }], ["square", [38, 5, 38], "#7f917f", "#f7f4ec"], ["pendulum", [28, 13, 66], "#5d3d29", "#f7f4ec", { main: "walnut" }], ["stickOn", [90, 2, 90], "#2d2a27", "#2d2a27"], ["digital", [42, 5, 16], "#2d2a27", "#2d2a27"]]
  .map(([s, size, a, b, f], i) => clk(s, (((i % 6) + 0.5) * L) / 6, (i < 6 ? 165 : 65) - size[2] / 2 + 10, size.map((v) => v * Math.min(1, L / 6 / 92)), a, b, f));
for (const [name, list] of [["living", living], ["clocks", clocks]]) {
  await furnish(list);
  await toView(page, "dollhouse");
  await page.waitForTimeout(6000);
  await page.screenshot({ path: `${shots}/designer-${name}.png` });
}
await furnish(living);

/* ---- on a phone ---- */
await page.setViewportSize({ width: 390, height: 844 });
await page.keyboard.press("5");
await page.locator(`[data-select="furniture:${living[2].id}"]`).first().click();
await page.getByTestId("turn-control").waitFor();
await page.getByTestId("turn-control").scrollIntoViewIfNeeded();
await page.waitForTimeout(300);
await dragBy(...(await slider()), -45, 0);
const phone = (await furniture()).find((f) => f.id === living[2].id);
check(apart(phone.rotationDeg, 170) <= 2.5, `it turns on a phone (${phone.rotationDeg})`);
await page.screenshot({ path: `${shots}/designer-phone-plan.png` });
await toView(page, "dollhouse");
await page.waitForTimeout(4000);
await page.screenshot({ path: `${shots}/designer-phone.png` });
check(errors.length === 0, `no page errors ${errors.join(" | ")}`);
await browser.close();

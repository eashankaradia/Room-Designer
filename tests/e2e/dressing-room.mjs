// Dressing room: Add > Dressing room adds a walk-in unit; a handbag added with the unit selected
// stands on one of its shelves; "Inside" changes the unit and keeps its size; clothes can be
// turned off; a peg rail goes up on the wall. Then a furnished dressing room is photographed in
// 3D, full and emptied, and on the plan, and the menu is checked on a phone.
// Usage: node tests/e2e/dressing-room.mjs [baseUrl]
import { chromium } from "playwright-core";
import { openPieceDetails, toView } from "./helpers.mjs";

const base = process.argv[2] ?? "http://localhost:3000";
const shots = process.env.SHOTS ?? "/tmp";
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/opt/pw-browsers/chromium", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"] });
const check = (c, m) => {
  if (!c) throw new Error("FAILED: " + m);
  console.log("ok -", m);
};
const page = await browser.newPage({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: Number(process.env.SHOT_SCALE ?? 1) });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
const furniture = () => page.evaluate(() => JSON.parse(localStorage.getItem("room-designer:v1")).state.rooms[0].furniture);
const last = async () => (await furniture()).at(-1);
const addFrom = async (list, name) => {
  await page.getByRole("button", { name: "Add furniture or a product" }).click();
  await page.getByTestId(list).click();
  await page.getByRole("menu").last().getByText(name, { exact: true }).click();
  await page.waitForTimeout(400);
  return last();
};

await page.goto(base);
await page.getByRole("heading", { name: "Start with a real room." }).waitFor();
await page.getByLabel("Room name").fill("Dressing room");
await page.getByRole("button", { name: "Create room" }).click();
await page.getByRole("button", { name: "Next: doors and windows" }).click();
await page.getByRole("button", { name: "Next: furniture" }).click();
await page.locator("canvas").waitFor();

const unit = await addFrom("add-dressing-room", "Walk-in unit, shelves");
check(unit.category === "dressingRoom" && unit.params.dressing === "unitShelves", "a walk-in unit is added from the Dressing room list");
const bag = await addFrom("add-dressing-room", "Handbag");
check(bag.category === "decoration" && bag.elevationCm > 5 && bag.elevationCm < 220, `a handbag added with the unit selected stands on one of its shelves (${bag.elevationCm} cm)`);

const long = await addFrom("add-dressing-room", "Walk-in unit, long hanging");
await openPieceDetails(page);
await page.getByRole("combobox", { name: "Inside the unit", exact: true }).click();
await page.getByRole("option", { name: "Two rails", exact: true }).click();
await page.waitForTimeout(300);
const two = await last();
check(two.id === long.id && two.params.dressing === "unitDouble" && two.widthCm === long.widthCm && two.name === "Walk-in unit, two rails", "Inside > Two rails changes the unit and keeps its size");
await page.getByRole("switch", { name: /Show clothes and shoes/ }).click();
await page.waitForTimeout(300);
check((await last()).params.filled === false, "clothes can be turned off");

const pegs = await addFrom("add-dressing-room", "Peg rail for bags and hats");
check(pegs.elevationCm === 115, "a peg rail goes up on the wall");
check(errors.length === 0, `no page errors ${errors.join(" | ")}`);

// a furnished dressing room
const size = await page.evaluate(() => {
  const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
  const r = raw.state.rooms[0];
  const L = r.lengthCm;
  const W = r.widthCm;
  r.features = [];
  const p = (name, x, z, rot, [w, d, h], y, color, accentColor, params, category = "dressingRoom", finish) => ({ id: name, name, category, modelKind: "procedural", xCm: x, zCm: z, rotationDeg: rot, widthCm: w, depthCm: d, heightCm: h, elevationCm: y, color, accentColor, params, ...(finish ? { finish } : {}) });
  const white = "#efece6";
  const brass = "#b8934f";
  const decor = (name, decorKind, x, z, y, s, color, accent, rot = 0) => p(name, x, z, rot, s, y, color, accent, { decor: decorKind }, "decoration");
  const run = [["unitLong", 75], ["unitDouble", 100], ["unitDrawers", 75], ["unitShelves", 50], ["unitShoes", 75]];
  let x = 20;
  const units = run.map(([k, w]) => {
    x += w;
    const d = k === "unitShoes" ? 35 : 50;
    return p(k, x - w / 2, d / 2, 0, [w, d, 220], 0, white, brass, { dressing: k });
  });
  const ix = L * 0.42;
  const iz = W * 0.55;
  r.furniture = [
    ...units,
    p("island", ix, iz, 0, [120, 70, 92], 0, "#8f9a83", brass, { dressing: "island" }),
    decor("Perfume", "perfume", ix - 35, iz, 92, [24, 16, 15], "#d9b8a8", brass),
    decor("Handbag", "handbag", ix + 32, iz, 92, [30, 14, 28], "#8b5a35", brass),
    p("chaise", 45, W * 0.5, 270, [165, 72, 82], 0, "#d3aca2", "#6b4a33", { dressing: "chaise" }, "dressingRoom", { main: "velvet" }),
    p("dressForm", L - 40, 40, 0, [40, 38, 160], 0, "#ded3c0", "#2d2a27", { dressing: "dressForm", shape: "round" }, "dressingRoom", { main: "linen" }),
    p("jewelleryCabinet", L - 25, W * 0.7, 90, [40, 37, 155], 0, white, brass, { dressing: "jewelleryCabinet" }),
    p("ottoman", ix, W - 60, 0, [110, 48, 46], 0, "#6f7f78", brass, { dressing: "ottoman" }, "dressingRoom", { main: "velvet" }),
    p("pegRail", 8, W * 0.22, 270, [90, 16, 58], 115, "#b58d62", brass, { dressing: "pegRail", mount: "wall" }),
    p("coatStand", 40, W - 28, 0, [48, 48, 180], 0, "#6b4a33", brass, { dressing: "coatStand", shape: "round" }),
    p("laundryBasket", L - 45, W - 30, 180, [62, 38, 60], 0, "#c2a06c", "#efe9dc", { dressing: "laundryBasket" }, "dressingRoom", { main: "rattan" }),
    decor("Trainers", "trainers", ix + 85, W - 55, 0, [22, 28, 10], "#f2f0ea", "#b9b4aa", 20),
  ];
  localStorage.setItem("room-designer:v1", JSON.stringify(raw));
  return [L, W, r.heightCm];
});
console.log("room", size.join(" × "));
await page.reload();
await page.locator("canvas").waitFor();
await toView(page, "dollhouse");
await page.waitForTimeout(7000);
await page.screenshot({ path: `${shots}/dressing-3d.png` });
await toView(page, "orbit");
await page.waitForTimeout(4000);
await page.screenshot({ path: `${shots}/dressing-inside.png` });

// emptied: rails and pegs stay their own shape, up at the top of the piece
await page.evaluate(() => {
  const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
  for (const f of raw.state.rooms[0].furniture) if (f.category === "dressingRoom") f.params.filled = false;
  localStorage.setItem("room-designer:v1", JSON.stringify(raw));
});
await page.reload();
await page.locator("canvas").waitFor();
await toView(page, "dollhouse");
await page.waitForTimeout(6000);
await page.screenshot({ path: `${shots}/dressing-empty.png` });
await page.keyboard.press("5");
await page.locator('[data-select="furniture:island"]').waitFor();
await page.waitForTimeout(500);
await page.screenshot({ path: `${shots}/dressing-plan.png` });
check(errors.length === 0, `no page errors ${errors.join(" | ")}`);

// on a phone the list fits the screen
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(500);
await page.getByRole("button", { name: "Add furniture or a product" }).click();
await page.getByTestId("add-dressing-room").click();
const menu = page.getByRole("menu").last();
await menu.getByText("Dressing island with drawers", { exact: true }).waitFor();
const box = await menu.boundingBox();
check(box.x >= 0 && box.x + box.width <= 390 && box.y >= 0 && box.y + box.height <= 844, `the list fits on a phone screen (${Math.round(box.x)}..${Math.round(box.x + box.width)})`);
await page.screenshot({ path: `${shots}/dressing-phone-menu.png` });
await browser.close();
console.log("dressing room e2e passed");

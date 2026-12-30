// Things for every room: a Christmas tree, a piano, a wall clock and a stand mixer are added by
// searching the Add menu; the mixer stands on a kitchen trolley; a tree's baubles can be turned
// off. Then a living room, a children's room and a utility room are photographed in 3D and on the
// plan, and the search is used on a phone.
// Usage: node tests/e2e/household-pieces.mjs [baseUrl]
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

const piano = await add("piano", "Upright piano");
check(piano.category === "household" && piano.params.household === "piano", "a piano is found by searching and added");
const clock = await add("clock", /^Wall clock/);
check(clock.elevationCm === 165 && clock.params.mount === "wall", "a wall clock goes up on the wall");
await add("trolley", "Kitchen trolley with worktop");
const mixer = await add("mixer", "Stand mixer");
check(mixer.category === "decoration" && mixer.elevationCm === 90, `a stand mixer added with the trolley selected stands on it (${mixer.elevationCm} cm)`);
await add("christmas", "Christmas tree");
await openPieceDetails(page);
await page.getByRole("switch", { name: /Show baubles and lights/ }).click();
await page.waitForTimeout(300);
check((await last()).params.filled === false, "a tree's baubles and lights can be turned off");
check(errors.length === 0, `no page errors ${errors.join(" | ")}`);

// the home gym has a section of its own
await page.getByRole("button", { name: "Add furniture or a product" }).click();
await page.getByRole("textbox", { name: "Search products and furniture" }).fill("home gym");
await page.waitForTimeout(400);
check(await page.getByRole("menuitem").filter({ hasText: /^Home gym/ }).count() === 1, "searching for a home gym offers its section");
await page.keyboard.press("Escape");
await page.keyboard.press("Escape");
const rack = await add("power rack", "Power rack with barbell");
check(rack.params.household === "powerRack" && rack.elevationCm === 0, "a power rack is found and stands on the floor");
await openPieceDetails(page);
await page.getByRole("switch", { name: /Show weights on the bar/ }).click();
await page.waitForTimeout(300);
check((await last()).params.filled === false, "its weights can be taken off");

/** Furnish the room with [name, x, z, turn, elevation], names as in the preset list. */
const furnish = async (kinds) => {
  await page.evaluate((list) => {
    const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
    const r = raw.state.rooms[0];
    r.furniture = list.map(([category, kind, x, z, rot, y, [w, d, h], color, accentColor, extra = {}], i) => ({
      id: `${kind}-${i}`, name: kind, category, modelKind: "procedural", xCm: x, zCm: z, rotationDeg: rot, widthCm: w, depthCm: d, heightCm: h, elevationCm: y, color, accentColor,
      params: { ...(category === "household" ? { household: kind } : category === "decoration" ? { decor: kind } : {}), ...extra },
    }));
    localStorage.setItem("room-designer:v1", JSON.stringify(raw));
  }, kinds);
  await page.reload();
  await page.locator("canvas").waitFor();
};
const { L, W } = await page.evaluate(() => {
  const r = JSON.parse(localStorage.getItem("room-designer:v1")).state.rooms[0];
  return { L: r.lengthCm, W: r.widthCm };
});
const wall = { mount: "wall" };
const round = { shape: "round" };
const scenes = {
  living: [
    ["household", "fireSurround", L / 2, 17, 0, 0, [137, 34, 112], "#efece6", "#35322f"],
    ["household", "wallClock", L / 2, 2.5, 0, 165, [40, 5, 40], "#2d2a27", "#f7f4ec", wall],
    ["household", "christmasTree", L - 65, 65, 0, 0, [115, 115, 205], "#3f6146", "#b23a3f", round],
    ["decoration", "presents", L - 130, 95, 20, 0, [62, 48, 40], "#a8323a", "#d8b45a"],
    ["household", "piano", 31, W * 0.42, 270, 0, [148, 60, 122], "#1d1b1a", "#b8934f"],
    ["household", "guitar", 30, W * 0.42 + 105, 270, 0, [39, 34, 104], "#c98d4f", "#3a2a20"],
    ["household", "drinksTrolley", 75, 24, 0, 0, [74, 42, 84], "#dfe6e6", "#b8934f"],
    ["household", "rockingChair", L * 0.4, W * 0.5, 160, 0, [66, 86, 100], "#6b4a33", "#d9cdb8"],
    ["household", "nestTables", L * 0.4 + 75, W * 0.5, 0, 0, [55, 50, 50], "#b58d62", "#2d2a27"],
    ["decoration", "chessSet", L * 0.4 + 75, W * 0.5 - 7, 0, 50, [34, 34, 9], "#6b4a33", "#e6d3b1"],
    ["household", "beanbag", L - 70, W * 0.62, 90, 0, [85, 90, 75], "#7d8f94", "#6d7d82"],
    ["household", "dogBed", L * 0.55, W - 55, 0, 0, [92, 72, 24], "#8a7f73", "#e3d9c8"],
  ],
  children: [
    ["household", "bunkBed", 52, 105, 0, 0, [100, 206, 165], "#efece6", "#8aa0b4"],
    ["household", "toyStorage", 175, 22, 0, 0, [100, 42, 92], "#b58d62", "#e0b45c"],
    ["household", "changingUnit", 285, 27, 0, 0, [82, 52, 98], "#efece6", "#a9bdb6"],
    ["household", "teepee", L - 62, 62, 330, 0, [115, 115, 155], "#efe6d6", "#d98f7a", round],
    ["household", "kidsTable", L * 0.5, W * 0.55, 0, 0, [120, 60, 56], "#efece6", "#b58d62"],
    ["household", "rockingHorse", L * 0.5, W - 60, 60, 0, [30, 88, 72], "#c9a27a", "#7a4a2c"],
    ["household", "dollsHouse", L - 20, W * 0.55, 90, 0, [62, 32, 74], "#e8c9c1", "#6f7f86"],
    ["household", "cot", 75, W - 36, 180, 0, [126, 68, 92], "#efece6", "#c9d6d3"],
    ["household", "highChair", L * 0.72, W - 60, 200, 0, [54, 60, 100], "#b58d62", "#e3ded3"],
    ["household", "pram", L - 60, W - 70, 220, 0, [58, 98, 106], "#5a6b66", "#2d2a27"],
  ],
  useful: [
    ["household", "kitchenTrolley", 60, 27, 0, 0, [100, 50, 90], "#efece6", "#b58d62"],
    ["decoration", "standMixer", 38, 25, 0, 90, [36, 21, 36], "#b8473f", "#c9ccce"],
    ["decoration", "teaTray", 82, 27, 0, 90, [42, 28, 17], "#8fa39a", "#b58d62"],
    ["household", "wineRack", 140, 16, 0, 0, [44, 30, 62], "#b58d62", "#2d2a27"],
    ["household", "noticeboard", 225, 2, 0, 125, [80, 4, 60], "#b58d62", "#c9a77c", wall],
    ["household", "consoleTable", 225, 17, 0, 0, [110, 32, 78], "#b58d62", "#2d2a27"],
    ["decoration", "fishTank", 225, 17, 0, 78, [70, 30, 42], "#2b2b2d", "#e08a3c"],
    ["household", "keyHooks", 320, 5, 0, 140, [36, 10, 24], "#b58d62", "#b8934f", wall],
    ["household", "umbrellaStand", 320, 20, 0, 0, [28, 28, 88], "#3a3836", "#7d2f35", round],
    ["household", "towelRail", L - 6.5, 90, 90, 70, [50, 13, 110], "#d5d8da", "#e6dfd2", wall],
    ["household", "treadmill", L - 95, W - 90, 180, 0, [80, 175, 140], "#2f3133", "#b9bcbe"],
    ["household", "exerciseBike", L - 190, W - 65, 150, 0, [55, 118, 135], "#2f3133", "#c2473d"],
    ["household", "clothesAirer", 90, W * 0.5, 20, 0, [145, 56, 96], "#eceae5", "#8fa3b0"],
    ["household", "catTree", 40, W - 35, 180, 0, [58, 50, 140], "#cfc4b2", "#b79b6c"],
    ["household", "stepladder", 140, W - 50, 200, 0, [48, 82, 142], "#b9bcbe", "#2d2a27"],
    ["household", "stickVacuum", L - 20, 160, 90, 0, [28, 30, 118], "#7a5c8a", "#c2473d"],
  ],
  gym: [
    ["rug", "gym-floor", 130, 100, 0, 0, [240, 190, 1.5], "#34373a", "#5c6165", { shape: "rect", rugPattern: "dots" }],
    ["household", "powerRack", 130, 85, 0, 0, [220, 150, 215], "#2f3133", "#b23a34"],
    ["household", "resistanceBands", 290, 5, 0, 75, [66, 10, 105], "#b58d62", "#b98ab0", wall],
    ["household", "wallBars", L - 90, 10, 0, 8, [90, 20, 222], "#b58d62", "#c9a679", wall],
    ["household", "weightBench", 300, 115, 0, 0, [60, 130, 112], "#2f3133", "#26282a"],
    ["household", "kettlebells", L - 60, 95, 90, 0, [100, 48, 72], "#2f3133", "#b9bcbe"],
    ["household", "medicineBalls", L - 60, 175, 90, 0, [42, 42, 150], "#2f3133", "#5f7f8f"],
    ["household", "rowingMachine", 135, W - 65, 270, 0, [61, 244, 110], "#2f3133", "#3a3d40", { on: true }],
    ["household", "airBike", 345, W - 75, 270, 0, [60, 130, 130], "#2f3133", "#c2473d", { on: true }],
    ["household", "plyoBox", L - 50, W - 60, 0, 0, [51, 61, 76], "#cfa877", "#a87f50"],
  ],
  machines: [
    ["household", "cableMachine", 100, 50, 0, 0, [165, 90, 212], "#2f3133", "#b23a34"],
    ["household", "multiGym", 260, 89, 0, 0, [110, 175, 208], "#e4e3df", "#26282a"],
    ["household", "crossTrainer", 375, 88, 0, 0, [65, 165, 165], "#2f3133", "#b9bcbe", { on: true }],
    ["household", "plateTree", 455, 60, 0, 0, [66, 58, 108], "#2f3133", "#2f3133"],
    ["household", "reformer", 145, W - 80, 270, 0, [68, 240, 62], "#b58d62", "#e4dfd5"],
    ["household", "benchPress", 385, W - 71, 0, 0, [200, 140, 125], "#2f3133", "#26282a"],
  ],
};
const only = process.env.SCENE?.split(",");
for (const [name, list] of Object.entries(scenes)) {
  if (only && !only.includes(name)) continue;
  await furnish(list);
  await toView(page, "dollhouse");
  await page.waitForTimeout(6000);
  await page.screenshot({ path: `${shots}/household-${name}.png` });
  if (name === "gym" || name === "machines") {
    // seen square on from the plan, too
    await page.keyboard.press("5");
    await page.locator('[data-select^="furniture:"]').first().waitFor();
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${shots}/household-${name}-plan.png` });
    await toView(page, "dollhouse");
    await page.waitForTimeout(500);
  }
  check((await furniture()).length === list.length, `the ${name} room keeps its ${list.length} pieces`);
}
await page.keyboard.press("5");
await page.locator('[data-select^="furniture:"]').first().waitFor();
await page.waitForTimeout(500);
await page.screenshot({ path: `${shots}/household-plan.png` });
check(errors.length === 0, `no page errors ${errors.join(" | ")}`);

// on a phone, finding one by its name
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(500);
const wreath = await add("wreath", "Christmas wreath");
check(wreath.params.household === "wreath", "a wreath is found and added on a phone");
await toView(page, "dollhouse");
await page.waitForTimeout(4000);
await page.screenshot({ path: `${shots}/household-phone.png` });
await browser.close();
console.log("household pieces e2e passed");

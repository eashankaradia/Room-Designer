// Shelves, bookcases and cabinets: Add > Wall shelves puts one up; a vase added with the shelf
// selected stands on it and moves with it; a bookcase takes things on every shelf and "Which
// shelf" picks one; types switch in the panel; cabinet doors open from the toolbar. Then a
// furnished room is photographed in 3D and on the plan, and the menu is checked on a phone.
// Usage: node tests/e2e/shelves.mjs [baseUrl]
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
const pick = async (name, option) => {
  await page.getByRole("combobox", { name, exact: true }).click();
  await page.getByRole("option", { name: option, exact: true }).click();
  await page.waitForTimeout(300);
};

await page.goto(base);
await page.getByRole("heading", { name: "Start with a real room." }).waitFor();
await page.getByLabel("Room name").fill("Living room");
await page.getByRole("button", { name: "Create room" }).click();
await page.getByRole("button", { name: "Next: doors and windows" }).click();
await page.getByRole("button", { name: "Next: furniture" }).click();
await page.locator("canvas").waitFor();

const shelf = await addFrom("add-shelves", "Floating shelf");
check(shelf.category === "shelf" && shelf.elevationCm === 140, "a floating shelf goes up on the wall at 140 cm");
const vase = await addFrom("add-home-items", "Vase");
check(vase.elevationCm === 144 && vase.xCm === shelf.xCm, "a vase added with the shelf selected stands on it");

const bookcase = await addFrom("add-bookcases", "Tall bookcase");
const frame = await addFrom("add-home-items", "Photo frame");
check(frame.elevationCm > 60 && frame.elevationCm < 180, "a photo frame goes on a shelf inside the bookcase");
await openPieceDetails(page);
await pick("Which shelf", "Bottom shelf");
check((await last()).elevationCm < 15 && (await last()).xCm === frame.xCm, "Which shelf moves it to the bottom shelf");
await pick("Which shelf", "On top");
check((await last()).elevationCm === bookcase.heightCm, "and on top");

const cabinet = await addFrom("add-cabinets", "Rattan cabinet");
await page.getByTestId("wardrobe-doors").click();
await page.waitForTimeout(300);
check((await last()).params.doorsOpen === true, "the toolbar button opens a cabinet's doors");
await openPieceDetails(page);
await pick("Cabinet type", "Arched");
const arched = await last();
check(arched.id === cabinet.id && arched.params.cabinet === "arched" && arched.heightCm === 200 && arched.name === "Arched glass cabinet", "Type > Arched takes that cabinet's size and name");
check(errors.length === 0, `no page errors ${errors.join(" | ")}`);

// a room with some of each
const size = await page.evaluate(() => {
  const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
  const r = raw.state.rooms[0];
  const L = r.lengthCm;
  const W = r.widthCm;
  r.features = [];
  const p = (id, category, x, z, rot, [w, d, h], y, color, accentColor, params) => ({ id, name: id, category, modelKind: "procedural", xCm: x, zCm: z, rotationDeg: rot, widthCm: w, depthCm: d, heightCm: h, elevationCm: y, color, accentColor, params });
  const oak = "#b58d62";
  const black = "#2d2a27";
  r.furniture = [
    p("Corner shelves", "shelf", 15, 15, 0, [30, 30, 80], 110, "#efece6", "#efece6", { shelf: "corner", shelves: 3, corner: "left" }),
    p("Sideboard", "sideboard", 130, 22.5, 0, [160, 45, 75], 0, "#6b4a33", black, { fronts: "doors", sections: 3, legs: "tapered" }),
    p("Rails", "shelf", 130, 12.5, 0, [140, 25, 110], 110, oak, black, { shelf: "rails", shelves: 3, filled: true }),
    p("Vase", "decoration", 90, 24, 0, [20, 20, 30], 75, "#b49a7d", "#b49a7d", { decor: "vase", shape: "round" }),
    p("Arched cabinet", "cabinet", 270, 20, 0, [90, 40, 200], 0, "#b9a58a", black, { cabinet: "arched", legs: "plinth", handle: "bar" }),
    p("Tall bookcase", "bookcase", L - 60, 15, 0, [100, 30, 210], 0, "#8f9a83", "#b8934f", { bookcase: "cupboard", shelves: 4, doorStyle: "shaker", handle: "knob", filled: true }),
    p("Pipe shelves", "shelf", 12.5, W * 0.62, 270, [110, 25, 100], 100, "#8a6a4c", black, { shelf: "pipe", shelves: 3 }),
    p("Radio", "decoration", 12.5, W * 0.62, 270, [28, 12, 17], 148.7, "#8a6a4c", "#e9e2d2", { decor: "radio" }),
    p("Rattan cabinet", "cabinet", 20, W * 0.62, 270, [90, 40, 80], 0, oak, black, { cabinet: "cupboard", sections: 2, legs: "tapered", doorStyle: "rattan", handle: "knob" }),
    p("Ledge", "shelf", L - 5.5, W * 0.4, 90, [120, 11, 7], 130, "#efece6", "#efece6", { shelf: "ledge", filled: true }),
    p("Cube storage", "bookcase", L - 19.5, W * 0.4, 90, [147, 39, 77], 0, oak, oak, { bookcase: "cubes", sections: 4, shelves: 2, filled: true }),
  ];
  localStorage.setItem("room-designer:v1", JSON.stringify(raw));
  return [L, W];
});
console.log("room", size.join(" × "));
await page.reload();
await page.locator("canvas").waitFor();
await toView(page, "dollhouse");
await page.waitForTimeout(8000);
await page.screenshot({ path: `${shots}/shelves-3d.png` });
await page.keyboard.press("5");
await page.locator('[data-select="furniture:Arched cabinet"]').waitFor();
await page.waitForTimeout(500);
await page.screenshot({ path: `${shots}/shelves-plan.png` });
check(errors.length === 0, `no page errors ${errors.join(" | ")}`);

// on a phone the three lists fit the screen
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(500);
await page.getByRole("button", { name: "Add furniture or a product" }).click();
await page.getByTestId("add-cabinets").click();
const menu = page.getByRole("menu").last();
await menu.getByText("Fluted drinks cabinet", { exact: true }).waitFor();
const box = await menu.boundingBox();
check(box.x >= 0 && box.x + box.width <= 390, `the cabinet list fits on a phone screen (${Math.round(box.x)}..${Math.round(box.x + box.width)})`);
await page.screenshot({ path: `${shots}/shelves-phone-menu.png` });
await browser.close();
console.log("shelves e2e passed");

// Bedroom furniture and wardrobes: Add > Bedroom lists beds, wardrobes (corner, sliding,
// mirror, open rail) and drawers; a wardrobe becomes a corner one, gets a mirror door,
// ring pulls and drawers, and opens from the piece toolbar. Then a bedroom is laid out and
// photographed in 3D (doors shut and open) and on the plan, and the menu is checked on a phone.
// Usage: node tests/e2e/wardrobes.mjs [baseUrl]
import { chromium } from "playwright-core";
import { openPieceDetails, toView } from "./helpers.mjs";

const base = process.argv[2] ?? "http://localhost:3000";
const shots = process.env.SHOTS ?? "/tmp";
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/opt/pw-browsers/chromium", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"] });
const check = (c, m) => {
  if (!c) throw new Error("FAILED: " + m);
  console.log("ok -", m);
};
const page = await browser.newPage({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: 2 });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
const room = () => page.evaluate(() => JSON.parse(localStorage.getItem("room-designer:v1")).state.rooms[0]);

await page.goto(base);
await page.getByRole("heading", { name: "Start with a real room." }).waitFor();
await page.getByLabel("Room name").fill("Bedroom");
await page.getByRole("button", { name: "Create room" }).click();
await page.getByRole("button", { name: "Next: doors and windows" }).click();
await page.getByRole("button", { name: "Next: furniture" }).click();
await page.locator("canvas").waitFor();

// one Bedroom row in the Add menu opens the beds, wardrobes and drawers
await page.getByRole("button", { name: "Add furniture or a product" }).click();
await page.getByTestId("add-bedroom").click();
let menu = page.getByRole("menu").last();
await menu.getByText("Double wardrobe", { exact: true }).waitFor();
for (const name of ["Corner wardrobe", "Corner wardrobe with mirror doors", "Sliding wardrobe, mirror doors", "Three-door sliding wardrobe", "Armoire on legs", "Fluted wardrobe", "Louvred wardrobe", "Glass door wardrobe", "Clothes rail", "Four-poster king bed", "Divan bed with drawers", "Super king bed (180 × 200)", "Tallboy (tall chest of drawers)", "Bedside table, two drawers", "Blanket box for the end of the bed", "Dressing table with mirror"])
  check((await menu.getByText(name, { exact: true }).count()) === 1, `${name} is in the bedroom list`);
await page.screenshot({ path: `${shots}/wardrobes-menu.png` });
await menu.getByText("Double wardrobe", { exact: true }).click();
await page.waitForTimeout(300);
let f = (await room()).furniture;
const wr = f.find((o) => o.category === "wardrobe");
check(wr && wr.params.wardrobeDoors === "hinged" && wr.params.sections === 2, "a double wardrobe goes in with two hinged doors");

// make it a corner wardrobe
await openPieceDetails(page);
await page.getByRole("radiogroup", { name: "Wardrobe type" }).getByRole("radio", { name: "Corner" }).click();
await page.waitForTimeout(200);
f = (await room()).furniture;
let w = f.find((o) => o.id === wr.id);
check(w.params.corner === "right" && w.widthCm === 200 && w.depthCm === 180, "Type > Corner makes it an L-shaped corner wardrobe, 200 × 180");
// a mirror on the second door, ring pulls, two drawers
await page.getByRole("group", { name: "Mirror doors" }).getByRole("button", { name: "Door 2" }).click();
await page.getByRole("combobox", { name: "Handles", exact: true }).click();
await page.getByRole("option", { name: "Ring pull" }).click();
await page.getByRole("radiogroup", { name: "Drawers below" }).getByRole("radio", { name: "2" }).click();
await page.waitForTimeout(200);
w = (await room()).furniture.find((o) => o.id === wr.id);
check(JSON.stringify(w.params.mirrorDoors) === "[1]" && w.params.handle === "ring" && w.params.drawers === 2, "door 2 is a mirror, with ring pulls and two drawers");
// the doors open and close from the piece toolbar
await page.getByTestId("wardrobe-doors").click();
await page.waitForTimeout(200);
check((await room()).furniture.find((o) => o.id === wr.id).params.doorsOpen === true, "the toolbar button opens the doors");
await page.getByTestId("wardrobe-doors").click();
await page.waitForTimeout(200);
check(!(await room()).furniture.find((o) => o.id === wr.id).params.doorsOpen, "and closes them");

// lay out a whole bedroom
await page.evaluate(() => {
  const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
  const r = raw.state.rooms[0];
  const L = r.lengthCm;
  const W = r.widthCm;
  const base = { modelKind: "procedural", elevationCm: 0 };
  r.furniture = [
    { ...base, id: "corner", name: "Corner wardrobe", category: "wardrobe", rotationDeg: 0, color: "#e3ddd2", accentColor: "#b8934f", params: { wardrobeDoors: "hinged", corner: "right", armDepthCm: 60, legs: "plinth", doorStyle: "shaker", handle: "long", mirrorDoors: [1, 3], cornice: true }, xCm: L - 110, zCm: 100, widthCm: 220, depthCm: 200, heightCm: 230 },
    { ...base, id: "bed", name: "Bed", category: "bed", rotationDeg: 0, color: "#7d8a7c", accentColor: "#efe9df", params: { legs: "block", headboard: "buttoned" }, xCm: 185, zCm: 105, widthCm: 150, depthCm: 210, heightCm: 125 },
    { ...base, id: "bs", name: "Bedside table, two drawers", category: "bedsideTable", rotationDeg: 0, color: "#efece6", accentColor: "#b8934f", params: { fronts: "drawers", sections: 1, legs: "plinth" }, xCm: 30, zCm: 20, widthCm: 48, depthCm: 40, heightCm: 58 },
    { ...base, id: "slide", name: "Sliding wardrobe, mirror doors", category: "wardrobe", rotationDeg: 90, color: "#d9d6d0", accentColor: "#a9adb0", params: { wardrobeDoors: "sliding", sections: 2, legs: "plinth", doorStyle: "mirror", handle: "edge" }, xCm: 32.5, zCm: W - 110, widthCm: 180, depthCm: 65, heightCm: 220 },
    { ...base, id: "box", name: "Blanket box", category: "bench", rotationDeg: 0, color: "#cdbfa9", accentColor: "#6b4a33", params: { legs: "block", upholstered: true }, xCm: 185, zCm: 235, widthCm: 110, depthCm: 42, heightCm: 46 },
  ];
  localStorage.setItem("room-designer:v1", JSON.stringify(raw));
});
await page.reload();
await page.locator("canvas").waitFor();
await toView(page, "dollhouse");
await page.waitForTimeout(8000);
await page.screenshot({ path: `${shots}/wardrobes-3d.png` });
// open every door: the clothes, rail and shelves show
await page.evaluate(() => {
  const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
  for (const o of raw.state.rooms[0].furniture) if (o.category === "wardrobe") o.params.doorsOpen = true;
  localStorage.setItem("room-designer:v1", JSON.stringify(raw));
});
await page.reload();
await page.locator("canvas").waitFor();
await toView(page, "dollhouse");
await page.waitForTimeout(8000);
await page.screenshot({ path: `${shots}/wardrobes-3d-open.png` });
await page.keyboard.press("5");
await page.locator('[data-select="furniture:corner"]').waitFor();
await page.waitForTimeout(500);
await page.screenshot({ path: `${shots}/wardrobes-plan.png` });
check(errors.length === 0, `no page errors ${errors.join(" | ")}`);

// on a phone the Bedroom list fits the screen
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(500);
await page.getByRole("button", { name: "Add furniture or a product" }).click();
await page.getByTestId("add-bedroom").click();
menu = page.getByRole("menu").last();
await menu.getByText("Corner wardrobe", { exact: true }).waitFor();
const sub = await menu.boundingBox();
check(sub.x >= 0 && sub.x + sub.width <= 390, `the bedroom list fits on a phone screen (${Math.round(sub.x)}..${Math.round(sub.x + sub.width)})`);
await page.screenshot({ path: `${shots}/wardrobes-phone-menu.png` });
await browser.close();
console.log("wardrobes e2e passed");

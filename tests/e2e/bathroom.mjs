// Bathroom pieces: Add > Bathroom lists sinks, toilets, baths and showers; a toilet goes in,
// its Type switches to wall-hung (taking that size); a bath's taps swap ends. Then a whole
// bathroom is laid out and photographed in 3D and on the plan, and the menu is checked at phone size.
// Usage: node tests/e2e/bathroom.mjs [baseUrl]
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
await page.getByLabel("Room name").fill("Bathroom");
await page.getByRole("button", { name: "Create room" }).click();
await page.getByRole("button", { name: "Next: doors and windows" }).click();
await page.getByRole("button", { name: "Next: furniture" }).click();
await page.locator("canvas").waitFor();

// the Add menu has one Bathroom row; its list has every sink, toilet, bath and shower
await page.getByRole("button", { name: "Add furniture or a product" }).click();
await page.getByTestId("add-bathroom").click();
let menu = page.getByRole("menu").last();
await menu.getByText("Toilet", { exact: true }).waitFor();
for (const name of ["Pedestal sink", "Vanity unit with sink", "Wall-hung vanity unit", "Cloakroom sink", "Back-to-wall toilet with unit", "Wall-hung toilet", "Bath", "Bath with shower screen", "Freestanding bath", "Shower enclosure", "Quadrant shower", "Walk-in shower"])
  check((await menu.getByText(name, { exact: true }).count()) === 1, `${name} is in the bathroom list`);
await page.screenshot({ path: `${shots}/bathroom-menu.png` });
await menu.getByText("Toilet", { exact: true }).click();
await page.waitForTimeout(300);
let f = (await room()).furniture;
const loo = f.find((o) => o.category === "toilet");
check(loo && loo.widthCm === 37 && loo.depthCm === 65 && loo.params.toilet === "closeCoupled", "a close-coupled toilet goes in at 37 × 65 cm");

// switch it to wall-hung in the properties panel: it takes a wall-hung toilet's size
await openPieceDetails(page);
await page.getByRole("radiogroup", { name: "Type" }).getByRole("radio", { name: "Wall-hung" }).click();
await page.waitForTimeout(200);
f = (await room()).furniture;
const hung = f.find((o) => o.id === loo.id);
check(hung.params.toilet === "wallHung" && hung.widthCm === 50 && hung.depthCm === 74 && hung.heightCm === 100, "Type > Wall-hung makes it a wall-hung toilet with its frame (50 × 74, 100 high)");

// searching finds them too
await page.keyboard.press("Escape");
await page.getByRole("button", { name: "Add furniture or a product" }).click();
await page.getByLabel("Search products and furniture").fill("sink");
check((await page.getByRole("menuitem", { name: /Pedestal sink/ }).count()) === 1, "searching 'sink' finds the bathroom sinks");
check((await page.getByRole("menuitem", { name: /Inset sink and tap/ }).count()) === 1, "and still the kitchen sink");
await page.getByLabel("Search products and furniture").fill("bath");
await page.getByRole("menuitem", { name: /^Bath with shower screen/ }).click();
await page.waitForTimeout(300);
f = (await room()).furniture;
const bath = f.find((o) => o.category === "bath");
check(bath && bath.params.showerScreen === true && bath.params.fittingSide === "left", "a bath with a shower screen goes in, taps at the left");
await openPieceDetails(page);
await page.getByRole("radiogroup", { name: "Taps at" }).getByRole("radio", { name: "Right" }).click();
await page.waitForTimeout(200);
f = (await room()).furniture;
check(f.find((o) => o.id === bath.id).params.fittingSide === "right", "Taps at > Right moves the taps and shower to the other end");

// lay out a whole bathroom against the walls
await page.evaluate(() => {
  const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
  const r = raw.state.rooms[0];
  const L = r.lengthCm;
  const W = r.widthCm;
  const base = { modelKind: "procedural", elevationCm: 0, accentColor: "#cfd2d4" };
  r.furniture = [
    { ...base, id: "bath", name: "Bath", category: "bath", rotationDeg: 0, color: "#f3f1ec", params: { bath: "builtIn", showerScreen: true, fittingSide: "left" }, xCm: 85, zCm: 35, widthCm: 170, depthCm: 70, heightCm: 55 },
    { ...base, id: "wc", name: "Toilet", category: "toilet", rotationDeg: 0, color: "#f6f5f1", params: { toilet: "closeCoupled" }, xCm: 230, zCm: 32.5, widthCm: 37, depthCm: 65, heightCm: 80 },
    { ...base, id: "van", name: "Vanity unit with sink", category: "bathroomSink", rotationDeg: 90, color: "#7f8c7a", params: { basin: "wallVanity" }, xCm: L - 23, zCm: 150, widthCm: 60, depthCm: 46, heightCm: 85 },
    { ...base, id: "sh", name: "Shower enclosure", category: "shower", rotationDeg: 180, color: "#f6f5f1", params: { shower: "enclosure", fittingSide: "left" }, xCm: 45, zCm: W - 45, widthCm: 90, depthCm: 90, heightCm: 195 },
    { ...base, id: "fb", name: "Freestanding bath", category: "bath", rotationDeg: 0, color: "#2f3b45", params: { bath: "freestanding", fittingSide: "right" }, xCm: L / 2 + 20, zCm: W - 70, widthCm: 170, depthCm: 75, heightCm: 60 },
  ];
  localStorage.setItem("room-designer:v1", JSON.stringify(raw));
});
await page.reload();
await page.locator("canvas").waitFor();
await toView(page, "dollhouse");
await page.waitForTimeout(6000);
await page.screenshot({ path: `${shots}/bathroom-3d.png` });
await page.keyboard.press("5");
await page.locator('[data-select="furniture:wc"]').waitFor();
await page.waitForTimeout(500);
await page.screenshot({ path: `${shots}/bathroom-plan.png` });
check(errors.length === 0, `no page errors ${errors.join(" | ")}`);

// on a phone the Bathroom list fits the screen
const phone = page;
await phone.setViewportSize({ width: 390, height: 844 });
await phone.waitForTimeout(500);
await phone.getByRole("button", { name: "Add furniture or a product" }).click();
await phone.getByTestId("add-bathroom").click();
menu = phone.getByRole("menu").last();
await menu.getByText("Toilet", { exact: true }).waitFor();
const sub = await menu.boundingBox();
check(sub.x >= 0 && sub.x + sub.width <= 390, `the bathroom list fits on a phone screen (${Math.round(sub.x)}..${Math.round(sub.x + sub.width)})`);
await phone.screenshot({ path: `${shots}/bathroom-phone-menu.png` });
await browser.close();
console.log("bathroom e2e passed");

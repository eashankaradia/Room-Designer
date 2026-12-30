// A finished garden: the time of day moves the sun, and it is photographed in 3D, on foot, on the plan
// and at phone size, where the toolbar has to fit.
// Usage: node tests/e2e/garden-light.mjs [baseUrl]
import { chromium } from "playwright-core";
import { kitchenHome, openPanel, toView } from "./helpers.mjs";

const base = process.argv[2] ?? "http://localhost:3000";
const shots = process.env.SHOTS ?? "/tmp";
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/opt/pw-browsers/chromium", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"] });
const check = (c, m) => {
  if (!c) throw new Error("FAILED: " + m);
  console.log("ok -", m);
};
const page = await browser.newPage({ viewport: { width: 1100, height: 600 } });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
const state = () => page.evaluate(() => JSON.parse(localStorage.getItem("room-designer:v1")).state);
const garden = async () => (await state()).rooms.find((r) => r.kind === "garden");

await kitchenHome(page, base);
await openPanel(page, "rooms");
await page.getByRole("button", { name: "Add outside" }).click();
await page.getByRole("menuitem", { name: /^Garden/ }).click();
await page.getByRole("button", { name: "Create garden" }).click();
await page.getByTestId("garden-inspector").waitFor();

// a whole garden to look at
await page.evaluate(() => {
  const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
  const r = raw.state.rooms.find((x) => x.kind === "garden");
  const base = { modelKind: "procedural", rotationDeg: 0, locked: false, owned: false, elevationCm: 0 };
  const it = (kind, w, d, h, x, z, color, accentColor, extra = {}) => ({ ...base, id: `g-${kind}-${x}-${z}`, name: kind, category: "garden", widthCm: w, depthCm: d, heightCm: h, xCm: x, zCm: z, color, accentColor, params: { garden: kind, ...(extra.round ? { shape: "round" } : {}) }, ...extra });
  const area = (id, name, w, d, h, x, z, accentColor, params) => ({ ...base, id, name, category: "gardenArea", widthCm: w, depthCm: d, heightCm: h, xCm: x, zCm: z, color: "#ffffff", accentColor, params });
  r.boundary = { style: "closeboard", heightCm: 180, color: "#a87d52" };
  r.boundaries = { north: r.boundaries.north, east: { style: "brick", heightCm: 180, color: "#a4553c" }, south: { style: "hedge", heightCm: 200, color: "#4c6a35" } };
  r.furniture = [
    area("patio", "Patio", 900, 320, 3, 450, 160, "#b9a88c", { area: "plain", ground: "sandstone-paving", shape: "rect" }),
    area("bed", "Flower bed", 90, 560, 6, 50, 640, "#e6799a", { area: "flowerBed", ground: "soil", shape: "rect" }),
    area("stones", "Stepping stones", 60, 420, 2.5, 450, 560, "#b9a88c", { area: "steppingStones", ground: "sandstone-paving", shape: "rect" }),
    area("pond", "Pond", 220, 160, 8, 700, 520, "#a39c8e", { area: "pond", ground: "soil", shape: "round" }),
    it("diningSet", 200, 210, 85, 250, 170, "#a9754a", "#2c2e30", { elevationCm: 3 }),
    it("bbq", 130, 60, 115, 800, 40, "#2c2e30", "#b9bcbe", { elevationCm: 3 }),
    it("tree", 360, 360, 480, 700, 820, "#5f8238", "#6b5442", { round: true }),
    it("acer", 180, 180, 190, 200, 880, "#9c3524", "#5d4a40", { round: true }),
    it("lavender", 60, 60, 55, 160, 380, "#7f9170", "#7a63b0", { round: true }),
    it("gardenBench", 150, 60, 90, 330, 930, "#a9754a", "#a9754a", { rotationDeg: 180 }),
    it("robotMower", 46, 78, 27, 840, 380, "#3b3e41", "#e07b2c"),
    { ...base, id: "fest", name: "Festoon lights", category: "lighting", widthCm: 400, depthCm: 12, heightCm: 240, xCm: 250, zCm: 300, color: "#2b2c2d", accentColor: "#ffdf9e", params: { lamp: "festoon" }, light: { on: true, lumens: 1600, kelvin: 2300 } },
    { ...base, id: "fire", name: "Fire pit", category: "lighting", widthCm: 80, depthCm: 80, heightCm: 38, xCm: 620, zCm: 230, elevationCm: 3, color: "#4a4643", accentColor: "#ff9a3c", params: { lamp: "firePit", shape: "round" }, light: { on: true, lumens: 1200, kelvin: 1900 } },
  ];
  r.views = [{ id: "v-walk", name: "On the grass", mode: "walk", projection: "perspective", position: [3.2, 1.6, 4.2], target: [-1.2, 1.1, -4], createdAt: new Date().toISOString() }];
  localStorage.setItem("room-designer:v1", JSON.stringify(raw));
});
await page.reload();
await page.locator("canvas").waitFor();
await toView(page, "orbit");
await page.waitForTimeout(3500);
await page.screenshot({ path: `${shots}/garden-2-afternoon.png` });

// the sun follows the time of day
await page.getByRole("button", { name: "Sun and lights" }).click();
const pop = page.getByRole("dialog", { name: /Lights and curtains|Sun and lights/ });
const sunAt = async (time, shot) => {
  await pop.getByRole("radio", { name: time }).click();
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${shots}/${shot}.png` });
  return (await garden()).lighting;
};
const noon = await sunAt("Midday", "garden-3-midday");
const evening = await sunAt("Golden hour", "garden-4-evening");
check(evening.sunElevationDeg < noon.sunElevationDeg && evening.sunAzimuthDeg !== noon.sunAzimuthDeg, "the sun moves round and drops as the day goes on");
await pop.getByRole("radio", { name: "Cloudy" }).click();
await page.waitForTimeout(1200);
await page.screenshot({ path: `${shots}/garden-5-cloudy.png` });
await pop.getByRole("radio", { name: "Sunny" }).click();
await pop.getByRole("radio", { name: "Midday" }).click();
await page.keyboard.press("Escape");

await openPanel(page, "settings");
await page.getByRole("button", { name: "Saved views" }).click();
await page.getByRole("menuitem", { name: /On the grass/ }).click();
await page.waitForTimeout(3500);
await page.screenshot({ path: `${shots}/garden-6-walk.png` });

await toView(page, "plan");
await page.waitForTimeout(500);
await page.screenshot({ path: `${shots}/garden-7-plan.png` });

// at every size the toolbar stays on one line with nothing on top of anything else
await toView(page, "orbit");
for (const width of [1100, 1024, 390, 360]) {
  await page.setViewportSize({ width, height: 800 });
  await page.waitForTimeout(400);
  const gap = await page.evaluate(() => document.querySelector('[aria-label="Add furniture or a product"]').getBoundingClientRect().left - document.querySelector("[data-testid=view-switcher]").getBoundingClientRect().right);
  check(gap >= 4, `the view buttons and Add don't overlap at ${width} px`);
}
await page.screenshot({ path: `${shots}/garden-8-phone.png` });

const real = errors.filter((e) => !/synchronously unmount/.test(e));
check(real.length === 0, `no errors on the page${real.length ? `: ${real[0].slice(0, 300)}` : ""}`);
await browser.close();

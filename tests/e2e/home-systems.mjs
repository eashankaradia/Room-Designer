// Switches, sockets, heating, the smart home and loft hatches: found in the Add menu, put where they belong,
// and a light switch works the room's lights. Photographs rooms of them, and a garden by night.
// Usage: node tests/e2e/home-systems.mjs [baseUrl]   (SHOTS=dir, SCENE=living,utility,landing,garden, PHONE=1, LOOK=1 only the pictures)
import { chromium } from "playwright-core";
import fs from "node:fs";
import { kitchenHome, openPanel, toView } from "./helpers.mjs";

const base = process.argv[2] ?? "http://localhost:3000";
const shots = process.env.SHOTS ?? "test-results/home-systems";
const phone = !!process.env.PHONE;
const only = process.env.SCENE?.split(",");
fs.mkdirSync(shots, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/opt/pw-browsers/chromium", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"] });
const check = (c, m) => {
  if (!c) throw new Error("FAILED: " + m);
  console.log("ok -", m);
};
const context = await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1280, height: 760 }, deviceScaleFactor: Number(process.env.SCALE ?? 1), ...(phone ? { isMobile: true, hasTouch: true } : {}) });
const page = await context.newPage();
page.setDefaultTimeout(60000);
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
const room = (kind = "room") => page.evaluate((k) => {
  const rooms = JSON.parse(localStorage.getItem("room-designer:v1")).state.rooms;
  return k === "garden" ? rooms.find((r) => r.kind === "garden") : rooms[0];
}, kind);
const add = async (search, name) => {
  await page.getByRole("button", { name: "Add furniture or a product" }).click();
  await page.getByRole("textbox", { name: "Search products and furniture" }).fill(search);
  await page.getByRole("menuitem").filter({ hasText: name }).first().click();
  await page.waitForTimeout(500);
  return (await room()).furniture.at(-1);
};
const shot = async (name, wait = 5000) => {
  await page.waitForTimeout(wait);
  await page.screenshot({ path: `${shots}/${name}${phone ? "-phone" : ""}.png` });
};

await kitchenHome(page, base);

if (!process.env.LOOK) {
  const hatch = await add("attic hole", /^Loft hatch/);
  const r = await room();
  check(hatch.params.household === "loftHatch" && hatch.elevationCm + hatch.heightCm === r.ceilingHeightCm, "an attic hole is found, and goes in the ceiling");
  const stat = await add("thermostat", "Smart thermostat");
  check(stat.elevationCm === 145 && stat.params.mount === "wall", "a thermostat goes up on the wall");
  await add("pendant", /pendant/i);
  const sw = await add("light switch", /^Light switch/);
  check(sw.elevationCm === 105, "a light switch goes at switch height");
  const button = page.getByTestId("wall-switch").first();
  await button.waitFor();
  const lit = async () => (await room()).furniture.find((f) => f.category === "lighting").light.on;
  const pressed = async () => /off$/.test(await button.getAttribute("aria-label"));
  const was = await pressed();
  await button.click();
  await page.waitForTimeout(400);
  check((await pressed()) !== was, "the switch turns the room's lights over");
  if (!(await pressed())) await button.click();
  await page.waitForTimeout(400);
  check(await lit(), "and on");
  await button.click();
  await page.waitForTimeout(400);
  check(!(await pressed()), "and off again");
  check(errors.length === 0, `no page errors ${errors.join(" | ")}`);
}

/** Furnish the first room with presets' own sizes: [category, kind, x, z, turn, y, size, colour, accent, extra]. */
const furnish = async (list, evening) => {
  await page.evaluate(({ list, evening }) => {
    const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
    const r = raw.state.rooms[0];
    Object.assign(r, { lengthCm: 420, widthCm: 340, ceilingHeightCm: 240, features: [] });
    if (evening) r.lighting = { ...r.lighting, preset: "custom", daylight: 0.05, sunAzimuthDeg: 250, sunElevationDeg: 4, sunKelvin: 2400, ambient: 0.1, fixtures: 1, overhead: true, exposure: 1.25 };
    r.furniture = list.map(([category, kind, x, z, rot, y, [w, d, h], color, accentColor, extra = {}, light], i) => ({
      id: `${kind}-${i}`, name: kind, category, modelKind: "procedural", locked: false, owned: false, xCm: x, zCm: z, rotationDeg: rot, widthCm: w, depthCm: d, heightCm: h, elevationCm: y, color, accentColor,
      params: { ...(category === "household" ? { household: kind } : category === "decoration" ? { decor: kind } : {}), ...extra }, ...(light ? { light } : {}),
    }));
    localStorage.setItem("room-designer:v1", JSON.stringify(raw));
  }, { list, evening });
  await page.reload();
  await page.locator("canvas").waitFor();
};
const wall = { mount: "wall" };
const up = { hanging: true };
const W = "#f4f3ef", B = "#26282a", S = "#b9bcbe", BR = "#b8934f", G = "#8d9094";
const lamp = { on: true, kelvin: 2700, lumens: 1400 };
const scenes = {
  living: [
    ["sofa", "sofa", 150, 50, 0, 0, [200, 90, 82], "#8f9a8c", "#6b4a33"],
    ["household", "lightSwitchDouble", 300, 0.8, 0, 105, [8.6, 1.6, 8.6], W, W, wall],
    ["household", "thermostat", 300, 1.4, 0, 145, [8.4, 2.8, 8.4], S, "#e0813a", wall],
    ["household", "smartPanel", 340, 0.9, 0, 135, [20, 1.8, 13.5], B, S, wall],
    ["household", "plugSocketDouble", 300, 0.75, 0, 45, [14.6, 1.5, 8.6], W, W, wall],
    ["household", "videoIntercom", 380, 1.3, 0, 135, [13, 2.6, 20], W, "#4f9d6b", wall],
    ["household", "airCon", 150, 10.5, 0, 200, [85, 21, 30], W, G, wall],
    ["household", "ceilingFan", 210, 190, 0, 206, [122, 122, 34], "#8b6a47", BR, up],
    ["household", "smokeAlarm", 350, 110, 0, 235.5, [11, 11, 4.5], W, "#d9d8d3", up],
    ["household", "panelHeater", 4.5, 200, 90, 15, [70, 9, 43], W, G, wall],
    ["household", "motionSensor", 2.5, 40, 90, 215, [6.5, 5, 11], W, "#e4e3de", wall],
    ["lighting", "lamp", 30, 110, 0, 0, [40, 40, 150], "#f1ece3", BR, { lamp: "floor", shade: "drum" }, lamp],
  ],
  utility: [
    ["household", "waterCylinder", 45, 45, 0, 0, [58, 62, 160], W, "#b87b4b"],
    ["household", "waterHeater", 130, 24, 0, 120, [45, 48, 80], W, "#b87b4b", wall],
    ["household", "instantHeater", 200, 7, 0, 118, [25, 14, 38], W, S, wall],
    ["household", "heatingTimer", 240, 1.7, 0, 145, [15, 3.4, 10], W, G, wall],
    ["household", "homeBattery", 330, 8, 0, 20, [75, 16, 115], W, "#4f9d6b", wall],
    ["household", "waterSoftener", 200, 24, 0, 0, [27, 48, 52], W, "#4f86a8"],
    ["household", "dehumidifier", 250, 40, 0, 0, [36, 24, 58], W, "#4f86a8"],
    ["household", "storageHeater", 9.5, 170, 90, 0, [86, 19, 73], W, G],
    ["household", "portableAirCon", 300, 180, 0, 0, [42, 38, 76], W, B],
    ["household", "waterCooler", 25, 280, 90, 0, [31, 34, 132], W, B],
    ["household", "loftTank", 200, 230, 0, 0, [97, 66, 62], "#2f3436", "#b87b4b"],
  ],
  landing: [
    ["household", "loftLadder", 210, 160, 0, 0, [66, 124, 240], W, "#c9a679", up],
    ["household", "loftHatch", 80, 90, 0, 236, [66, 76, 4], W, S, up],
    ["household", "smokeAlarm", 330, 90, 0, 235.5, [11, 11, 4.5], W, "#d9d8d3", up],
    ["household", "alarmPanel", 330, 1.5, 0, 135, [14, 3, 12], W, G, wall],
    ["household", "toggleSwitch", 300, 1.4, 0, 105, [14.6, 2.8, 8.6], BR, BR, wall],
    ["household", "doorChime", 370, 2.5, 0, 200, [14, 5, 20], W, BR, wall],
  ],
};
for (const [name, list] of Object.entries(scenes)) {
  if (only && !only.includes(name)) continue;
  await furnish(list, false);
  await toView(page, "dollhouse");
  await shot(`${name}-overhead`);
  await page.keyboard.press("5");
  await page.locator('[data-select^="furniture:"]').first().waitFor();
  await shot(`${name}-plan`, 700);
  await toView(page, "walk");
  await shot(`${name}-inside`);
  check((await room()).furniture.length === list.length, `the ${name} room keeps its ${list.length} pieces`);
}

if (!only || only.includes("garden")) {
  await openPanel(page, "rooms");
  await page.getByRole("button", { name: "Add outside" }).click();
  await page.getByRole("menuitem", { name: /^Garden/ }).click();
  await page.getByRole("button", { name: "Create garden" }).click();
  await page.getByTestId("garden-inspector").waitFor();
  await page.evaluate(() => {
    const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
    const r = raw.state.rooms.find((x) => x.kind === "garden");
    const b = { modelKind: "procedural", locked: false, owned: false, rotationDeg: 0, elevationCm: 0 };
    const light = (lumens) => ({ on: true, lumens, kelvin: 2700 });
    const l = (lamp, w, d, h, x, z, y, lm, color = "#26282a", accentColor = "#ffdf9e") => ({ ...b, id: `${lamp}-${x}`, name: lamp, category: "lighting", widthCm: w, depthCm: d, heightCm: h, xCm: x, zCm: z, elevationCm: y, color, accentColor, params: { lamp }, light: light(lm) });
    const h = (household, w, d, hh, x, z, y, color, accentColor) => ({ ...b, id: household, name: household, category: "household", widthCm: w, depthCm: d, heightCm: hh, xCm: x, zCm: z, elevationCm: y, color, accentColor, params: { household, mount: "wall" } });
    r.boundary = { style: "brick", heightCm: 200, color: "#a4553c" };
    r.boundaries = {};
    r.furniture = [
      { ...b, id: "patio", name: "Patio", category: "gardenArea", widthCm: r.lengthCm, depthCm: 300, heightCm: 3, xCm: r.lengthCm / 2, zCm: 150, color: "#ffffff", accentColor: "#b9a88c", params: { area: "plain", ground: "sandstone-paving", shape: "rect" } },
      l("coachLight", 18, 24, 38, 120, 12, 160, 500), l("coachLight", 18, 24, 38, 420, 12, 160, 500), l("floodlight", 18, 16, 26, 640, 8, 230, 1800, "#26282a", "#f4f3ef"),
      ...[180, 260, 340].map((x) => l("deckLight", 9, 9, 1.5, x, 260, 3, 120, "#b9bcbe")),
      l("lampPost", 34, 34, 230, 560, 380, 0, 900), l("stepLight", 21, 3, 7, 270, 1.5, 25, 150, "#b9bcbe"),
      h("outdoorTap", 8, 14, 16, 500, 7, 55, "#b8934f", "#b8433a"), h("outdoorSocket", 17, 10, 15, 540, 5, 60, "#a9acad", "#d9dcdd"), h("meterBox", 41, 21, 60, 40, 10.5, 60, "#f4f3ef", "#26282a"),
    ];
    localStorage.setItem("room-designer:v1", JSON.stringify(raw));
  });
  await page.reload();
  await page.locator("canvas").waitFor();
  await toView(page, "orbit");
  await shot("garden-day");
  await page.evaluate(() => {
    const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
    const r = raw.state.rooms.find((x) => x.kind === "garden");
    r.lighting = { ...r.lighting, daylight: 0, sunElevationDeg: -12, ambient: 0.1, fixtures: 1, sunTime: { season: "summer", hour: 23 } };
    localStorage.setItem("room-designer:v1", JSON.stringify(raw));
  });
  await page.reload();
  await page.locator("canvas").waitFor();
  await toView(page, "orbit");
  await shot("garden-night");
  await toView(page, "walk");
  await shot("garden-night-walk");
}
check(errors.length === 0, `no page errors ${errors.join(" | ")}`);
await browser.close();
console.log("home systems e2e passed");

// Open and close doors; see the next room through an open or glazed door, lit as it is.
// Usage: node tests/e2e/next-door.mjs [baseUrl]
import { chromium } from "playwright-core";
import { openPanel } from "./helpers.mjs";

const base = process.argv[2] ?? "http://localhost:3000";
const shots = process.env.SHOTS ?? "/tmp";
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/opt/pw-browsers/chromium", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"] });
const check = (c, m) => {
  if (!c) throw new Error("FAILED: " + m);
  console.log("ok -", m);
};
const state = (p) => p.evaluate(() => JSON.parse(localStorage.getItem("room-designer:v1")).state);
const doorOf = async (p, name) => (await state(p)).rooms.find((r) => r.name === name).features.find((f) => f.type === "door");

const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
page.on("pageerror", (e) => errors.push(String(e)));
await page.goto(base);
await page.getByRole("heading", { name: "Start with a real room." }).waitFor();
await page.getByLabel("Room name").fill("Hall");
await page.getByRole("button", { name: "Create room" }).click();
await page.getByRole("button", { name: "Next: doors and windows" }).click();
await page.getByRole("button", { name: "Next: furniture" }).click();
await page.locator("canvas").waitFor();

// A kitchen north of the hall: a shut door between them, a sofa and a lamp in the kitchen, a green floor.
await page.evaluate(() => {
  const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
  const hall = raw.state.rooms[0];
  const T = hall.wallThicknessCm;
  hall.house = { xCm: 0, zCm: 0, rotationDeg: 0, level: 0 };
  hall.features = [{ id: "door-1", type: "door", label: "Kitchen door", wall: "north", offsetCm: Math.round(hall.lengthCm / 2 - 42), elevationCm: 0, widthCm: 84, heightCm: 204, leaves: 1, hinge: "left", swing: "inward", openAngleDeg: 0, color: "#f4f1ea" }];
  hall.furniture = [];
  hall.views = [{ id: "v-door", name: "Looking at the door", mode: "walk", projection: "perspective", position: [0, 1.6, hall.widthCm / 200 - 0.4], target: [0, 1.3, -hall.widthCm / 200], createdAt: new Date().toISOString() }];
  const kitchen = structuredClone(hall);
  kitchen.id = "kitchen";
  kitchen.name = "Kitchen";
  kitchen.features = [];
  kitchen.views = [];
  kitchen.house = { xCm: 0, zCm: -(hall.widthCm + T), rotationDeg: 0, level: 0 };
  kitchen.lighting = { ...kitchen.lighting, fixtures: 1, overhead: true };
  const base = { modelKind: "procedural", rotationDeg: 180, locked: false, owned: false };
  kitchen.furniture = [
    { ...base, id: "k-sofa", name: "Three-seater sofa", category: "sofa", xCm: hall.lengthCm / 2, zCm: 60, elevationCm: 0, widthCm: 210, depthCm: 95, heightCm: 85, color: "#b0402c", accentColor: "#5a3a22", params: { arms: "both", chaise: "none", seatHeightCm: 45, legs: "tapered" } },
    { ...base, id: "k-lamp", name: "Pendant light", category: "lighting", xCm: hall.lengthCm / 2, zCm: hall.widthCm / 2, elevationCm: hall.ceilingHeightCm - 70, widthCm: 45, depthCm: 45, heightCm: 30, color: "#e9e2d6", accentColor: "#222", params: { lamp: "pendant", shade: "cone" }, light: { on: true, lumens: 2500, kelvin: 2700 } },
  ];
  raw.state.rooms.push(kitchen);
  raw.version = 6; // the upgrade links doors drawn in two rooms
  localStorage.setItem("room-designer:v1", JSON.stringify(raw));
});
await page.reload();
await page.locator("canvas").waitFor();
const twin = (await state(page)).rooms.find((r) => r.name === "Kitchen").features[0];
check(twin && twin.sharedId === "door-1", "the kitchen gets the other side of the door");

// stand in the hall looking at the door
await openPanel(page, "settings");
await page.getByText("Show the ceiling").scrollIntoViewIfNeeded();
await page.getByRole("button", { name: "Saved views" }).click();
await page.getByRole("menuitem", { name: /Looking at the door/ }).click();
await page.waitForTimeout(3000);
await page.screenshot({ path: `${shots}/door-1-shut.png` });

// select the door and open it from the toolbar
await page.getByRole("button", { name: /Kitchen door/ }).first().click();
await page.getByTestId("door-toggle").waitFor();
check((await page.getByTestId("door-toggle").getAttribute("aria-label")) === "Open the door", "a shut door offers Open the door");
await page.getByTestId("door-toggle").click();
await page.waitForTimeout(400);
check((await doorOf(page, "Hall")).openAngleDeg === 90, "the door opens");
const k = (await state(page)).rooms.find((r) => r.name === "Kitchen").features[0];
check(k.openAngleDeg === 90, "it opens on the kitchen side too");
await page.keyboard.press("Escape");
await page.waitForTimeout(3000);
await page.screenshot({ path: `${shots}/door-2-open.png` });

// realistic lighting at night: the kitchen lamp lights the hall through the open door
await page.getByRole("button", { name: "Lights and curtains" }).click();
const pop = page.getByRole("dialog", { name: "Lights and curtains" });
await pop.getByRole("switch", { name: "Realistic lighting" }).click();
await pop.getByRole("radio", { name: "Winter" }).click();
await pop.getByRole("radio", { name: "Evening" }).click();
await pop.getByRole("button", { name: "All off" }).click().catch(() => {});
check(await pop.getByTestId("door-switches").isVisible(), "the lights panel lists the doors");
await page.waitForTimeout(500);
await page.screenshot({ path: `${shots}/door-3-panel.png` });
await page.getByRole("button", { name: "Lights and curtains" }).click();
await page.waitForTimeout(3000);
await page.screenshot({ path: `${shots}/door-4-night-open.png` });
// average brightness of the hall's walls and floor round the door (not the doorway itself)
const bright = async () => {
  const box = await page.getByTestId("viewport-canvas").boundingBox();
  const png = (await page.screenshot({ clip: { x: box.x, y: box.y + box.height * 0.3, width: box.width * 0.3, height: box.height * 0.6 } })).toString("base64");
  return page.evaluate(async (src) => {
    const img = new Image();
    img.src = "data:image/png;base64," + src;
    await img.decode();
    const g = document.createElement("canvas");
    g.width = 48;
    g.height = 48;
    const x = g.getContext("2d");
    x.drawImage(img, 0, 0, 48, 48);
    const d = x.getImageData(0, 0, 48, 48).data;
    let s = 0;
    for (let i = 0; i < d.length; i += 4) s += d[i] + d[i + 1] + d[i + 2];
    return s / (d.length / 4) / 3;
  }, png);
};
// only the room: the walking arrows would count as part of it
if (await page.getByTestId("walk-pads-toggle").count()) await page.getByTestId("walk-pads-toggle").click();
await page.waitForTimeout(500);
const openLevel = await bright();

// close it from the lights panel
await page.getByRole("button", { name: "Lights and curtains" }).click();
await pop.getByTestId("door-switches").getByRole("switch", { name: /Kitchen door/ }).click();
await page.waitForTimeout(300);
check((await doorOf(page, "Hall")).openAngleDeg === 0, "the switch in the lights panel shuts the door");
await page.getByRole("button", { name: "Lights and curtains" }).click();
await page.waitForTimeout(3000);
await page.screenshot({ path: `${shots}/door-5-night-shut.png` });
const shutLevel = await bright();
check(openLevel > shutLevel + 1, `the hall is brighter with the door open (${openLevel.toFixed(1)} vs ${shutLevel.toFixed(1)})`);

// glazed door: shut, but you see through the glass
await page.evaluate(() => {
  const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
  for (const r of raw.state.rooms) for (const f of r.features) if (f.type === "door") f.glazing = "full";
  localStorage.setItem("room-designer:v1", JSON.stringify(raw));
});
await page.reload();
await page.locator("canvas").waitFor();
await page.waitForTimeout(4000);
await page.screenshot({ path: `${shots}/door-6-glazed-shut.png` });

// daytime: the kitchen has a big window, the hall has none; open the door and the hall gets the kitchen's daylight
await page.evaluate(() => {
  const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
  const k = raw.state.rooms.find((r) => r.name === "Kitchen");
  k.features.push({ id: "k-win", type: "window", label: "Window", wall: "north", offsetCm: 120, elevationCm: 60, widthCm: 260, heightCm: 150, paneColumns: 2, paneRows: 1, sillDepthCm: 20, frameColor: "#ffffff" });
  for (const r of raw.state.rooms) for (const f of r.features) if (f.type === "door") Object.assign(f, { glazing: "none", openAngleDeg: 90 });
  localStorage.setItem("room-designer:v1", JSON.stringify(raw));
});
await page.reload();
await page.locator("canvas").waitFor();
await openPanel(page, "settings");
await page.getByText("Show the ceiling").scrollIntoViewIfNeeded();
await page.getByRole("button", { name: "Saved views" }).click();
await page.getByRole("menuitem", { name: /Looking at the door/ }).click();
await page.getByRole("button", { name: "Lights and curtains" }).click();
await pop.getByRole("radio", { name: "Summer" }).click();
await pop.getByRole("radio", { name: "Afternoon" }).click();
await page.getByRole("button", { name: "Lights and curtains" }).click();
await page.waitForTimeout(4000);
await page.screenshot({ path: `${shots}/door-7-day-open.png` });
const dayOpen = await bright();
await page.getByRole("button", { name: "Lights and curtains" }).click();
await pop.getByTestId("door-switches").getByRole("switch", { name: /Kitchen door/ }).click();
await page.getByRole("button", { name: "Lights and curtains" }).click();
await page.waitForTimeout(3000);
const dayShut = await bright();
check(dayOpen > dayShut + 3, `daylight from the kitchen lights the hall through the open door (${dayOpen.toFixed(1)} vs ${dayShut.toFixed(1)})`);

console.log("console errors:", errors.filter((e) => !/Download the React DevTools/.test(e)).slice(0, 5));
await browser.close();

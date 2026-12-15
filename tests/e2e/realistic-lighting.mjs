// Realistic lighting: the room lit only by daylight through the glass and the lights that are on.
// Usage: node tests/e2e/realistic-lighting.mjs [baseUrl] [outDir]
import { chromium } from "playwright-core";
import { openMoreTools, toView } from "./helpers.mjs";

const base = process.argv[2] ?? "http://localhost:3000";
const out = process.argv[3] ?? "/tmp";
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/opt/pw-browsers/chromium", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"] });
const check = (c, m) => {
  if (!c) throw new Error("FAILED: " + m);
  console.log("ok -", m);
};
const state = (p) => p.evaluate(() => JSON.parse(localStorage.getItem("room-designer:v1")).state);
const errors = [];
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.on("pageerror", (e) => errors.push(String(e)));
page.on("console", (m) => m.type() === "error" && console.log("console error:", m.text().slice(0, 300)));
await page.goto(base);
await page.getByRole("heading", { name: "Start with a real room." }).waitFor();
await page.getByLabel("Room name").fill("Living room");
await page.getByRole("button", { name: "Create room" }).click();
await page.getByRole("button", { name: "Next: doors and windows" }).click();
await page.getByRole("button", { name: "Next: furniture" }).click();
await page.locator("canvas").waitFor();

// a big south window and a half-glazed door on the east wall; room faces due south
await page.evaluate(() => {
  const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
  const r = raw.state.rooms[0];
  r.features = [
    { id: "w1", type: "window", label: "Window 1", wall: "south", offsetCm: 120, elevationCm: 80, widthCm: 200, heightCm: 130, paneColumns: 2, paneRows: 1, sillDepthCm: 10, frameColor: "#ffffff" },
    { id: "d1", type: "door", label: "Door 1", wall: "east", offsetCm: 110, elevationCm: 0, widthCm: 84, heightCm: 204, leaves: 1, hinge: "left", swing: "inward", openAngleDeg: 0, color: "#f4f1ea", glazing: "half" },
  ];
  r.compass = { wall: "south", bearingDeg: 180 };
  localStorage.setItem("room-designer:v1", JSON.stringify(raw));
});
await page.reload();
await page.locator("canvas").waitFor();
await page.waitForTimeout(1500);
// orbit round to look at the window wall from the north (the near wall is cut away)
await page.mouse.move(700, 500);
await page.mouse.down();
await page.mouse.move(1050, 500, { steps: 12 });
await page.mouse.up();
await page.getByRole("button", { name: "Lights and curtains" }).click();
const pop = page.getByRole("dialog", { name: "Lights and curtains" });
await pop.getByRole("radio", { name: "Summer" }).click();
await pop.getByRole("radio", { name: "Afternoon" }).click();
await page.waitForTimeout(2500);
await page.screenshot({ path: `${out}/rl-0-see-everything.png` });

await pop.getByRole("switch", { name: "Realistic lighting" }).click();
check((await state(page)).settings?.realisticLighting !== false, "realistic lighting switches on");
const ui = await page.evaluate(() => JSON.parse(localStorage.getItem("room-designer:ui") ?? "null"));
void ui;
await page.waitForTimeout(3000);
const verdict = await pop.getByTestId("daylight-verdict").innerText();
console.log("verdict:", verdict);
check(/lux/.test(verdict), "says how bright the daylight alone makes the room");
await page.mouse.click(700, 880);
await page.waitForTimeout(2500);
await page.screenshot({ path: `${out}/rl-1-sunny-afternoon.png` });

await page.getByRole("button", { name: "Lights and curtains" }).click();
await pop.getByRole("radio", { name: "Cloudy" }).click();
await page.waitForTimeout(500);
const cloudy = await pop.getByTestId("daylight-verdict").innerText();
console.log("cloudy:", cloudy);
await page.mouse.click(700, 880);
await page.waitForTimeout(2500);
await page.screenshot({ path: `${out}/rl-2-cloudy.png` });
await page.getByRole("button", { name: "Walk", exact: true }).click();
await page.waitForTimeout(3000);
await page.screenshot({ path: `${out}/rl-2b-cloudy-walk.png` });
await toView(page, "orbit");
await page.waitForTimeout(1000);

await page.getByRole("button", { name: "Lights and curtains" }).click();
await pop.getByRole("radio", { name: "Winter" }).click();
await pop.getByRole("radio", { name: "Evening" }).click();
await page.waitForTimeout(500);
const night = await pop.getByTestId("daylight-verdict").innerText();
check(/dark outside/.test(night), "a winter evening has no daylight");
await page.mouse.click(700, 880);
await page.waitForTimeout(2500);
await page.screenshot({ path: `${out}/rl-3-winter-evening.png` });
// a floor lamp on: the lamp lights the room on its own
await page.getByRole("complementary", { name: "Navigation" }).getByRole("button", { name: "Lighting" }).click();
await page.getByRole("button", { name: /Floor lamp/ }).first().click();
await page.getByRole("button", { name: "Lights and curtains" }).click();
await pop.getByRole("button", { name: "Lights on" }).click();
check((await state(page)).rooms[0].lighting.fixtures > 0, "Lights on turns the lamp on");
await page.mouse.click(700, 880);
await page.waitForTimeout(3000);
await page.screenshot({ path: `${out}/rl-3b-evening-lamp.png` });

// walk view inside, sunny summer afternoon
await page.getByRole("button", { name: "Lights and curtains" }).click();
await pop.getByRole("radio", { name: "Sunny" }).click();
await pop.getByRole("radio", { name: "Summer" }).click();
await pop.getByRole("radio", { name: "Midday" }).click();
await pop.getByRole("button", { name: "Show where" }).click();
await page.mouse.click(700, 880);
await page.waitForTimeout(3000);
await page.screenshot({ path: `${out}/rl-4-light-map.png` });
await page.getByRole("button", { name: "Light map" }).count();
await page.getByRole("button", { name: "Hide light map" }).click();
check(errors.length === 0, `no page errors (${errors.join(" | ")})`);
await browser.close();

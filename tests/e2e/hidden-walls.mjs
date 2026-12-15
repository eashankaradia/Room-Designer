// A wall that is hidden in 3D (by hand or cut away for the view) can't be clicked,
// and neither can a door on it: the click goes to the room behind instead.
// Usage: node tests/e2e/hidden-walls.mjs [baseUrl] [outDir]
import { chromium } from "playwright-core";
import fs from "node:fs";
import { openMoreTools, toView } from "./helpers.mjs";

const base = process.argv[2] ?? "http://localhost:3000";
const out = process.argv[3] ?? "test-results";
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH ?? "/usr/bin/google-chrome",
  args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
});
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
const check = (cond, msg) => {
  if (!cond) throw new Error("FAILED: " + msg);
  console.log("ok -", msg);
};

await page.goto(base);
await page.getByRole("heading", { name: "Start with a real room." }).waitFor();
await page.getByLabel("Room name").fill("Test room");
await page.locator("#room-lengthCm").fill("500");
await page.locator("#room-widthCm").fill("400");
await page.getByRole("button", { name: "Create room" }).click();
await page.getByRole("button", { name: "Next: doors and windows" }).click();
await page.getByRole("button", { name: "Next: furniture" }).click();
await page.locator("canvas").waitFor();

// a door on the south wall
await page.getByRole("button", { name: /^south/i }).first().click();
await page.getByRole("button", { name: "Door", exact: true }).click();
await page.getByLabel("From left corner").fill("200");
await page.getByLabel("From left corner").press("Enter");
await page.keyboard.press("Escape");
await page.keyboard.press("Escape");

await toView(page, "dollhouse");
await openMoreTools(page);
const cut = page.getByRole("button", { name: "Cut-away walls: on" });
if (await cut.count()) await cut.click();
await page.waitForTimeout(2500);

// Right-hand inspector header, e.g. "Room\nWall\nSouth wall" or "Room\nDoor\nDoor 1"
const panel = () => page.locator("aside").last().innerText();
const clickAt = async ([x, y]) => {
  await page.mouse.click(x, y);
  await page.waitForTimeout(500);
  return panel();
};
const isWall = (t, name = "South") => new RegExp(`^(Room\\s*\\n)?\\s*Wall\\s*\\n\\s*${name}`, "i").test(t);
const isDoor = (t) => /^(Room\s*\n)?\s*Door\s*\n\s*Door/i.test(t);
// Default dollhouse camera looks at the south and east walls from outside (1400 x 900 window).
const wallPt = [700, 650];
const doorPt = [580, 520];
const eastPt = [900, 500];

let t = await clickAt(wallPt);
check(isWall(t), "with every wall shown, clicking the south wall selects it");
await page.keyboard.press("Escape");
t = await clickAt(doorPt);
check(isDoor(t), "with every wall shown, clicking the door selects it");
await page.keyboard.press("Escape");
await page.keyboard.press("Escape");
t = await clickAt(eastPt);
check(isWall(t, "East"), "with every wall shown, clicking the east wall selects it");
await page.keyboard.press("Escape");
await page.keyboard.press("Escape");
await page.screenshot({ path: `${out}/hw-1-walls-shown.png` });

// cut-away on: the camera is outside the south wall, so it's hidden
await page.getByRole("button", { name: "Cut-away walls: off" }).click();
await page.waitForTimeout(1500);
await page.screenshot({ path: `${out}/hw-2-cut-away.png` });
t = await clickAt(wallPt);
check(!isWall(t), "clicking where the cut-away south wall was does not select it");
await page.keyboard.press("Escape");
t = await clickAt(doorPt);
check(!isDoor(t), "clicking where the door on the cut-away wall was does not select it");
await page.keyboard.press("Escape");
t = await clickAt(eastPt);
check(!isWall(t, "East"), "clicking through the cut-away east wall does not select it");
await page.keyboard.press("Escape");
t = await clickAt([650, 250]);
check(isWall(t, "North"), "the far wall, still shown, can still be clicked");
await page.keyboard.press("Escape");
await page.keyboard.press("Escape");

// hidden by hand, cut-away off: same
await page.getByRole("button", { name: "Cut-away walls: on" }).click();
await page.getByRole("button", { name: /^south/i }).first().click();
await page.getByRole("button", { name: "Hide wall in 3D" }).click();
await page.keyboard.press("Escape");
await page.keyboard.press("Escape");
await page.waitForTimeout(1500);
t = await clickAt(wallPt);
check(!isWall(t), "a wall hidden by hand can't be clicked");
t = await clickAt(doorPt);
check(!isDoor(t), "nor the door on it");

await browser.close();
console.log("hidden walls: all checks passed");

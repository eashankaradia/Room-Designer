// Deleting a room from its details panel, and the delete buttons showing on a phone.
// Usage: node tests/e2e/delete-room.mjs [baseUrl]
import { openPanel } from "./helpers.mjs";
import { chromium, devices } from "playwright-core";

const base = process.argv[2] ?? "http://localhost:3000";
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/opt/pw-browsers/chromium", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"] });
const check = (c, m) => {
  if (!c) throw new Error("FAILED: " + m);
  console.log("ok -", m);
};
const rooms = (p) => p.evaluate(() => JSON.parse(localStorage.getItem("room-designer:v1")).state.rooms.map((r) => r.name));
async function make(page, name) {
  await page.getByLabel("Room name").fill(name);
  await page.getByRole("button", { name: "Create room" }).click();
  await page.getByRole("button", { name: "Next: doors and windows" }).click();
  await page.getByRole("button", { name: "Next: furniture" }).click();
  await page.locator("canvas").waitFor();
}

// Desktop: the room's details panel has a delete button
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await page.goto(base);
await page.getByRole("heading", { name: "Start with a real room." }).waitFor();
await make(page, "Spare room");
// Staircases live in the Architecture menu and run floor to ceiling
await page.getByRole("button", { name: "Add architecture" }).click();
await page.getByRole("menuitem", { name: /Straight staircase/ }).click();
await page.waitForTimeout(400);
const stairs = await page.evaluate(() => JSON.parse(localStorage.getItem("room-designer:v1")).state.rooms[0].furniture.find((f) => f.category === "staircase"));
check(stairs && stairs.heightCm === 240, `a staircase from the Architecture menu is room height (${stairs?.heightCm} cm)`);
await page.getByRole("radiogroup", { name: "Under the stairs" }).getByRole("radio", { name: "Cupboard" }).click();
await page.waitForTimeout(1500);
check(await page.evaluate(() => JSON.parse(localStorage.getItem("room-designer:v1")).state.rooms[0].furniture.find((f) => f.category === "staircase").params.understairs === "cupboard"), "a staircase can have a cupboard underneath");
await page.screenshot({ path: "/tmp/stairs-cupboard.png" });
await page.getByRole("button", { name: "Add furniture or a product" }).click();
await page.getByLabel("Search products and furniture").fill("stair");
await page.waitForTimeout(300);
check((await page.getByRole("menuitem", { name: /staircase/i }).count()) === 0, "staircases are no longer in the furniture Add menu");
await page.keyboard.press("Escape");
await page.keyboard.press("Escape");
// Dismissing a suggestion: two sofas on the same spot collide
for (let k = 0; k < 2; k++) {
  await page.getByRole("button", { name: "Add furniture or a product" }).click();
  await page.getByLabel("Search products and furniture").fill("sofa");
  await page.getByRole("menuitem").first().click();
  await page.waitForTimeout(300);
}
await page.reload();
await page.locator("canvas").waitFor();
const checks = () => page.getByRole("button", { name: "Dismiss this suggestion" }).count();
const before = await checks();
check(before > 0, `overlapping sofas raise a layout suggestion (${before})`);
await page.getByRole("button", { name: "Dismiss this suggestion" }).first().click();
await page.waitForTimeout(300);
check((await checks()) === before - 1, "dismissing hides the suggestion");
await page.getByRole("button", { name: /Dismissed suggestions \(1\)/ }).click();
await page.getByRole("button", { name: "Show again" }).waitFor();
check(true, "dismissed suggestions are folded away at the bottom of the room's details, with Show again");
await page.screenshot({ path: "/tmp/dismissed.png" });
await page.reload();
await page.locator("canvas").waitFor();
// Glass in a front door
await page.getByRole("button", { name: "Add architecture" }).click();
await page.getByRole("menuitem", { name: /^Door/ }).first().click();
await page.getByRole("radiogroup", { name: "Glass in the door" }).getByRole("radio", { name: "Half" }).click();
await page.waitForTimeout(400);
const door = await page.evaluate(() => JSON.parse(localStorage.getItem("room-designer:v1")).state.rooms[0].features.find((f) => f.type === "door"));
check(door?.glazing === "half", "a door can have a half-glazed leaf");
await page.waitForTimeout(1500);
await page.screenshot({ path: "/tmp/door-glass.png" });
await page.reload();
await page.locator("canvas").waitFor();
await page.getByRole("button", { name: "Delete this room" }).click();
await page.getByRole("dialog").getByRole("button", { name: "Delete room" }).click();
await page.waitForTimeout(500);
check((await rooms(page)).length === 0, "Delete this room removes it");

// Phone: the delete icon in the rooms list is visible without hovering
const phone = await browser.newPage({ ...devices["iPhone 13"] });
await phone.goto(base);
await phone.getByRole("heading", { name: "Start with a real room." }).waitFor();
await make(phone, "Box room");
await openPanel(phone, "homes");
await phone.getByRole("complementary", { name: "Navigation" }).getByRole("button", { name: /^My Home/ }).first().click();
await phone.locator('button[aria-label="Delete room"]').first().waitFor({ state: "attached" });
const opacity = await phone.evaluate(() => {
  const b = document.querySelector('button[aria-label="Delete room"]');
  return b ? getComputedStyle(b.parentElement).opacity : "missing";
});
check(opacity === "1", `the rooms list delete button shows on a phone (opacity ${opacity})`);
await phone.locator('button[aria-label="Delete room"]').first().tap();
await phone.getByRole("dialog").getByRole("button", { name: "Delete room" }).tap();
await phone.waitForTimeout(500);
check((await rooms(phone)).length === 0, "tapping it on a phone deletes the room");
await browser.close();

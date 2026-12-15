// Deleting a room from its details panel, and the delete buttons showing on a phone.
// Usage: node tests/e2e/delete-room.mjs [baseUrl]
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
await page.getByRole("button", { name: "Delete this room" }).click();
await page.getByRole("dialog").getByRole("button", { name: "Delete room" }).click();
await page.waitForTimeout(500);
check((await rooms(page)).length === 0, "Delete this room removes it");

// Phone: the delete icon in the rooms list is visible without hovering
const phone = await browser.newPage({ ...devices["iPhone 13"] });
await phone.goto(base);
await phone.getByRole("heading", { name: "Start with a real room." }).waitFor();
await make(phone, "Box room");
await phone.getByRole("button", { name: "Toggle sidebar" }).click();
await phone.getByRole("complementary", { name: "Navigation" }).getByRole("button", { name: "Rooms" }).click();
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

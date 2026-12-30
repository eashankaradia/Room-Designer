// Moving rooms between floors: from the room's details, the Rooms list and the house plan, on a computer and a phone.
// Usage: node tests/e2e/move-floors.mjs [baseUrl]
import { chromium, devices } from "playwright-core";
import { kitchenHome, openPanel } from "./helpers.mjs";

const base = process.argv[2] ?? "http://localhost:3000";
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/opt/pw-browsers/chromium", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"] });
const check = (c, m) => {
  if (!c) throw new Error("FAILED: " + m);
  console.log("ok -", m);
};
const errors = [];
const watch = (page) => page.on("pageerror", (e) => errors.push(e.message));
const houses = (page) => page.evaluate(() => Object.fromEntries(JSON.parse(localStorage.getItem("room-designer:v1")).state.rooms.map((r) => [r.name, r.house])));

/** Kitchen with a Bedroom on its east side, both on the ground floor, Bedroom on screen. */
async function twoRooms(page) {
  watch(page);
  await kitchenHome(page, base);
  await page.evaluate(() => {
    const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
    const k = raw.state.rooms[0];
    const bed = structuredClone(k);
    Object.assign(bed, { id: "bed", name: "Bedroom", features: [], house: { ...k.house, xCm: k.lengthCm + k.wallThicknessCm } });
    raw.state.rooms.push(bed);
    raw.state.activeRoomId = "bed";
    localStorage.setItem("room-designer:v1", JSON.stringify(raw));
  });
  await page.reload();
  await page.locator("canvas").first().waitFor();
}

const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
await twoRooms(page);
const before = (await houses(page)).Bedroom;

// 1. the room's details
await page.getByRole("combobox", { name: "Floor of the house" }).click();
const choices = await page.getByRole("option").allTextContents();
check(choices.join() === "Basement,Ground floor,First floor", `the floors on offer are ${choices.join(", ")}`);
await page.getByRole("option", { name: "First floor" }).click();
await page.waitForTimeout(600);
let now = await houses(page);
check(now.Bedroom.level === 1 && now.Kitchen.level === 0, "picking First floor in the room's details moves only that room");
check(now.Bedroom.xCm === before.xCm && now.Bedroom.zCm === before.zCm, "it goes straight up when the spot is free");
await page.screenshot({ path: "/tmp/floors-1-details.png" });

// 2. the Rooms list, grouped by floor
await openPanel(page, "rooms").catch(() => {});
await page.getByRole("region", { name: "First floor" }).getByText("Bedroom").waitFor();
check((await page.getByRole("region", { name: "Ground floor" }).getByText("Kitchen").count()) === 1, "the Rooms list groups rooms by floor");
const ground = page.getByRole("region", { name: "Ground floor" });
await ground.getByText("Kitchen").hover();
await ground.getByRole("button", { name: "Move to another floor" }).click();
await page.waitForTimeout(200);
await page.screenshot({ path: "/tmp/floors-2-list.png" });
await page.getByRole("menuitem", { name: "Basement" }).click();
await page.waitForTimeout(600);
check((await houses(page)).Kitchen.level === -1, "the Rooms list can move a room to the basement");
await page.keyboard.press("Control+z");
await page.waitForTimeout(600);
check((await houses(page)).Kitchen.level === 0, "undo brings it back");

// the room switcher at the top groups them the same way
await page.getByRole("button", { name: "Switch room" }).click();
const upstairs = page.getByRole("group", { name: "First floor" });
check((await page.getByRole("menu").getByRole("group").evaluateAll((els) => els.map((e) => e.getAttribute("aria-label")))).join() === "First floor,Ground floor", "the room switcher goes floor by floor, top floor first");
check((await upstairs.getByRole("menuitem").allTextContents()).join() === "Bedroom", "with each room under its own floor");
await page.screenshot({ path: "/tmp/floors-2b-switcher.png" });
await page.keyboard.press("Escape");

// 3. the house plan
await openPanel(page, "home");
await page.getByRole("button", { name: "Open the house view" }).click();
const card = page.getByTestId("house-room-card");
await card.waitFor();
check(await page.getByRole("radiogroup", { name: "Storey" }).getByRole("radio", { name: "First floor" }).getAttribute("aria-checked") === "true", "the house plan opens on the floor of the room you came from");
await page.screenshot({ path: "/tmp/floors-3-plan.png" });
await card.getByRole("combobox", { name: "Floor of the house" }).click();
await page.getByRole("option", { name: "Ground floor" }).click();
await page.waitForTimeout(600);
check((await houses(page)).Bedroom.level === 0, "the house plan can move it back down");
check(await page.locator('[data-testid="house-plan"] [data-room]').count() === 2, "and the plan follows it to that floor");
await page.getByTestId("house-lock").click();
check(await card.getByRole("combobox", { name: "Floor of the house" }).isDisabled(), "a locked house keeps rooms on their floor");

// Phone
const phone = await browser.newPage({ ...devices["iPhone 13"] });
await twoRooms(phone);
await openPanel(phone, "rooms");
await phone.waitForTimeout(400);
await phone.getByRole("button", { name: "Move to another floor" }).nth(1).tap();
await phone.waitForTimeout(300);
await phone.screenshot({ path: "/tmp/floors-4-phone.png" });
await phone.getByRole("menuitem", { name: "First floor" }).tap();
await phone.waitForTimeout(600);
now = await houses(phone);
check(now.Bedroom.level === 1, "a tap in the Rooms list moves a room on a phone");
await phone.screenshot({ path: "/tmp/floors-5-phone-list.png" });
await phone.reload();
await phone.getByRole("button", { name: "Switch room" }).tap();
await phone.getByRole("group", { name: "First floor" }).waitFor();
await phone.screenshot({ path: "/tmp/floors-6-phone-switcher.png" });
check(errors.length === 0, `no page errors ${errors.join(" | ")}`);
await browser.close();

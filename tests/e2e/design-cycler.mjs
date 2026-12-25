// Stepping through a room's designs from the home page, the Rooms list, the room's details and the house plan.
// Usage: node tests/e2e/design-cycler.mjs [baseUrl]
import { chromium, devices } from "playwright-core";
import { kitchenHome, openPanel } from "./helpers.mjs";

const base = process.argv[2] ?? "http://localhost:3000";
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/opt/pw-browsers/chromium", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"] });
const check = (c, m) => {
  if (!c) throw new Error("FAILED: " + m);
  console.log("ok -", m);
};
const errors = [];
const open = (page) =>
  page.evaluate(() => Object.fromEntries(JSON.parse(localStorage.getItem("room-designer:v1")).state.rooms.map((r) => [r.name, r.designs.find((d) => d.id === r.activeDesignId).name])));

/** A Kitchen with three designs on different floors, and a Bedroom with only one. The Bedroom is on screen. */
async function home(page) {
  page.on("pageerror", (e) => errors.push(e.message));
  await kitchenHome(page, base);
  await page.evaluate(() => {
    const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
    const k = raw.state.rooms[0];
    const bed = structuredClone(k);
    Object.assign(bed, { id: "bed", name: "Bedroom", features: [], house: { ...k.house, xCm: k.lengthCm + k.wallThicknessCm } });
    const first = k.designs[0];
    k.designs.push({ ...structuredClone(first), id: "green", name: "Green and calm", isBase: false, floorMaterial: "walnut" });
    k.designs.push({ ...structuredClone(first), id: "bold", name: "Bold with a very long name indeed", isBase: false, floorMaterial: "dark-oak" });
    raw.state.rooms.push(bed);
    raw.state.activeRoomId = "bed";
    localStorage.setItem("room-designer:v1", JSON.stringify(raw));
  });
  await page.reload();
  await page.locator("canvas").first().waitFor();
}
const step = async (page, where, dir) => {
  await where.getByRole("button", { name: `${dir} design of Kitchen` }).click();
  await page.waitForTimeout(500);
  return (await open(page)).Kitchen;
};

async function computer() {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  await home(page);
  const starter = (await open(page)).Kitchen;

  // the Rooms list, for a room that isn't on screen
  await openPanel(page, "rooms");
  const list = page.getByRole("complementary", { name: "Navigation" });
  check((await list.getByTestId("design-cycler").count()) === 1, "only the room with more than one design has arrows");
  check((await step(page, list, "Next")) === "Green and calm", "the Rooms list steps to the next design");
  check(await page.getByRole("button", { name: "Switch room" }).textContent() === "Bedroom", "the room on screen stays put");
  check((await step(page, list, "Previous")) === starter, "and back again");

  // the room's own details
  await list.getByText("Kitchen", { exact: true }).click();
  const details = page.getByRole("complementary").filter({ has: page.getByLabel("Name", { exact: true }) });
  check((await step(page, details, "Previous")) === "Bold with a very long name indeed", "the room's details step backwards round the end");
  check(/Bold/.test(await page.getByRole("button", { name: "Switch design" }).textContent()), "the top bar names the same design");
  await page.screenshot({ path: "/tmp/cycler-1-editor.png" });

  // the house plan's room card
  await page.getByRole("button", { name: /^House/ }).first().click();
  check((await step(page, page.getByTestId("house-room-card"), "Next")) === starter, "the house plan's card steps too");
  await page.screenshot({ path: "/tmp/cycler-2-house.png" });
  await page.close();
}

async function phone() {
  const ctx = await browser.newContext({ ...devices["iPhone 13"] });
  const page = await ctx.newPage();
  await home(page);
  await page.getByRole("button", { name: "Home page" }).click();
  const homePage = page.getByTestId("home-page");
  await homePage.waitFor();
  await page.waitForTimeout(4000);
  await page.screenshot({ path: "/tmp/home-phone.png" });
  await page.getByRole("button", { name: "Toggle sidebar" }).click();
  await page.getByRole("button", { name: "New room" }).click();
  await page.getByRole("dialog").getByLabel("Room name").waitFor();
  check(true, "a room can be added from the menu while on the home page");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Close menu" }).click();
  await page.waitForTimeout(400);
  check((await step(page, homePage, "Next")) === "Green and calm", "a room on the home page steps to the next design");
  check((await homePage.count()) === 1, "stepping doesn't open the room");
  await step(page, homePage, "Next");
  const box = await homePage.getByTestId("design-cycler").boundingBox();
  const tile = await homePage.getByRole("listitem").filter({ hasText: "Kitchen" }).first().boundingBox();
  check(box.x >= tile.x && box.x + box.width <= tile.x + tile.width, "a long design name stays inside its card");
  await homePage.getByTestId("design-cycler").scrollIntoViewIfNeeded();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: "/tmp/cycler-3-phone.png" });
  await homePage.getByTestId("home-room").filter({ hasText: "Kitchen" }).click();
  await page.getByRole("button", { name: "Switch design" }).waitFor();
  check(/Bold/.test(await page.getByRole("button", { name: "Switch design" }).textContent()), "opening the room opens the design chosen on its card");
  await ctx.close();
}

try {
  await Promise.all([computer(), phone()]);
  check(errors.length === 0, `no page errors ${errors.join("; ")}`);
} finally {
  await browser.close();
}

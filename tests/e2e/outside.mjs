// Places outside the house: a driveway, a garage whose door opens up, and a front garden are added from the
// Outside menu, share a road, and have their own page on the house plan, on a computer and a phone.
// Usage: node tests/e2e/outside.mjs [baseUrl]
import { chromium, devices } from "playwright-core";
import { kitchenHome, openPanel } from "./helpers.mjs";

const base = process.argv[2] ?? "http://localhost:3000";
const shots = process.env.SHOTS ?? "/tmp";
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/opt/pw-browsers/chromium", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"] });
const check = (c, m) => {
  if (!c) throw new Error("FAILED: " + m);
  console.log("ok -", m);
};
const errors = [];
const watch = (p) => {
  p.on("pageerror", (e) => errors.push(String(e)));
  p.on("console", (m) => m.type() === "error" && errors.push(m.text()));
};
const page = await browser.newPage({ viewport: { width: 1100, height: 700 } });
watch(page);
const rooms = (p) => p.evaluate(() => JSON.parse(localStorage.getItem("room-designer:v1")).state.rooms);
const room = async (outside) => (await rooms(page)).find((r) => r.outside === outside);
const shot = async (name, wait = 2500) => {
  await page.waitForTimeout(wait);
  await page.screenshot({ path: `${shots}/outside-${name}.png` });
};
const add = async (what, form, create) => {
  await openPanel(page, "rooms");
  await page.getByRole("button", { name: "Add outside" }).click();
  await page.getByRole("menuitem", { name: new RegExp(`^${what}`) }).click();
  await page.getByTestId(form).waitFor();
  await page.getByRole("button", { name: create }).click();
};

await kitchenHome(page, base);

await add("Driveway", "garden-form", "Create driveway");
await page.getByTestId("garden-inspector").waitFor();
let drive = await room("driveway");
check(drive.kind === "garden" && drive.boundaries.south.style === "house" && drive.street.side === "north" && drive.street.droppedKerb, "a driveway goes in front of the house, with a road across from it and a lowered kerb");
await shot("1-driveway");

await add("Garage", "garage-form", "Create garage");
await page.getByRole("heading", { name: "Garage", exact: true }).waitFor();
const garage = await room("garage");
drive = await room("driveway");
const door = garage.features.find((f) => f.garage);
const theirs = drive.features.find((f) => f.garage);
check(door && theirs && door.sharedId === theirs.sharedId, "the garage goes beside the house, the driveway meets it, and its door opens onto it");
await shot("2-garage-shut");

// open it from the garage's own details
await page.getByRole("button", { name: /^Garage door/ }).first().click();
await page.getByTestId("garage-door-section").waitFor();
await page.getByTestId("door-toggle").click();
drive = await room("driveway");
check(drive.features.find((f) => f.garage).openAngleDeg === 90, "opening it opens it on the driveway's side too");
await shot("3-garage-open", 6000);
for (const [label, value] of [["Up and over", "upAndOver"], ["Roller", "roller"], ["Sectional", "sectional"]]) {
  await page.getByRole("radio", { name: label }).click();
  check((await room("driveway")).features.find((f) => f.garage).garage.opens === value, `it can be a ${label.toLowerCase()} door`);
}

await add("Front garden", "garden-form", "Create front garden");
await page.getByTestId("garden-inspector").waitFor();
await shot("4-front-garden");
const section = page.getByTestId("street-section");
await section.getByRole("textbox", { name: "Pavement" }).fill("300");
await section.getByRole("textbox", { name: "Pavement" }).press("Enter");
check((await room("frontGarden")).street.pavementCm === 300, "the pavement can be made wider");

// the house plan
await openPanel(page, "home");
await page.getByRole("button", { name: "Open the house view" }).click();
const storey = page.getByRole("radiogroup", { name: "Storey" });
const names = () => page.locator('[data-testid="house-plan"] [data-room]').evaluateAll((els) => els.map((e) => e.getAttribute("data-room")).sort().join());
check(await storey.getByRole("radio", { name: "Outside" }).isChecked(), "the plan opens on Outside when you come from there");
check((await names()) === "Driveway,Front garden,Garage", "Outside has the front garden, driveway and garage");
check((await page.locator('[data-testid="house-plan"] [data-testid="street-plan"]').count()) === 1, "they share one road");
await shot("5-plan-outside", 500);
await storey.getByRole("radio", { name: "Ground floor" }).click();
check((await names()) === "Kitchen", "the ground floor has only the rooms");
await shot("6-plan-ground", 500);
await page.getByRole("radio", { name: "All rooms in 3D" }).click();
await shot("7-house-3d", 9000);

// Phone: the menu fits and works
const phone = await browser.newPage({ ...devices["iPhone 13"] });
watch(phone);
await kitchenHome(phone, base);
await openPanel(phone, "rooms");
await phone.getByRole("button", { name: "Add outside" }).tap();
await phone.waitForTimeout(300);
await phone.screenshot({ path: `${shots}/outside-8-phone-menu.png` });
await phone.getByRole("menuitem", { name: /^Garage/ }).tap();
await phone.getByTestId("garage-form").waitFor();
await phone.waitForTimeout(300);
const wide = await phone.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
check(wide, "nothing runs off the side of a phone");
await phone.screenshot({ path: `${shots}/outside-9-phone-form.png` });
await phone.getByRole("button", { name: "Create garage" }).tap();
await phone.waitForTimeout(3000);
check((await rooms(phone)).some((r) => r.outside === "garage"), "a garage can be added on a phone");
await phone.screenshot({ path: `${shots}/outside-10-phone-garage.png` });

check(errors.length === 0, `no errors on the page${errors.length ? `: ${errors[0].slice(0, 400)}` : ""}`);
await browser.close();

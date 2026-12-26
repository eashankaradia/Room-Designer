// Cars: added from the menu in a garden and in a room, painted another colour, seen on the plan and on a phone.
// Usage: node tests/e2e/cars.mjs [baseUrl]
import { chromium } from "playwright-core";
import { kitchenHome, openPanel, openAddSection, toView } from "./helpers.mjs";

const base = process.argv[2] ?? "http://localhost:3000";
const shots = process.env.SHOTS ?? "/tmp";
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/opt/pw-browsers/chromium", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"] });
const check = (c, m) => {
  if (!c) throw new Error("FAILED: " + m);
  console.log("ok -", m);
};
const page = await browser.newPage({ viewport: { width: 1100, height: 700 } });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
const fetched = [];
page.on("response", (r) => r.url().includes("/cars/") && fetched.push([r.url().split("/").pop(), r.status()]));
const rooms = () => page.evaluate(() => JSON.parse(localStorage.getItem("room-designer:v1")).state.rooms);
const cars = async (kind) => (await rooms()).filter((r) => (r.kind === "garden") === (kind === "garden")).flatMap((r) => r.furniture).filter((f) => f.category === "car");
const add = async (name) => {
  await page.keyboard.press("Escape");
  await (await openAddSection(page, "add-cars")).getByRole("menuitem", { name }).last().click();
  await page.waitForTimeout(400);
};

await kitchenHome(page, base);
await add(/^Volkswagen Golf/);
let [golf] = await cars("room");
check(golf?.params.car === "golf" && golf.color === "#16264d" && golf.owned, "the dark blue Golf goes into a room, as something the household owns");
await page.getByRole("radio", { name: "Colour #9c1b22" }).click();
[golf] = await cars("room");
check(golf.color === "#9c1b22", "it can be painted another colour");

await openPanel(page, "rooms");
await page.getByRole("button", { name: "Add outside" }).click();
await page.getByRole("menuitem", { name: /^Garden/ }).click();
await page.getByTestId("garden-form").waitFor();
await page.getByRole("button", { name: "Create garden" }).click();
await page.getByTestId("garden-inspector").waitFor();
await add(/^Mercedes-Benz C-Class/);
await add(/^Volkswagen Golf/);
const [merc, blue] = await cars("garden");
check(merc.params.car === "cClass" && merc.color === "#b4b8bc" && merc.depthCm === 468.6, "the silver C-Class goes in the garden at its real length");
check(blue.elevationCm === 0, "the second car stands on the ground, not on the first");

// park them side by side and look
await page.evaluate(() => {
  const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
  const g = raw.state.rooms.find((r) => r.kind === "garden");
  g.floorMaterial = "block-paving";
  g.furniture.filter((f) => f.category === "car").forEach((f, i) => Object.assign(f, { xCm: g.lengthCm / 2 + (i ? 135 : -135), zCm: g.widthCm / 2, rotationDeg: 0 }));
  localStorage.setItem("room-designer:v1", JSON.stringify(raw));
});
await page.reload();
await page.locator("canvas").first().waitFor();
await toView(page, "dollhouse");
await page.waitForTimeout(6000);
check(["c-class.bin", "golf.bin"].every((f) => fetched.some(([n, s]) => n === f && s < 400)), "both models are fetched");
await page.screenshot({ path: `${shots}/cars-garden.png` });
await page.keyboard.press("5");
await page.locator('[data-select^="furniture:"]').first().waitFor();
await page.waitForTimeout(500);
await page.screenshot({ path: `${shots}/cars-plan.png` });

await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(500);
await toView(page, "dollhouse");
await page.waitForTimeout(5000);
await page.screenshot({ path: `${shots}/cars-phone.png` });
check(errors.length === 0, `no page errors ${errors.join(" | ").slice(0, 300)}`);
await browser.close();
console.log("cars e2e passed");

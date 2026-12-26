// Garden trees and plants: found in the Add menu, put on the ground or on a wall, in the colours they are sold in.
// Usage: node tests/e2e/garden-plants.mjs [baseUrl]
import { chromium } from "playwright-core";
import { addBySearch, kitchenHome, openAddSection, openPanel } from "./helpers.mjs";

const base = process.argv[2] ?? "http://localhost:3000";
const shots = process.env.SHOTS ?? "/tmp";
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/opt/pw-browsers/chromium", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"] });
const check = (c, m) => {
  if (!c) throw new Error("FAILED: " + m);
  console.log("ok -", m);
};
const phone = process.env.PHONE === "1";
const page = await browser.newPage({ viewport: { width: 1100, height: 700 } });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
const garden = async () => (await page.evaluate(() => JSON.parse(localStorage.getItem("room-designer:v1")).state)).rooms.find((r) => r.kind === "garden");
const item = async (kind) => (await garden()).furniture.find((f) => f.params.garden === kind);

await kitchenHome(page, base);
await openPanel(page, "rooms");
await page.getByRole("button", { name: "Add outside" }).click();
await page.getByRole("menuitem", { name: /^Garden/ }).click();
await page.getByTestId("garden-form").waitFor();
await page.getByRole("button", { name: "Create garden" }).click();
await page.getByTestId("garden-inspector").waitFor();
if (phone) await page.setViewportSize({ width: 390, height: 844 });

// trees are listed under headings
const trees = await openAddSection(page, "add-garden-trees");
for (const h of ["Blossom trees", "Fruit trees", "Evergreen trees", "Exotic and tropical"]) check(await trees.getByText(h, { exact: true }).count(), `trees have a heading "${h}"`);
await page.screenshot({ path: `${shots}/garden-plants-menu${phone ? "-phone" : ""}.png` });
await trees.getByRole("menuitem", { name: /^Cherry blossom/ }).click();
await page.waitForTimeout(300);
check(await item("cherryBlossom"), "a cherry tree goes in");

// a climber goes against the wall, in one of its real colours
await addBySearch(page, "Wisteria");
await page.waitForTimeout(300);
let w = await item("wisteria");
check(w && w.zCm === w.depthCm / 2, "wisteria starts against the wall");
if (!phone) {
  await page.getByRole("radio", { name: "White", exact: true }).click();
  await page.waitForTimeout(200);
  w = await item("wisteria");
  check(w.accentColor === "#f3f0ee", "its flowers can be changed to white in one tap");
  check(await page.getByText("Flowers: White").count(), "and the colour is named");
}
await page.screenshot({ path: `${shots}/garden-plants-1${phone ? "-phone" : ""}.png`, timeout: 90000 });

const real = errors.filter((e) => !/synchronously unmount/.test(e));
check(real.length === 0, `no errors on the page${real.length ? `: ${real[0].slice(0, 300)}` : ""}`);
await browser.close();

// Gardens: a garden is added beside a room with French doors (joined to the house, sharing the doors),
// its fences are changed and given a gate, and things are put in it. See garden-light.mjs for the light.
// Usage: node tests/e2e/garden.mjs [baseUrl]
import { chromium } from "playwright-core";
import { kitchenHome, openPanel, openAddSection } from "./helpers.mjs";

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
const state = () => page.evaluate(() => JSON.parse(localStorage.getItem("room-designer:v1")).state);
const garden = async () => (await state()).rooms.find((r) => r.kind === "garden");

await kitchenHome(page, base);

// add the garden
await openPanel(page, "rooms");
await page.getByRole("button", { name: "Add outside" }).click();
await page.getByRole("menuitem", { name: /^Garden/ }).click();
await page.getByTestId("garden-form").waitFor();
check(await page.getByRole("radio", { name: "Bottom" }).isChecked(), "it suggests the side of the house with the patio doors");
await page.getByRole("button", { name: "Create garden" }).click();
await page.getByTestId("garden-inspector").waitFor();
let g = await garden();
check(g && g.boundaries.north.style === "house" && g.boundary.style === "closeboard", "the garden joins the house on one side and is fenced on the others");
const doors = g.features.find((f) => f.type === "window" && f.style === "frenchDoors");
check(doors?.sharedId, "the French doors open onto it");
await page.waitForTimeout(2500);
await page.screenshot({ path: `${shots}/garden-1-new.png` });

// a different fence on every side, then one side of its own with a gate
await page.getByRole("combobox", { name: "Fence, wall or hedge" }).click();
await page.getByRole("option", { name: "Slatted fence", exact: true }).click();
check((await garden()).boundary.style === "slatted" && (await garden()).boundaries.north.style === "house", "changing the fence changes every side but the house");
await page.getByRole("button", { name: /^East side/ }).click();
await page.getByTestId("garden-side-inspector").waitFor();
await page.getByRole("combobox", { name: "Fence, wall or hedge" }).click();
await page.getByRole("option", { name: "Brick wall" }).click();
await page.getByRole("button", { name: "Add a gate" }).click();
g = await garden();
const gate = g.features.find((f) => f.type === "door");
check(g.boundaries.east.style === "brick" && gate?.wall === "east" && gate.heightCm === 180, "one side is a brick wall with a gate as tall as it");

// put things in it from the Add menu
const add = async (group, name) => {
  await page.keyboard.press("Escape");
  await (await openAddSection(page, group)).getByRole("menuitem", { name }).last().click(); // the section's own title comes first
  await page.waitForTimeout(150);
};
await add("add-garden-areas", /^Decking/);
await add("add-garden-seating", /^Garden table and six chairs/);
await add("add-garden-trees", /^Tree\s*360/);
await add("add-garden-walls", /^Trellis/);
g = await garden();
const by = (k) => g.furniture.find((f) => f.params.garden === k || f.params.area === k || f.params.boundary === k);
check(by("plain") && by("diningSet") && by("tree") && by("trellis"), "decking, a table, a tree and a length of trellis go in");
check(by("diningSet").elevationCm === by("plain").heightCm, "the table stands on the decking");

const real = errors.filter((e) => !/synchronously unmount/.test(e));
check(real.length === 0, `no errors on the page${real.length ? `: ${real[0].slice(0, 300)}` : ""}`);
await browser.close();

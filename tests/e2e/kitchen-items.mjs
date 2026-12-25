// Kitchen appliances in different designs: a Belfast sink added with the worktop selected is set
// into it, its tap and design can be changed, and a hood reaches the ceiling. Then two kitchens
// are photographed in 3D and on the plan, and one is opened on a phone.
// Usage: node tests/e2e/kitchen-items.mjs [baseUrl]
import { chromium } from "playwright-core";
import { openPieceDetails, toView } from "./helpers.mjs";

const base = process.argv[2] ?? "http://localhost:3000";
const shots = process.env.SHOTS ?? "/tmp";
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/opt/pw-browsers/chromium", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"] });
const check = (c, m) => {
  if (!c) throw new Error("FAILED: " + m);
  console.log("ok -", m);
};
const page = await browser.newPage({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: Number(process.env.SHOT_SCALE ?? 1) });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
const furniture = () => page.evaluate(() => JSON.parse(localStorage.getItem("room-designer:v1")).state.rooms[0].furniture);
const last = async () => (await furniture()).at(-1);
const add = async (search, name) => {
  await page.getByRole("button", { name: "Add furniture or a product" }).click();
  await page.getByRole("textbox", { name: "Search products and furniture" }).fill(search);
  await page.getByRole("menuitem").filter({ hasText: name }).first().click();
  await page.waitForTimeout(400);
  return last();
};
const choose = async (label, option) => {
  await page.getByRole("combobox", { name: label, exact: true }).click();
  await page.getByRole("option", { name: option, exact: true }).click();
  await page.waitForTimeout(300);
};

await page.goto(base);
await page.getByRole("heading", { name: "Start with a real room." }).waitFor();
await page.getByLabel("Room name").fill("Kitchen");
await page.getByRole("button", { name: "Create room" }).click();
await page.getByRole("button", { name: "Next: doors and windows" }).click();
await page.getByRole("button", { name: "Next: furniture" }).click();
await page.locator("canvas").waitFor();
const { L, H } = await page.evaluate(() => {
  const r = JSON.parse(localStorage.getItem("room-designer:v1")).state.rooms[0];
  return { L: r.lengthCm, H: r.ceilingHeightCm };
});

const hood = await add("mantel hood", "Painted mantel cooker hood");
check(hood.params.mount === "wall" && Math.abs(hood.elevationCm + hood.heightCm - H) < 0.2, "a mantel hood goes on the wall and reaches the ceiling");
await add("island", "Kitchen island with breakfast bar");
const sink = await add("belfast", "Belfast sink");
check(sink.elevationCm === 91 && sink.params.tap === "bridge", `a Belfast sink added with the island selected goes into its worktop (${sink.elevationCm} cm)`);
await openPieceDetails(page);
await choose("Tap", "Swan neck");
check((await last()).params.tap === "swan", "its tap can be changed");
await choose("Design", "Granite, one and a half bowls");
const granite = await last();
check(granite.params.kitchenDesign === "graniteSink" && granite.widthCm === 100 && granite.elevationCm === 91, "and so can its design, which comes at its own size");
await choose("Design", "Inset sink and tap (plain)");
check((await last()).params.kitchenDesign === undefined, "and it can go back to the plain one");
check(errors.length === 0, `no page errors ${errors.join(" | ")}`);

const words = (id) => (id[0].toUpperCase() + id.slice(1)).replace(/([a-z])([A-Z])/g, (_, a, b) => `${a} ${b.toLowerCase()}`);
/** Furnish the room: [category, name, x, z, turn, elevation, [w, d, h], colour, accent, params, finish]. */
const furnish = async (list) => {
  await page.evaluate((all) => {
    const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
    raw.state.rooms[0].furniture = all.map(([category, name, x, z, rot, y, [w, d, h], color, accentColor, params = {}, finish], i) => ({ id: `${name}-${i}`, name, category, modelKind: "procedural", xCm: x, zCm: z, rotationDeg: rot, widthCm: w, depthCm: d, heightCm: h, elevationCm: y, color, accentColor, params, ...(finish ? { finish } : {}) }));
    localStorage.setItem("room-designer:v1", JSON.stringify(raw));
  }, list.map(([category, id, ...rest]) => [category, words(id), ...rest]));
  await page.reload();
  await page.locator("canvas").waitFor();
};
const app = (appliance, kitchenDesign, x, z, y, size, color, accent, extra = {}) => ["appliance", kitchenDesign, x, z, 0, y, size, color, accent, { appliance, kitchenDesign, ...extra }];
const decor = (kind, x, z, y, size, color, accent, rot = 0) => ["decoration", kind, x, z, rot, y, size, color, accent, { decor: kind }];
const house = (kind, x, z, y, size, color, accent, extra = {}, finish) => ["household", kind, x, z, 0, y, size, color, accent, { household: kind, ...extra }, finish];
const wall = { mount: "wall" };
const base_ = (x, w, color, metal, params) => ["kitchenBase", "Base unit", x, 30, 0, 0, [w, 60, 87], color, metal, params];
const m = L / 2;
const classic = (() => {
  const [c, brass, stone] = ["#a9b49a", "#b8934f", "#ece9e3"];
  return [
    base_(m - 115, 120, c, brass, { fronts: "drawers", sections: 3, handle: "knob" }),
    base_(m + 85, 60, c, brass, { fronts: "doors", sections: 2, handle: "knob" }),
    base_(m + 145, 60, c, brass, { fronts: "drawers", sections: 3, handle: "knob" }),
    ["worktop", "Worktop", m, 31, 0, 87, [350, 62, 4], stone, stone, {}],
    app("cooker", "rangeClassic", m, 31, 0, [110, 62, 92], "#2f4238", brass),
    app("extractor", "mantelHood", m, 26, 156, [110, 52, H - 156], "#e6e1d5", "#b58d62", wall),
    app("sink", "belfastSink", m + 85, 31, 91, [60, 64, 34], "#fbfaf6", brass, { tap: "bridge", bowls: 1 }),
    app("fridgeFreezer", "retroFridge", m - 207, 36, 0, [60, 72, 192], "#a9c4bf", "#d9dcde"),
    house("splashMetro", m, 0.8, 92, [350, 1.5, 64], "#f3f1ec", "#c9c5bc", wall, { main: "lacquer" }),
    house("plateRack", m + 115, 14, 148, [90, 28, 62], "#efece6", "#7f93a0", wall),
    house("potRail", m - 115, 12, 142, [100, 24, 52], "#2d2a27", "#b87346", wall),
    app("kettle", "domeKettle", m - 78, 26, 91, [25, 21, 27], "#8fa39a", "#d9dcde"),
    app("toaster", "retroToaster", m - 118, 26, 91, [33, 19, 20], "#a9c4bf", "#d9dcde"),
    decor("storageJars", m - 154, 16, 91, [40, 13, 26], "#b58d62", "#e4cf9f"),
    decor("saucepans", m - 20, 24, 92, [42, 24, 27], "#b87346", "#c9a24a"),
    decor("herbPots", m + 145, 18, 91, [42, 14, 27], "#c07a55", "#5f7a52"),
    house("islandFarmhouse", m, 215, 0, [150, 80, 91], "#8f9a83", "#b58d62", {}, { accent: "oak" }),
    decor("fruitStand", m - 42, 212, 91, [30, 30, 40], "#2d2a27", "#d9762f"),
    decor("cookbookStand", m + 25, 218, 91, [38, 18, 28], "#b58d62", "#c4574c"),
  ];
})();
const modern = (() => {
  const [c, steel, stone] = ["#3f4448", "#8d9094", "#efebe5"];
  const doors = { fronts: "drawers", sections: 2, handle: "none" };
  const m = L / 2 + 18;
  return [
    ...[-150, -90, -30, 30, 90].map((x) => base_(m + x, 60, c, steel, doors)),
    ["worktop", "Worktop", m - 30, 31, 0, 87, [300, 62, 4], stone, stone, {}, { main: "marble" }],
    app("wineCooler", "wineTower", m + 150, 31, 0, [60, 62, 178], "#26272a", "#c9ccce"),
    app("fridgeFreezer", "frenchFridge", m - 224, 36, 0, [83, 72, 183], "#3a3c3f", "#8d9094"),
    app("extractor", "angledHood", m - 30, 20, 156, [80, 40, H - 156], "#1b1c1f", "#c9ccce", wall),
    app("hob", "gasWide", m - 30, 31, 91, [75, 51, 6], "#1c1d1f", "#c9ccce"),
    app("coffeeMachine", "espressoMachine", m + 90, 28, 91, [33, 38, 38], "#c9ccce", "#26272a"),
    app("toaster", "fourSliceToaster", m + 45, 26, 91, [31, 28, 20], "#c9ccce", "#26272a"),
    app("kettle", "gooseneckKettle", m - 100, 26, 91, [29, 17, 22], "#2b2b2d", "#8a6a4c"),
    decor("oilBottles", m - 140, 18, 91, [30, 14, 30], "#b58d62", "#5f6f3a"),
    house("splashHerringbone", m - 30, 0.8, 91, [300, 1.5, 65], "#8fa39a", "#e6e1d6", wall, { main: "lacquer" }),
    house("islandWaterfall", m - 20, 215, 0, [240, 100, 91], "#4a4744", "#efebe5", {}, { accent: "marble" }),
    app("sink", "graniteSink", m - 60, 225, 91, [100, 50, 36], "#2c2d30", "#2c2d30", { tap: "pullOut", bowls: 2 }),
    decor("platesBowls", m + 55, 220, 91, [46, 27, 16], "#f3f0e9", "#7f93a0"),
  ];
})();
for (const [name, list] of [["classic", classic], ["modern", modern]]) {
  await furnish(list);
  await toView(page, "dollhouse");
  await page.waitForTimeout(6000);
  await page.screenshot({ path: `${shots}/kitchen-${name}.png` });
  check((await furniture()).length === list.length, `the ${name} kitchen keeps its ${list.length} pieces`);
}
await page.keyboard.press("5");
await page.locator('[data-select^="furniture:"]').first().waitFor();
await page.waitForTimeout(500);
await page.screenshot({ path: `${shots}/kitchen-plan.png` });
check((await page.locator('[data-select^="furniture:Granite sink"], [data-select^="furniture:Gas wide"]').count()) >= 2, "the hob and the sink show on the plan");
check(errors.length === 0, `no page errors ${errors.join(" | ")}`);

// on a phone: found by name, and its design changed
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(500);
const kettle = await add("whistling", "Whistling stovetop kettle");
check(kettle.params.kitchenDesign === "whistlingKettle", "a whistling kettle is found and added on a phone");
await toView(page, "dollhouse");
await page.waitForTimeout(4000);
await page.screenshot({ path: `${shots}/kitchen-phone.png` });
check(errors.length === 0, `no page errors ${errors.join(" | ")}`);
await browser.close();
console.log("kitchen items e2e passed");

// Doors between rooms: one door seen from both rooms, edits carried across.
// Usage: node tests/e2e/shared-doors.mjs [baseUrl]
import { chromium } from "playwright-core";

const base = process.argv[2] ?? "http://localhost:3000";
const shots = process.env.SHOTS ?? "/tmp";
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/opt/pw-browsers/chromium", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"] });
const check = (c, m) => {
  if (!c) throw new Error("FAILED: " + m);
  console.log("ok -", m);
};
const state = (p) => p.evaluate(() => JSON.parse(localStorage.getItem("room-designer:v1")).state);
const doors = async (p, name) => (await state(p)).rooms.find((r) => r.name === name).features.filter((f) => f.type === "door");

const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
page.on("pageerror", (e) => errors.push(String(e)));
await page.goto(base);
await page.getByRole("heading", { name: "Start with a real room." }).waitFor();
await page.getByLabel("Room name").fill("Hall");
await page.getByRole("button", { name: "Create room" }).click();
await page.getByRole("button", { name: "Next: doors and windows" }).click();
await page.getByRole("button", { name: "Next: furniture" }).click();
await page.locator("canvas").waitFor();

// An older save: a kitchen next door, a door drawn in both rooms by hand, and one only in the hall.
await page.evaluate(() => {
  const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
  const hall = raw.state.rooms[0];
  const door = { type: "door", elevationCm: 0, widthCm: 76, heightCm: 198, leaves: 1, hinge: "left", swing: "inward", openAngleDeg: 70, color: "#f4f1ea" };
  hall.house = { xCm: 0, zCm: 0, rotationDeg: 0, level: 0 };
  hall.features = [
    { ...door, id: "d-hall-1", label: "Kitchen door", wall: "east", offsetCm: 40 },
    { ...door, id: "d-hall-2", label: "Pantry door", wall: "east", offsetCm: 200, color: "#7a8f7a", glazing: "half" },
  ];
  const kitchen = structuredClone(hall);
  kitchen.id = "kitchen";
  kitchen.name = "Kitchen";
  kitchen.house = { xCm: hall.lengthCm + hall.wallThicknessCm, zCm: 0, rotationDeg: 0, level: 0 };
  kitchen.features = [{ ...door, id: "d-kitchen", label: "Door 1", wall: "west", offsetCm: hall.widthCm - 40 - 76 + 3 }];
  raw.state.rooms.push(kitchen);
  raw.version = 6;
  localStorage.setItem("room-designer:v1", JSON.stringify(raw));
});
await page.reload();
await page.locator("canvas").waitFor();
let k = await doors(page, "Kitchen");
check(k.length === 2, `opening the old save gives the kitchen both doors, not three (${k.length})`);
check(k.every((d) => d.sharedId), "both kitchen doors are linked to the hall's");
const pantry = k.find((d) => d.sharedId === "d-hall-2");
check(pantry && pantry.swing === "outward" && pantry.hinge === "right" && pantry.glazing === "half" && pantry.color === "#7a8f7a", "the new kitchen side mirrors the hall door (hinge, swing, glass, colour)");

// Edit the hall's door in its inspector: the kitchen follows
await page.getByRole("button", { name: /Kitchen door/ }).first().click();
await page.getByTestId("shared-door").waitFor();
check((await page.getByTestId("shared-door").innerText()).includes("Kitchen"), "the door says it's shared with the Kitchen");
await page.getByRole("radiogroup", { name: "Glass in the door" }).getByRole("radio", { name: "Full" }).click();
await page.getByRole("radiogroup", { name: "Hinge side" }).getByRole("radio", { name: "Right" }).click();
await page.waitForTimeout(400);
k = await doors(page, "Kitchen");
const twin = k.find((d) => d.sharedId === "d-hall-1");
check(twin.glazing === "full" && twin.hinge === "left", "glass and hinges carry across to the kitchen side");
await page.waitForTimeout(1500);
await page.screenshot({ path: `${shots}/shared-1-hall-inspector.png` });

// Jump to the other side
await page.getByTestId("shared-door").getByRole("button", { name: "Other side" }).click();
await page.waitForTimeout(800);
check((await state(page)).activeRoomId === "kitchen", "Other side opens the kitchen");
await page.getByTestId("shared-door").waitFor();
await page.waitForTimeout(1500);
await page.screenshot({ path: `${shots}/shared-2-kitchen-side.png` });

// Whole house in 3D and on the plan
await page.keyboard.press("6");
await page.getByRole("radio", { name: "All rooms in 3D" }).click();
await page.waitForTimeout(4000);
await page.screenshot({ path: `${shots}/shared-3-house-3d.png` });
await page.getByRole("radio", { name: "House plan" }).click();
await page.waitForTimeout(800);
await page.screenshot({ path: `${shots}/shared-4-house-plan.png` });

// Deleting from one side deletes both
await page.keyboard.press("2");
await page.waitForTimeout(500);
await page.getByRole("button", { name: "Room", exact: true }).first().click().catch(() => {});
await page.waitForTimeout(300);
await page.getByRole("button", { name: /Pantry door/ }).first().click();
await page.getByRole("button", { name: "Delete from both rooms" }).click();
await page.waitForTimeout(400);
check((await doors(page, "Kitchen")).length === 1 && (await doors(page, "Hall")).length === 1, "deleting the door removes it from both rooms");
console.log("console errors:", errors.slice(0, 5));
await browser.close();

// Shared steps for the e2e scripts.

/**
 * Switch the 3D view. The angled and straight-down overhead views share one
 * button (tap again to flip), so this taps until the asked-for view is on.
 */
export async function toView(page, mode) {
  const sw = page.locator('[data-testid="view-switcher"]').first();
  const overhead = mode === "dollhouse" || mode === "top";
  for (let i = 0; i < 3; i++) {
    if (await sw.locator(`button[data-view="${mode}"][aria-pressed="true"]`).count()) return;
    const btn = overhead ? sw.locator('button[data-view="dollhouse"], button[data-view="top"]') : sw.locator(`button[data-view="${mode}"]`);
    await btn.first().click();
    await page.waitForTimeout(150);
  }
  throw new Error(`could not switch to the ${mode} view`);
}

/** Open the tools behind the toolbar's arrow (cut-away, walls, look, mock-up, photo...). */
export async function openMoreTools(page) {
  if (await page.locator('[data-testid="more-tools"]').count()) return;
  await page.getByTestId("more-tools-toggle").click();
  await page.locator('[data-testid="more-tools"]').waitFor();
}

/**
 * Open a sidebar panel the way a person would. The menu keeps only Home, Rooms, Your products,
 * Inspiration and Settings; the other panels open from the button that needs them.
 */
export async function openPanel(page, panel) {
  const nav = page.getByRole("complementary", { name: "Navigation" });
  const menu = async () => {
    const toggle = page.getByRole("button", { name: "Toggle sidebar" });
    // on a phone the menu is a drawer slid off the left edge until opened
    const box = await nav.boundingBox().catch(() => null);
    if ((!box || box.x + box.width <= 0) && (await toggle.isVisible())) {
      await toggle.click();
      await page.waitForTimeout(300);
    }
  };
  if (panel === "rooms" || panel === "products" || panel === "inspiration" || panel === "settings" || panel === "home") {
    await menu();
    const label = { rooms: "Rooms", products: "Your products", inspiration: "Inspiration", settings: "Settings", home: "Home" }[panel];
    await nav.getByRole("button", { name: label, exact: true }).click();
  } else if (panel === "designs") {
    await page.getByRole("button", { name: "Switch room" }).click();
    await page.getByRole("menuitem", { name: /^Designs of/ }).click();
  } else if (panel === "materials") {
    await page.getByRole("button", { name: "More finishes" }).click();
  } else if (panel === "lighting") {
    await page.getByRole("button", { name: "Lights and curtains" }).click();
    await page.getByRole("button", { name: "More lighting settings" }).click();
  } else if (panel === "references") {
    await openMoreTools(page);
    await page.getByRole("button", { name: "Photos of the real room" }).click();
  } else if (panel === "homes") {
    await page.getByRole("button", { name: "Home page" }).click();
    // the home's name on the home view switches homes; its last item opens the Homes panel
    await page.getByTestId("home-page").getByRole("button", { name: "Switch home" }).click();
    await page.getByRole("menuitem", { name: /Add or rename homes/ }).click();
  } else throw new Error(`no such panel: ${panel}`);
  await page.waitForTimeout(250);
}

/** Open the piece panel's "Position, options and more" fold (it stays open once opened). */
export async function openPieceDetails(page) {
  const fold = page.getByTestId("piece-details").first();
  await fold.waitFor();
  if ((await fold.getAttribute("data-open")) !== "true") await fold.getByRole("button", { name: /^Position, options and more/ }).click();
  await page.waitForTimeout(150);
}

/** A home with one room, "Kitchen", that has French doors and a window in its south wall. */
export async function kitchenHome(page, base) {
  await page.goto(base);
  await page.getByRole("heading", { name: "Start with a real room." }).waitFor();
  await page.getByLabel("Room name").fill("Kitchen");
  await page.getByRole("button", { name: "Create room" }).click();
  await page.getByRole("button", { name: "Next: doors and windows" }).click();
  await page.getByRole("button", { name: "Next: furniture" }).click();
  await page.locator("canvas").waitFor();
  // French doors and a window in the south wall
  await page.evaluate(() => {
    const raw = JSON.parse(localStorage.getItem("room-designer:v1"));
    const r = raw.state.rooms[0];
    const frame = { type: "window", wall: "south", sillDepthCm: 0, frameColor: "#3a3d3f", paneRows: 1 };
    r.features = [
      { ...frame, id: "fd", label: "French doors", style: "frenchDoors", offsetCm: 60, elevationCm: 0, widthCm: 180, heightCm: 210, paneColumns: 2 },
      { ...frame, id: "w1", label: "Window", offsetCm: 300, elevationCm: 95, widthCm: 110, heightCm: 110, paneColumns: 2, sillDepthCm: 4 },
    ];
    localStorage.setItem("room-designer:v1", JSON.stringify(raw));
  });
  await page.reload();
  await page.locator("canvas").waitFor();
}

/**
 * Open the Add menu and one of its sections ("add-bedroom", "add-lighting"...), with any folded
 * headings inside it opened too. Returns the section, to look in or click a piece in.
 */
export async function openAddSection(page, testId) {
  await page.getByRole("button", { name: "Add furniture or a product" }).click();
  const title = page.getByTestId(testId);
  await title.click();
  const section = page.getByRole("menu").last().getByRole("group").filter({ has: title }).last();
  const folded = section.locator('[data-testid="add-group"][aria-expanded="false"]');
  while (await folded.count()) await folded.first().click();
  return section;
}

/** Add a piece by name through the Add menu's search. */
export async function addBySearch(page, name) {
  await page.getByRole("button", { name: "Add furniture or a product" }).click();
  await page.getByLabel("Search products and furniture").fill(name);
  await page.getByRole("menuitem", { name: new RegExp(`^${name.replace(/[()]/g, "\\$&")}`) }).first().click();
}

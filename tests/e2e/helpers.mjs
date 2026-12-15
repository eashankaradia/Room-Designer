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

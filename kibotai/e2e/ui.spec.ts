import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  const response = await page.request.post("/api/auth/login", { data: { email: "maya@kibotai.app", password: "kibotai-demo" } });
  expect(response.ok()).toBeTruthy();
});

test("sidebar body scrolls under a fixed header without visible scrollbars", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 480 });
  await page.goto("/home");

  const sidebar = page.locator("aside").first();
  const header = sidebar.getByTestId("sidebar-header");
  const scrollArea = sidebar.getByTestId("sidebar-scroll");
  await expect(header).toBeVisible();
  const headerTop = (await header.boundingBox())?.y;
  const state = await scrollArea.evaluate((element) => {
    const style = getComputedStyle(element);
    return {
      overflowY: style.overflowY,
      scrollHeight: element.scrollHeight,
      clientHeight: element.clientHeight,
      scrollbarWidth: style.scrollbarWidth,
    };
  });

  expect(state.overflowY).toBe("auto");
  expect(state.scrollHeight).toBeGreaterThan(state.clientHeight);
  expect(state.scrollbarWidth).toBe("none");
  expect(await page.locator("main").evaluate((element) => getComputedStyle(element).scrollbarWidth)).toBe("none");

  await scrollArea.getByRole("link", { name: "Library" }).scrollIntoViewIfNeeded();
  await expect(scrollArea.getByRole("link", { name: "Library" })).toBeInViewport();
  await scrollArea.evaluate((element) => { element.scrollTop = element.scrollHeight; });
  expect(await scrollArea.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
  expect((await header.boundingBox())?.y).toBe(headerTop);
  await expect(sidebar.getByRole("button", { name: "Account menu for Maya Ellison" })).toBeInViewport();
});

test("clearing chat history requires confirmation and removes agent thread caches", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("kibotai-agent-thread:test", "cached"));
  let deleteRequests = 0;
  await page.route("**/api/conversations", async (route) => {
    if (route.request().method() !== "DELETE") return route.continue();
    deleteRequests += 1;
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ deleted: 3 }) });
  });

  await page.goto("/home");
  await page.getByRole("button", { name: "Account menu for Maya Ellison" }).click();
  await page.getByRole("menuitem", { name: "Clear chat history" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Clear all chat history?");
  await expect(dialog).toContainText("This cannot be undone.");
  await expect.poll(() => deleteRequests).toBe(0);
  await page.getByRole("button", { name: "Delete all chats" }).click();

  await expect.poll(() => deleteRequests).toBe(1);
  await expect(page).toHaveURL(/\/home$/);
  expect(await page.evaluate(() => localStorage.getItem("kibotai-agent-thread:test"))).toBeNull();
});

test("account menu opens above the profile button and dismisses", async ({ page }) => {
  await page.goto("/home");
  await expect(page.getByText("Paid")).toHaveCount(0);
  await expect(page.getByText("Pro", { exact: true })).toHaveCount(0);
  const account = page.getByRole("button", { name: "Account menu for Maya Ellison" });
  const buttonBox = await account.evaluate((node) => node.getBoundingClientRect().toJSON());
  await account.click();
  const menu = page.getByRole("menu");
  await expect(menu.getByRole("menuitem", { name: "Sign out" })).toBeVisible();
  const menuBox = await menu.evaluate((node) => node.getBoundingClientRect().toJSON());
  expect(menuBox.y + menuBox.height).toBeLessThanOrEqual(buttonBox.y + 1);
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await account.click();
  await expect(menu).toBeVisible();
  await page.mouse.click(640, 240);
  await expect(menu).toBeHidden();
});

test("blend control uses friendly labels and the dev badge stays on the right", async ({ page }) => {
  const created = await page.request.post("/api/images", {
    headers: { "x-kibotai-mock": "1" },
    data: { prompt: `Blend ${Date.now()}`, ratio: "1:1", count: 1 },
  });
  expect(created.ok()).toBeTruthy();
  const body = await created.json();
  await page.goto(`/images/${body.items[0].id}/edit`);
  await expect(page.getByText("Blend", { exact: true })).toBeVisible();
  const blend = page.getByRole("combobox", { name: "Brush blend" });
  await expect(blend).toHaveText("Normal");
  await expect(page.locator("select")).toHaveCount(0);
  await blend.click();
  await expect(page.getByRole("option", { name: "Color dodge" })).toBeVisible();
  await expect(page.getByRole("option", { name: "source-over" })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Text", exact: true }).click();
  await expect(page.getByRole("combobox", { name: "Font" })).toHaveText("Inter");
  const badge = await page.evaluate(() => {
    const button = document.querySelector("nextjs-portal")?.shadowRoot?.querySelector("[data-nextjs-dev-tools-button]");
    const rect = button?.getBoundingClientRect();
    return rect ? { x: rect.x, right: rect.right, bottom: rect.bottom } : null;
  });
  expect(badge).not.toBeNull();
  const width = page.viewportSize()?.width ?? 1280;
  expect(badge!.x).toBeGreaterThan(width / 2);
  const account = await page.getByRole("button", { name: "Account menu for Maya Ellison" }).boundingBox();
  expect(account).not.toBeNull();
  const overlaps = badge!.right > account!.x && badge!.x < account!.x + account!.width && badge!.bottom > account!.y;
  expect(overlaps).toBe(false);
});

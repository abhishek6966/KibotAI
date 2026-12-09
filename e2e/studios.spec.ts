import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  const response = await page.request.post("/api/auth/login", { data: { email: "maya@kibotai.app", password: "kibotai-demo" } });
  expect(response.ok()).toBeTruthy();
});

test("landing anchors and login control", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Login →" }).first()).toBeVisible();
  for (const label of ["Models", "FAQs", "Enterprise"]) {
    await page.getByRole("link", { name: label }).first().click();
    await expect(page.locator(`#${label.toLowerCase() === "faqs" ? "faqs" : label.toLowerCase()}`)).toBeVisible();
  }
});

test("slides: draft, reopen from library", async ({ page }) => {
  const title = `QA deck ${Date.now()}`;
  await page.goto("/slides");
  await page.getByLabel("Presentation").fill(title);
  await page.getByRole("button", { name: "Draft outline" }).click();
  await expect(page).toHaveURL(/\/slides\/.+/);
  await page.goto("/library");
  await expect(page.locator("#main").getByText(title.slice(0, 40))).toBeVisible();
});

test("website: create and skip to build", async ({ page }) => {
  await page.goto("/websites");
  await page.getByLabel("Site brief").fill("A quiet reading room called North Room");
  await page.getByRole("button", { name: "Build" }).click();
  await expect(page).toHaveURL(/\/websites\/.+/);
  const skip = page.getByRole("button", { name: "Skip and build" });
  if (await skip.count()) await skip.click();
});

test("mocked image lands in the library and can be removed", async ({ page }) => {
  const prompt = `QA image ${Date.now()}`;
  const created = await page.request.post("/api/images", {
    headers: { "x-kibotai-mock": "1" },
    data: { prompt, ratio: "1:1", count: 1 },
  });
  expect(created.ok()).toBeTruthy();
  const body = await created.json();
  await page.goto("/library");
  const card = page.locator("#main article", { hasText: prompt });
  await expect(card).toBeVisible();
  page.once("dialog", (dialog) => dialog.accept());
  await card.getByRole("button", { name: "Remove" }).click();
  await expect(page.locator("#main article", { hasText: prompt })).toHaveCount(0);
  expect(body.items?.[0]?.model).toBe("mock");
});

test("ribbon, tag, accept, and undo", async ({ page }) => {
  await page.goto("/slides");
  await page.getByLabel("Presentation").fill("QA ribbon deck");
  await page.getByRole("button", { name: "Draft outline" }).click();
  await expect(page).toHaveURL(/\/slides\/.+/);
  await page.getByRole("button", { name: "Bold" }).click();
  await page.getByRole("button", { name: "Duplicate" }).click();
  await page.getByRole("button", { name: "Tag in chat" }).click();
  await page.getByLabel("Deck chat").fill("@slide-1 rewrite the copy");
  await page.getByRole("button", { name: "Plan edit" }).click();
  await expect(page.getByText("Edit plan")).toBeVisible();
  await page.getByRole("button", { name: "Accept" }).click();
  await page.getByRole("button", { name: "Undo" }).click();
});

test("brush size, mask, mocked remove, and undo", async ({ page }) => {
  const created = await page.request.post("/api/images", { headers: { "x-kibotai-mock": "1" }, data: { prompt: `Brush ${Date.now()}`, ratio: "1:1", count: 1 } });
  expect(created.ok()).toBeTruthy();
  const body = await created.json();
  await page.route("**/api/images/edit", async (route) => {
    const headers = { ...route.request().headers(), "x-kibotai-mock": "1" };
    await route.continue({ headers });
  });
  await page.goto(`/images/${body.items[0].id}/edit`);
  await page.getByLabel("Brush size number").fill("48");
  await expect(page.getByLabel("Brush size number")).toHaveValue("48");
  await page.getByRole("button", { name: "mask", exact: true }).click();
  const canvas = page.locator("canvas").nth(1);
  const box = await canvas.boundingBox();
  if (box) {
    await page.mouse.move(box.x + 20, box.y + 20);
    await page.mouse.down();
    await page.mouse.move(box.x + 60, box.y + 40);
    await page.mouse.up();
  }
  await page.getByRole("button", { name: "Undo" }).click();
  await page.getByRole("button", { name: "Remove object" }).click();
  await expect(page.getByRole("status")).toContainText(/Variant ready|Connect an image model/);
});

test("studio routes render", async ({ page }) => {
  for (const path of ["/home", "/images", "/videos", "/slides", "/websites", "/documents", "/sheets", "/research", "/experts", "/projects", "/library", "/settings/profile", "/team"]) {
    const response = await page.goto(path);
    expect(response?.ok()).toBeTruthy();
  }
});

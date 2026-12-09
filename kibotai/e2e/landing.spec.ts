import { expect, test } from "@playwright/test";

test("login and start using leave the landing page", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /Every AI model and tool/ })).toBeVisible();
  const login = page.getByRole("link", { name: "Login →" }).first();
  await expect(login).toHaveAttribute("href", "/login");
  await login.click();
  await expect(page).toHaveURL(/\/login/);
  await expect(page.getByRole("heading", { name: /Sign in/ })).toBeVisible();

  await page.goto("/");
  const start = page.getByRole("link", { name: /Start using/ });
  await expect(start).toHaveAttribute("href", "/signup");
  await start.click();
  await expect(page).toHaveURL(/\/signup/);
  await expect(page.getByRole("heading", { name: /Create your workspace/ })).toBeVisible();
});

test("signed-in login goes to the workspace, not back to landing", async ({ page }) => {
  const response = await page.request.post("/api/auth/login", { data: { email: "maya@kibotai.app", password: "kibotai-demo" } });
  expect(response.ok()).toBeTruthy();
  await page.goto("/login");
  await expect(page).toHaveURL(/\/home/);
  await page.goto("/");
  await page.getByRole("link", { name: "Login →" }).first().click();
  await expect(page).toHaveURL(/\/home/);
  await expect(page).not.toHaveURL(/\/$/);
});

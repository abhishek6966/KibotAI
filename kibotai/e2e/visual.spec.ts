import { expect, test } from "@playwright/test";

test("design system failures and agent cards", async ({ page }) => {
  await page.goto("/design");
  await expect(page.getByRole("heading", { name: "Components" })).toBeVisible();
  await expect(page.getByText("That page is not here")).toBeVisible();
  await expect(page.getByText("The provider asked us to slow down")).toBeVisible();
  await expect(page.getByText("That key was rejected")).toBeVisible();
  await expect(page.getByText("The provider is not responding")).toBeVisible();
  await expect(page.getByText("That action is not allowed")).toBeVisible();
  await expect(page.getByText("You are offline")).toBeVisible();
  await expect(page.getByText("Acknowledged.")).toBeVisible();
  await expect(page.getByText("Draft held")).toBeVisible();
  await expect(page.getByRole("button", { name: "Approve once" })).toBeVisible();
  await page.screenshot({ path: "e2e/snapshots/design-states.png", fullPage: true });
});

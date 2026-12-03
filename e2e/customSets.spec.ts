import { test, expect } from "@playwright/test";

/**
 * Custom sets (docs/custom-sets.md): a seeded custom card behaves like any other
 * card in search and the details panel, and the set is listed on /custom-sets.
 */
test("custom cards are searchable by set and is:custom, and badged in the panel", async ({
  page
}) => {
  await page.goto("/search");
  await page.getByPlaceholder(/Try:|Search/).fill("set:aaw");
  const row = page.getByTestId("search-card-e2e-apple-pie");
  await expect(row).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("Shivan Dragon")).toHaveCount(0);

  await page.getByPlaceholder(/Try:|Search/).fill("is:custom");
  await expect(row).toBeVisible({ timeout: 15_000 });

  await row.click();
  await expect(page.getByTestId("custom-card-badge").first()).toHaveText(
    "Custom card · Alice and Andrew"
  );
  await page.getByRole("tab", { name: "Prices" }).click();
  await expect(page.getByText("Custom card: it has no market price.").first()).toBeVisible();
});

test("the custom sets page lists the set and links to its cards", async ({ page }) => {
  await page.goto("/custom-sets");
  const list = page.getByTestId("custom-set-list");
  await expect(list.getByText("Alice and Andrew")).toBeVisible({ timeout: 30_000 });
  await expect(list.getByText(/1 card ·/)).toBeVisible();

  await list.getByRole("link", { name: "Browse" }).click();
  await expect(page).toHaveURL(/\/search$/);
  await expect(page.getByTestId("search-card-e2e-apple-pie")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("Shivan Dragon")).toHaveCount(0);
});

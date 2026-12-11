import { test, expect, Page } from "@playwright/test";
import { readFileSync } from "fs";
import { join } from "path";
import { expectNoViolations } from "./axe";
import { APP_THEME_IDS, AppTheme } from "../src/lib/appThemes";

/**
 * The colour-theme setting: picking a theme on the settings page applies it at once, the
 * server renders it onto <html> on later loads, and every theme passes axe in light and
 * dark mode on the busiest screens.
 */

const fixtures = JSON.parse(readFileSync(join(__dirname, ".auth", "fixtures.json"), "utf-8")) as {
  deckId: string;
};

async function saveTheme(page: Page, theme: AppTheme) {
  const res = await page.request.patch("/api/settings", { data: { appearance: { theme } } });
  expect(res.ok()).toBe(true);
}

// The theme is account-wide: leave the shared e2e user on the default for the other specs.
test.afterEach(async ({ page }) => {
  await saveTheme(page, "default");
});

test("picking a theme applies it at once and the server renders it on later loads", async ({
  page
}) => {
  await page.goto("/settings");
  const html = page.locator("html");
  await expect(page.getByRole("radio", { name: "Default" })).toBeChecked();
  await expect(html).not.toHaveAttribute("data-app-theme");

  const saved = page.waitForResponse(
    (r) => r.url().endsWith("/api/settings") && r.request().method() === "PATCH"
  );
  await page.getByTestId("app-theme-option-green").click();
  await expect(html).toHaveAttribute("data-app-theme", "green");
  await saved;

  // Rendered by the server, so it is on the very first frame of the next page.
  const raw = await (await page.request.get("/search")).text();
  expect(raw).toMatch(/<html[^>]*data-app-theme="green"/);

  await page.reload();
  await expect(html).toHaveAttribute("data-app-theme", "green");
  await expect(page.getByRole("radio", { name: "Green" })).toBeChecked();

  await page.getByTestId("app-theme-option-default").click();
  await expect(html).not.toHaveAttribute("data-app-theme");
});

for (const theme of APP_THEME_IDS.filter((id) => id !== "default")) {
  for (const colorScheme of ["light", "dark"] as const) {
    test.describe(`${theme} theme, ${colorScheme} mode`, () => {
      test.use({ colorScheme });
      test.beforeEach(async ({ page }) => {
        await saveTheme(page, theme);
      });

      test("search with a card selected has no axe violations", async ({ page }) => {
        await page.goto("/search");
        await expect(page.locator("html")).toHaveAttribute("data-app-theme", theme);
        const first = page.getByTestId(/^search-card-/).first();
        await expect(first).toBeVisible({ timeout: 30_000 });
        await first.click();
        await expect(page.getByTestId("card-details-tabs")).toBeVisible();
        await expectNoViolations(page);
      });

      test("a deck has no axe violations", async ({ page }) => {
        await page.goto(`/my-cards/decks/${fixtures.deckId}`);
        await expect(page.getByTestId("deck-card-count")).toBeVisible({ timeout: 15_000 });
        await expectNoViolations(page);
      });

      test("settings has no axe violations", async ({ page }) => {
        await page.goto("/settings");
        await expect(page.getByRole("radio", { name: new RegExp(theme, "i") })).toBeChecked();
        await expectNoViolations(page);
      });
    });
  }
}

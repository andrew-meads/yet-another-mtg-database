import { test, expect, Page } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";
import { readFileSync } from "fs";
import { join } from "path";

/**
 * Automated accessibility checks (axe-core) over every page, in light and dark mode.
 * WCAG 2.0–2.2 A/AA plus axe's best practices; any violation fails with the rule and
 * the offending elements. Interaction states that add UI (a selected card, an open
 * dialog) are covered too.
 */

const fixtures = JSON.parse(readFileSync(join(__dirname, ".auth", "fixtures.json"), "utf-8")) as {
  mainCollectionId: string;
  deckId: string;
};

const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"];

async function expectNoViolations(page: Page) {
  // Mid-fade-in elements are partly transparent, which axe reads as low contrast.
  await page.waitForFunction(() =>
    document.getAnimations().every((a) => a.playState !== "running")
  );
  const { violations } = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  const summary = violations.map((v) => ({
    rule: v.id,
    help: v.help,
    nodes: v.nodes.slice(0, 5).map((n) => `${n.target.join(" ")} — ${n.html.slice(0, 160)}`)
  }));
  expect(summary).toEqual([]);
}

const PAGES: { name: string; path: string; ready: (page: Page) => Promise<void> }[] = [
  {
    name: "search",
    path: "/search",
    ready: (page) =>
      expect(page.getByTestId(/^search-card-/).first()).toBeVisible({ timeout: 30_000 })
  },
  {
    name: "my cards",
    path: "/my-cards",
    ready: (page) => expect(page.getByRole("heading", { name: "My Cards" })).toBeVisible()
  },
  {
    name: "collection",
    path: `/my-cards/collections/${fixtures.mainCollectionId}`,
    ready: (page) => expect(page.getByTestId("entity-folder")).toBeVisible({ timeout: 15_000 })
  },
  {
    name: "deck",
    path: `/my-cards/decks/${fixtures.deckId}`,
    ready: (page) => expect(page.getByTestId("deck-card-count")).toBeVisible({ timeout: 15_000 })
  },
  {
    name: "settings",
    path: "/settings",
    ready: (page) => expect(page.getByRole("heading", { name: "Settings" })).toBeVisible()
  },
  {
    name: "custom sets",
    path: "/custom-sets",
    ready: (page) => expect(page.getByRole("heading", { name: "Custom sets" })).toBeVisible()
  },
  {
    name: "scan",
    path: "/scan",
    ready: (page) => expect(page.getByRole("heading", { name: "Scan Cards" })).toBeVisible()
  },
  {
    name: "scan results",
    path: "/scan/results",
    ready: (page) => expect(page.getByRole("heading", { name: "Scan Results" })).toBeVisible()
  },
  {
    name: "404",
    path: "/no-such-page",
    ready: (page) => expect(page.getByRole("heading", { name: /ate this page/ })).toBeVisible()
  }
];

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`${colorScheme} mode`, () => {
    test.use({ colorScheme });

    for (const { name, path, ready } of PAGES) {
      test(`${name} has no axe violations`, async ({ page }) => {
        await page.goto(path);
        await ready(page);
        await expectNoViolations(page);
      });
    }

    test("search with a card selected has no axe violations", async ({ page }) => {
      await page.goto("/search");
      const first = page.getByTestId(/^search-card-/).first();
      await expect(first).toBeVisible({ timeout: 30_000 });
      await first.click();
      await expect(page.getByTestId("card-details-tabs")).toBeVisible();
      await expectNoViolations(page);
    });

    test("the new-collection dialog has no axe violations", async ({ page }) => {
      await page.goto("/my-cards");
      await page.getByRole("button", { name: "New Collection" }).click();
      await expect(page.getByRole("dialog")).toBeVisible();
      await expectNoViolations(page);
    });
  });
}

test.describe("signed out", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("the login page has no axe violations", async ({ page }) => {
    await page.goto("/login");
    await expect(page.getByRole("heading", { name: "Welcome" })).toBeVisible();
    await expectNoViolations(page);
  });
});

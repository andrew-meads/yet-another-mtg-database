import { test, expect, Page } from "@playwright/test";

const PAGE_LEN = 25;
const TOTAL_PAGES = 3;

/** A minimal search result; names encode the page so the visible page is obvious. */
function fakeCard(page: number, i: number) {
  const n = String(i + 1).padStart(2, "0");
  return {
    id: `e2e-fake-${page}-${n}`,
    name: `Fake Card ${page}-${n}`,
    lang: "en",
    layout: "normal",
    cmc: 1,
    colors: [],
    color_identity: [],
    keywords: [],
    type_line: "Artifact",
    rarity: "common",
    set: "lea",
    set_name: "Limited Edition Alpha",
    collector_number: `${page}${n}`,
    image_status: "missing",
    finishes: ["nonfoil"]
  };
}

/**
 * Serve three pages of fake results so pagination exists without seeding 75 cards
 * (the e2e database only holds a handful, which other specs count on).
 */
async function fakeSearchResults(page: Page) {
  await page.route(
    (url) => url.pathname === "/api/cards",
    (route) => {
      const url = new URL(route.request().url());
      const p = Number(url.searchParams.get("page") ?? "1");
      return route.fulfill({
        json: {
          cards: Array.from({ length: PAGE_LEN }, (_, i) => fakeCard(p, i)),
          query: url.searchParams.get("q"),
          pagination: {
            total: PAGE_LEN * TOTAL_PAGES,
            page: p,
            pageLen: PAGE_LEN,
            totalPages: TOTAL_PAGES,
            hasMore: p < TOTAL_PAGES
          },
          sort: { order: "name", dir: "asc" }
        }
      });
    }
  );
  // The fake ids have no card documents; answer the price lookup without a server trip.
  await page.route(
    (url) => url.pathname === "/api/cards/prices",
    (route) => route.fulfill({ json: { prices: {}, updatedAt: {} } })
  );
}

const table = (page: Page) => page.locator('[data-slot="table-container"]');
const scrollTop = (page: Page) => table(page).evaluate((el) => el.scrollTop);
async function scrollTable(page: Page, top: number) {
  await table(page).evaluate((el, t) => {
    el.scrollTop = t;
    el.dispatchEvent(new Event("scroll"));
  }, top);
}

test("changing results page scrolls to the top; leaving and returning keeps page and scroll", async ({
  page
}) => {
  await fakeSearchResults(page);
  await page.goto("/search");
  await expect(page.getByText("Fake Card 1-01")).toBeVisible({ timeout: 30_000 });

  // Scrolled part-way down page 1, the bottom "Next" goes to page 2 at the top.
  await scrollTable(page, 300);
  expect(await scrollTop(page)).toBeGreaterThan(0);
  await page.getByRole("link", { name: "Go to next page" }).last().click();
  await expect(page.getByText("Fake Card 2-01")).toBeVisible();
  await expect.poll(() => scrollTop(page)).toBe(0);

  // Leave through the app bar and come back: same page, same scroll.
  await scrollTable(page, 250);
  await page.getByRole("link", { name: "My cards" }).click();
  await expect(page).toHaveURL(/\/my-cards$/);
  await page.getByRole("link", { name: "Card Search" }).click();
  await expect(page.getByText("Page 2 of 3").first()).toBeVisible({ timeout: 15_000 });
  await expect.poll(() => scrollTop(page)).toBe(250);

  // A reload keeps it too (per-tab state).
  await page.reload();
  await expect(page.getByText("Page 2 of 3").first()).toBeVisible({ timeout: 30_000 });
  await expect.poll(() => scrollTop(page)).toBe(250);

  // Clicking a page number also goes back to the top.
  await page.getByRole("link", { name: "3", exact: true }).last().click();
  await expect(page.getByText("Fake Card 3-01")).toBeVisible();
  await expect.poll(() => scrollTop(page)).toBe(0);
});

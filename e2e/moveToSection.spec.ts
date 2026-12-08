import { test, expect, Page } from "@playwright/test";
import { readFileSync } from "fs";
import { join } from "path";

const fixtures = JSON.parse(readFileSync(join(__dirname, ".auth", "fixtures.json"), "utf-8")) as {
  mtsDeckId: string;
  mtsMainColId: string;
  mtsSideLastColId: string;
  mtsMoverId: string;
  mtsSideLastId: string;
};

/** Right-click a deck card, open "Move to section" and pick `section`; waits for the save. */
async function moveTo(page: Page, cardId: string, section: string) {
  const saved = page.waitForResponse(
    (r) => r.request().method() === "POST" && r.url().endsWith("/cards") && r.ok()
  );
  await page.getByTestId(`deck-card-${cardId}`).click({ button: "right" });
  await page.getByRole("menuitem", { name: "Move to section" }).click();
  await page.getByRole("menuitem", { name: new RegExp(`^${section}`) }).click();
  await saved;
}

// Uses its own deck (Main: 1 card; Side: two columns) and moves the card back at the
// end, so the spec is repeatable and touches nothing else.
test("a deck card's context menu moves it to the bottom of another section", async ({ page }) => {
  const { mtsDeckId, mtsMainColId, mtsSideLastColId, mtsMoverId, mtsSideLastId } = fixtures;
  await page.goto(`/my-cards/decks/${mtsDeckId}`);
  const mover = page.getByTestId(`deck-card-${mtsMoverId}`);
  await expect(
    page.getByTestId(`deck-column-${mtsMainColId}`).getByTestId(`deck-card-${mtsMoverId}`)
  ).toBeVisible({
    timeout: 15_000
  });

  // The submenu lists only the other section, with its kind.
  await mover.click({ button: "right" });
  await page.getByRole("menuitem", { name: "Move to section" }).click();
  await expect(page.getByRole("menuitem", { name: /^Side/ })).toContainText("sideboard");
  await expect(page.getByRole("menuitem", { name: /^Main/ })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");

  await moveTo(page, mtsMoverId, "Side");
  const sideLast = page.getByTestId(`deck-column-${mtsSideLastColId}`);
  await expect(sideLast.getByTestId(`deck-card-${mtsMoverId}`)).toBeVisible();
  // Bottom of the column: after the card that was already there.
  await expect(sideLast.locator('[data-testid^="deck-card-"]')).toHaveCount(2);
  await expect(sideLast.locator('[data-testid^="deck-card-"]').nth(0)).toHaveAttribute(
    "data-testid",
    `deck-card-${mtsSideLastId}`
  );
  await expect(page.getByTestId("deck-card-count")).toHaveText("0 cards + 3 sideboard");

  // Survives a reload, then goes back to Main.
  await page.reload();
  await expect(sideLast.getByTestId(`deck-card-${mtsMoverId}`)).toBeVisible({ timeout: 15_000 });
  await moveTo(page, mtsMoverId, "Main");
  await expect(
    page.getByTestId(`deck-column-${mtsMainColId}`).getByTestId(`deck-card-${mtsMoverId}`)
  ).toBeVisible();
  await expect(page.getByTestId("deck-card-count")).toHaveText("1 card + 2 sideboard");
});

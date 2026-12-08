import { test, expect } from "@playwright/test";
import { readFileSync } from "fs";
import { join } from "path";

const fixtures = JSON.parse(readFileSync(join(__dirname, ".auth", "fixtures.json"), "utf-8")) as {
  ecCollectionId: string;
  ecDeckId: string;
  ecColumnId: string;
  ecRealId: string;
  ecEphemeralId: string;
};

// Uses its own deck and source collection. "Make real" adds a copy to the active
// collection, so the spec deletes that copy at the end to leave it as it found it.
test("deck cards convert between real and ephemeral from the context menu", async ({ page }) => {
  const { ecCollectionId, ecDeckId, ecColumnId, ecRealId, ecEphemeralId } = fixtures;
  const column = page.getByTestId(`deck-column-${ecColumnId}`);
  const cardsInColumn = column.locator('[data-testid^="deck-card-"]');

  await page.goto(`/my-cards/decks/${ecDeckId}`);
  await expect(page.getByTestId(`deck-card-${ecRealId}`)).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId("deck-card-count")).toHaveText("2 cards");

  // Real → ephemeral: a stand-in takes the same (first) spot; the count is unchanged.
  const swapped = page.waitForResponse((r) => r.url().endsWith("/cards/ephemeralize") && r.ok());
  // The second card in the stack covers all but the top strip of the first.
  await page
    .getByTestId(`deck-card-${ecRealId}`)
    .click({ button: "right", position: { x: 20, y: 10 } });
  await page.getByRole("menuitem", { name: "Make ephemeral" }).click();
  const { ephemeralCardId } = await (await swapped).json();
  await expect(page.getByTestId(`deck-card-${ecRealId}`)).toHaveCount(0);
  await expect(cardsInColumn.nth(0)).toHaveAttribute("data-testid", `deck-card-${ephemeralCardId}`);
  await expect(cardsInColumn.nth(0)).toHaveAttribute("data-ephemeral", "true");
  await expect(page.getByTestId("deck-card-count")).toHaveText("2 cards");

  // The real copy is still in its collection, now loose (no deck badge).
  await page.goto(`/my-cards/collections/${ecCollectionId}`);
  await expect(page.getByText("Shivan Dragon").first()).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText("1 cards")).toBeVisible();
  await expect(page.getByText("Ephemeral Conversion Deck")).toHaveCount(0);

  // Ephemeral → real: joins the active collection and keeps its spot.
  await page.goto(`/my-cards/decks/${ecDeckId}`);
  const ephemeral = page.getByTestId(`deck-card-${ecEphemeralId}`);
  await expect(ephemeral).toHaveAttribute("data-ephemeral", "true", { timeout: 15_000 });
  const moved = page.waitForResponse(
    (r) => r.request().method() === "PATCH" && r.url().endsWith("/api/physical-cards") && r.ok()
  );
  await ephemeral.click({ button: "right" });
  await page.getByRole("menuitem", { name: /^Make real in / }).click();
  await moved;
  await expect(ephemeral).not.toHaveAttribute("data-ephemeral", "true");
  await expect(cardsInColumn.nth(1)).toHaveAttribute("data-testid", `deck-card-${ecEphemeralId}`);

  // Clean up the copy that was added to the active collection.
  const deleted = page.waitForResponse(
    (r) => r.request().method() === "DELETE" && r.url().includes(ecEphemeralId) && r.ok()
  );
  await ephemeral.click({ button: "right" });
  await page.getByRole("menuitem", { name: "Delete card" }).click();
  await deleted;
  await expect(ephemeral).toHaveCount(0);
});

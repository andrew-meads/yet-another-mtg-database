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

// Uses its own deck and source collection. "Add as new card" adds a copy to the active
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
  await page.getByRole("menuitem", { name: "Replace with ephemeral copy" }).click();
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

  // Ephemeral → real (new card): joins the active collection and keeps its spot.
  await page.goto(`/my-cards/decks/${ecDeckId}`);
  const ephemeral = page.getByTestId(`deck-card-${ecEphemeralId}`);
  await expect(ephemeral).toHaveAttribute("data-ephemeral", "true", { timeout: 15_000 });
  const moved = page.waitForResponse(
    (r) => r.request().method() === "PATCH" && r.url().endsWith("/api/physical-cards") && r.ok()
  );
  await ephemeral.click({ button: "right" });
  await page.getByRole("menuitem", { name: /^Add as new card to / }).click();
  await moved;
  await expect(ephemeral).not.toHaveAttribute("data-ephemeral", "true");
  await expect(cardsInColumn.nth(1)).toHaveAttribute("data-testid", `deck-card-${ecEphemeralId}`);

  // Make it ephemeral again: that real copy is now loose in the active collection…
  const reswapped = page.waitForResponse((r) => r.url().endsWith("/cards/ephemeralize") && r.ok());
  await ephemeral.click({ button: "right" });
  await page.getByRole("menuitem", { name: "Replace with ephemeral copy" }).click();
  const { ephemeralCardId: standInId } = await (await reswapped).json();
  const standIn = page.getByTestId(`deck-card-${standInId}`);
  await expect(standIn).toHaveAttribute("data-ephemeral", "true");

  // …so "Use a card already in" can pick that existing copy for the slot.
  await standIn.click({ button: "right" });
  await page.getByRole("menuitem", { name: /^Use a card already in / }).click();
  await expect(page.getByRole("heading", { name: "Use a Card You Already Own" })).toBeVisible();
  await page.getByTestId(`fill-candidate-${ecEphemeralId}`).click();
  const filled = page.waitForResponse(
    (r) => r.request().method() === "POST" && r.url().endsWith(`/api/decks/${ecDeckId}/fill`)
  );
  await page.getByRole("button", { name: "Use this card" }).click();
  await filled;
  await expect(standIn).toHaveCount(0);
  await expect(cardsInColumn.nth(1)).toHaveAttribute("data-testid", `deck-card-${ecEphemeralId}`);
  await expect(ephemeral).not.toHaveAttribute("data-ephemeral", "true");

  // Clean up the copy that was added to the active collection.
  const deleted = page.waitForResponse(
    (r) => r.request().method() === "DELETE" && r.url().includes(ecEphemeralId) && r.ok()
  );
  await ephemeral.click({ button: "right" });
  await page.getByRole("menuitem", { name: "Delete card permanently" }).click();
  await deleted;
  await expect(ephemeral).toHaveCount(0);
});

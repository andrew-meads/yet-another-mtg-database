import { test, expect } from "@playwright/test";
import { seedPinnedEntities } from "./pinnedEntities";

test("a deck created in a new folder shows the folder on its page and in the More menu", async ({
  page
}) => {
  await seedPinnedEntities(page, []);
  await page.goto("/my-cards");

  // Create the deck straight into a brand-new folder.
  await page.getByRole("button", { name: "New Deck" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Name").fill("Folder E2E Deck");
  await dialog.getByRole("button", { name: "New folder" }).click();
  await dialog.getByRole("textbox", { name: "New folder name" }).fill("E2E Commander");
  await dialog.getByRole("textbox", { name: "New folder name" }).press("Enter");
  await expect(dialog.getByRole("combobox", { name: "Folder" })).toHaveText("E2E Commander");
  await dialog.getByRole("button", { name: "Create" }).click();

  await page.waitForURL(/\/my-cards\/decks\/[0-9a-f]{24}$/, { timeout: 15_000 });
  const deckId = page.url().split("/").pop()!;
  await expect(page.getByTestId("entity-folder")).toHaveText("E2E Commander");

  // New decks start pinned; unpin it so it lives behind "More", inside its folder.
  await seedPinnedEntities(page, []);
  await page.reload();
  await page.getByTestId("open-entities-more").click();
  await expect(page.getByTestId(`open-entity-menu-${deckId}`)).toHaveCount(0);
  await page.getByTestId("open-entities-folder-E2E Commander").click();
  await expect(page.getByTestId(`open-entity-menu-${deckId}`)).toBeVisible();
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  // Let the menu finish closing: its focus return would dismiss a popover opened meanwhile.
  await expect(page.getByRole("menu")).toHaveCount(0);

  // Move it back to the root from the deck page.
  await page.getByTestId("entity-folder").click();
  await page.getByRole("combobox", { name: "Move deck to folder" }).click();
  await page.getByRole("option", { name: "No folder" }).click();
  await expect(page.getByTestId("entity-folder")).toHaveText("Add to a folder");

  // Persisted: after a reload it is still at the root, and the folder is gone.
  await page.reload();
  await expect(page.getByTestId("entity-folder")).toHaveText("Add to a folder", {
    timeout: 15_000
  });
  await page.getByTestId("open-entities-more").click();
  await expect(page.getByTestId(`open-entity-menu-${deckId}`)).toBeVisible();
  await expect(page.getByTestId("open-entities-folder-E2E Commander")).toHaveCount(0);

  // Leave nothing behind for later specs sharing this run's database.
  await page.request.delete(`/api/decks/${deckId}`);
});

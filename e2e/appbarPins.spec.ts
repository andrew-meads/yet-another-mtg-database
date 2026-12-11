import { test, expect, Page } from "@playwright/test";
import { seedPinnedEntities } from "./pinnedEntities";
import { readFileSync } from "fs";
import { join } from "path";

const fixtures = JSON.parse(readFileSync(join(__dirname, ".auth", "fixtures.json"), "utf-8")) as {
  mainCollectionId: string;
  sideCollectionId: string;
  deckId: string;
  ckDeckId: string;
  ephDeckId: string;
  afDeckId: string;
};

/**
 * Simulate an HTML5 drag-and-drop between two elements (selected by data-testid).
 * react-dnd's HTML5 backend listens to native dnd events, which Playwright's
 * synthetic mouse drag does not reliably fire — so we dispatch the event sequence
 * ourselves with a shared DataTransfer. (Shared with dragDeck.spec.ts.)
 */
async function html5DragAndDrop(page: Page, sourceTestId: string, targetTestId: string) {
  await page.evaluate(
    ({ sourceTestId, targetTestId }) => {
      const source = document.querySelector(`[data-testid="${sourceTestId}"]`);
      const target = document.querySelector(`[data-testid="${targetTestId}"]`);
      if (!source || !target) throw new Error("drag source or target not found");

      const dataTransfer = new DataTransfer();
      const rect = target.getBoundingClientRect();
      const clientX = rect.left + rect.width / 2;
      const clientY = rect.top + rect.height / 2;

      const fire = (el: Element, type: string) =>
        el.dispatchEvent(
          new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer, clientX, clientY })
        );

      fire(source, "dragstart");
      fire(target, "dragenter");
      fire(target, "dragover");
      fire(target, "drop");
      fire(source, "dragend");
    },
    { sourceTestId, targetTestId }
  );
}

test("pinned collections appear in the AppBar on the search route, and pinning/unpinning works", async ({
  page
}) => {
  const { mainCollectionId, sideCollectionId } = fixtures;
  // Nothing explicitly pinned: the active (main) collection is pinned automatically,
  // and the side collection is only reachable through "More".
  await seedPinnedEntities(page, []);

  // The AppBar (and its pinned-entity strip) must show even off /my-cards.
  await page.goto("/search");

  // Active collection is pinned inline; the unpinned one is not.
  await expect(page.getByTestId(`open-entity-${mainCollectionId}`)).toBeVisible({
    timeout: 15_000
  });
  await expect(page.getByTestId(`open-entity-${sideCollectionId}`)).toHaveCount(0);

  // Pin the side collection from the "More" menu → it becomes an inline button.
  await page.getByTestId("open-entities-more").click();
  await page.getByTestId(`pin-toggle-${sideCollectionId}`).click();
  await expect(page.getByTestId(`open-entity-${sideCollectionId}`)).toBeVisible();

  // Pinning keeps the menu open (so several can be pinned in a row), and while the
  // modal menu is open the rest of the AppBar is aria-hidden: close it first.
  await page.keyboard.press("Escape");
  await expect(page.getByTestId(`pin-toggle-${sideCollectionId}`)).toHaveCount(0);

  // Its x button unpins it back into the "More" menu.
  await page
    .getByTestId(`open-entity-${sideCollectionId}`)
    .getByRole("button", { name: /^Unpin / })
    .click();
  await expect(page.getByTestId(`open-entity-${sideCollectionId}`)).toHaveCount(0);
  await page.getByTestId("open-entities-more").click();
  await expect(page.getByTestId(`open-entity-menu-${sideCollectionId}`)).toBeVisible();
});

test("a pinned collection button is a drop target for search cards", async ({ page }) => {
  const { mainCollectionId, sideCollectionId } = fixtures;
  await seedPinnedEntities(page, [
    { id: mainCollectionId, kind: "collection" },
    { id: sideCollectionId, kind: "collection" }
  ]);

  await page.goto("/search");

  // The pinned side collection renders inline, and the search results are loaded.
  await expect(page.getByTestId(`open-entity-${sideCollectionId}`)).toBeVisible({
    timeout: 15_000
  });
  await expect(page.getByTestId("search-card-e2e-shivan")).toBeVisible({ timeout: 30_000 });

  // Drag a search card onto the pinned collection button.
  await html5DragAndDrop(page, "search-card-e2e-shivan", `drop-zone-${sideCollectionId}`);

  // The card now lives in the (previously empty) Side Binder collection.
  await page.goto(`/my-cards/collections/${sideCollectionId}`);
  await expect(page.getByText("Shivan Dragon").first()).toBeVisible({ timeout: 15_000 });
});

test("pinned buttons that don't fit the bar move into More instead of overlapping", async ({
  page
}) => {
  const { mainCollectionId, sideCollectionId, deckId, ckDeckId, ephDeckId, afDeckId } = fixtures;
  const pinned = [
    { id: sideCollectionId, kind: "collection" as const },
    { id: deckId, kind: "deck" as const },
    { id: ckDeckId, kind: "deck" as const },
    { id: ephDeckId, kind: "deck" as const },
    { id: afDeckId, kind: "deck" as const }
  ];
  await seedPinnedEntities(page, pinned);
  const allIds = [mainCollectionId, ...pinned.map((p) => p.id)];

  await page.setViewportSize({ width: 900, height: 800 });
  await page.goto("/my-cards");
  await expect(page.getByTestId(`open-entity-${mainCollectionId}`)).toBeVisible({
    timeout: 15_000
  });

  const more = page.getByTestId("open-entities-more");
  const moreBox = (await more.boundingBox())!;
  const customSetsBox = (await page.getByRole("link", { name: "Custom sets" }).boundingBox())!;
  // More stays clear of the controls on the right.
  expect(moreBox.x + moreBox.width).toBeLessThanOrEqual(customSetsBox.x);

  // Every inline pin that is shown ends before More; at least one had to overflow.
  let overflowed = 0;
  for (const id of allIds) {
    const button = page.getByTestId(`open-entity-${id}`);
    if ((await button.getAttribute("data-overflowed")) !== null) {
      overflowed++;
      await expect(button).toBeHidden();
      continue;
    }
    const box = (await button.boundingBox())!;
    expect(box.x + box.width).toBeLessThanOrEqual(moreBox.x);
  }
  expect(overflowed).toBeGreaterThan(0);

  // The overflowed ones are still one click away in More.
  await more.click();
  for (const id of allIds) {
    await expect(page.getByTestId(`open-entity-menu-${id}`)).toBeAttached();
  }
  await page.keyboard.press("Escape");

  // Given room, every pin is inline again.
  await page.setViewportSize({ width: 2400, height: 800 });
  for (const id of allIds) {
    await expect(page.getByTestId(`open-entity-${id}`)).not.toHaveAttribute("data-overflowed");
  }
});

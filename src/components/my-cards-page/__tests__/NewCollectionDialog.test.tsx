import { describe, it, expect, vi, beforeAll } from "vitest";
import React from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NewCollectionDialog } from "@/components/my-cards-page/NewCollectionDialog";

vi.mock("@/hooks/react-query/useRetrieveCollectionSummaries", () => ({
  useRetrieveCollectionSummaries: () => ({ data: { collections: [{ folder: ["Trade"] }] } })
}));
vi.mock("@/hooks/react-query/useRetrieveDeckSummaries", () => ({
  useRetrieveDeckSummaries: () => ({ data: { decks: [{ folder: ["Commander"] }] } })
}));

// Radix Select needs pointer-capture APIs jsdom doesn't ship.
beforeAll(() => {
  if (!Element.prototype.hasPointerCapture) Element.prototype.hasPointerCapture = () => false;
  if (!Element.prototype.setPointerCapture) Element.prototype.setPointerCapture = () => {};
  if (!Element.prototype.releasePointerCapture) Element.prototype.releasePointerCapture = () => {};
});

describe("NewCollectionDialog folder field", () => {
  it("creates at the root by default", async () => {
    const user = userEvent.setup();
    const onCreate = vi.fn();
    render(
      <NewCollectionDialog open onOpenChange={vi.fn()} entityLabel="Deck" onCreate={onCreate} />
    );

    expect(screen.getByRole("combobox", { name: "Folder" })).toHaveTextContent("No folder");
    await user.type(screen.getByLabelText("Name"), "Burn");
    await user.click(screen.getByRole("button", { name: "Create" }));

    expect(onCreate).toHaveBeenCalledWith({ name: "Burn", description: "", folder: [] });
  });

  it("creates in an existing folder, or a new subfolder of it", async () => {
    const user = userEvent.setup();
    const onCreate = vi.fn();
    render(
      <NewCollectionDialog open onOpenChange={vi.fn()} entityLabel="Deck" onCreate={onCreate} />
    );

    await user.type(screen.getByLabelText("Name"), "Atraxa");
    // Decks and collections share folders: both kinds' folders are offered.
    await user.click(screen.getByRole("combobox", { name: "Folder" }));
    expect(await screen.findByRole("option", { name: "Trade" })).toBeInTheDocument();
    await user.click(screen.getByRole("option", { name: "Commander" }));

    await user.click(screen.getByRole("button", { name: "New folder" }));
    await user.type(screen.getByRole("textbox", { name: "New folder name" }), "Precons{Enter}");
    // Enter in the folder name only adds the folder; it doesn't submit the dialog.
    expect(onCreate).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Create" }));
    expect(onCreate).toHaveBeenCalledWith({
      name: "Atraxa",
      description: "",
      folder: ["Commander", "Precons"]
    });
  });

  it("seeds the folder in edit mode and saves a change", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    // Pages mount the dialog closed; edit values are seeded as it opens.
    const dialog = (open: boolean) => (
      <NewCollectionDialog
        open={open}
        onOpenChange={vi.fn()}
        entityLabel="Collection"
        initialValues={{ name: "Binder", description: "", folder: ["Trade"] }}
        onSave={onSave}
      />
    );
    const { rerender } = render(dialog(false));
    rerender(dialog(true));

    const folder = screen.getByRole("combobox", { name: "Folder" });
    expect(folder).toHaveTextContent("Trade");
    await user.click(folder);
    await user.click(await screen.findByRole("option", { name: "No folder" }));
    await user.click(screen.getByRole("button", { name: "Save" }));

    expect(onSave).toHaveBeenCalledWith({ name: "Binder", description: "", folder: [] });
  });
});

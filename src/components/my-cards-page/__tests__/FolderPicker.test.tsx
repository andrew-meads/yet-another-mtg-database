import { describe, it, expect, vi, beforeAll, beforeEach } from "vitest";
import React, { useState } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { FolderPicker } from "@/components/my-cards-page/FolderPicker";
import { EntityFolderControl } from "@/components/my-cards-page/EntityFolderControl";
import type { FolderPath } from "@/lib/folders";

const mocks = vi.hoisted(() => ({
  collections: [] as { folder?: string[] }[],
  decks: [] as { folder?: string[] }[]
}));

vi.mock("@/hooks/react-query/useRetrieveCollectionSummaries", () => ({
  useRetrieveCollectionSummaries: () => ({ data: { collections: mocks.collections } })
}));
vi.mock("@/hooks/react-query/useRetrieveDeckSummaries", () => ({
  useRetrieveDeckSummaries: () => ({ data: { decks: mocks.decks } })
}));

// Radix Select/Popover need pointer-capture APIs jsdom doesn't ship.
beforeAll(() => {
  if (!Element.prototype.hasPointerCapture) Element.prototype.hasPointerCapture = () => false;
  if (!Element.prototype.setPointerCapture) Element.prototype.setPointerCapture = () => {};
  if (!Element.prototype.releasePointerCapture) Element.prototype.releasePointerCapture = () => {};
});

beforeEach(() => {
  // Collections and decks share one folder tree.
  mocks.collections = [{ folder: ["Commander", "Retired"] }, {}];
  mocks.decks = [{ folder: ["Cube"] }];
});

/** A FolderPicker wired to local state, reporting every change. */
function ControlledPicker({
  initial = [],
  onChange
}: {
  initial?: FolderPath;
  onChange: (folder: FolderPath) => void;
}) {
  const [value, setValue] = useState<FolderPath>(initial);
  return (
    <FolderPicker
      value={value}
      onChange={(next) => {
        setValue(next);
        onChange(next);
      }}
    />
  );
}

describe("FolderPicker", () => {
  it("offers 'No folder' plus every folder in use by collections and decks", async () => {
    const user = userEvent.setup();
    render(<ControlledPicker onChange={vi.fn()} />);

    const trigger = screen.getByRole("combobox", { name: "Folder" });
    expect(trigger).toHaveTextContent("No folder");

    await user.click(trigger);
    await screen.findAllByRole("option");
    // Options are named by their full path (nested ones show just the leaf, indented).
    const names = ["No folder", "Commander", "Commander / Retired", "Cube"];
    const options = names.map((name) => screen.getByRole("option", { name }));
    expect(screen.getAllByRole("option")).toEqual(options);
  });

  it("selects an existing (nested) folder", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<ControlledPicker onChange={onChange} />);

    await user.click(screen.getByRole("combobox", { name: "Folder" }));
    await user.click(await screen.findByRole("option", { name: "Commander / Retired" }));

    expect(onChange).toHaveBeenLastCalledWith(["Commander", "Retired"]);
    expect(screen.getByRole("combobox", { name: "Folder" })).toHaveTextContent(
      "Commander / Retired"
    );
  });

  it("creates a new folder inside the selected one, and Enter doesn't bubble", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const onParentKeyDown = vi.fn();
    render(
      <div onKeyDown={onParentKeyDown}>
        <ControlledPicker initial={["Commander"]} onChange={onChange} />
      </div>
    );

    await user.click(screen.getByRole("button", { name: "New folder" }));
    expect(screen.getByText("Creates a subfolder inside Commander.")).toBeInTheDocument();
    await user.type(screen.getByRole("textbox", { name: "New folder name" }), "  Precons {Enter}");

    expect(onChange).toHaveBeenLastCalledWith(["Commander", "Precons"]);
    expect(onParentKeyDown).not.toHaveBeenCalledWith(expect.objectContaining({ key: "Enter" }));
    // The input closes and the new (not-yet-saved) folder is selected and offered.
    expect(screen.queryByRole("textbox", { name: "New folder name" })).not.toBeInTheDocument();
    const trigger = screen.getByRole("combobox", { name: "Folder" });
    expect(trigger).toHaveTextContent("Commander / Precons");
    await user.click(trigger);
    expect(await screen.findByRole("option", { name: "Commander / Precons" })).toBeInTheDocument();
  });

  it("won't add a blank folder name, and cancel discards the draft", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<ControlledPicker onChange={onChange} />);

    await user.click(screen.getByRole("button", { name: "New folder" }));
    expect(screen.getByText("Creates a top-level folder.")).toBeInTheDocument();
    await user.type(screen.getByRole("textbox", { name: "New folder name" }), "   ");
    expect(screen.getByRole("button", { name: "Add folder" })).toBeDisabled();

    await user.click(screen.getByRole("button", { name: "Cancel new folder" }));
    expect(screen.queryByRole("textbox", { name: "New folder name" })).not.toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe("EntityFolderControl", () => {
  it("shows the entity's folder path, or an 'Add to a folder' action at the root", () => {
    const { rerender } = render(
      <EntityFolderControl folder={["Cube"]} entityLabel="deck" onChange={vi.fn()} />
    );
    expect(screen.getByTestId("entity-folder")).toHaveTextContent("Cube");

    rerender(<EntityFolderControl folder={undefined} entityLabel="deck" onChange={vi.fn()} />);
    expect(screen.getByTestId("entity-folder")).toHaveTextContent("Add to a folder");
  });

  it("moves the entity to the picked folder, and ignores re-picking the current one", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<EntityFolderControl folder={["Cube"]} entityLabel="deck" onChange={onChange} />);

    await user.click(screen.getByTestId("entity-folder"));
    await user.click(screen.getByRole("combobox", { name: "Move deck to folder" }));
    await user.click(await screen.findByRole("option", { name: "Cube" }));
    expect(onChange).not.toHaveBeenCalled();

    // Still open: re-picking the current folder is a no-op.
    await user.click(screen.getByRole("combobox", { name: "Move deck to folder" }));
    await user.click(await screen.findByRole("option", { name: "No folder" }));
    expect(onChange).toHaveBeenCalledExactlyOnceWith([]);
    expect(screen.queryByRole("combobox", { name: "Move deck to folder" })).not.toBeInTheDocument();
  });
});

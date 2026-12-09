import { describe, it, expect, vi } from "vitest";
import { render, fireEvent } from "@testing-library/react";
import {
  ContextMenu,
  ContextMenuCheckboxItem,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger
} from "@/components/ui/context-menu";

function renderMenu(onSelect: () => void, onCheckedChange: () => void) {
  const utils = render(
    <ContextMenu>
      <ContextMenuTrigger>target</ContextMenuTrigger>
      <ContextMenuContent>
        <ContextMenuItem onSelect={onSelect}>Delete</ContextMenuItem>
        <ContextMenuCheckboxItem checked={false} onCheckedChange={onCheckedChange}>
          Toggle
        </ContextMenuCheckboxItem>
      </ContextMenuContent>
    </ContextMenu>
  );
  fireEvent.contextMenu(utils.getByText("target"));
  return utils;
}

describe("context menu items", () => {
  it("ignore the release of the right-click that opened the menu", async () => {
    const onSelect = vi.fn();
    const onCheckedChange = vi.fn();
    const { findByText, getByText } = renderMenu(onSelect, onCheckedChange);
    fireEvent.pointerUp(await findByText("Delete"), { button: 2 });
    fireEvent.pointerUp(getByText("Toggle"), { button: 2 });
    expect(onSelect).not.toHaveBeenCalled();
    expect(onCheckedChange).not.toHaveBeenCalled();
  });

  it("still select on a primary-button release (press-drag-release)", async () => {
    const onSelect = vi.fn();
    const { findByText } = renderMenu(onSelect, vi.fn());
    fireEvent.pointerUp(await findByText("Delete"), { button: 0 });
    expect(onSelect).toHaveBeenCalledTimes(1);
  });

  it("still select on a normal click", async () => {
    const onSelect = vi.fn();
    const { findByText } = renderMenu(onSelect, vi.fn());
    fireEvent.click(await findByText("Delete"));
    expect(onSelect).toHaveBeenCalledTimes(1);
  });
});

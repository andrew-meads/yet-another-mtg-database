import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import ConfirmDialog from "@/components/ConfirmDialog";

function renderDialog(overrides: Partial<React.ComponentProps<typeof ConfirmDialog>> = {}) {
  const props = {
    open: true,
    onOpenChange: vi.fn(),
    title: "Delete Burn?",
    description: "This can't be undone.",
    confirmLabel: "Delete deck",
    onConfirm: vi.fn(),
    ...overrides
  };
  render(<ConfirmDialog {...props} />);
  return props;
}

describe("ConfirmDialog", () => {
  it("names the action on its confirm button and runs it when clicked", async () => {
    const user = userEvent.setup();
    const props = renderDialog();
    expect(screen.getByRole("alertdialog", { name: "Delete Burn?" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Delete deck" }));
    expect(props.onConfirm).toHaveBeenCalledOnce();
  });

  it("cancels without confirming", async () => {
    const user = userEvent.setup();
    const props = renderDialog();
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(props.onConfirm).not.toHaveBeenCalled();
    expect(props.onOpenChange).toHaveBeenCalledWith(false);
  });

  it("styles the confirm button as destructive only when asked", () => {
    renderDialog({ destructive: true });
    expect(screen.getByRole("button", { name: "Delete deck" }).className).toContain(
      "bg-destructive"
    );
  });
});

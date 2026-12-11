import { describe, it, expect, vi } from "vitest";
import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import { SearchAddMetaProvider, useSearchAddMeta } from "@/context/SearchAddMetaContext";
import SearchAddMetaInput, {
  SearchAddMetaButton
} from "@/components/card-search-page/SearchAddMetaInput";
import userEvent from "@testing-library/user-event";

vi.mock("@/hooks/react-query/useRetrieveTags", () => ({
  useRetrieveTags: () => ({ data: ["foil", "signed", "commander"] })
}));

function renderInput() {
  return render(
    <SearchAddMetaProvider>
      <SearchAddMetaInput />
    </SearchAddMetaProvider>
  );
}

describe("SearchAddMetaInput", () => {
  it("renders notes and tags inputs", () => {
    renderInput();
    expect(screen.getByRole("textbox", { name: "Notes" })).toHaveAttribute(
      "placeholder",
      "e.g. signed, altered..."
    );
    expect(screen.getByRole("combobox", { name: "Tags" })).toBeInTheDocument();
  });

  it("renders finish and condition pickers showing the defaults", () => {
    renderInput();
    expect(screen.getByText("Finish & condition")).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Finish" })).toHaveTextContent("Non-foil");
    expect(screen.getByRole("combobox", { name: "Condition" })).toHaveTextContent("NM");
  });

  it("updates notes in the context when the user types", () => {
    let captured = { notes: "", tags: [] as string[] };
    function Inspector() {
      const ctx = useSearchAddMeta();
      captured = ctx;
      return null;
    }

    render(
      <SearchAddMetaProvider>
        <SearchAddMetaInput />
        <Inspector />
      </SearchAddMetaProvider>
    );

    fireEvent.change(screen.getByPlaceholderText("e.g. signed, altered..."), {
      target: { value: "signed" }
    });

    expect(captured.notes).toBe("signed");
  });

  it("summarises the defaults on its toolbar button and edits them in a popover", async () => {
    const user = userEvent.setup();
    render(
      <SearchAddMetaProvider>
        <SearchAddMetaButton />
      </SearchAddMetaProvider>
    );
    const button = screen.getByTestId("search-add-meta-button");
    expect(button).toHaveTextContent("Adding as");
    expect(button).toHaveTextContent("Non-foil · NM");

    await user.click(button);
    await user.type(screen.getByRole("textbox", { name: "Notes" }), "signed");
    expect(button).toHaveTextContent("Non-foil · NM · notes");
  });
});

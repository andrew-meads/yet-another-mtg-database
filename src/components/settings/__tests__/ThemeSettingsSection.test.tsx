import { describe, it, expect, beforeEach, vi } from "vitest";
import React from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

/** Server sync is useServerSetting's concern (own tests); fake it with plain state. */
const h = vi.hoisted(() => ({ writes: [] as unknown[] }));

vi.mock("@/hooks/useServerSetting", () => ({
  useServerSetting: (_section: string, initial: unknown) => {
    const [value, setValue] = React.useState(initial);
    const set = (next: unknown | ((prev: unknown) => unknown)) => {
      setValue((prev: unknown) => {
        const resolved = next instanceof Function ? next(prev) : next;
        h.writes.push(resolved);
        return resolved;
      });
    };
    return [value, set, { hydrated: true }];
  }
}));

import ThemeSettingsSection from "@/components/settings/ThemeSettingsSection";
import { SettingsProvider } from "@/context/SettingsContext";
import { APP_THEMES } from "@/lib/appThemes";

function renderSection(initialAppTheme?: "default" | "blue") {
  return render(
    <SettingsProvider initialAppTheme={initialAppTheme}>
      <ThemeSettingsSection />
    </SettingsProvider>
  );
}

beforeEach(() => {
  h.writes = [];
  document.documentElement.removeAttribute("data-app-theme");
});

describe("ThemeSettingsSection", () => {
  it("offers every theme, each with its description", () => {
    renderSection();
    const group = screen.getByRole("radiogroup", { name: "Theme" });
    expect(group).toBeInTheDocument();
    for (const theme of APP_THEMES) {
      expect(screen.getByRole("radio", { name: theme.name })).toHaveAccessibleDescription(
        theme.description
      );
    }
    expect(screen.getAllByRole("radio")).toHaveLength(APP_THEMES.length);
  });

  it("checks the plain theme by default", () => {
    renderSection();
    expect(screen.getByRole("radio", { name: "Default" })).toBeChecked();
  });

  it("checks the user's saved theme", () => {
    renderSection("blue");
    expect(screen.getByRole("radio", { name: "Blue" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "Default" })).not.toBeChecked();
  });

  it("applies and saves a theme as soon as it is picked", async () => {
    const user = userEvent.setup();
    renderSection();
    await user.click(screen.getByText("Artifact"));
    expect(screen.getByRole("radio", { name: "Artifact" })).toBeChecked();
    expect(document.documentElement.getAttribute("data-app-theme")).toBe("artifact");
    expect(h.writes.at(-1)).toEqual({ theme: "artifact" });
  });

  it("goes back to no theme when Default is picked", async () => {
    const user = userEvent.setup();
    renderSection("blue");
    await user.click(screen.getByRole("radio", { name: "Default" }));
    expect(document.documentElement.hasAttribute("data-app-theme")).toBe(false);
    expect(h.writes.at(-1)).toEqual({ theme: "default" });
  });
});

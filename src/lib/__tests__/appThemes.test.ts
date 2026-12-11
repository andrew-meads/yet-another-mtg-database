import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { join } from "path";
import {
  APP_THEME_ATTRIBUTE,
  APP_THEME_IDS,
  APP_THEMES,
  DEFAULT_APP_THEME,
  applyAppTheme,
  isAppTheme,
  normalizeAppTheme
} from "@/lib/appThemes";

const themesCss = readFileSync(join(__dirname, "..", "..", "app", "themes.css"), "utf-8");

/** A stand-in for <html>: just the attribute methods applyAppTheme uses. */
function fakeRoot() {
  const attributes = new Map<string, string>();
  return {
    attributes,
    setAttribute: (name: string, value: string) => attributes.set(name, value),
    removeAttribute: (name: string) => attributes.delete(name)
  } as unknown as HTMLElement & { attributes: Map<string, string> };
}

describe("app themes", () => {
  it("lists every theme once, default first", () => {
    expect(APP_THEMES.map((t) => t.id)).toEqual([...APP_THEME_IDS]);
    expect(APP_THEMES[0].id).toBe(DEFAULT_APP_THEME);
  });

  it("gives every mana theme a symbol and the default none", () => {
    for (const theme of APP_THEMES) {
      if (theme.id === DEFAULT_APP_THEME) expect(theme.symbol).toBeUndefined();
      else expect(theme.symbol?.className).toMatch(/^ms-/);
    }
  });

  it("styles every non-default theme in light and dark mode", () => {
    for (const id of APP_THEME_IDS.filter((id) => id !== DEFAULT_APP_THEME)) {
      expect(themesCss).toContain(`html[data-app-theme="${id}"] {`);
      expect(themesCss).toContain(`html[data-app-theme="${id}"].dark {`);
    }
  });

  it("keeps the picker's pip colours in step with the stylesheet", () => {
    for (const theme of APP_THEMES.filter((t) => t.symbol)) {
      const blocks = themesCss
        .split(`html[data-app-theme="${theme.id}"] {`)
        .slice(1)
        .map((rest) => rest.slice(0, rest.indexOf("}")));
      expect(blocks.some((b) => b.includes(`--pip-fill: ${theme.symbol!.fill};`))).toBe(true);
    }
  });

  it("recognizes only known theme ids", () => {
    expect(isAppTheme("green")).toBe(true);
    expect(isAppTheme("default")).toBe(true);
    expect(isAppTheme("purple")).toBe(false);
    expect(isAppTheme(undefined)).toBe(false);
    expect(isAppTheme(3)).toBe(false);
  });

  it("degrades unknown or missing ids to the default theme", () => {
    expect(normalizeAppTheme("artifact")).toBe("artifact");
    expect(normalizeAppTheme("playmat")).toBe(DEFAULT_APP_THEME);
    expect(normalizeAppTheme(undefined)).toBe(DEFAULT_APP_THEME);
  });

  it("applies a theme as an attribute and the default as its absence", () => {
    const root = fakeRoot();
    applyAppTheme("blue", root);
    expect(root.attributes.get(APP_THEME_ATTRIBUTE)).toBe("blue");
    applyAppTheme(DEFAULT_APP_THEME, root);
    expect(root.attributes.has(APP_THEME_ATTRIBUTE)).toBe(false);
  });
});

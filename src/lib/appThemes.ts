/**
 * The app's colour themes: the plain default plus the mana family (one theme per colour of
 * Magic, and colourless artifacts). A theme is applied as `<html data-app-theme="…">` and
 * styled entirely in `src/app/themes.css`; light/dark mode is separate (next-themes) and
 * every theme supports both.
 */

export const APP_THEME_IDS = [
  "default",
  "white",
  "blue",
  "black",
  "red",
  "green",
  "artifact"
] as const;

export type AppTheme = (typeof APP_THEME_IDS)[number];

export const DEFAULT_APP_THEME: AppTheme = "default";

/** The `<html>` attribute a non-default theme is applied through. */
export const APP_THEME_ATTRIBUTE = "data-app-theme";

/** Colours for the theme picker's preview swatch (a theme's own CSS is the source of truth). */
interface ThemeSwatch {
  background: string;
  foreground: string;
  primary: string;
}

export interface AppThemeInfo {
  id: AppTheme;
  name: string;
  description: string;
  /** The theme's mana symbol (a mana-font class) and its pip colour; absent for the default. */
  symbol?: { className: string; fill: string };
  light: ThemeSwatch;
  dark: ThemeSwatch;
}

export const APP_THEMES: readonly AppThemeInfo[] = [
  {
    id: "default",
    name: "Default",
    description: "Plain and neutral, with no theme.",
    light: { background: "#ffffff", foreground: "#0a0a0a", primary: "#171717" },
    dark: { background: "#0a0a0a", foreground: "#fafafa", primary: "#e5e5e5" }
  },
  {
    id: "white",
    name: "White",
    description: "Plains: marble and gold leaf, and a candlelit vigil after dark.",
    symbol: { className: "ms-w", fill: "#f0f2c0" },
    light: { background: "#f8f7f3", foreground: "#24211b", primary: "#85600a" },
    dark: { background: "#1a1b1f", foreground: "#f3efe4", primary: "#f2d98a" }
  },
  {
    id: "blue",
    name: "Blue",
    description: "Island: tide-washed paper by day, the abyss by night.",
    symbol: { className: "ms-u", fill: "#b5cde3" },
    light: { background: "#edf3f8", foreground: "#0f2133", primary: "#17599a" },
    dark: { background: "#08131f", foreground: "#dbe9f5", primary: "#6cb8f0" }
  },
  {
    id: "black",
    name: "Black",
    description: "Swamp: bone and ash, with a nightshade glow after dark.",
    symbol: { className: "ms-b", fill: "#aca29a" },
    light: { background: "#eceaea", foreground: "#16121a", primary: "#3d1f4a" },
    dark: { background: "#0b0a0d", foreground: "#e7e1d6", primary: "#b98ae0" }
  },
  {
    id: "red",
    name: "Red",
    description: "Mountain: embers and hot red, then charcoal and lava.",
    symbol: { className: "ms-r", fill: "#db8664" },
    light: { background: "#fdf3ee", foreground: "#2b0f08", primary: "#b8270f" },
    dark: { background: "#150b08", foreground: "#fbe7dc", primary: "#ff6a3d" }
  },
  {
    id: "green",
    name: "Green",
    description: "Forest: leaf-light and moss, then a deep canopy.",
    symbol: { className: "ms-g", fill: "#93b483" },
    light: { background: "#eef2e6", foreground: "#1a2612", primary: "#2d6a1f" },
    dark: { background: "#0d160b", foreground: "#e2ecd5", primary: "#93d16b" }
  },
  {
    id: "artifact",
    name: "Artifact",
    description: "Colourless: machined steel, then gunmetal and copper.",
    symbol: { className: "ms-artifact", fill: "#cbc2bf" },
    light: { background: "#e6e8ea", foreground: "#1b1f24", primary: "#39434e" },
    dark: { background: "#111417", foreground: "#d8dde2", primary: "#d08a5c" }
  }
];

export function isAppTheme(value: unknown): value is AppTheme {
  return typeof value === "string" && (APP_THEME_IDS as readonly string[]).includes(value);
}

/** An unknown or removed theme id degrades to the default rather than breaking the page. */
export function normalizeAppTheme(value: unknown): AppTheme {
  return isAppTheme(value) ? value : DEFAULT_APP_THEME;
}

/** Apply a theme to the document (the default theme is the absence of the attribute). */
export function applyAppTheme(theme: AppTheme, root: HTMLElement = document.documentElement) {
  if (theme === DEFAULT_APP_THEME) root.removeAttribute(APP_THEME_ATTRIBUTE);
  else root.setAttribute(APP_THEME_ATTRIBUTE, theme);
}

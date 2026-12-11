"use client";

import { createContext, useContext, useEffect } from "react";

import { useServerSetting } from "@/hooks/useServerSetting";
import {
  AppearanceSettings,
  CARD_PREVIEW_MAX_DELAY,
  CARD_PREVIEW_MIN_DELAY,
  CardPreviewSettings,
  DEFAULT_APPEARANCE_SETTINGS,
  DEFAULT_CARD_PREVIEW_SETTINGS,
  DEFAULT_PRICING_SETTINGS,
  PricingSettings
} from "@/types/UserSettings";
import { isSupportedCurrency } from "@/lib/pricing";
import { normalizeSourcePreferences } from "@/lib/priceSources";
import { AppTheme, applyAppTheme, DEFAULT_APP_THEME, normalizeAppTheme } from "@/lib/appThemes";

// Re-exported for existing importers; the shapes now live in @/types/UserSettings
// because the server (schema, API routes) shares them.
export { CARD_PREVIEW_MAX_DELAY, CARD_PREVIEW_MIN_DELAY, DEFAULT_CARD_PREVIEW_SETTINGS };
export type { AppearanceSettings, CardPreviewSettings, PricingSettings };
export { DEFAULT_PRICING_SETTINGS };
export type { CardPreviewSize } from "@/types/UserSettings";

/**
 * The pre-server-sync localStorage key. Migrated to the user's settings
 * document (and removed) on first load by useServerSetting.
 */
const LEGACY_STORAGE_KEY = "settings/card-preview";

interface SettingsContextType {
  cardPreview: CardPreviewSettings;
  setCardPreview: (value: Partial<CardPreviewSettings>) => void;
  pricing: PricingSettings;
  setPricing: (value: Partial<PricingSettings>) => void;
  appearance: AppearanceSettings;
  setAppearance: (value: Partial<AppearanceSettings>) => void;
}

const SettingsContext = createContext<SettingsContextType | undefined>(undefined);

/**
 * Clamp the delay into the supported range so stale/out-of-range stored values
 * (or future changes to the bounds) never produce an invalid delay.
 */
function clampDelay(delayMs: number): number {
  if (Number.isNaN(delayMs)) return DEFAULT_CARD_PREVIEW_SETTINGS.delayMs;
  return Math.min(Math.max(delayMs, CARD_PREVIEW_MIN_DELAY), CARD_PREVIEW_MAX_DELAY);
}

export function SettingsProvider({
  children,
  initialAppTheme = DEFAULT_APP_THEME
}: {
  children: React.ReactNode;
  /**
   * The theme the server rendered onto `<html>` (read from the same settings document), so
   * the first client render agrees with it and nothing flashes while settings load.
   */
  initialAppTheme?: AppTheme;
}) {
  const [stored, setStored] = useServerSetting<CardPreviewSettings>(
    "cardPreview",
    DEFAULT_CARD_PREVIEW_SETTINGS,
    { legacyStorageKey: LEGACY_STORAGE_KEY }
  );

  // Merge with defaults so a partial/older stored object is always complete.
  const cardPreview: CardPreviewSettings = {
    ...DEFAULT_CARD_PREVIEW_SETTINGS,
    ...stored,
    delayMs: clampDelay(stored?.delayMs ?? DEFAULT_CARD_PREVIEW_SETTINGS.delayMs)
  };

  const setCardPreview = (value: Partial<CardPreviewSettings>) => {
    setStored((prev) => {
      const merged = { ...DEFAULT_CARD_PREVIEW_SETTINGS, ...prev, ...value };
      return { ...merged, delayMs: clampDelay(merged.delayMs) };
    });
  };

  const [storedPricing, setStoredPricing] = useServerSetting<PricingSettings>(
    "pricing",
    DEFAULT_PRICING_SETTINGS
  );
  // An unknown/removed currency code degrades to USD rather than breaking display;
  // the source list is sanitized (unknown ids dropped, new sources appended).
  const pricing: PricingSettings = {
    ...DEFAULT_PRICING_SETTINGS,
    ...storedPricing,
    currency: isSupportedCurrency(storedPricing?.currency)
      ? storedPricing.currency
      : DEFAULT_PRICING_SETTINGS.currency,
    sources: normalizeSourcePreferences(storedPricing?.sources)
  };
  const setPricing = (value: Partial<PricingSettings>) => {
    setStoredPricing((prev) => ({ ...DEFAULT_PRICING_SETTINGS, ...prev, ...value }));
  };

  const [storedAppearance, setStoredAppearance] = useServerSetting<AppearanceSettings>(
    "appearance",
    { theme: initialAppTheme }
  );
  const appearance: AppearanceSettings = {
    ...DEFAULT_APPEARANCE_SETTINGS,
    ...storedAppearance,
    theme: normalizeAppTheme(storedAppearance?.theme)
  };
  const setAppearance = (value: Partial<AppearanceSettings>) => {
    setStoredAppearance((prev) => ({ ...DEFAULT_APPEARANCE_SETTINGS, ...prev, ...value }));
  };

  // The server renders the saved theme onto <html>; this keeps it in step with changes made
  // here (the settings page) and with the stored value once settings load.
  const theme = appearance.theme;
  useEffect(() => {
    applyAppTheme(theme);
  }, [theme]);

  return (
    <SettingsContext.Provider
      value={{ cardPreview, setCardPreview, pricing, setPricing, appearance, setAppearance }}
    >
      {children}
    </SettingsContext.Provider>
  );
}

/**
 * Access the card-preview settings. Returns immutable defaults and a noop setter
 * when used outside a provider, mirroring CardSelectionContext's safe fallback.
 */
export function useCardPreviewSettings(): SettingsContextType {
  return useContext(SettingsContext) ?? FALLBACK_SETTINGS;
}

/**
 * Access the pricing (currency) settings. Same safe fallback outside a provider.
 */
export function usePricingSettings(): Pick<SettingsContextType, "pricing" | "setPricing"> {
  const ctx = useContext(SettingsContext) ?? FALLBACK_SETTINGS;
  return { pricing: ctx.pricing, setPricing: ctx.setPricing };
}

/**
 * Access the appearance (colour theme) settings. Same safe fallback outside a provider.
 */
export function useAppearanceSettings(): Pick<SettingsContextType, "appearance" | "setAppearance"> {
  const ctx = useContext(SettingsContext) ?? FALLBACK_SETTINGS;
  return { appearance: ctx.appearance, setAppearance: ctx.setAppearance };
}

const FALLBACK_SETTINGS: SettingsContextType = {
  cardPreview: DEFAULT_CARD_PREVIEW_SETTINGS,
  setCardPreview: () => {},
  pricing: DEFAULT_PRICING_SETTINGS,
  setPricing: () => {},
  appearance: DEFAULT_APPEARANCE_SETTINGS,
  setAppearance: () => {}
};

/**
 * Per-user settings synced to the server (the `usersettings` Mongo collection).
 * These shapes are shared by the API routes, the Mongoose schema, and the client
 * contexts/hooks. Sections are optional: an absent section means the user has
 * never customized it (clients fall back to their defaults).
 */

/** Available size variants for the hover card preview. */
export type CardPreviewSize = "small" | "normal" | "large";

/**
 * Min/max bounds for the card-preview delay slider (milliseconds).
 * The minimum matches the historic fixed delay.
 */
export const CARD_PREVIEW_MIN_DELAY = 500;
export const CARD_PREVIEW_MAX_DELAY = 2000;

/** User-configurable settings for the hover card preview (CardPopup). */
export interface CardPreviewSettings {
  /** Whether the hover preview is shown at all */
  enabled: boolean;
  /** On-screen size (and image resolution) of the preview */
  size: CardPreviewSize;
  /** Delay in ms before the preview appears (clamped to 500–2000) */
  delayMs: number;
}

export const DEFAULT_CARD_PREVIEW_SETTINGS: CardPreviewSettings = {
  enabled: true,
  size: "normal",
  delayMs: CARD_PREVIEW_MIN_DELAY
};

import { PriceSourcePreference } from "@/lib/priceSources";

/** User-configurable pricing settings. */
export interface PricingSettings {
  /** ISO 4217 code prices are shown in (sources quote USD; others are converted). */
  currency: string;
  /**
   * Price sources in priority order with an enabled flag; a refresh tries them
   * in order until one yields a price. Absent = every source, default order.
   */
  sources?: PriceSourcePreference[];
}

export const DEFAULT_PRICING_SETTINGS: PricingSettings = { currency: "USD" };

import type { AppTheme } from "@/lib/appThemes";

/** User-configurable look of the app (light/dark mode stays per-device, in next-themes). */
export interface AppearanceSettings {
  /** The colour theme. Unknown ids read as the default theme. */
  theme: AppTheme;
}

export const DEFAULT_APPEARANCE_SETTINGS: AppearanceSettings = { theme: "default" };

/** A reference to a collection or deck the user has pinned to the app bar. */
export interface PinnedEntityRef {
  id: string;
  kind: "collection" | "deck";
}

/**
 * Legacy (pre-pinning-only) shape: the entities the user had "open", some of them
 * pinned. Read once on the client to seed `pinnedEntities`; never written.
 */
export interface LegacyOpenEntityRef extends PinnedEntityRef {
  pinned?: boolean;
}

/**
 * The AI (OpenAI-compatible endpoint) settings as exposed to the client. The API
 * key itself never leaves the server — only its presence and a short hint.
 */
export interface AiSettingsMasked {
  baseUrl?: string;
  model?: string;
  hasApiKey: boolean;
  /** e.g. "…abcd" — the last few characters of the stored key. */
  apiKeyHint?: string;
}

/** The settings object returned by GET /api/settings (AI section masked). */
export interface UserSettingsPayload {
  cardPreview?: CardPreviewSettings;
  pinnedEntities?: PinnedEntityRef[];
  /** @deprecated Legacy section, only read to migrate into `pinnedEntities`. */
  openEntities?: LegacyOpenEntityRef[];
  pricing?: PricingSettings;
  appearance?: AppearanceSettings;
  ai?: AiSettingsMasked;
}

export interface UserSettingsResponse {
  settings: UserSettingsPayload;
}

/** Response shape of GET /api/ai/status. */
export interface AiStatusResponse {
  configured: boolean;
  model?: string;
  /** Host of the configured base URL, e.g. "api.openai.com". */
  baseUrlHost?: string;
}

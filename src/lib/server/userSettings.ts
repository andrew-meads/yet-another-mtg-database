import { z } from "zod";
import { Types } from "mongoose";
import connectDB from "@/db/mongoose";
import { UserSettingsModel, UserSettingsDoc } from "@/db/schema";
import { open, seal } from "@/lib/server/secretBox";
import {
  AiSettingsMasked,
  AppearanceSettings,
  CARD_PREVIEW_MAX_DELAY,
  CARD_PREVIEW_MIN_DELAY,
  CardPreviewSettings,
  LegacyOpenEntityRef,
  PinnedEntityRef,
  PricingSettings,
  UserSettingsPayload
} from "@/types/UserSettings";
import { isSupportedCurrency } from "@/lib/pricing";
import { PRICE_SOURCE_IDS } from "@/lib/priceSources";
import { APP_THEME_IDS, AppTheme, DEFAULT_APP_THEME, normalizeAppTheme } from "@/lib/appThemes";

/** Default OpenAI-compatible endpoint used when the user leaves the base URL blank. */
export const DEFAULT_AI_BASE_URL = "https://api.openai.com/v1";

// ---------------------------------------------------------------------------
// Request-body schemas (zod)
// ---------------------------------------------------------------------------

export const cardPreviewSchema = z.strictObject({
  enabled: z.boolean(),
  size: z.enum(["small", "normal", "large"]),
  delayMs: z.number().int().min(CARD_PREVIEW_MIN_DELAY).max(CARD_PREVIEW_MAX_DELAY)
});

export const pinnedEntitiesSchema = z
  .array(
    z.strictObject({
      id: z.string().regex(/^[0-9a-f]{24}$/i, "must be an ObjectId string"),
      kind: z.enum(["collection", "deck"])
    })
  )
  .max(200);

export const pricingSchema = z.strictObject({
  currency: z
    .string()
    .refine(isSupportedCurrency, { message: "currency must be a supported ISO 4217 code" }),
  sources: z
    .array(z.strictObject({ id: z.enum(PRICE_SOURCE_IDS), enabled: z.boolean() }))
    .max(PRICE_SOURCE_IDS.length)
    .refine((list) => new Set(list.map((s) => s.id)).size === list.length, {
      message: "sources must not repeat a source"
    })
    .optional()
});

export const appearanceSchema = z.strictObject({
  theme: z.enum(APP_THEME_IDS)
});

/** Body of PATCH /api/settings — at least one section must be present. */
export const settingsPatchSchema = z
  .strictObject({
    cardPreview: cardPreviewSchema.optional(),
    pinnedEntities: pinnedEntitiesSchema.optional(),
    pricing: pricingSchema.optional(),
    appearance: appearanceSchema.optional()
  })
  .refine((value) => Object.values(value).some((section) => section !== undefined), {
    message: "Provide at least one settings section"
  });

/**
 * Body of PUT /api/settings/ai. `apiKey` semantics: omitted = keep the stored
 * key, "" = clear it, anything else = replace it. Empty baseUrl/model clear the
 * respective field (baseUrl then falls back to the OpenAI default).
 */
export const aiSettingsPutSchema = z.strictObject({
  baseUrl: z.union([z.literal(""), z.url()]).optional(),
  model: z.string().max(200).optional(),
  apiKey: z.string().max(500).optional()
});

// ---------------------------------------------------------------------------
// Persistence helpers
// ---------------------------------------------------------------------------

type LeanUserSettings = Omit<UserSettingsDoc, "owner"> & { owner: Types.ObjectId };

export async function getUserSettingsDoc(userId: string): Promise<LeanUserSettings | null> {
  return UserSettingsModel.findOne({ owner: new Types.ObjectId(userId) }).lean();
}

function maskAi(ai: UserSettingsDoc["ai"]): AiSettingsMasked | undefined {
  if (!ai) return undefined;
  return {
    baseUrl: ai.baseUrl,
    model: ai.model,
    hasApiKey: Boolean(ai.apiKeySealed),
    apiKeyHint: ai.apiKeySealed ? ai.apiKeyHint : undefined
  };
}

/** Project a settings doc to the client-facing shape (AI key masked). */
export function toClientSettings(doc: LeanUserSettings | null): UserSettingsPayload {
  if (!doc) return {};
  return {
    cardPreview: doc.cardPreview as CardPreviewSettings | undefined,
    pinnedEntities: doc.pinnedEntities as PinnedEntityRef[] | undefined,
    openEntities: doc.openEntities as LegacyOpenEntityRef[] | undefined,
    pricing: doc.pricing as PricingSettings | undefined,
    appearance: doc.appearance as AppearanceSettings | undefined,
    ai: maskAi(doc.ai)
  };
}

/**
 * The user's colour theme, for the root layout to render on `<html>` so the first frame is
 * already themed. Any failure reads as the default theme: a settings outage must not take
 * pages down with it.
 */
export async function getUserAppTheme(userId: string): Promise<AppTheme> {
  try {
    await connectDB();
    const doc = await UserSettingsModel.findOne(
      { owner: new Types.ObjectId(userId) },
      { "appearance.theme": 1 }
    ).lean<{ appearance?: { theme?: string } }>();
    return normalizeAppTheme(doc?.appearance?.theme);
  } catch (error) {
    console.error("Error reading the user's theme:", error);
    return DEFAULT_APP_THEME;
  }
}

export async function patchUserSettings(
  userId: string,
  patch: z.infer<typeof settingsPatchSchema>
): Promise<LeanUserSettings> {
  const $set: Record<string, unknown> = {};
  const $unset: Record<string, unknown> = {};
  if (patch.cardPreview !== undefined) $set.cardPreview = patch.cardPreview;
  if (patch.pinnedEntities !== undefined) {
    $set.pinnedEntities = patch.pinnedEntities;
    // The client migrates the legacy open list into the first pinned write, so
    // the legacy section is dead from here on.
    $unset.openEntities = "";
  }
  if (patch.pricing !== undefined) $set.pricing = patch.pricing;
  if (patch.appearance !== undefined) $set.appearance = patch.appearance;

  return UserSettingsModel.findOneAndUpdate(
    { owner: new Types.ObjectId(userId) },
    Object.keys($unset).length > 0 ? { $set, $unset } : { $set },
    { upsert: true, returnDocument: "after", setDefaultsOnInsert: true }
  ).lean() as Promise<LeanUserSettings>;
}

export async function putAiSettings(
  userId: string,
  input: z.infer<typeof aiSettingsPutSchema>
): Promise<LeanUserSettings> {
  const $set: Record<string, unknown> = {};
  const $unset: Record<string, unknown> = {};

  if (input.baseUrl !== undefined) {
    if (input.baseUrl === "") $unset["ai.baseUrl"] = "";
    else $set["ai.baseUrl"] = input.baseUrl;
  }
  if (input.model !== undefined) {
    if (input.model.trim() === "") $unset["ai.model"] = "";
    else $set["ai.model"] = input.model.trim();
  }
  if (input.apiKey !== undefined) {
    if (input.apiKey === "") {
      $unset["ai.apiKeySealed"] = "";
      $unset["ai.apiKeyHint"] = "";
    } else {
      $set["ai.apiKeySealed"] = seal(input.apiKey);
      $set["ai.apiKeyHint"] = `…${input.apiKey.slice(-4)}`;
    }
  }

  const update: Record<string, unknown> = {};
  if (Object.keys($set).length > 0) update.$set = $set;
  if (Object.keys($unset).length > 0) update.$unset = $unset;

  return UserSettingsModel.findOneAndUpdate({ owner: new Types.ObjectId(userId) }, update, {
    upsert: true,
    returnDocument: "after",
    setDefaultsOnInsert: true
  }).lean() as Promise<LeanUserSettings>;
}

// ---------------------------------------------------------------------------
// AI configuration
// ---------------------------------------------------------------------------

export interface AiConfig {
  baseUrl: string;
  model: string;
  apiKey: string;
}

/**
 * The user's effective AI configuration, or null when incomplete (no model or no
 * API key). The base URL defaults to the public OpenAI endpoint.
 */
export async function getAiConfig(userId: string): Promise<AiConfig | null> {
  const doc = await getUserSettingsDoc(userId);
  const ai = doc?.ai;
  if (!ai?.model || !ai.apiKeySealed) return null;
  return {
    baseUrl: ai.baseUrl || DEFAULT_AI_BASE_URL,
    model: ai.model,
    apiKey: open(ai.apiKeySealed)
  };
}

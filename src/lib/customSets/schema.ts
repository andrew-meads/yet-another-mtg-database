/**
 * The custom-set import file format ("yamtgd-custom-sets/1"): zod schemas plus
 * the cross-card checks a schema can't express. Client-safe so the import
 * dialog validates before uploading anything. Full reference:
 * docs/custom-sets.md.
 */
import { z } from "zod";
import type { ImportIssue } from "@/types/CustomSet";

export type { ImportIssue };

export const CUSTOM_SET_FORMAT = "yamtgd-custom-sets/1";

/** Scryfall's rarity values. */
export const RARITIES = ["common", "uncommon", "rare", "mythic", "special", "bonus"] as const;

/** Scryfall's `all_parts[].component` values. */
export const RELATED_COMPONENTS = ["token", "meld_part", "meld_result", "combo_piece"] as const;

/** Card fields an import file may set, besides the import-only `image` / `related`. */
export const SUPPORTED_CARD_FIELDS = [
  "id",
  "oracle_id",
  "set",
  "collector_number",
  "lang",
  "layout",
  "rarity",
  "name",
  "flavor_name",
  "mana_cost",
  "cmc",
  "type_line",
  "oracle_text",
  "flavor_text",
  "power",
  "toughness",
  "loyalty",
  "defense",
  "colors",
  "color_indicator",
  "color_identity",
  "keywords",
  "produced_mana",
  "attraction_lights",
  "border_color",
  "finishes",
  "illustration_id",
  "released_at",
  "card_faces",
  "image",
  "related"
] as const;

const FACE_FIELDS = [
  "name",
  "mana_cost",
  "type_line",
  "oracle_text",
  "flavor_text",
  "power",
  "toughness",
  "loyalty",
  "defense",
  "colors",
  "color_indicator",
  "layout",
  "oracle_id",
  "image"
] as const;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Lowercased set code: 2–8 letters/digits. */
export const setCodeSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9]{2,8}$/, "Set codes are 2–8 letters or digits");

/** Stats are strings in Scryfall data ("*", "1+*"); numbers are accepted and stringified. */
const statSchema = z.union([z.string(), z.number()]).transform((v) => String(v));
const colorLettersSchema = z.array(
  z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[WUBRGC]$/, "Colors are single letters: W, U, B, R, G (or C)")
);

const relatedRefSchema = z
  .strictObject({
    set: setCodeSchema.optional(),
    collector_number: z
      .union([z.string(), z.number()])
      .transform((v) => String(v))
      .optional(),
    id: z.string().regex(UUID_RE, "id must be a UUID").optional(),
    component: z.enum(RELATED_COMPONENTS)
  })
  .refine((r) => !!r.collector_number !== !!r.id, {
    message: "Give either a collector_number (a card in this file) or an id (an existing card)"
  });

export const customFaceSchema = z.looseObject({
  name: z.string().trim().min(1, "Every face needs a name"),
  mana_cost: z.string().optional(),
  type_line: z.string().trim().optional(),
  oracle_text: z.string().optional(),
  flavor_text: z.string().optional(),
  power: statSchema.optional(),
  toughness: statSchema.optional(),
  loyalty: statSchema.optional(),
  defense: statSchema.optional(),
  colors: colorLettersSchema.optional(),
  color_indicator: colorLettersSchema.optional(),
  layout: z.string().optional(),
  oracle_id: z.string().regex(UUID_RE, "oracle_id must be a UUID").optional(),
  /** Filename of this face's image, for double-sided layouts. */
  image: z.string().trim().min(1).optional()
});

export const customCardSchema = z.looseObject({
  id: z.string().regex(UUID_RE, "id must be a UUID").optional(),
  oracle_id: z.string().regex(UUID_RE, "oracle_id must be a UUID").optional(),
  set: setCodeSchema,
  collector_number: z
    .union([z.string(), z.number()])
    .transform((v) => String(v).trim())
    .pipe(z.string().min(1, "collector_number can't be empty")),
  lang: z.string().trim().toLowerCase().default("en"),
  layout: z.string().trim().toLowerCase().default("normal"),
  rarity: z.enum(RARITIES).default("common"),
  name: z.string().trim().min(1, "Every card needs a name"),
  flavor_name: z.string().optional(),
  mana_cost: z.string().optional(),
  cmc: z.number().nonnegative().optional(),
  type_line: z.string().trim().optional(),
  oracle_text: z.string().optional(),
  flavor_text: z.string().optional(),
  power: statSchema.optional(),
  toughness: statSchema.optional(),
  loyalty: statSchema.optional(),
  defense: statSchema.optional(),
  colors: colorLettersSchema.optional(),
  color_indicator: colorLettersSchema.optional(),
  color_identity: colorLettersSchema.optional(),
  keywords: z.array(z.string()).optional(),
  produced_mana: colorLettersSchema.optional(),
  attraction_lights: z.array(statSchema).optional(),
  border_color: z.string().default("black"),
  finishes: z
    .array(z.enum(["nonfoil", "foil", "etched"]))
    .min(1)
    .default(["nonfoil"]),
  illustration_id: z.string().optional(),
  released_at: z.string().regex(DATE_RE, "Dates are YYYY-MM-DD").optional(),
  card_faces: z.array(customFaceSchema).min(2, "card_faces needs at least two faces").optional(),
  /** Filename of the card's image (single image for every face). */
  image: z.string().trim().min(1).optional(),
  /** Links to other cards (meld parts, tokens, combo pieces); resolved into `all_parts`. */
  related: z.array(relatedRefSchema).optional()
});

export const customSetMetaSchema = z.strictObject({
  code: setCodeSchema,
  name: z.string().trim().min(1, "Every set needs a name"),
  released_at: z.string().regex(DATE_RE, "Dates are YYYY-MM-DD").optional(),
  /** Filename of an SVG set symbol. */
  icon: z.string().trim().min(1).optional()
});

export const customSetFileSchema = z.object({
  format: z.literal(CUSTOM_SET_FORMAT).optional(),
  sets: z.array(customSetMetaSchema).min(1, "Declare at least one set"),
  cards: z.array(customCardSchema)
});

export type CustomFaceInput = z.infer<typeof customFaceSchema>;
export type CustomCardInput = z.infer<typeof customCardSchema>;
export type CustomSetMetaInput = z.infer<typeof customSetMetaSchema>;
export type CustomSetFile = z.infer<typeof customSetFileSchema>;

export interface ValidatedImport {
  /** The parsed file with defaults applied; undefined when it failed to parse. */
  file?: CustomSetFile;
  errors: ImportIssue[];
  warnings: ImportIssue[];
}

/** "set #number" key used to identify a card within an import. */
export function cardKey(set: string, collectorNumber: string, lang = "en"): string {
  return `${set}#${collectorNumber}#${lang}`;
}

/** A readable label for a card's position in the file. */
function cardLabel(index: number, card: unknown): string {
  if (card && typeof card === "object") {
    const c = card as Record<string, unknown>;
    const parts = [c.set, c.collector_number ? `#${c.collector_number}` : undefined, c.name]
      .filter(Boolean)
      .join(" ");
    if (parts) return `cards[${index}] (${parts})`;
  }
  return `cards[${index}]`;
}

/** Turns a zod issue path into a readable location. */
function issuePath(raw: unknown, path: PropertyKey[]): string {
  if (path[0] === "cards" && typeof path[1] === "number") {
    const cards = (raw as { cards?: unknown[] })?.cards;
    const rest = path.slice(2).map((p) => (typeof p === "number" ? `[${p}]` : `.${String(p)}`));
    return cardLabel(path[1], cards?.[path[1]]) + rest.join("");
  }
  return (
    path.map((p, i) => (typeof p === "number" ? `[${p}]` : (i ? "." : "") + String(p))).join("") ||
    "(file)"
  );
}

/**
 * Validates a parsed import file: the zod schema (every issue, not just the
 * first) plus the cross-card rules — sets declared once, cards in a declared
 * set, no duplicate set+number+lang, a type line on every card or face,
 * resolvable in-file `related` refs, and image references. Unknown fields are
 * warnings (they are ignored on import).
 *
 * @param imageNames filenames that will be uploaded alongside the file, when
 *   known; missing images are errors and unused ones warnings.
 */
export function validateImportFile(raw: unknown, imageNames?: Iterable<string>): ValidatedImport {
  const errors: ImportIssue[] = [];
  const warnings: ImportIssue[] = [];

  const parsed = customSetFileSchema.safeParse(raw);
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      errors.push({ path: issuePath(raw, issue.path), message: issue.message });
    }
    return { errors, warnings };
  }
  const file = parsed.data;

  const setCodes = new Set<string>();
  file.sets.forEach((s, i) => {
    if (setCodes.has(s.code)) {
      errors.push({ path: `sets[${i}].code`, message: `Set "${s.code}" is declared twice` });
    }
    setCodes.add(s.code);
  });

  const keys = new Map<string, number>();
  const referencedImages = new Set<string>();
  file.sets.forEach((s) => s.icon && referencedImages.add(s.icon));

  file.cards.forEach((card, i) => {
    const label = cardLabel(i, card);
    if (!setCodes.has(card.set)) {
      errors.push({
        path: `${label}.set`,
        message: `Set "${card.set}" isn't declared in "sets"`
      });
    }
    const key = cardKey(card.set, card.collector_number, card.lang);
    if (keys.has(key)) {
      errors.push({
        path: `${label}.collector_number`,
        message: `Duplicate of cards[${keys.get(key)}]: ${card.set} #${card.collector_number} (${card.lang}) appears twice`
      });
    } else {
      keys.set(key, i);
    }

    const faces = card.card_faces ?? [];
    if (!card.type_line && (faces.length === 0 || faces.some((f) => !f.type_line))) {
      errors.push({
        path: `${label}.type_line`,
        message: "Give a type_line on the card, or on every face"
      });
    }

    const faceImages = faces.map((f) => f.image).filter(Boolean) as string[];
    if (faceImages.length > 0 && faceImages.length !== faces.length) {
      errors.push({
        path: `${label}.card_faces`,
        message: "When faces have their own images, every face needs one"
      });
    }
    if (faceImages.length > 0 && card.image) {
      warnings.push({
        path: `${label}.image`,
        message: "Ignored: the faces have their own images"
      });
    }
    const images = faceImages.length > 0 ? faceImages : card.image ? [card.image] : [];
    if (images.length === 0) {
      warnings.push({
        path: `${label}.image`,
        message: "No image: the card will show without art"
      });
    }
    images.forEach((img) => referencedImages.add(img));

    const unknown = Object.keys(card).filter(
      (k) => !(SUPPORTED_CARD_FIELDS as readonly string[]).includes(k)
    );
    if (unknown.length > 0) {
      warnings.push({ path: label, message: `Ignored unsupported fields: ${unknown.join(", ")}` });
    }
    faces.forEach((face, fi) => {
      const unknownFace = Object.keys(face).filter(
        (k) => !(FACE_FIELDS as readonly string[]).includes(k)
      );
      if (unknownFace.length > 0) {
        warnings.push({
          path: `${label}.card_faces[${fi}]`,
          message: `Ignored unsupported fields: ${unknownFace.join(", ")}`
        });
      }
    });
  });

  // In-file related refs must point at a card in the file (or itself, which is allowed).
  file.cards.forEach((card, i) => {
    (card.related ?? []).forEach((ref, ri) => {
      if (!ref.collector_number) return;
      const key = cardKey(ref.set ?? card.set, ref.collector_number, card.lang);
      if (!keys.has(key)) {
        errors.push({
          path: `${cardLabel(i, card)}.related[${ri}]`,
          message: `No card ${ref.set ?? card.set} #${ref.collector_number} in this file`
        });
      }
    });
  });

  if (imageNames) {
    const available = new Set(imageNames);
    for (const img of referencedImages) {
      if (!available.has(img)) {
        errors.push({ path: "images", message: `Missing image file "${img}"` });
      }
    }
    for (const img of available) {
      if (!referencedImages.has(img)) {
        warnings.push({ path: "images", message: `"${img}" isn't used by any card or set` });
      }
    }
  }

  return { file: errors.length === 0 ? file : undefined, errors, warnings };
}

/** Every image filename the file references (card images, face images, set icons). */
export function referencedImageNames(file: CustomSetFile): string[] {
  const names = new Set<string>();
  file.sets.forEach((s) => s.icon && names.add(s.icon));
  file.cards.forEach((c) => {
    const faceImages = (c.card_faces ?? []).map((f) => f.image).filter(Boolean) as string[];
    if (faceImages.length > 0) faceImages.forEach((n) => names.add(n));
    else if (c.image) names.add(c.image);
  });
  return [...names];
}

/** Set-icon filenames the file references (SVGs, stored separately from card images). */
export function iconImageNames(file: CustomSetFile): string[] {
  return file.sets.map((s) => s.icon).filter(Boolean) as string[];
}

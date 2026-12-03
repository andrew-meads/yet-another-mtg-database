/**
 * Pure derivations for custom-set cards: the Scryfall fields an import file
 * may leave out (cmc, colors, color_identity, produced_mana) computed from the
 * fields it does give. Client-safe. See docs/custom-sets.md.
 */

/** WUBRG order, the order Scryfall lists colors in. */
export const COLOR_ORDER = ["W", "U", "B", "R", "G"] as const;
export type ColorLetter = (typeof COLOR_ORDER)[number];

/** Layouts whose faces are separate cards on separate sides (each face has its own image). */
export const DOUBLE_SIDED_LAYOUTS = new Set([
  "transform",
  "modal_dfc",
  "reversible_card",
  "double_faced_token",
  "art_series",
  "battle"
]);

/** Layouts whose mana value is the sum of every face's cost (CR 709.4d for split cards). */
const SUMMED_COST_LAYOUTS = new Set(["split", "aftermath"]);

/** Every `{…}` symbol in a string, without the braces (e.g. "2", "U/P", "G/W"). */
export function parseSymbols(text: string | undefined | null): string[] {
  if (!text) return [];
  return [...text.matchAll(/\{([^{}]+)\}/g)].map((m) => m[1].trim().toUpperCase());
}

/**
 * Mana value of one symbol: numbers count as themselves, X/Y/Z as 0, half
 * symbols ({HW}, {½}) as 0.5, a hybrid takes its largest part ({2/W} = 2),
 * and anything else (colored, colorless, snow, Phyrexian, or a custom symbol
 * like {Purple}) counts as 1.
 */
export function symbolManaValue(symbol: string): number {
  const s = symbol.toUpperCase();
  if (/^\d+(\.\d+)?$/.test(s)) return Number(s);
  if (s === "X" || s === "Y" || s === "Z") return 0;
  if (s === "½" || (s.startsWith("H") && s.length === 2)) return 0.5;
  if (s === "∞") return 0;
  if (s.includes("/")) return Math.max(...s.split("/").map((part) => symbolManaValue(part)));
  return 1;
}

/** Total mana value of a mana-cost string. */
export function manaValue(manaCost: string | undefined | null): number {
  return parseSymbols(manaCost).reduce((sum, s) => sum + symbolManaValue(s), 0);
}

/** The colors a single symbol carries ({G/W} → G, W; {U/P} → U; {2} → none). */
function symbolColors(symbol: string): ColorLetter[] {
  return symbol
    .split("/")
    .filter((part): part is ColorLetter => (COLOR_ORDER as readonly string[]).includes(part));
}

/** Sorts and deduplicates color letters into WUBRG order. */
export function sortColors(colors: Iterable<string>): ColorLetter[] {
  const set = new Set([...colors].map((c) => c.toUpperCase()));
  return COLOR_ORDER.filter((c) => set.has(c));
}

/** The colors a mana cost makes a card (every colored part of every symbol). */
export function colorsFromManaCost(manaCost: string | undefined | null): ColorLetter[] {
  return sortColors(parseSymbols(manaCost).flatMap(symbolColors));
}

/**
 * A face's colors: its color indicator when it has one (CR 202.2e), otherwise
 * the colors of its mana cost.
 */
export function faceColors(face: {
  mana_cost?: string;
  color_indicator?: string[];
}): ColorLetter[] {
  if (face.color_indicator && face.color_indicator.length > 0) {
    return sortColors(face.color_indicator);
  }
  return colorsFromManaCost(face.mana_cost);
}

interface FaceLike {
  mana_cost?: string;
  color_indicator?: string[];
  oracle_text?: string;
}

/**
 * Color identity (CR 903.4): every color in the mana costs, color indicators,
 * and mana symbols in the rules text of every face. Symbols inside reminder
 * text are included too, matching Scryfall (a basic Forest is green).
 */
export function colorIdentity(card: FaceLike & { card_faces?: FaceLike[] }): ColorLetter[] {
  const parts: FaceLike[] = [card, ...(card.card_faces ?? [])];
  return sortColors(
    parts.flatMap((p) => [
      ...colorsFromManaCost(p.mana_cost),
      ...(p.color_indicator ?? []),
      ...parseSymbols(p.oracle_text).flatMap(symbolColors)
    ])
  );
}

/**
 * Mana value of a whole card. An explicit top-level mana cost wins for
 * single-faced cards; split/aftermath cards sum every face; every other
 * multi-face layout (adventure, flip, transform, MDFC, …) uses the front face.
 */
export function cardManaValue(card: {
  layout: string;
  mana_cost?: string;
  card_faces?: Array<{ mana_cost?: string }>;
}): number {
  const faces = card.card_faces ?? [];
  if (faces.length === 0) return manaValue(card.mana_cost);
  if (SUMMED_COST_LAYOUTS.has(card.layout)) {
    return faces.reduce((sum, f) => sum + manaValue(f.mana_cost), 0);
  }
  return manaValue(faces[0].mana_cost ?? card.mana_cost);
}

/**
 * The mana a card can produce, from its "Add …" clauses: every W/U/B/R/G/C
 * symbol in the clause, or all five colors for "mana of any color".
 */
export function producedMana(oracleTexts: Array<string | undefined>): string[] {
  const produced = new Set<string>();
  for (const text of oracleTexts) {
    if (!text) continue;
    for (const match of text.matchAll(/\badd\b([^.\n]*)/gi)) {
      const clause = match[1];
      for (const s of parseSymbols(clause)) {
        for (const part of s.split("/")) {
          if (["W", "U", "B", "R", "G", "C"].includes(part)) produced.add(part);
        }
      }
      if (/mana of any (one )?colou?r/i.test(clause)) COLOR_ORDER.forEach((c) => produced.add(c));
    }
  }
  return [...COLOR_ORDER, "C"].filter((c) => produced.has(c));
}

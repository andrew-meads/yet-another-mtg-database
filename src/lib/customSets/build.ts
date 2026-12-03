/**
 * Builds `cards` documents from a validated custom-set import file: applies
 * defaults, derives the fields the file left out, and resolves `related` refs
 * into symmetric `all_parts`. Pure — ids and image URLs are injected — so it is
 * shared by the API route, the CLI script, and unit tests.
 */
import { MtgCard } from "@/types/MtgCard";
import {
  cardManaValue,
  colorIdentity,
  faceColors,
  producedMana,
  sortColors,
  DOUBLE_SIDED_LAYOUTS
} from "./derive";
import { cardKey, CustomCardInput, CustomSetFile, RELATED_COMPONENTS } from "./schema";

type ImageUris = NonNullable<MtgCard["image_uris"]>;
type RelatedComponent = (typeof RELATED_COMPONENTS)[number];
type AllPart = NonNullable<MtgCard["all_parts"]>[number];

export interface BuildCardsOptions {
  /** Card id for a set + number + lang, when the file doesn't give one. */
  cardIdFor: (set: string, collectorNumber: string, lang: string) => string;
  /** Oracle id for a card name, when the file doesn't give one. */
  oracleIdFor: (name: string) => string;
  /** Stored image URLs for an image filename (undefined = no image available). */
  imageUrisFor: (filename: string) => ImageUris | undefined;
  /** Name/type of existing cards referenced by `related[].id`. */
  externalCards?: Map<string, { name: string; type_line: string }>;
  /** Fallback release date ("YYYY-MM-DD") when neither card nor set gives one. */
  today?: string;
}

function cardUri(id: string): string {
  return `/api/cards/${id}`;
}

/** The type line a card shows: its own, or every face's joined with " // ". */
function typeLineOf(card: CustomCardInput): string {
  if (card.type_line) return card.type_line;
  return (card.card_faces ?? []).map((f) => f.type_line ?? "").join(" // ");
}

/** Assigns `all_parts` for every card from the file's `related` refs. */
function resolveAllParts(
  file: CustomSetFile,
  ids: Map<string, string>,
  options: BuildCardsOptions
): Map<string, AllPart[]> {
  const byKey = new Map(file.cards.map((c) => [cardKey(c.set, c.collector_number, c.lang), c]));
  const partFor = (key: string, component: RelatedComponent): AllPart => {
    const c = byKey.get(key)!;
    const id = ids.get(key)!;
    return { id, component, name: c.name, type_line: typeLineOf(c), uri: cardUri(id) };
  };

  // Union-find over non-token in-file links: meld trios and combo pieces form groups.
  const parent = new Map<string, string>();
  const find = (k: string): string => {
    const p = parent.get(k) ?? k;
    if (p === k) return k;
    const root = find(p);
    parent.set(k, root);
    return root;
  };
  const union = (a: string, b: string) => parent.set(find(a), find(b));

  /** The role a card plays, as stated by refs that point at it. */
  const roleOf = new Map<string, RelatedComponent>();
  const extra = new Map<string, AllPart[]>();
  const addExtra = (key: string, part: AllPart) => {
    const list = extra.get(key) ?? [];
    list.push(part);
    extra.set(key, list);
  };

  for (const card of file.cards) {
    const key = cardKey(card.set, card.collector_number, card.lang);
    for (const ref of card.related ?? []) {
      if (ref.id) {
        const ext = options.externalCards?.get(ref.id);
        addExtra(key, {
          id: ref.id,
          component: ref.component,
          name: ext?.name ?? "Unknown card",
          type_line: ext?.type_line ?? "",
          uri: cardUri(ref.id)
        });
        continue;
      }
      const target = cardKey(ref.set ?? card.set, ref.collector_number!, card.lang);
      if (!byKey.has(target) || target === key) {
        if (target === key) roleOf.set(key, ref.component);
        continue;
      }
      roleOf.set(target, ref.component);
      if (ref.component === "token") {
        // Tokens link pairwise only, so two cards making the same token stay separate.
        addExtra(key, partFor(target, "token"));
        addExtra(target, { ...partFor(key, "combo_piece") });
      } else {
        union(key, target);
      }
    }
  }

  const groups = new Map<string, string[]>();
  for (const key of byKey.keys()) {
    const root = find(key);
    groups.set(root, [...(groups.get(root) ?? []), key]);
  }

  const result = new Map<string, AllPart[]>();
  for (const key of byKey.keys()) {
    const group = groups.get(find(key)) ?? [key];
    const parts: AllPart[] = [];
    if (group.length > 1) {
      group.forEach((m) => parts.push(partFor(m, roleOf.get(m) ?? "combo_piece")));
    }
    const extras = extra.get(key) ?? [];
    if (extras.length > 0) {
      if (parts.length === 0) parts.push(partFor(key, roleOf.get(key) ?? "combo_piece"));
      parts.push(...extras);
    }
    const seen = new Set<string>();
    const deduped = parts.filter((p) => !seen.has(p.id) && seen.add(p.id));
    if (deduped.length > 0) result.set(key, deduped);
  }
  return result;
}

/** Copies only the defined values of `src` (keeps documents sparse). */
function defined<T extends object>(src: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(src).filter(([, v]) => v !== undefined && !(Array.isArray(v) && v.length === 0))
  ) as Partial<T>;
}

/**
 * Builds one `cards` document per card in `file`, flagged `custom: true`.
 * Every field the file gives wins; the rest are defaulted or derived.
 */
export function buildCardDocuments(file: CustomSetFile, options: BuildCardsOptions): MtgCard[] {
  const sets = new Map(file.sets.map((s) => [s.code, s]));
  const today = options.today ?? new Date().toISOString().slice(0, 10);

  const ids = new Map<string, string>();
  for (const c of file.cards) {
    const key = cardKey(c.set, c.collector_number, c.lang);
    ids.set(key, c.id ?? options.cardIdFor(c.set, c.collector_number, c.lang));
  }
  const allParts = resolveAllParts(file, ids, options);

  return file.cards.map((card) => {
    const key = cardKey(card.set, card.collector_number, card.lang);
    const set = sets.get(card.set)!;
    const inputFaces = card.card_faces ?? [];
    const perFaceImages =
      inputFaces.length > 0 && inputFaces.every((f) => !!f.image) ? true : false;

    const faces = inputFaces.map((f) =>
      defined({
        name: f.name,
        mana_cost: f.mana_cost,
        type_line: f.type_line,
        oracle_text: f.oracle_text ?? "",
        flavor_text: f.flavor_text,
        power: f.power,
        toughness: f.toughness,
        loyalty: f.loyalty,
        defense: f.defense,
        colors: f.colors ? sortColors(f.colors) : faceColors(f),
        color_indicator: f.color_indicator ? sortColors(f.color_indicator) : undefined,
        layout: f.layout,
        oracle_id: f.oracle_id,
        image_uris: perFaceImages ? options.imageUrisFor(f.image!) : undefined
      })
    ) as NonNullable<MtgCard["card_faces"]>;

    const topColors = card.colors
      ? sortColors(card.colors)
      : sortColors([
          ...(inputFaces.length === 0 || card.mana_cost || card.color_indicator
            ? faceColors(card)
            : []),
          ...faces.flatMap((f) => f.colors ?? [])
        ]);
    const identity = card.color_identity
      ? sortColors(card.color_identity)
      : colorIdentity({ ...card, card_faces: inputFaces });
    const produced: string[] = card.produced_mana
      ? [...sortColors(card.produced_mana), ...(card.produced_mana.includes("C") ? ["C"] : [])]
      : producedMana([card.oracle_text, ...inputFaces.map((f) => f.oracle_text)]);

    const imageUris = perFaceImages
      ? undefined
      : card.image
        ? options.imageUrisFor(card.image)
        : undefined;
    const hasImage = !!imageUris || faces.some((f) => !!f.image_uris);

    const doc = defined({
      id: ids.get(key)!,
      lang: card.lang,
      layout: card.layout,
      oracle_id: card.oracle_id ?? options.oracleIdFor(card.name),
      all_parts: allParts.get(key),
      card_faces: faces.length > 0 ? faces : undefined,
      cmc: card.cmc ?? cardManaValue({ ...card, card_faces: inputFaces }),
      colors: topColors,
      color_indicator: card.color_indicator ? sortColors(card.color_indicator) : undefined,
      color_identity: identity,
      keywords: card.keywords,
      loyalty: card.loyalty,
      defense: card.defense,
      mana_cost: card.mana_cost,
      name: card.name,
      oracle_text: card.oracle_text ?? (faces.length === 0 ? "" : undefined),
      power: card.power,
      produced_mana: produced,
      toughness: card.toughness,
      type_line: typeLineOf(card),
      attraction_lights: card.attraction_lights,
      border_color: card.border_color,
      collector_number: card.collector_number,
      finishes: card.finishes,
      flavor_name: card.flavor_name,
      flavor_text: card.flavor_text,
      illustration_id: card.illustration_id,
      image_status: hasImage ? "highres_scan" : "missing",
      image_uris: imageUris,
      rarity: card.rarity,
      set_name: set.name,
      set: card.set,
      released_at: card.released_at ?? set.released_at ?? today,
      custom: true
    }) as MtgCard;
    // Arrays the derivations may legitimately leave empty (colorless) must still be present.
    doc.colors = topColors;
    doc.color_identity = identity;
    doc.cmc = doc.cmc ?? 0;
    return doc;
  });
}

/** Whether a layout gives each face its own image (used by the import UI's hints). */
export function layoutHasFaceImages(layout: string): boolean {
  return DOUBLE_SIDED_LAYOUTS.has(layout);
}

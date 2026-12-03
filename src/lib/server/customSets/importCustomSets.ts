/**
 * Custom-set import, shared by `POST /api/custom-sets/import` and the
 * `import-custom-sets` script. `planImport` is the dry run (validation plus a
 * diff against what's stored); `applyImport` writes it. See
 * docs/custom-sets.md.
 */
import { Types } from "mongoose";
import { CardData, CustomSetModel, PhysicalCardModel, SetSvgModel } from "@/db/schema";
import { buildCardDocuments } from "@/lib/customSets/build";
import { CustomSetFile, iconImageNames, validateImportFile } from "@/lib/customSets/schema";
import { scryfallFetch } from "@/lib/scryfall";
import { MtgCard } from "@/types/MtgCard";
import { ImportPlan, PlannedCard } from "@/types/CustomSet";
import { customCardId, customOracleId } from "./ids";
import {
  cleanupStagedUploads,
  commitUploads,
  deleteUnreferencedImages,
  fileIdsFromCard,
  imageUrisForUpload
} from "./customImages";
import { InvalidSetIconError, monogramSetIcon, sanitizeSetIcon } from "./setIcon";

export interface PlanOptions {
  /** The importing user (Mongo id string). */
  ownerId: string;
  /** Filenames of the card images and set icons that come with the file. */
  fileNames?: Iterable<string>;
  /** Ask Scryfall whether a new set's code is taken (default: when SCRYFALL_API_BASE_URL is set). */
  checkScryfall?: boolean;
}

/** HTTP-flavoured failure for the custom-set routes. */
export class CustomSetError extends Error {
  constructor(
    public status: number,
    message: string
  ) {
    super(message);
  }
}

function summary(card: Pick<MtgCard, "id" | "set" | "collector_number" | "name">): PlannedCard {
  return { id: card.id, set: card.set, collector_number: card.collector_number, name: card.name };
}

function byCollectorNumber(a: PlannedCard, b: PlannedCard): number {
  return (
    a.set.localeCompare(b.set) ||
    a.collector_number.localeCompare(b.collector_number, undefined, { numeric: true })
  );
}

/** Asks Scryfall whether a set code exists. undefined = couldn't tell (network/API failure). */
async function scryfallSetName(code: string): Promise<string | null | undefined> {
  try {
    const res = await scryfallFetch(`${process.env.SCRYFALL_API_BASE_URL}/sets/${code}`);
    if (res.status === 404) return null;
    if (!res.ok) return undefined;
    const body = (await res.json()) as { name?: string };
    return body.name ?? code;
  } catch {
    return undefined;
  }
}

interface PlanResult {
  plan: ImportPlan;
  file?: CustomSetFile;
  externalCards: Map<string, { name: string; type_line: string }>;
  existing: MtgCard[];
}

async function plan(raw: unknown, options: PlanOptions): Promise<PlanResult> {
  const validated = validateImportFile(raw, options.fileNames);
  const result: ImportPlan = {
    sets: [],
    added: [],
    updated: [],
    removed: [],
    errors: [...validated.errors],
    warnings: [...validated.warnings]
  };
  const externalCards = new Map<string, { name: string; type_line: string }>();
  const file = validated.file;
  if (!file) return { plan: result, externalCards, existing: [] };

  const codes = file.sets.map((s) => s.code);
  const checkScryfall = options.checkScryfall ?? !!process.env.SCRYFALL_API_BASE_URL;

  // Sets: ownership, collisions with Scryfall card data, and (for new codes) Scryfall itself.
  const storedSets = await CustomSetModel.find({ code: { $in: codes } }).lean();
  for (const meta of file.sets) {
    const stored = storedSets.find((s) => s.code === meta.code);
    result.sets.push({ code: meta.code, name: meta.name, status: stored ? "updated" : "new" });
    if (stored && stored.owner.toString() !== options.ownerId) {
      result.errors.push({
        path: `sets (${meta.code})`,
        message: `Set "${meta.code}" was imported by another user; only they can re-import it`
      });
    }
    if (await CardData.exists({ set: meta.code, custom: { $ne: true } })) {
      result.errors.push({
        path: `sets (${meta.code})`,
        message: `"${meta.code}" is a Scryfall set code already in the database; pick another code`
      });
    } else if (!stored && checkScryfall) {
      const scryfallName = await scryfallSetName(meta.code);
      if (scryfallName) {
        result.errors.push({
          path: `sets (${meta.code})`,
          message: `Scryfall already has a set "${meta.code}" (${scryfallName}); pick another code so a future Scryfall import can't collide`
        });
      } else if (scryfallName === undefined) {
        result.warnings.push({
          path: `sets (${meta.code})`,
          message: `Couldn't ask Scryfall whether "${meta.code}" is taken`
        });
      }
    }
  }

  // Existing cards referenced by `related[].id`.
  const externalIds = [
    ...new Set(file.cards.flatMap((c) => (c.related ?? []).map((r) => r.id).filter(Boolean)))
  ] as string[];
  if (externalIds.length > 0) {
    const found = await CardData.find(
      { id: { $in: externalIds } },
      { _id: 0, id: 1, name: 1, type_line: 1 }
    ).lean();
    found.forEach((c) => externalCards.set(c.id, { name: c.name, type_line: c.type_line }));
    externalIds
      .filter((id) => !externalCards.has(id))
      .forEach((id) =>
        result.errors.push({ path: "related", message: `No card with id ${id} in the database` })
      );
  }

  // Diff against the custom cards already stored for these sets.
  const docs = buildCardDocuments(file, {
    cardIdFor: customCardId,
    oracleIdFor: customOracleId,
    imageUrisFor: () => undefined,
    externalCards
  });
  const existing = (await CardData.find({ custom: true, set: { $in: codes } }).lean()) as MtgCard[];
  const existingIds = new Set(existing.map((c) => c.id));
  const newIds = new Set(docs.map((d) => d.id));

  const clashing = await CardData.find(
    {
      id: { $in: [...newIds] },
      $or: [{ custom: { $ne: true } }, { set: { $nin: codes } }]
    },
    { _id: 0, id: 1, set: 1, name: 1 }
  ).lean();
  clashing.forEach((c) =>
    result.errors.push({
      path: "cards",
      message: `Card id ${c.id} already belongs to ${c.name} (${c.set}); remove the explicit id`
    })
  );

  for (const doc of docs) {
    (existingIds.has(doc.id) ? result.updated : result.added).push(summary(doc));
  }
  result.removed = existing.filter((c) => !newIds.has(c.id)).map(summary);

  if (result.removed.length > 0) {
    const counts = await PhysicalCardModel.aggregate<{ _id: string; n: number }>([
      { $match: { cardId: { $in: result.removed.map((c) => c.id) } } },
      { $group: { _id: "$cardId", n: { $sum: 1 } } }
    ]);
    for (const { _id, n } of counts) {
      const card = result.removed.find((c) => c.id === _id)!;
      result.errors.push({
        path: `${card.set} #${card.collector_number} ${card.name}`,
        message: `Isn't in the file any more, but ${n} ${n === 1 ? "copy is" : "copies are"} in collections or decks; remove ${n === 1 ? "it" : "them"} first or keep the card`
      });
    }
  }

  result.added.sort(byCollectorNumber);
  result.updated.sort(byCollectorNumber);
  result.removed.sort(byCollectorNumber);
  return { plan: result, file, externalCards, existing };
}

/** Dry run: validates the file and diffs it against the stored custom cards. Writes nothing. */
export async function planImport(raw: unknown, options: PlanOptions): Promise<ImportPlan> {
  return (await plan(raw, options)).plan;
}

export interface ApplyOptions extends Omit<PlanOptions, "fileNames"> {
  /** Card image filename → uploadId from `storeCustomImage`. */
  images: Record<string, string>;
  /** Set icon filename → SVG text. */
  icons?: Record<string, string>;
}

export interface ApplyResult {
  plan: ImportPlan;
  applied: boolean;
}

/**
 * Validates, then writes an import: upserts the set documents, upserts every
 * card by id, deletes cards dropped from the file (only ones without physical
 * copies — the plan refuses otherwise), commits the uploads, removes images
 * nothing references any more, and stores set icons. There are no
 * transactions; each step is idempotent, so re-running a failed import
 * finishes it.
 */
export async function applyImport(raw: unknown, options: ApplyOptions): Promise<ApplyResult> {
  const icons = options.icons ?? {};
  const fileNames = [...Object.keys(options.images), ...Object.keys(icons)];
  const {
    plan: result,
    file,
    externalCards,
    existing
  } = await plan(raw, {
    ...options,
    fileNames
  });
  if (!file || result.errors.length > 0) return { plan: result, applied: false };

  // Resolve every uploaded image to its stored URLs before writing anything.
  const iconNames = new Set(iconImageNames(file));
  const urisByName = new Map<string, NonNullable<MtgCard["image_uris"]>>();
  for (const [name, uploadId] of Object.entries(options.images)) {
    if (iconNames.has(name)) continue;
    const uris = await imageUrisForUpload(uploadId);
    if (!uris) {
      result.errors.push({
        path: "images",
        message: `The upload for "${name}" has expired; upload the images again`
      });
    } else {
      urisByName.set(name, uris);
    }
  }
  const sanitizedIcons = new Map<string, string>();
  for (const meta of file.sets) {
    if (!meta.icon) continue;
    try {
      sanitizedIcons.set(meta.code, sanitizeSetIcon(icons[meta.icon] ?? ""));
    } catch (e) {
      if (!(e instanceof InvalidSetIconError)) throw e;
      result.errors.push({ path: `sets (${meta.code}).icon`, message: e.message });
    }
  }
  if (result.errors.length > 0) return { plan: result, applied: false };

  const docs = buildCardDocuments(file, {
    cardIdFor: customCardId,
    oracleIdFor: customOracleId,
    imageUrisFor: (name) => urisByName.get(name),
    externalCards
  });

  const owner = new Types.ObjectId(options.ownerId);
  for (const meta of file.sets) {
    await CustomSetModel.findOneAndUpdate(
      { code: meta.code },
      {
        $set: {
          name: meta.name,
          released_at: meta.released_at ?? new Date().toISOString().slice(0, 10),
          card_count: docs.filter((d) => d.set === meta.code).length
        },
        $setOnInsert: { owner }
      },
      { upsert: true }
    );
  }

  if (docs.length > 0) {
    await CardData.bulkWrite(
      docs.map((doc) => ({
        replaceOne: { filter: { id: doc.id }, replacement: doc, upsert: true }
      }))
    );
  }
  if (result.removed.length > 0) {
    await CardData.deleteMany({ custom: true, id: { $in: result.removed.map((c) => c.id) } });
  }

  await commitUploads([...new Set(Object.values(options.images))]);
  const before = existing.flatMap(fileIdsFromCard);
  await deleteUnreferencedImages(before);
  await cleanupStagedUploads();

  for (const meta of file.sets) {
    const icon = sanitizedIcons.get(meta.code);
    if (icon) {
      await SetSvgModel.findOneAndUpdate(
        { setCode: meta.code },
        { svgContent: icon },
        { upsert: true }
      );
    } else if (!(await SetSvgModel.exists({ setCode: meta.code }))) {
      await SetSvgModel.create({ setCode: meta.code, svgContent: monogramSetIcon(meta.code) });
    }
  }

  return { plan: result, applied: true };
}

/**
 * Deletes a custom set: its cards, images, icon and metadata. Only the owner
 * may, and only while no physical copy references any of its cards.
 */
export async function deleteCustomSet(code: string, ownerId: string): Promise<{ cards: number }> {
  const set = await CustomSetModel.findOne({ code: code.toLowerCase() }).lean();
  if (!set) throw new CustomSetError(404, "Custom set not found");
  if (set.owner.toString() !== ownerId) {
    throw new CustomSetError(403, "Only the user who imported this set can delete it");
  }
  const cards = (await CardData.find(
    { custom: true, set: set.code },
    { _id: 0, id: 1, image_uris: 1, "card_faces.image_uris": 1 }
  ).lean()) as MtgCard[];
  const copies = await PhysicalCardModel.countDocuments({
    cardId: { $in: cards.map((c) => c.id) }
  });
  if (copies > 0) {
    throw new CustomSetError(
      409,
      `${copies} ${copies === 1 ? "copy" : "copies"} of this set's cards ${copies === 1 ? "is" : "are"} in collections or decks; remove ${copies === 1 ? "it" : "them"} first`
    );
  }
  await CardData.deleteMany({ custom: true, set: set.code });
  await deleteUnreferencedImages(cards.flatMap(fileIdsFromCard));
  await SetSvgModel.deleteOne({ setCode: set.code });
  await CustomSetModel.deleteOne({ code: set.code });
  return { cards: cards.length };
}

/** Whether a set code belongs to a custom set (custom sets never hit Scryfall). */
export async function isCustomSetCode(code: string): Promise<boolean> {
  return !!(await CustomSetModel.exists({ code: code.toLowerCase() }));
}

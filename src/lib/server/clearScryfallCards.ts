import { CardData, CustomSetModel } from "@/db/schema";

/**
 * Deletes every Scryfall card document (`init-db --clear`). Custom-set cards
 * (`custom: true`) are user data and always survive — see docs/custom-sets.md.
 * Returns how many cards were deleted.
 */
export async function clearScryfallCards(): Promise<number> {
  const { deletedCount } = await CardData.deleteMany({ custom: { $ne: true } });
  return deletedCount;
}

/** Codes of every custom set, so a Scryfall import can warn about a colliding code. */
export async function customSetCodes(): Promise<Set<string>> {
  return new Set((await CustomSetModel.find({}, { code: 1 }).lean()).map((s) => s.code));
}

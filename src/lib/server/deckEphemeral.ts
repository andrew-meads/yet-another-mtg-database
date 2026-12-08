import { z } from "zod";
import { Types } from "mongoose";
import { DeckModel, PhysicalCardModel } from "@/db/schema";
import { objectIdString } from "./deckArrange";

/** Body of POST /api/decks/[id]/cards/ephemeralize. */
export const ephemeralizeDeckCardSchema = z.strictObject({
  physicalCardId: objectIdString
});

export type EphemeralizeResult =
  | { ok: true; ephemeralCardId: string }
  | {
      ok: false;
      reason: "deck-not-found" | "card-not-found" | "not-in-deck" | "already-ephemeral";
    };

/**
 * Swaps a real (collection-backed) card in a deck for an ephemeral stand-in: a new
 * deck-only copy of the same printing that keeps the real copy's finish, condition,
 * notes, tags and stored price, and takes its exact place in the arrangement. The real
 * copy stays in its collection, no longer assigned to a deck.
 *
 * Write order (no transactions): the back-refs first (create the ephemeral copy
 * pointing at the deck, then clear the real copy's deck), then one atomic positional
 * swap of the ids in the deck arrays. If the swap never lands, the deck load's
 * reconciliation appends the ephemeral copy, so nothing is lost.
 */
export async function ephemeralizeDeckCard(
  userId: string,
  deckId: string,
  physicalCardId: string
): Promise<EphemeralizeResult> {
  if (!Types.ObjectId.isValid(deckId)) return { ok: false, reason: "deck-not-found" };
  const deck = await DeckModel.exists({ _id: deckId, owner: userId });
  if (!deck) return { ok: false, reason: "deck-not-found" };

  const real = await PhysicalCardModel.findOne({ _id: physicalCardId, owner: userId }).lean();
  if (!real) return { ok: false, reason: "card-not-found" };
  if (String(real.deckId ?? "") !== deckId) return { ok: false, reason: "not-in-deck" };
  if (!real.collectionId) return { ok: false, reason: "already-ephemeral" };

  // (1) back-refs: the stand-in joins the deck, the real copy leaves it.
  const ephemeral = await PhysicalCardModel.create({
    owner: real.owner,
    cardId: real.cardId,
    collectionId: null,
    deckId: real.deckId,
    // Sparse fields stay absent when the real copy has none.
    ...(real.notes !== undefined ? { notes: real.notes } : {}),
    ...(real.tags?.length ? { tags: [...real.tags] } : {}),
    ...(real.finish ? { finish: real.finish } : {}),
    ...(real.condition ? { condition: real.condition } : {}),
    ...(real.price ? { price: real.price } : {})
  });
  await PhysicalCardModel.updateOne({ _id: real._id, owner: userId }, { $set: { deckId: null } });

  // (2) arrays: replace the real id with the stand-in wherever it sits.
  await DeckModel.updateOne(
    { _id: deckId, owner: userId },
    { $set: { "sections.$[].columns.$[].cards.$[card]": ephemeral._id } },
    { arrayFilters: [{ card: real._id }] }
  );

  return { ok: true, ephemeralCardId: String(ephemeral._id) };
}

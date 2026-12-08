"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { invalidateCardMembership } from "./invalidate";

export interface EphemeralizeDeckCardRequest {
  deckId: string;
  /** The real (collection-backed) copy to swap for an ephemeral one. */
  physicalCardId: string;
}

async function ephemeralizeDeckCard({ deckId, physicalCardId }: EphemeralizeDeckCardRequest) {
  const res = await fetch(`/api/decks/${deckId}/cards/ephemeralize`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ physicalCardId })
  });
  if (!res.ok) {
    const error = await res.json().catch(() => ({ error: "Failed to make card ephemeral" }));
    throw new Error(error.error || "Failed to make card ephemeral");
  }
  return res.json() as Promise<{ ephemeralCardId: string }>;
}

/**
 * Swap a real card in a deck for an ephemeral copy in the same spot; the real copy stays
 * in its collection, no longer in the deck.
 */
export function useEphemeralizeDeckCard() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ephemeralizeDeckCard,
    onSuccess: () => invalidateCardMembership(queryClient)
  });
}

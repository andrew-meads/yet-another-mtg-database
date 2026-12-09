"use client";

import { createContext, useContext } from "react";

/** Deck-level actions a single card's right-click menu can trigger. */
export interface DeckCardActions {
  /**
   * Opens the picker for replacing one ephemeral card with a real copy already in
   * the active collection. Absent outside a deck page.
   */
  pickExistingCard?: (ephemeralId: string) => void;
}

const DeckCardActionsContext = createContext<DeckCardActions>({});

export const DeckCardActionsProvider = DeckCardActionsContext.Provider;

/** The deck page's per-card actions (empty outside a {@link DeckCardActionsProvider}). */
export function useDeckCardActions(): DeckCardActions {
  return useContext(DeckCardActionsContext);
}

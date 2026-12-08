"use client";

import { createContext, useContext, useMemo } from "react";
import { DeckSection, DeckSectionKind } from "@/types/Deck";
import { effectiveSectionKind } from "@/lib/deckUtils";

/** A deck section a card can be moved to from its right-click menu. */
export interface DeckSectionTarget {
  sectionId: string;
  name: string;
  kind: DeckSectionKind;
  /** Moved cards go to the bottom of this column; absent when the section has none. */
  lastColumnId?: string;
}

const DeckSectionTargetsContext = createContext<DeckSectionTarget[]>([]);

/** Lists the deck's sections (in display order) for the cards' "Move to section" menus. */
export function DeckSectionTargetsProvider({
  sections,
  children
}: {
  sections: DeckSection[];
  children: React.ReactNode;
}) {
  const targets = useMemo(
    () =>
      sections.map((s) => ({
        sectionId: s._id,
        name: s.name,
        kind: effectiveSectionKind(s.kind),
        lastColumnId: s.columns.at(-1)?._id
      })),
    [sections]
  );
  return (
    <DeckSectionTargetsContext.Provider value={targets}>
      {children}
    </DeckSectionTargetsContext.Provider>
  );
}

/** The deck's sections as move targets (empty outside a {@link DeckSectionTargetsProvider}). */
export function useDeckSectionTargets(): DeckSectionTarget[] {
  return useContext(DeckSectionTargetsContext);
}

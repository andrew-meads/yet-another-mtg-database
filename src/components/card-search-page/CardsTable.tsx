"use client";

import { Table, TableBody, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { MtgCard, SlimMtgCard } from "@/types/MtgCard";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useCardSelection } from "@/context/CardSelectionContext";
import { useCardPreviewSettings } from "@/context/SettingsContext";
import { quoteForCard, useCardPriceQuotes } from "@/hooks/react-query/useCardPriceQuotes";
import { useOpenEntitiesContext } from "@/context/OpenEntitiesContext";
import { useCreatePhysicalCard } from "@/hooks/react-query/useCreatePhysicalCard";
import { useAddCardToActiveDeck } from "@/hooks/useAddCardToActiveDeck";
import { useSearchAddMeta } from "@/context/SearchAddMetaContext";
import CardPopup from "@/components/CardPopup";
import CardsTableRow from "@/components/card-search-page/CardsTableRow";
import NoughtyEasterEgg from "@/components/NoughtyEasterEgg";
import { isNoughtyQuery } from "@/lib/easterEggs";
import { usePersistentScroll } from "@/hooks/usePersistentScroll";

/**
 * Props for the CardsTable component
 */
export interface CardsTableProps {
  /** Array of MTG cards to display */
  cards: MtgCard[];
  /** Whether the table is currently loading data */
  isLoading?: boolean;
  /** Error object if loading failed */
  error?: Error | null;
  /** Optional maximum height for the table container */
  maxHeight?: string;
  /** Optional callback when a card is clicked. If not provided, uses CardSelectionContext */
  onCardClicked?: (card: MtgCard) => void;
  /**
   * The raw search text behind `cards` (without default filters). Only used to
   * decide whether an empty result should reveal the mascot easter egg.
   */
  query?: string;
  /**
   * sessionStorage key to remember the table's scroll position under, so it is
   * restored when the table is shown again. Omit to not remember it.
   */
  scrollStorageKey?: string;
  /**
   * Identifies the results shown (e.g. search + page number). The table scrolls back
   * to the top whenever it changes, and only restores a position saved for the same key.
   */
  scrollResetKey?: string;
}

/**
 * Main table component for displaying a list of MTG cards
 *
 * Features:
 * - Sticky header for easy column reference while scrolling
 * - Card selection via click (integrates with CardSelectionContext)
 * - Keyboard navigation with arrow keys (up/down)
 * - Auto-scroll to keep selected card visible during keyboard navigation
 * - Drag and drop support for adding cards to collections
 * - Hover preview popup after 500ms delay
 * - Loading and error states
 * - Optional scroll memory (`scrollStorageKey`) and scroll-to-top (`scrollResetKey`)
 */
export default function CardsTable({
  cards,
  isLoading,
  error,
  maxHeight,
  onCardClicked,
  query,
  scrollStorageKey,
  scrollResetKey
}: CardsTableProps) {
  // === EARLY RETURNS FOR SPECIAL STATES ===
  if (error) {
    return (
      <div className="border-destructive bg-destructive/10 text-destructive rounded-md border p-4">
        <p className="font-semibold">Error loading cards</p>
        <p className="text-sm">{error.message}</p>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="bg-muted/50 text-muted-foreground rounded-md border p-8 text-center">
        Loading cards...
      </div>
    );
  }

  if (!cards || cards.length === 0) {
    if (isNoughtyQuery(query)) return <NoughtyEasterEgg />;
    return (
      <div className="bg-muted/50 text-muted-foreground rounded-md border p-8 text-center">
        No cards found
      </div>
    );
  }

  return (
    <InternalCardsTable
      cards={cards}
      maxHeight={maxHeight}
      onCardClicked={onCardClicked}
      scrollStorageKey={scrollStorageKey}
      scrollResetKey={scrollResetKey}
    />
  );
}

/**
 * Props for InternalCardsTable component
 */
interface InternalCardsTableProps {
  /** Array of MTG cards to display (guaranteed non-empty) */
  cards: MtgCard[];
  /** Optional maximum height for the table container */
  maxHeight?: string;
  /** Optional callback when a card is clicked. If not provided, uses CardSelectionContext */
  onCardClicked?: (card: MtgCard) => void;
  scrollStorageKey?: string;
  scrollResetKey?: string;
}

/**
 * Internal table component that handles the actual rendering and logic
 * Separated from CardsTable to avoid violating Rules of Hooks with early returns
 */
function InternalCardsTable({
  cards,
  maxHeight,
  onCardClicked,
  scrollStorageKey,
  scrollResetKey
}: InternalCardsTableProps) {
  // === STATE MANAGEMENT ===

  // Hover preview popup: tracks which card is being hovered and mouse position
  const [hovered, setHovered] = useState<{ card: MtgCard; pos: { x: number; y: number } } | null>(
    null
  );

  // Track if any row is currently being dragged (to hide hover popup)
  const [isAnyRowDragging, setIsAnyRowDragging] = useState(false);

  // === CONTEXT ===

  // Get active collection and pinned collections from context
  const { activeCollection, pinnedEntities } = useOpenEntitiesContext();
  const openCollections = useMemo(
    () => pinnedEntities.filter((e) => e.kind === "collection"),
    [pinnedEntities]
  );

  // Mutation to add a physical card to a collection
  const { mutate: createPhysicalCard } = useCreatePhysicalCard();

  // Adds a card to the active deck (or a specific deck), creating the copy in the
  // active collection first — same semantics as dragging a search result onto a deck.
  const addToDeck = useAddCardToActiveDeck();

  // Notes/tags/finish/condition to apply when adding cards from the search page
  const { createFields } = useSearchAddMeta();

  // User-configurable hover preview settings (enabled / size / delay)
  const { cardPreview } = useCardPreviewSettings();

  // Price quotes for every visible card (served from the card documents, refreshed
  // server-side when older than a day). Rows fall back to the prices the search
  // result itself carried until the quotes land.
  const cardIds = useMemo(() => cards.map((c) => c.id), [cards]);
  const { quotes } = useCardPriceQuotes(cardIds);

  // === REFS ===

  // Track last mouse position for hover popup positioning
  const lastMousePosRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  // Timer for delayed hover popup display (500ms)
  const showTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Reference to the table container for keyboard focus detection
  const tableRef = useRef<HTMLDivElement>(null);

  // The table's own scroll container (the sticky-header table scrolls internally)
  const scrollRef = useRef<HTMLDivElement>(null);
  usePersistentScroll(scrollRef, {
    storageKey: scrollStorageKey,
    ready: true, // only rendered once there are cards to show
    resetKey: scrollResetKey
  });

  // Map of card IDs to row refs for scroll-into-view functionality
  const rowRefsRef = useRef<Map<string, React.RefObject<HTMLTableRowElement | null>>>(new Map());

  // === HELPER FUNCTIONS ===

  /**
   * Get or create a ref for a specific card row
   * Used for keyboard navigation scroll behavior
   */
  const getRowRef = (cardId: string) => {
    if (!rowRefsRef.current.has(cardId)) {
      rowRefsRef.current.set(cardId, { current: null });
    }
    return rowRefsRef.current.get(cardId)!;
  };

  // === SELECTION CONTEXT ===

  // Get selected card state from context. Falls back to noop if provider not present.
  const { selectedCard, setSelectedCard } = useCardSelection();

  // Use provided click handler or default to setting selection context
  const clickHandler = onCardClicked ?? ((card: MtgCard) => setSelectedCard(card));

  /**
   * Handle add to collection button click
   */
  const handleAddToCollection = useCallback(
    (card: SlimMtgCard, collectionId?: string) => {
      // Determine target collection
      let targetCollection;

      if (collectionId === undefined) {
        // Use active collection if no specific collection ID provided
        targetCollection = activeCollection;
      } else {
        // Find collection in pinned collections by ID
        targetCollection = openCollections.find((c) => c._id === collectionId);
      }

      // Return early if no valid collection found
      if (!targetCollection) return;

      // Add card to collection, carrying any notes/tags/finish/condition set in the search UI
      createPhysicalCard({ cardId: card.id, collectionId: targetCollection._id, ...createFields });
    },
    [activeCollection, openCollections, createPhysicalCard, createFields]
  );

  // === KEYBOARD NAVIGATION ===

  /**
   * Handle arrow key navigation for card selection
   * - Only works when table has focus and a card is selected
   * - Arrow Down: select next card
   * - Arrow Up: select previous card
   * - + or =: add selected card to active collection
   * - d: add selected card to active deck
   * - shift+d: add selected card to active deck as an ephemeral (deck-only) copy
   * - Automatically scrolls selected row into view (centered)
   */
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Only handle keys if the table container has focus
      if (!tableRef.current?.contains(document.activeElement)) {
        return;
      }

      // Handle + or = keys to add to collection
      if ((e.key === "+" || e.key === "=") && selectedCard) {
        e.preventDefault();
        handleAddToCollection(selectedCard, undefined);
        return;
      }

      // Handle d to add to the active deck; shift+d adds an ephemeral (deck-only)
      // copy. Modifier combos (Cmd/Ctrl+D etc.) are left to the browser.
      if (
        (e.key === "d" || e.key === "D") &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        selectedCard
      ) {
        e.preventDefault();
        addToDeck(selectedCard, undefined, { ephemeral: e.shiftKey });
        return;
      }

      // Handle arrow keys for navigation
      if (!selectedCard) return;

      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();

        const currentIndex = cards.findIndex((c) => c.id === selectedCard.id);
        if (currentIndex === -1) return;

        let nextIndex: number;
        if (e.key === "ArrowDown") {
          nextIndex = Math.min(currentIndex + 1, cards.length - 1);
        } else {
          nextIndex = Math.max(currentIndex - 1, 0);
        }

        if (nextIndex !== currentIndex) {
          const nextCard = cards[nextIndex];
          setSelectedCard(nextCard);

          // Scroll the row into view centered in the viewport
          const rowRef = getRowRef(nextCard.id);
          if (rowRef.current) {
            rowRef.current.scrollIntoView({
              behavior: "smooth",
              block: "center"
            });
          }
        }
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [selectedCard, cards, setSelectedCard, handleAddToCollection, addToDeck]);

  // === HOVER POPUP MANAGEMENT ===

  /**
   * Clear hover popup when dragging starts to avoid visual conflicts
   */
  useEffect(() => {
    if (isAnyRowDragging) {
      if (showTimerRef.current) clearTimeout(showTimerRef.current);
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setHovered(null);
    }
  }, [isAnyRowDragging]);

  /**
   * Cleanup hover timer on unmount
   */
  useEffect(() => {
    return () => {
      if (showTimerRef.current) clearTimeout(showTimerRef.current);
    };
  }, []);

  /**
   * Start hover timer when mouse enters a row
   * Popup appears after 500ms if mouse remains on row
   */
  const handleRowEnter = (card: MtgCard) => {
    if (showTimerRef.current) clearTimeout(showTimerRef.current);
    if (!cardPreview.enabled) return;
    showTimerRef.current = setTimeout(() => {
      setHovered({ card, pos: lastMousePosRef.current });
    }, cardPreview.delayMs);
  };

  /**
   * Cancel hover timer and hide popup when mouse leaves a row
   */
  const handleRowLeave = () => {
    if (showTimerRef.current) clearTimeout(showTimerRef.current);
    showTimerRef.current = null;
    setHovered(null);
  };

  /**
   * Track mouse position for hover popup placement
   * CardPopup component applies its own offset and viewport clamping
   */
  const handleRowMove = (e: React.MouseEvent<HTMLTableRowElement>) => {
    lastMousePosRef.current = { x: e.clientX, y: e.clientY };
  };

  // === CONTAINER STYLING ===

  const containerClass = maxHeight
    ? "rounded-md border overflow-hidden flex flex-col"
    : "h-full rounded-md border overflow-hidden flex flex-col";
  const containerStyle = maxHeight ? { maxHeight } : undefined;

  // === RENDER ===

  return (
    <div
      ref={tableRef}
      style={containerStyle}
      className={containerClass}
      tabIndex={0} // Make container focusable for keyboard navigation
    >
      <Table stickyHeader containerRef={scrollRef}>
        <TableHeader>
          <TableRow>
            <TableHead>Name</TableHead>
            <TableHead className="text-center">Mana Cost</TableHead>
            <TableHead>Type</TableHead>
            <TableHead className="text-center">Set / Rarity</TableHead>
            <TableHead className="text-center">CMC</TableHead>
            <TableHead className="text-center">P/T</TableHead>
            <TableHead className="text-center">Loyalty</TableHead>
            <TableHead className="text-right">Price</TableHead>
            <TableHead className="w-[50px]">
              <span className="sr-only">Add</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {/* eslint-disable-next-line react-hooks/refs */}
          {cards.map((card) => (
            <CardsTableRow
              key={card.id}
              card={card}
              onClick={clickHandler}
              onHoverEnter={() => handleRowEnter(card)}
              onHoverLeave={handleRowLeave}
              onHoverMove={handleRowMove}
              onDragStateChange={setIsAnyRowDragging}
              onAddToCollection={handleAddToCollection}
              onAddToDeck={addToDeck}
              isSelected={selectedCard?.id === card.id}
              rowRef={getRowRef(card.id)}
              priceQuote={quoteForCard(card, quotes)}
            />
          ))}
        </TableBody>
      </Table>
      {/* Show hover popup only when enabled, hovering, and not dragging */}
      {cardPreview.enabled && hovered && !isAnyRowDragging && (
        <CardPopup card={hovered.card} position={hovered.pos} size={cardPreview.size} />
      )}
    </div>
  );
}

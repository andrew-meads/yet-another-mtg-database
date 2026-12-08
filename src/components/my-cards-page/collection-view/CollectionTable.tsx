"use client";

import { CollectionWithCards } from "@/types/Collection";
import { SlimMtgCard } from "@/types/MtgCard";
import { useState, useRef, useEffect, useMemo } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import CardPopup from "@/components/CardPopup";
import CardSearchBar from "@/components/search/CardSearchBar";
import { useCardSelection } from "@/context/CardSelectionContext";
import { useCardPreviewSettings } from "@/context/SettingsContext";
import CollectionTableRow from "@/components/my-cards-page/collection-view/CollectionTableRow";
import { useCollectionDropTarget } from "@/hooks/drag-drop/useCollectionDropTarget";
import { useCollectionRowActions } from "@/hooks/useCollectionRowActions";
import {
  collectionGrid,
  excludeDeckRows,
  groupCollectionCards,
  sortGroupRows
} from "@/components/my-cards-page/collection-view/grouping";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import { useSessionStorage } from "@/hooks/useSessionStorage";
import { usePersistentScroll } from "@/hooks/usePersistentScroll";
import {
  collectionHideDeckCardsStorageKey,
  collectionScrollStorageKey
} from "@/lib/collectionUtils";
import { quoteForCard, useCardPriceQuotes } from "@/hooks/react-query/useCardPriceQuotes";
import { useCurrency } from "@/hooks/useCurrency";
import { oldestStamp, totalUsd } from "@/lib/pricing";
import PriceAgeDot from "@/components/pricing/PriceAgeDot";
import { copiesFromRow } from "@/lib/selectedCopies";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Layers, DollarSign } from "lucide-react";
import { cn } from "@/lib/utils";
import NoughtyEasterEgg from "@/components/NoughtyEasterEgg";
import { isNoughtyQuery } from "@/lib/easterEggs";

export interface CollectionTableProps {
  collection: CollectionWithCards;
  /** Initial search query (persisted per collection in localStorage by the page). */
  initialQuery?: string;
  /**
   * Emitted (debounced) when the Scryfall-style search query changes. The page
   * feeds it back into the collection-details query, so `collection.cards` is
   * already filtered server-side by the time it reaches this component.
   */
  onSearchChange: (query: string) => void;
}

/**
 * Virtualized table for a collection. Rows are grouped by card + notes + tags +
 * deck membership (loose copies before deck copies for the same card) and shown
 * with a quantity and a deck badge. No pagination — rows are virtualized.
 *
 * Search uses the shared Scryfall-style engine: the query is run server-side via
 * `GET /api/collections/[id]?q=...`, so the cards passed in are already filtered.
 * A toggle next to the search bar additionally hides rows whose copies are
 * assigned to a deck (client-side, on top of the server-filtered cards), and a
 * second (device-local, persisted) toggle shows a price column — each row's
 * finish-specific Scryfall price in the user's currency — plus the total value
 * of the listed rows in the header. Quotes are only fetched while it is on.
 * The scroll position and the hide-deck toggle are kept per tab (sessionStorage).
 *
 * Rows have a right-click context menu and keyboard shortcuts (+ / = and d)
 * acting on one existing copy at a time — see `useCollectionRowActions`.
 */
export default function CollectionTable({
  collection,
  initialQuery,
  onSearchChange
}: CollectionTableProps) {
  const [hovered, setHovered] = useState<{
    card: SlimMtgCard;
    pos: { x: number; y: number };
  } | null>(null);
  const [isAnyRowDragging, setIsAnyRowDragging] = useState(false);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [expandedKey, setExpandedKey] = useState<string | null>(null);
  const [activeQuery, setActiveQuery] = useState(initialQuery ?? "");
  const [hideDeckCards, setHideDeckCards] = useSessionStorage(
    collectionHideDeckCardsStorageKey(collection._id),
    false
  );
  const [showPrices, setShowPrices] = useLocalStorage<boolean>("collection-show-prices", false);

  const { setSelectedCard } = useCardSelection();
  const { cardPreview } = useCardPreviewSettings();

  const allRows = useMemo(() => {
    return sortGroupRows(groupCollectionCards(collection.cards ?? []));
  }, [collection.cards]);

  const rows = useMemo(() => {
    return hideDeckCards ? excludeDeckRows(allRows) : allRows;
  }, [allRows, hideDeckCards]);

  // Prices: quotes for every distinct printing in view, fetched only while the
  // toggle is on; rows fall back to the prices their slim card data carried.
  const cardIds = useMemo(() => rows.map((r) => r.card.id), [rows]);
  const { quotes } = useCardPriceQuotes(cardIds, { enabled: showPrices });
  const { format } = useCurrency();
  const valuation = useMemo(() => {
    if (!showPrices) return null;
    const quoted = rows.map((r) => ({ row: r, quote: quoteForCard(r.card, quotes) }));
    const total = totalUsd(
      quoted.map(({ row, quote }) => ({
        // Proxies are worth $0 regardless of any source.
        unitUsd: row.isProxy ? 0 : row.copyPrice ? row.copyPrice.usd : undefined,
        prices: quote?.prices,
        finish: row.finish,
        quantity: row.quantity
      }))
    );
    return {
      ...total,
      oldest: oldestStamp(
        quoted.map(({ row, quote }) => row.copyPrice?.updatedAt ?? quote?.updatedAt)
      )
    };
  }, [rows, quotes, showPrices]);

  const handleQueryChange = (query: string) => {
    setActiveQuery(query);
    onSearchChange(query);
  };

  const scrollRef = useRef<HTMLDivElement>(null);
  // Per-tab scroll memory: coming back to this collection lands where the user left.
  usePersistentScroll(scrollRef, {
    storageKey: collectionScrollStorageKey(collection._id),
    ready: rows.length > 0
  });
  const { dropRef, isOver } = useCollectionDropTarget(collection._id);
  const { moveOneToCollection, addOneToDeck } = useCollectionRowActions(collection._id);

  // The React Compiler intentionally skips memoizing the value returned by TanStack
  // Virtual's useVirtualizer (it returns non-memoizable functions).
  // eslint-disable-next-line react-hooks/incompatible-library
  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => 44,
    overscan: 8,
    getItemKey: (index) => rows[index].key
  });

  // Keep a stable ref to the virtualizer so the keyboard effect doesn't re-run when
  // virtualizer changes identity (TanStack Virtual is not memoized by the React Compiler).
  const virtualizerRef = useRef(virtualizer);
  virtualizerRef.current = virtualizer;

  // Keyboard shortcuts — arrow up/down move through rows; + / = moves one copy of
  // the selected row to the active collection; d places one copy into the active
  // deck (loose rows only — disallowed cases toast, mirroring the search page).
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!scrollRef.current?.contains(document.activeElement)) return;
      // Don't hijack keys when an input inside a row has focus.
      const tag = (document.activeElement as HTMLElement).tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

      const selectedRow = selectedKey ? rows.find((r) => r.key === selectedKey) : undefined;

      if ((e.key === "+" || e.key === "=") && selectedRow) {
        e.preventDefault();
        moveOneToCollection(selectedRow);
        return;
      }

      // Modifier combos (Cmd/Ctrl+D etc.) are left to the browser; shift+d is
      // unused here (its search-page meaning, ephemeral copies, doesn't apply).
      if (
        (e.key === "d" || e.key === "D") &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        !e.shiftKey &&
        selectedRow
      ) {
        e.preventDefault();
        addOneToDeck(selectedRow);
        return;
      }

      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      e.preventDefault();

      const currentIndex = selectedKey ? rows.findIndex((r) => r.key === selectedKey) : -1;
      const nextIndex =
        e.key === "ArrowDown"
          ? currentIndex === -1
            ? 0
            : Math.min(currentIndex + 1, rows.length - 1)
          : currentIndex === -1
            ? 0
            : Math.max(currentIndex - 1, 0);

      if (nextIndex !== currentIndex && rows[nextIndex]) {
        const nextRow = rows[nextIndex];
        setSelectedKey(nextRow.key);
        setSelectedCard(nextRow.card, copiesFromRow(nextRow, collection.name));
        virtualizerRef.current.scrollToIndex(nextIndex, { align: "auto" });
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [selectedKey, rows, setSelectedCard, moveOneToCollection, addOneToDeck, collection.name]);

  // Hover popup management
  const lastMousePosRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const showTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (isAnyRowDragging) {
      if (showTimerRef.current) clearTimeout(showTimerRef.current);
      setHovered(null);
    }
  }, [isAnyRowDragging]);

  useEffect(() => {
    return () => {
      if (showTimerRef.current) clearTimeout(showTimerRef.current);
    };
  }, []);

  const handleRowEnter = (card: SlimMtgCard) => {
    if (showTimerRef.current) clearTimeout(showTimerRef.current);
    if (!cardPreview.enabled) return;
    showTimerRef.current = setTimeout(() => {
      setHovered({ card, pos: lastMousePosRef.current });
    }, cardPreview.delayMs);
  };

  const handleRowLeave = () => {
    if (showTimerRef.current) clearTimeout(showTimerRef.current);
    showTimerRef.current = null;
    setHovered(null);
  };

  const handleRowMove = (e: React.MouseEvent<HTMLDivElement>) => {
    lastMousePosRef.current = { x: e.clientX, y: e.clientY };
  };

  const setScrollAndDropRef = (node: HTMLDivElement | null) => {
    scrollRef.current = node;
    if (typeof dropRef === "function") dropRef(node);
  };

  const isEmpty = allRows.length === 0 && activeQuery.trim().length === 0;

  return (
    <div className="flex h-full flex-col overflow-hidden rounded-md border">
      {/* Controls */}
      <div className="bg-background flex items-center justify-between gap-3 border-b p-3">
        <div className="text-muted-foreground shrink-0 text-sm">
          {rows.reduce((sum, r) => sum + r.quantity, 0)} cards
          {valuation && (
            <span
              className="ml-2 inline-flex items-center gap-1.5 tabular-nums"
              data-testid="collection-value"
            >
              · {format(valuation.usd)}
              <PriceAgeDot
                updatedAt={valuation.oldest}
                override={
                  valuation.estimated > 0
                    ? {
                        level: "stale",
                        description: `${valuation.estimated} ${valuation.estimated === 1 ? "copy is" : "copies are"} estimated from the printing's price — refresh rows to price them for their finish and condition`
                      }
                    : undefined
                }
              />
              {(valuation.unpriced > 0 || valuation.estimated > 0) && (
                <span className="text-xs">
                  (
                  {[
                    valuation.estimated > 0 ? `${valuation.estimated} estimated` : null,
                    valuation.unpriced > 0 ? `${valuation.unpriced} unpriced` : null
                  ]
                    .filter(Boolean)
                    .join(", ")}
                  )
                </span>
              )}
            </span>
          )}
        </div>
        <CardSearchBar
          initialQuery={initialQuery}
          onQueryChange={handleQueryChange}
          className="flex-1"
        />
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant={hideDeckCards ? "default" : "outline"}
              size="icon-sm"
              onClick={() => setHideDeckCards((v) => !v)}
              aria-label="Hide cards in decks"
              aria-pressed={hideDeckCards}
            >
              <Layers />
            </Button>
          </TooltipTrigger>
          <TooltipContent>
            <p>Hide cards that are in decks</p>
          </TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant={showPrices ? "default" : "outline"}
              size="icon-sm"
              onClick={() => setShowPrices((v) => !v)}
              aria-label="Show prices"
              aria-pressed={showPrices}
            >
              <DollarSign />
            </Button>
          </TooltipTrigger>
          <TooltipContent>
            <p>Show prices and the collection&apos;s value</p>
          </TooltipContent>
        </Tooltip>
      </div>

      {/* Header */}
      <div
        className="bg-muted/40 text-muted-foreground grid items-center gap-2 border-b p-2 text-xs font-medium uppercase"
        style={{ gridTemplateColumns: collectionGrid(showPrices) }}
      >
        <span />
        <span>Name</span>
        <span className="text-center">Mana</span>
        <span>Type</span>
        <span className="text-center">Set</span>
        <span className="text-center">CMC</span>
        <span className="text-center">P/T</span>
        <span className="text-center">Deck</span>
        {showPrices && <span className="text-right">Price</span>}
        <span className="text-center">Quantity</span>
      </div>

      {/* Virtualized rows */}
      <div
        ref={setScrollAndDropRef}
        className={cn("flex-1 overflow-auto", isOver && "bg-primary/5")}
        tabIndex={0}
      >
        {isEmpty ? (
          <div className="text-muted-foreground p-8 text-center">No cards in this collection</div>
        ) : rows.length === 0 && isNoughtyQuery(activeQuery) ? (
          <div className="p-4">
            <NoughtyEasterEgg />
          </div>
        ) : rows.length === 0 ? (
          <div className="text-muted-foreground p-8 text-center">
            {hideDeckCards && allRows.length > 0
              ? "All matching cards are in decks"
              : "No cards match your search"}
          </div>
        ) : (
          <div style={{ height: virtualizer.getTotalSize(), position: "relative", width: "100%" }}>
            {virtualizer.getVirtualItems().map((virtualRow) => {
              const row = rows[virtualRow.index];
              return (
                <div
                  key={virtualRow.key}
                  data-index={virtualRow.index}
                  ref={virtualizer.measureElement}
                  style={{
                    position: "absolute",
                    top: 0,
                    left: 0,
                    width: "100%",
                    transform: `translateY(${virtualRow.start}px)`
                  }}
                >
                  <CollectionTableRow
                    collectionId={collection._id}
                    collectionName={collection.name}
                    row={row}
                    onClick={(card) => {
                      setSelectedKey(row.key);
                      setSelectedCard(card, copiesFromRow(row, collection.name));
                    }}
                    isSelected={selectedKey === row.key}
                    isExpanded={expandedKey === row.key}
                    onExpand={() => setExpandedKey(expandedKey === row.key ? null : row.key)}
                    onHoverEnter={() => handleRowEnter(row.card)}
                    onHoverLeave={handleRowLeave}
                    onHoverMove={handleRowMove}
                    onDragStateChange={setIsAnyRowDragging}
                    showPrice={showPrices}
                    priceQuote={showPrices ? quoteForCard(row.card, quotes) : null}
                  />
                </div>
              );
            })}
          </div>
        )}
      </div>

      {cardPreview.enabled && hovered && !isAnyRowDragging && (
        <CardPopup card={hovered.card} position={hovered.pos} size={cardPreview.size} />
      )}
    </div>
  );
}

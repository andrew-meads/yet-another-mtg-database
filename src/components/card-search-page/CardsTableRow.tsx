"use client";

import { TableCell, TableRow } from "@/components/ui/table";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Button } from "@/components/ui/button";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
  ContextMenuTrigger
} from "@/components/ui/context-menu";
import { MtgCard } from "@/types/MtgCard";
import { useEffect } from "react";
import { ManaCost } from "@/components/CardTextView";
import { useNewCardDragSource } from "@/hooks/drag-drop/useNewCardDragSource";
import { useOpenEntitiesContext } from "@/context/OpenEntitiesContext";
import { useSearchAddMeta } from "@/context/SearchAddMetaContext";
import { getEntityIcon } from "@/lib/collectionUtils";
import { Ghost, Plus } from "lucide-react";
import { SetSvg } from "@/components/SetSvg";
import PriceTag from "@/components/pricing/PriceTag";
import { PriceQuote } from "@/types/CardPrice";
import { clsx } from "cn";

/**
 * Props for CardsTableRow component
 */
interface CardsTableRowProps {
  /** The MTG card to display in this row */
  card: MtgCard;
  /** Callback when row is clicked */
  onClick?: (card: MtgCard) => void;
  /** Callback when mouse enters the row */
  onHoverEnter?: () => void;
  /** Callback when mouse leaves the row */
  onHoverLeave?: () => void;
  /** Callback when mouse moves within the row */
  onHoverMove?: (e: React.MouseEvent<HTMLTableRowElement>) => void;
  /** Callback to notify parent when drag state changes */
  onDragStateChange?: (isDragging: boolean) => void;
  /** Callback when add to collection button is clicked */
  onAddToCollection?: (card: MtgCard, collectionId?: string) => void;
  /**
   * Callback to add the card to a deck. Omit the deck id to target the active
   * deck; pass `options.ephemeral` to create a deck-only (no collection) copy.
   */
  onAddToDeck?: (card: MtgCard, deckId?: string, options?: { ephemeral?: boolean }) => void;
  /** Whether this row is currently selected */
  isSelected?: boolean;
  /** Ref for scroll-into-view functionality (keyboard navigation) */
  rowRef?: React.RefObject<HTMLTableRowElement | null>;
  /** Best-known price quote for the card (null = no price data at all). */
  priceQuote?: PriceQuote | null;
}

/**
 * Individual table row component for displaying a single MTG card
 *
 * Features:
 * - Draggable via react-dnd for adding cards to collections
 * - Displays card attributes across multiple columns
 * - Handles double-faced cards with "//" separator
 * - Visual feedback when selected or being dragged
 * - Hover preview popup support
 */
export default function CardsTableRow({
  card,
  onClick,
  onHoverEnter,
  onHoverLeave,
  onHoverMove,
  onDragStateChange,
  onAddToCollection,
  onAddToDeck,
  isSelected,
  rowRef,
  priceQuote
}: CardsTableRowProps) {
  // === DRAG AND DROP ===
  // Make the row draggable using react-dnd, carrying any notes/tags/finish/condition
  // from the search UI's add-meta bar
  const { createFields } = useSearchAddMeta();
  const { isDragging, dragRef } = useNewCardDragSource(card, true, createFields);

  // === CONTEXT ===
  // Pinned collections/decks back the "Add to collection"/"Add to deck" submenus
  const { activeCollection, activeDeck, pinnedEntities } = useOpenEntitiesContext();
  const openCollections = pinnedEntities.filter((e) => e.kind === "collection");
  const openDecks = pinnedEntities.filter((e) => e.kind === "deck");

  // Notify parent component when drag state changes (used to hide hover popup)
  useEffect(() => {
    onDragStateChange?.(isDragging);
  }, [isDragging, onDragStateChange]);

  // === HANDLERS ===
  const handleAddToCollection = () => {
    onAddToCollection?.(card, undefined);
  };

  const handleAddToActiveDeck = () => {
    onAddToDeck?.(card, undefined);
  };

  const handleAddToActiveDeckEphemeral = () => {
    onAddToDeck?.(card, undefined, { ephemeral: true });
  };

  // Combine dragRef (for react-dnd) and rowRef (for scroll-into-view) into a single ref
  const combinedRef = (node: HTMLTableRowElement | null) => {
    // Apply drag ref
    if (typeof dragRef === "function") {
      dragRef(node);
    } else if (dragRef) {
      // eslint-disable-next-line react-hooks/immutability
      (dragRef as React.MutableRefObject<HTMLTableRowElement | null>).current = node;
    }

    // Apply row ref for keyboard navigation scrolling
    if (rowRef) {
      // eslint-disable-next-line react-hooks/immutability
      (rowRef as React.MutableRefObject<HTMLTableRowElement | null>).current = node;
    }
  };

  // === CARD DATA EXTRACTION ===
  // Extract values from card_faces if present (for double-faced cards), otherwise use card-level values
  const faces = card.card_faces || [];

  // Mana cost: show single face cost or both with "//"
  const manaCosts =
    faces.length > 0
      ? faces.map((f) => f.mana_cost).filter((c): c is string => Boolean(c))
      : card.mana_cost
        ? [card.mana_cost]
        : [];

  // Power/Toughness: combine as "P/T" per face, then join with "//" for double-faced cards
  const powerToughness =
    faces.length > 0
      ? faces
          .filter((f) => f.power && f.toughness)
          .map((f) => `${f.power}/${f.toughness}`)
          .join(" // ")
      : card.power && card.toughness
        ? `${card.power}/${card.toughness}`
        : "—";

  // Loyalty: show both faces if present, separated by "//"
  const loyalties =
    faces.length > 0
      ? faces.map((f) => f.loyalty).filter(Boolean)
      : card.loyalty
        ? [card.loyalty]
        : [];

  const loyalty = loyalties.length > 0 ? loyalties.join(" // ") : "—";

  // Display flavor name if present, with real name in brackets and italics
  const displayName = card.flavor_name ? (
    <>
      {card.flavor_name} <span className="italic">({card.name})</span>
    </>
  ) : (
    card.name
  );

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <TableRow
          ref={combinedRef as unknown as React.LegacyRef<HTMLTableRowElement>}
          data-testid={`search-card-${card.id}`}
          className={clsx(
            "cursor-pointer",
            isDragging && "opacity-50",
            isSelected && "bg-primary/10 hover:bg-primary/15"
          )}
          onClick={() => onClick?.(card)}
          onMouseEnter={onHoverEnter}
          onMouseLeave={onHoverLeave}
          onMouseMove={onHoverMove}
        >
          <TableCell className="font-medium">{displayName}</TableCell>
          <TableCell className="text-center">
            {manaCosts.length > 0 && (
              <div className="flex items-center justify-center gap-1">
                {manaCosts.map((cost, idx) => (
                  <div key={idx} className="flex items-center gap-1">
                    {idx > 0 && <span className="text-muted-foreground">{"//"}</span>}
                    <ManaCost cost={cost} />
                  </div>
                ))}
              </div>
            )}
          </TableCell>
          <TableCell>
            {card.type_line.length > 40 ? (
              <Tooltip>
                <TooltipTrigger asChild>
                  <span>{card.type_line.substring(0, 40)}...</span>
                </TooltipTrigger>
                <TooltipContent>{card.type_line}</TooltipContent>
              </Tooltip>
            ) : (
              card.type_line
            )}
          </TableCell>
          <TableCell className="text-center">
            <Tooltip>
              <TooltipTrigger asChild>
                <div className="inline-flex items-center justify-center">
                  <SetSvg setCode={card.set} rarityCode={card.rarity} width={32} height={32} />
                </div>
              </TooltipTrigger>
              <TooltipContent>
                {card.set_name}{" "}
                <em className="text-muted-foreground text-xs">({card.set.toUpperCase()})</em>{" "}
                {card.rarity}
              </TooltipContent>
            </Tooltip>
          </TableCell>
          <TableCell className="text-center">{card.cmc}</TableCell>
          <TableCell className="text-center">{powerToughness}</TableCell>
          <TableCell className="text-center">{loyalty}</TableCell>
          <TableCell className="text-right">
            <PriceTag
              prices={priceQuote?.prices}
              updatedAt={priceQuote?.updatedAt}
              cardId={card.id}
            />
          </TableCell>
          <TableCell className="w-[50px]">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleAddToCollection();
                  }}
                  aria-label={`Add ${card.name} to the active collection`}
                >
                  <Plus className="size-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>
                <div className="flex flex-col">
                  <span>Add to active collection</span>
                  {activeCollection && (
                    <span className="text-muted-foreground text-xs">{activeCollection.name}</span>
                  )}
                  <span className="text-muted-foreground text-xs">Press + or =</span>
                </div>
              </TooltipContent>
            </Tooltip>
          </TableCell>
        </TableRow>
      </ContextMenuTrigger>
      <ContextMenuContent>
        <ContextMenuItem onClick={handleAddToCollection}>
          <div className="flex flex-1 flex-col">
            <div className="flex items-center">
              <Plus className="mr-2 size-4" />
              Add to active collection
              <span className="text-muted-foreground ml-auto pl-4 text-xs">+ or =</span>
            </div>
            {activeCollection && (
              <span className="text-muted-foreground ml-6 text-xs">{activeCollection.name}</span>
            )}
          </div>
        </ContextMenuItem>
        <ContextMenuItem onClick={handleAddToActiveDeck}>
          <div className="flex flex-1 flex-col">
            <div className="flex items-center">
              {getEntityIcon("deck", "h-4 w-4 mr-2")}
              Add to active deck
              <span className="text-muted-foreground ml-auto pl-4 text-xs">d</span>
            </div>
            {activeDeck && (
              <span className="text-muted-foreground ml-6 text-xs">{activeDeck.name}</span>
            )}
          </div>
        </ContextMenuItem>
        <ContextMenuItem onClick={handleAddToActiveDeckEphemeral}>
          <div className="flex flex-1 flex-col">
            <div className="flex items-center">
              <Ghost className="mr-2 size-4" />
              Add to active deck (ephemeral)
              <span className="text-muted-foreground ml-auto pl-4 text-xs">shift+d</span>
            </div>
            {activeDeck && (
              <span className="text-muted-foreground ml-6 text-xs">{activeDeck.name}</span>
            )}
          </div>
        </ContextMenuItem>
        <ContextMenuSub>
          <ContextMenuSubTrigger>
            <Plus className="mr-2 size-4" />
            Add to collection
          </ContextMenuSubTrigger>
          <ContextMenuSubContent>
            {openCollections.map((collection) => (
              <ContextMenuItem
                key={collection._id}
                onClick={() => onAddToCollection?.(card, collection._id)}
              >
                {getEntityIcon("collection", "h-4 w-4 mr-2")}
                {collection.name}
              </ContextMenuItem>
            ))}
          </ContextMenuSubContent>
        </ContextMenuSub>
        {openDecks.length > 0 && (
          <ContextMenuSub>
            <ContextMenuSubTrigger>
              <Plus className="mr-2 size-4" />
              Add to deck
            </ContextMenuSubTrigger>
            <ContextMenuSubContent>
              {openDecks.map((deck) => (
                <ContextMenuItem key={deck._id} onClick={() => onAddToDeck?.(card, deck._id)}>
                  {getEntityIcon("deck", "h-4 w-4 mr-2")}
                  {deck.name}
                </ContextMenuItem>
              ))}
            </ContextMenuSubContent>
          </ContextMenuSub>
        )}
      </ContextMenuContent>
    </ContextMenu>
  );
}

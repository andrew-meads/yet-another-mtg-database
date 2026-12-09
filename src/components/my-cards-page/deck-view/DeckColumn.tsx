"use client";

import { SimpleCardArtView } from "@/components/CardArtView";
import { DetailedPhysicalCard } from "@/types/PhysicalCard";
import { SlimMtgCard } from "@/types/MtgCard";
import { DeckColumn as DeckColumnData } from "@/types/Deck";
import { cn } from "@/lib/utils";
import { useCallback, useEffect, useRef, useState } from "react";
import { useCardSelection } from "@/context/CardSelectionContext";
import { CONTAINER_OFFSET, OVERLAY_MIN_ZOOM, PLACEHOLDER_LABEL_MIN_ZOOM } from "@/lib/deckZoom";
import { useDeckCardDimensions } from "./DeckZoomContext";
import { usePhysicalCardDragSource } from "@/hooks/drag-drop/usePhysicalCardDragSource";
import { PhysicalCardDragItem } from "@/hooks/drag-drop/Types";
import { useAltKeyRef } from "@/hooks/drag-drop/useAltKeyRef";
import { useDeckColumnDropTarget } from "@/hooks/drag-drop/useDeckDropTargets";
import { useDragLayer } from "react-dnd";
import { useDeckCardOp } from "@/hooks/react-query/useDeckCardOp";
import { useDeletePhysicalCard } from "@/hooks/react-query/useDeletePhysicalCard";
import { useDeleteColumn } from "@/hooks/react-query/useDeckColumns";
import { useMovePhysicalCards } from "@/hooks/react-query/useMovePhysicalCards";
import { useEphemeralizeDeckCard } from "@/hooks/react-query/useEphemeralizeDeckCard";
import { useOpenEntitiesContext } from "@/context/OpenEntitiesContext";
import {
  StickyNote,
  Tag,
  Library,
  Trash2,
  Layers,
  Sparkles,
  ArrowRightLeft,
  PackagePlus,
  PackageSearch
} from "lucide-react";
import { toast } from "sonner";
import { useDeckSectionTargets } from "./DeckSectionTargetsContext";
import { useDeckCardActions } from "./DeckCardActionsContext";
import CardAttributeBadges from "@/components/CardAttributeBadges";
import { copiesFromPhysical } from "@/lib/selectedCopies";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
  ContextMenuTrigger
} from "@/components/ui/context-menu";

interface DeckColumnProps {
  deckId: string;
  deckName?: string;
  sectionId: string;
  column: DeckColumnData;
  /** Render the cards partly desaturated (a scratch-area section's cards don't count). */
  muted?: boolean;
}

/** A menu item's text: the action, plus an optional muted line saying what it does. */
function MenuItemLabel({ children, detail }: { children: React.ReactNode; detail?: string }) {
  return (
    <span className="flex min-w-0 flex-col">
      <span className="truncate">{children}</span>
      {detail && <span className="text-muted-foreground text-xs">{detail}</span>}
    </span>
  );
}

/** A single physical-card image within a column's overlapping stack. */
function DeckCardImage({
  deckId,
  deckName,
  sectionId,
  columnId,
  card,
  physicalCardIds,
  cards,
  isFirst,
  cardIndex,
  isBeingDragged,
  onDragChange,
  altRef,
  muted
}: {
  deckId: string;
  deckName?: string;
  sectionId: string;
  columnId: string;
  card: DetailedPhysicalCard;
  /** The physical card ids to drag together: this card plus every card below it. */
  physicalCardIds: string[];
  /** Full card data for every card in the run (for the drag preview). */
  cards: SlimMtgCard[];
  isFirst: boolean;
  cardIndex: number;
  isBeingDragged: boolean;
  /** Called when drag starts/ends; `single` reflects whether Alt was held at drag start. */
  onDragChange: (index: number | null, single: boolean) => void;
  altRef: React.RefObject<boolean>;
  muted?: boolean;
}) {
  const { setSelectedCard } = useCardSelection();
  const { scale, cardWidth, cardHeight, overlapOffset } = useDeckCardDimensions();
  // The overlay badges shrink with the cards (never grow), and vanish once too small.
  const showOverlays = scale * 100 >= OVERLAY_MIN_ZOOM;
  const overlayStyle = scale < 1 ? { zoom: scale } : undefined;
  const deckCardOp = useDeckCardOp();
  const deleteCard = useDeletePhysicalCard();
  const moveTargets = useDeckSectionTargets().filter((t) => t.sectionId !== sectionId);
  const { activeCollection } = useOpenEntitiesContext();
  const moveToCollection = useMovePhysicalCards();
  const ephemeralize = useEphemeralizeDeckCard();
  const { pickExistingCard } = useDeckCardActions();
  const homeCollection = card.collectionName ?? "its collection";

  // An ephemeral card becomes real by joining the active collection as a new card;
  // it keeps its place in the deck (the collection move leaves deck assignments alone).
  const makeReal = () => {
    if (!activeCollection) {
      toast.error("Set an active collection before adding a card to it.");
      return;
    }
    moveToCollection.mutate(
      { physicalCardIds: [card._id], collectionId: activeCollection._id },
      {
        onError: (error) => toast.error("Failed to make card real", { description: error.message })
      }
    );
  };

  // Alternatively, swap the placeholder for a copy the collection already has.
  const pickExisting = () => {
    if (!activeCollection) {
      toast.error("Set an active collection to pick a card from.");
      return;
    }
    pickExistingCard?.(card._id);
  };

  // A real card is swapped for an ephemeral copy in the same spot; the real copy
  // stays in its collection, out of the deck.
  const makeEphemeral = () =>
    ephemeralize.mutate(
      { deckId, physicalCardId: card._id },
      {
        onError: (error) =>
          toast.error("Failed to make card ephemeral", { description: error.message })
      }
    );

  const removeFromDeck = () =>
    deckCardOp.mutate(
      { deckId, op: "remove", physicalCardIds: [card._id] },
      {
        onError: (error) =>
          toast.error(card.isEphemeral ? "Failed to delete card" : "Failed to remove card", {
            description: error.message
          })
      }
    );

  // Moves just this card to the bottom of the target section's last column (the
  // server makes a column if the section has none).
  const moveToSection = (targetSectionId: string, lastColumnId?: string) =>
    deckCardOp.mutate(
      {
        deckId,
        op: "move",
        physicalCardIds: [card._id],
        sectionId: targetSectionId,
        columnId: lastColumnId
      },
      { onError: (error) => toast.error("Failed to move card", { description: error.message }) }
    );

  const getItem = useCallback((): PhysicalCardDragItem => {
    const single = altRef.current;
    return {
      kind: "physical",
      physicalCardIds: single ? [physicalCardIds[0]] : physicalCardIds,
      card: card.card,
      cards: single ? [cards[0]] : cards,
      sourceCollectionId: card.collectionId,
      sourceDeckId: deckId,
      sourceCollectionName: card.collectionName,
      sourceDeckName: deckName,
      isEphemeral: card.isEphemeral,
      origin: { type: "deck", sectionId, columnId, previewScale: scale }
    };
  }, [altRef, physicalCardIds, cards, card, deckId, deckName, sectionId, columnId, scale]);

  const { isDragging, dragRef } = usePhysicalCardDragSource({
    physicalCardIds,
    card: card.card,
    cards,
    sourceCollectionId: card.collectionId,
    sourceDeckId: deckId,
    sourceCollectionName: card.collectionName,
    sourceDeckName: deckName,
    isEphemeral: card.isEphemeral,
    origin: { type: "deck", sectionId, columnId, previewScale: scale },
    getItem
  });

  useEffect(() => {
    onDragChange(isDragging ? cardIndex : null, isDragging ? (altRef.current ?? false) : false);
  }, [isDragging, cardIndex, onDragChange, altRef]);

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <div
          ref={dragRef as unknown as React.Ref<HTMLDivElement>}
          data-testid={`deck-card-${card._id}`}
          data-ephemeral={card.isEphemeral ? "true" : undefined}
          data-muted={muted ? "true" : undefined}
          className={cn(
            "relative shrink-0 cursor-grab transition-all duration-200 select-none active:cursor-grabbing",
            isBeingDragged
              ? "blur-[1px] grayscale"
              : cn("hover:brightness-125", muted && "grayscale-50")
          )}
          style={{
            width: `${cardWidth}px`,
            height: `${cardHeight}px`,
            marginTop: isFirst ? undefined : `-${cardHeight - overlapOffset}px`
          }}
          onClick={(e) => {
            e.stopPropagation();
            setSelectedCard(
              card.card,
              copiesFromPhysical(
                card,
                card.collectionName ?? (card.isEphemeral ? "this deck only" : undefined)
              )
            );
          }}
        >
          <SimpleCardArtView
            card={card.card}
            variant={scale > 1.25 ? "large" : "normal"}
            width={cardWidth}
            height={cardHeight}
          />

          {/* Ephemeral badge: this card exists only in this deck (no collection). */}
          {showOverlays && card.isEphemeral && (
            <div
              className="absolute top-1 right-1"
              style={overlayStyle}
              data-testid={`ephemeral-badge-${card._id}`}
            >
              <Tooltip>
                <TooltipTrigger asChild>
                  <div className="flex items-center gap-1 rounded bg-black/70 px-1 py-0.5">
                    <Sparkles className="size-3 shrink-0 text-white" />
                  </div>
                </TooltipTrigger>
                <TooltipContent>Ephemeral — exists only in this deck</TooltipContent>
              </Tooltip>
            </div>
          )}

          {/* Collection badge (which collection this physical card belongs to) */}
          {showOverlays && card.collectionName && (
            <div className="absolute top-1 left-1" style={overlayStyle}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <div className="flex max-w-[120px] items-center gap-1 rounded bg-black/70 px-1 py-0.5">
                    <Library className="size-3 shrink-0 text-white" />
                    {/* <span className="text-[10px] text-white truncate">{card.collectionName}</span> */}
                  </div>
                </TooltipTrigger>
                <TooltipContent>In collection: {card.collectionName}</TooltipContent>
              </Tooltip>
            </div>
          )}

          {/* Finish / condition (only shown when not non-foil / NM) */}
          {showOverlays && (
            <div className="absolute right-1 bottom-1" style={overlayStyle}>
              <CardAttributeBadges
                finish={card.finish}
                condition={card.condition}
                variant="overlay"
              />
            </div>
          )}

          {/* Notes/tags */}
          {showOverlays && (card.notes || (card.tags && card.tags.length > 0)) && (
            <div className="absolute bottom-1 left-1 flex items-center gap-1" style={overlayStyle}>
              {card.notes && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <div className="rounded bg-black/70 p-1">
                      <StickyNote className="size-3 text-white" />
                    </div>
                  </TooltipTrigger>
                  <TooltipContent>
                    <p className="max-w-xs text-xs">{card.notes}</p>
                  </TooltipContent>
                </Tooltip>
              )}
              {card.tags && card.tags.length > 0 && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <div className="rounded bg-black/70 p-1">
                      <Tag className="size-3 text-white" />
                    </div>
                  </TooltipTrigger>
                  <TooltipContent>
                    <p className="max-w-xs text-xs">{card.tags.join(", ")}</p>
                  </TooltipContent>
                </Tooltip>
              )}
            </div>
          )}
        </div>
      </ContextMenuTrigger>
      <ContextMenuContent className="max-w-80">
        {/* An ephemeral card has no collection to fall back to, so taking it out of
            the deck deletes it: its menu offers that as "Delete" (below) instead. */}
        {!card.isEphemeral && (
          <ContextMenuItem onClick={removeFromDeck}>
            <Layers className="mr-2 size-4" />
            <MenuItemLabel detail={`Stays in ${homeCollection}`}>Remove from deck</MenuItemLabel>
          </ContextMenuItem>
        )}
        {moveTargets.length > 0 && (
          <ContextMenuSub>
            <ContextMenuSubTrigger>
              <ArrowRightLeft className="mr-2 size-4" />
              Move to section
            </ContextMenuSubTrigger>
            <ContextMenuSubContent>
              {moveTargets.map((t) => (
                <ContextMenuItem
                  key={t.sectionId}
                  onClick={() => moveToSection(t.sectionId, t.lastColumnId)}
                >
                  <span className="truncate">{t.name}</span>
                  {t.kind !== "normal" && (
                    <span className="text-muted-foreground ml-auto pl-3 text-xs capitalize">
                      {t.kind}
                    </span>
                  )}
                </ContextMenuItem>
              ))}
            </ContextMenuSubContent>
          </ContextMenuSub>
        )}
        {card.isEphemeral ? (
          <>
            <ContextMenuItem onClick={makeReal}>
              <PackagePlus className="mr-2 size-4" />
              <MenuItemLabel detail="Turns this ephemeral card into a real one">
                {activeCollection
                  ? `Add as new card to ${activeCollection.name}`
                  : "Add as new card to collection"}
              </MenuItemLabel>
            </ContextMenuItem>
            {pickExistingCard && (
              <ContextMenuItem onClick={pickExisting}>
                <PackageSearch className="mr-2 size-4" />
                <MenuItemLabel detail="Swap in a copy you own that isn't in a deck">
                  {activeCollection
                    ? `Use a card already in ${activeCollection.name}…`
                    : "Use a card already in collection…"}
                </MenuItemLabel>
              </ContextMenuItem>
            )}
            {/* The deck "remove" op deletes an ephemeral card outright. */}
            <ContextMenuItem variant="destructive" onClick={removeFromDeck}>
              <Trash2 className="mr-2 size-4" />
              <MenuItemLabel detail="It only exists in this deck">
                Delete card permanently
              </MenuItemLabel>
            </ContextMenuItem>
          </>
        ) : (
          <>
            <ContextMenuItem onClick={makeEphemeral}>
              <Sparkles className="mr-2 size-4" />
              <MenuItemLabel detail={`Card returns to ${homeCollection}; a copy stays here`}>
                Replace with ephemeral copy
              </MenuItemLabel>
            </ContextMenuItem>
            <ContextMenuItem variant="destructive" onClick={() => deleteCard.mutate(card._id)}>
              <Trash2 className="mr-2 size-4" />
              <MenuItemLabel detail={`Removes it from ${homeCollection} and this deck`}>
                Delete card permanently
              </MenuItemLabel>
            </ContextMenuItem>
          </>
        )}
      </ContextMenuContent>
    </ContextMenu>
  );
}

export default function DeckColumn({
  deckId,
  deckName,
  sectionId,
  column,
  muted
}: DeckColumnProps) {
  const columnRef = useRef<HTMLDivElement | null>(null);
  const deleteColumn = useDeleteColumn();
  const { scale, cardWidth, cardHeight, overlapOffset } = useDeckCardDimensions();
  const altRef = useAltKeyRef();
  const [dragOriginIndex, setDragOriginIndex] = useState<number | null>(null);
  const [isSingleDrag, setIsSingleDrag] = useState(false);
  const [isHovered, setIsHovered] = useState(false);

  const onDragChange = useCallback((index: number | null, single: boolean) => {
    setDragOriginIndex(index);
    setIsSingleDrag(single);
  }, []);

  const computeIndex = useCallback(
    (offset: { x: number; y: number } | null) => {
      const el = columnRef.current;
      if (!el || !offset) return column.cards.length;
      const rect = el.getBoundingClientRect();
      const relativeY = offset.y - rect.top - CONTAINER_OFFSET;
      const idx = Math.floor(relativeY / overlapOffset);
      return Math.max(0, Math.min(idx, column.cards.length));
    },
    [column.cards.length, overlapOffset]
  );

  const { dropRef, isOver } = useDeckColumnDropTarget({
    deckId,
    sectionId,
    columnId: column._id,
    computeIndex
  });

  // useDragLayer fires on every pointer move during a drag, giving us a live offset
  // for the drop position indicator. useDrop's collect only fires on enter/leave/canDrop.
  const { dragClientOffset, isDragging } = useDragLayer((monitor) => ({
    dragClientOffset: monitor.isDragging() ? monitor.getClientOffset() : null,
    isDragging: monitor.isDragging()
  }));

  const isEmpty = column.cards.length === 0;

  // Derive the drop-indicator position from the live pointer offset (an external system
  // surfaced by useDragLayer) via an effect, rather than measuring the column ref during
  // render. setDropIndex here is the sanctioned "sync to an external system" use.
  const [dropIndex, setDropIndex] = useState<number | null>(null);
  useEffect(() => {
    // Syncing the indicator to the live pointer offset (an external system from
    // useDragLayer) is the sanctioned external-subscription use of setState in an effect.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setDropIndex(isOver && !isEmpty ? computeIndex(dragClientOffset) : null);
  }, [isOver, isEmpty, dragClientOffset, computeIndex]);

  return (
    <div
      ref={(node) => {
        columnRef.current = node;
        if (typeof dropRef === "function") dropRef(node);
      }}
      data-testid={`deck-column-${column._id}`}
      className={cn(
        "relative flex min-w-min flex-col rounded-[5px] border p-1 transition-colors",
        isOver ? "border-primary bg-primary/10" : "border-transparent"
      )}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      {isEmpty ? (
        <div
          className="border-muted-foreground/30 text-muted-foreground flex items-center justify-center overflow-hidden rounded-md border-2 border-dashed text-center text-xs"
          style={{ width: `${cardWidth}px`, height: `${cardHeight}px` }}
        >
          {isHovered && !isDragging ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  className="text-muted-foreground hover:text-destructive hover:bg-destructive/10 rounded p-2 transition-colors"
                  onClick={() => deleteColumn.mutate({ deckId, sectionId, columnId: column._id })}
                >
                  <Trash2 className="size-5" />
                </button>
              </TooltipTrigger>
              <TooltipContent>Delete column</TooltipContent>
            </Tooltip>
          ) : (
            scale * 100 >= PLACEHOLDER_LABEL_MIN_ZOOM && "Drop here"
          )}
        </div>
      ) : (
        column.cards.map((card, i) => (
          <DeckCardImage
            key={card._id}
            deckId={deckId}
            deckName={deckName}
            sectionId={sectionId}
            columnId={column._id}
            card={card}
            physicalCardIds={column.cards.slice(i).map((c) => c._id)}
            cards={column.cards.slice(i).map((c) => c.card)}
            isFirst={i === 0}
            cardIndex={i}
            isBeingDragged={
              dragOriginIndex !== null &&
              (isSingleDrag ? i === dragOriginIndex : i >= dragOriginIndex)
            }
            onDragChange={onDragChange}
            altRef={altRef}
            muted={muted}
          />
        ))
      )}
      {dropIndex !== null && (
        <div
          className="pointer-events-none absolute -inset-x-2 z-10 flex items-center"
          style={{ top: `${CONTAINER_OFFSET + dropIndex * overlapOffset - 5}px` }}
        >
          {/* Left arrow: ▶ pointing into the column */}
          <div className="border-l-primary size-0 shrink-0 border-y-[5px] border-l-[8px] border-y-transparent" />
          <div className="bg-primary h-1 flex-1" />
          {/* Right arrow: ◀ pointing into the column */}
          <div className="border-r-primary size-0 shrink-0 border-y-[5px] border-r-[8px] border-y-transparent" />
        </div>
      )}
    </div>
  );
}

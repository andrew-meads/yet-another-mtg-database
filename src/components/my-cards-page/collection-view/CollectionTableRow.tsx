"use client";

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
  ContextMenuTrigger
} from "@/components/ui/context-menu";
import { SlimMtgCard } from "@/types/MtgCard";
import { ManaCost } from "@/components/CardTextView";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Trash2,
  LogOut,
  ChevronRight,
  StickyNote,
  Tag,
  Layers,
  Minus,
  Plus,
  GripVertical,
  Star,
  FolderInput
} from "lucide-react";
import { usePhysicalCardDragSource } from "@/hooks/drag-drop/usePhysicalCardDragSource";
import { useAltKeyRef } from "@/hooks/drag-drop/useAltKeyRef";
import { dragCountForItem } from "@/hooks/drag-drop/dragCount";
import { PhysicalCardDragItem } from "@/hooks/drag-drop/Types";
import { useCreatePhysicalCard } from "@/hooks/react-query/useCreatePhysicalCard";
import { useRemoveCardGroup } from "@/hooks/react-query/useRemoveCardGroup";
import { useDeckCardOp } from "@/hooks/react-query/useDeckCardOp";
import { useCollectionRowActions } from "@/hooks/useCollectionRowActions";
import { useOpenEntitiesContext } from "@/context/OpenEntitiesContext";
import { getEntityIcon } from "@/lib/collectionUtils";
import { useEffect, useRef, useState } from "react";
import EntryDetailsEditor from "../EntryDetailsEditor";
import CardAttributeBadges from "@/components/CardAttributeBadges";
import { sparseAttributes } from "@/lib/cardAttributes";
import { SetSvg } from "@/components/SetSvg";
import { cn } from "@/lib/utils";
import { CollectionGroupRow, collectionGrid } from "./grouping";
import CopyPriceTag from "@/components/pricing/CopyPriceTag";
import { PriceQuote } from "@/types/CardPrice";

interface CollectionTableRowProps {
  collectionId: string;
  collectionName?: string;
  row: CollectionGroupRow;
  onClick?: (card: SlimMtgCard) => void;
  isSelected?: boolean;
  isExpanded?: boolean;
  onExpand?: () => void;
  onHoverEnter?: () => void;
  onHoverLeave?: () => void;
  onHoverMove?: (e: React.MouseEvent<HTMLDivElement>) => void;
  onDragStateChange?: (isDragging: boolean) => void;
  /** Render the price column (the table's price toggle). */
  showPrice?: boolean;
  /** Best-known price quote for the row's printing (null = no price data). */
  priceQuote?: PriceQuote | null;
}

export default function CollectionTableRow({
  collectionId,
  collectionName,
  row,
  onClick,
  isSelected = false,
  isExpanded = false,
  onExpand,
  onHoverEnter,
  onHoverLeave,
  onHoverMove,
  onDragStateChange,
  showPrice = false,
  priceQuote
}: CollectionTableRowProps) {
  const { card } = row;
  const isLoose = row.deckId === null;

  const createCard = useCreatePhysicalCard();
  const removeGroup = useRemoveCardGroup();

  // How many copies the next drag carries. Defaults to the whole row so the existing
  // "drag the row" behavior is unchanged unless the user dials it down.
  const [dragCount, setDragCount] = useState(row.quantity);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setDragCount(row.quantity), [row.quantity]);

  // getItem runs at drag start and is captured once by useDrag, so read the live count
  // and Alt state from refs rather than closed-over values.
  const dragCountRef = useRef(dragCount);
  useEffect(() => {
    dragCountRef.current = dragCount;
  }, [dragCount]);

  const dragControlRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = dragControlRef.current;
    if (!el) return;
    const handler = (e: WheelEvent) => {
      e.preventDefault();
      setDragCount((n) => (e.deltaY < 0 ? Math.min(row.quantity, n + 1) : Math.max(1, n - 1)));
    };
    el.addEventListener("wheel", handler, { passive: false });
    return () => el.removeEventListener("wheel", handler);
  }, [row.quantity]);
  const altRef = useAltKeyRef();

  const { isDragging, dragRef } = usePhysicalCardDragSource({
    physicalCardIds: row.physicalCardIds,
    card,
    sourceCollectionId: collectionId,
    sourceDeckId: row.deckId,
    sourceCollectionName: collectionName,
    sourceDeckName: row.deckName,
    origin: { type: "collection" },
    getItem: (): PhysicalCardDragItem => ({
      kind: "physical",
      physicalCardIds: dragCountForItem({
        ids: row.physicalCardIds,
        count: dragCountRef.current,
        altHeld: altRef.current
      }),
      card,
      sourceCollectionId: collectionId,
      sourceDeckId: row.deckId,
      sourceCollectionName: collectionName,
      sourceDeckName: row.deckName,
      origin: { type: "collection" }
    })
  });

  useEffect(() => {
    onDragStateChange?.(isDragging);
    // Once a drag finishes, snap the count back to the full row so the next drag defaults
    // to "all" again.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (!isDragging) setDragCount(row.quantity);
  }, [isDragging, onDragStateChange, row.quantity]);

  const [localQty, setLocalQty] = useState(String(row.quantity));
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setLocalQty(String(row.quantity)), [row.quantity]);

  const addCopies = (n: number) => {
    if (n <= 0) return;
    createCard.mutate({
      cardId: card.id,
      collectionId,
      notes: row.notes,
      tags: row.tags,
      // Only non-default finish/condition are sent, so plain copies store nothing extra.
      ...sparseAttributes(row.finish, row.condition),
      quantity: n
    });
  };

  const removeCopies = (n: number) => {
    if (n <= 0) return;
    removeGroup.mutate({
      collectionId,
      cardId: card.id,
      notes: row.notes,
      tags: row.tags,
      finish: row.finish,
      condition: row.condition,
      deckId: row.deckId,
      quantity: n
    });
  };

  const deckOp = useDeckCardOp();

  const { activeCollection, activeDeck, pinnedEntities } = useOpenEntitiesContext();
  const openCollections = pinnedEntities.filter((e) => e.kind === "collection");
  const openDecks = pinnedEntities.filter((e) => e.kind === "deck");
  const { moveOneToCollection, addOneToDeck, removeOneFromDeck } =
    useCollectionRowActions(collectionId);

  const removeFromDeck = () => {
    deckOp.mutate({ deckId: row.deckId!, op: "remove", physicalCardIds: row.physicalCardIds });
  };

  const commitQuantity = () => {
    const next = parseInt(localQty, 10);
    if (isNaN(next) || next === row.quantity) {
      setLocalQty(String(row.quantity));
      return;
    }
    if (next > row.quantity) addCopies(next - row.quantity);
    else removeCopies(row.quantity - next);
  };

  // Mana costs (handling double-faced cards)
  const faces = card.card_faces || [];
  const manaCosts =
    faces.length > 0
      ? faces.map((f) => f.mana_cost).filter((c): c is string => Boolean(c))
      : card.mana_cost
        ? [card.mana_cost]
        : [];

  const powerToughness = card.power && card.toughness ? `${card.power}/${card.toughness}` : "—";

  const nameText = card.flavor_name ? (
    <>
      {card.flavor_name} <span className="italic">({card.name})</span>
    </>
  ) : (
    card.name
  );

  return (
    <div className={cn("border-b", isDragging && "opacity-40")}>
      <ContextMenu>
        <ContextMenuTrigger asChild>
          <div
            ref={dragRef as unknown as React.Ref<HTMLDivElement>}
            data-testid={`collection-row-${row.key}`}
            className={cn(
              "group hover:bg-muted/50 relative grid cursor-pointer items-center gap-2 px-2 py-1.5 text-sm",
              isSelected && "bg-accent"
            )}
            style={{ gridTemplateColumns: collectionGrid(showPrice) }}
            onClick={() => onClick?.(card)}
            onMouseEnter={onHoverEnter}
            onMouseLeave={onHoverLeave}
            onMouseMove={onHoverMove}
          >
            {/* Expand */}
            <Button
              variant="ghost"
              size="icon"
              className="size-6"
              onClick={(e) => {
                e.stopPropagation();
                onExpand?.();
              }}
              aria-label={`${isExpanded ? "Collapse" : "Expand"} ${card.flavor_name ?? card.name}`}
              aria-expanded={isExpanded}
            >
              <ChevronRight
                className={cn("h-4 w-4 transition-transform", isExpanded && "rotate-90")}
              />
            </Button>

            {/* Name — outer wrapper is the positioning context for the drag-count control so the
            control sits at the right edge of this column (just before mana cost). The inner
            div carries overflow:hidden for text truncation; the control lives in the outer
            wrapper so it is not clipped by that overflow. */}
            <div className="relative flex items-center self-stretch">
              <div className="flex w-full items-center gap-2 truncate font-medium">
                <span className="truncate">{nameText}</span>
                <CardAttributeBadges finish={row.finish} condition={row.condition} />
                {row.notes && (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <StickyNote className="text-muted-foreground size-3 shrink-0" />
                    </TooltipTrigger>
                    <TooltipContent>
                      <p className="max-w-xs text-xs">{row.notes}</p>
                    </TooltipContent>
                  </Tooltip>
                )}
                {row.tags && row.tags.length > 0 && (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Tag className="text-muted-foreground size-3 shrink-0" />
                    </TooltipTrigger>
                    <TooltipContent>
                      <p className="max-w-xs text-xs">{row.tags.join(", ")}</p>
                    </TooltipContent>
                  </Tooltip>
                )}
              </div>
              <div
                ref={dragControlRef}
                className="bg-background/95 pointer-events-none absolute inset-y-0 right-0 z-10 flex items-center gap-0.5 rounded-md border px-1 opacity-0 shadow-sm transition-opacity group-hover:pointer-events-auto group-hover:opacity-100"
                onClick={(e) => e.stopPropagation()}
              >
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span
                      className="text-muted-foreground flex h-6 w-5 cursor-grab items-center justify-center"
                      role="img"
                      aria-label="Drag handle"
                    >
                      <GripVertical className="size-4" />
                    </span>
                  </TooltipTrigger>
                  <TooltipContent>
                    Drag {dragCount} {dragCount === 1 ? "copy" : "copies"} — hold Alt to drag one
                  </TooltipContent>
                </Tooltip>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-6"
                  disabled={dragCount <= 1}
                  onClick={() => setDragCount((n) => Math.max(1, n - 1))}
                  aria-label="Decrease drag amount"
                >
                  <Minus className="size-3" />
                </Button>
                <span className="w-5 text-center text-xs font-semibold tabular-nums">
                  {dragCount}
                </span>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-6"
                  disabled={dragCount >= row.quantity}
                  onClick={() => setDragCount((n) => Math.min(row.quantity, n + 1))}
                  aria-label="Increase drag amount"
                >
                  <Plus className="size-3" />
                </Button>
              </div>
            </div>

            {/* Mana */}
            <div className="flex items-center justify-center gap-1">
              {manaCosts.map((cost, idx) => (
                <div key={idx} className="flex items-center gap-1">
                  {idx > 0 && <span className="text-muted-foreground">{"//"}</span>}
                  <ManaCost cost={cost} />
                </div>
              ))}
            </div>

            {/* Type */}
            <div className="text-muted-foreground truncate">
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
            </div>

            {/* Set / rarity */}
            <div className="flex justify-center">
              <Tooltip>
                <TooltipTrigger asChild>
                  <div className="inline-flex items-center justify-center">
                    <SetSvg setCode={card.set} rarityCode={card.rarity} width={28} height={28} />
                  </div>
                </TooltipTrigger>
                <TooltipContent>
                  {card.set_name}{" "}
                  <em className="text-muted-foreground text-xs">({card.set.toUpperCase()})</em>{" "}
                  {card.rarity}
                </TooltipContent>
              </Tooltip>
            </div>

            {/* CMC */}
            <div className="text-center">{card.cmc}</div>

            {/* P/T */}
            <div className="text-center">{powerToughness}</div>

            {/* Deck badge */}
            <div className="flex justify-center">
              {row.deckId ? (
                <span className="bg-secondary inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs">
                  <Layers className="size-3" />
                  <span className="max-w-24 truncate">{row.deckName ?? "Deck"}</span>
                </span>
              ) : (
                <span className="text-muted-foreground">—</span>
              )}
            </div>

            {/* Price: the copies' own finish + condition price, or the printing's as a stale estimate */}
            {showPrice && (
              <div className="flex justify-end text-xs">
                <CopyPriceTag row={row} quote={priceQuote} />
              </div>
            )}

            {/* Quantity */}
            <div
              className="flex items-center justify-end gap-1"
              onClick={(e) => e.stopPropagation()}
            >
              {isLoose ? (
                <>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-7"
                    onClick={() => removeCopies(1)}
                    aria-label="Remove one"
                  >
                    <Minus className="size-3.5" />
                  </Button>
                  <Input
                    type="number"
                    min="0"
                    aria-label={`Quantity of ${card.flavor_name ?? card.name}`}
                    value={localQty}
                    onChange={(e) => setLocalQty(e.target.value)}
                    onBlur={commitQuantity}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") commitQuantity();
                    }}
                    className="w-16 [appearance:textfield] text-center font-semibold [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                  />
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-7"
                    onClick={() => addCopies(1)}
                    aria-label="Add one"
                  >
                    <Plus className="size-3.5" />
                  </Button>
                </>
              ) : (
                <>
                  <span className="size-7 shrink-0" />
                  {/* Copies in a deck aren't edited here: a plain read-out, not a field. */}
                  <span
                    className="w-16 text-center font-semibold tabular-nums"
                    data-testid="collection-row-quantity"
                  >
                    {row.quantity}
                  </span>
                  <span className="size-7 shrink-0" />
                </>
              )}
              {isLoose ? (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-7"
                      onClick={() => removeCopies(row.quantity)}
                      aria-label="Delete all copies"
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>Delete these copies</TooltipContent>
                </Tooltip>
              ) : (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-7"
                      onClick={removeFromDeck}
                      aria-label="Remove from deck"
                    >
                      <LogOut className="size-4" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>Remove from deck</TooltipContent>
                </Tooltip>
              )}
            </div>
          </div>
        </ContextMenuTrigger>
        <ContextMenuContent>
          <ContextMenuItem
            disabled={activeCollection?._id === collectionId}
            onClick={() => moveOneToCollection(row)}
          >
            <div className="flex flex-1 flex-col">
              <div className="flex items-center">
                <Star className="mr-2 size-4" />
                Move copy to active collection
                <span className="text-muted-foreground ml-auto pl-4 text-xs">+ or =</span>
              </div>
              {activeCollection && (
                <span className="text-muted-foreground ml-6 text-xs">
                  {activeCollection._id === collectionId
                    ? `${activeCollection.name} (this collection)`
                    : activeCollection.name}
                </span>
              )}
            </div>
          </ContextMenuItem>
          <ContextMenuItem disabled={!isLoose} onClick={() => addOneToDeck(row)}>
            <div className="flex flex-1 flex-col">
              <div className="flex items-center">
                {getEntityIcon("deck", "h-4 w-4 mr-2")}
                Add copy to active deck
                <span className="text-muted-foreground ml-auto pl-4 text-xs">d</span>
              </div>
              {!isLoose ? (
                <span className="text-muted-foreground ml-6 text-xs">
                  In {row.deckName ?? "a deck"} — remove it from that deck first
                </span>
              ) : (
                activeDeck && (
                  <span className="text-muted-foreground ml-6 text-xs">{activeDeck.name}</span>
                )
              )}
            </div>
          </ContextMenuItem>
          <ContextMenuSub>
            <ContextMenuSubTrigger>
              <FolderInput className="mr-2 size-4" />
              Move copy to collection
            </ContextMenuSubTrigger>
            <ContextMenuSubContent>
              {openCollections.map((c) => (
                <ContextMenuItem
                  key={c._id}
                  disabled={c._id === collectionId}
                  onClick={() => moveOneToCollection(row, c._id)}
                >
                  {getEntityIcon("collection", "h-4 w-4 mr-2")}
                  {c.name}
                  {c._id === collectionId && (
                    <span className="text-muted-foreground ml-auto pl-4 text-xs">current</span>
                  )}
                </ContextMenuItem>
              ))}
            </ContextMenuSubContent>
          </ContextMenuSub>
          {openDecks.length > 0 && (
            <ContextMenuSub>
              <ContextMenuSubTrigger disabled={!isLoose}>
                <Plus className="mr-2 size-4" />
                Add copy to deck
                {!isLoose && (
                  <span className="text-muted-foreground ml-auto pl-4 text-xs">
                    in {row.deckName ?? "a deck"}
                  </span>
                )}
              </ContextMenuSubTrigger>
              <ContextMenuSubContent>
                {openDecks.map((deck) => (
                  <ContextMenuItem key={deck._id} onClick={() => addOneToDeck(row, deck._id)}>
                    {getEntityIcon("deck", "h-4 w-4 mr-2")}
                    {deck.name}
                  </ContextMenuItem>
                ))}
              </ContextMenuSubContent>
            </ContextMenuSub>
          )}
          <ContextMenuSeparator />
          {!isLoose && (
            <ContextMenuItem onClick={() => removeOneFromDeck(row)}>
              <LogOut className="mr-2 size-4" />
              Remove copy from deck
            </ContextMenuItem>
          )}
          <ContextMenuItem onClick={() => addCopies(1)}>
            <Plus className="mr-2 size-4" />
            Add another copy
          </ContextMenuItem>
          <ContextMenuSeparator />
          <ContextMenuItem variant="destructive" onClick={() => removeCopies(1)}>
            <Trash2 className="mr-2 size-4" />
            Delete a copy
          </ContextMenuItem>
        </ContextMenuContent>
      </ContextMenu>

      {isExpanded && (
        <div className="bg-muted/30 p-4">
          <EntryDetailsEditor
            notes={row.notes}
            tags={row.tags}
            finish={row.finish}
            condition={row.condition}
            physicalCardIds={row.physicalCardIds}
          />
        </div>
      )}
    </div>
  );
}

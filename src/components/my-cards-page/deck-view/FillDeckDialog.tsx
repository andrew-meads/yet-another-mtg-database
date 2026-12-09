"use client";

import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Sparkles, Tag } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import CardArtView from "@/components/CardArtView";
import { useOpenEntitiesContext } from "@/context/OpenEntitiesContext";
import { useRetrieveCollectionDetails } from "@/hooks/react-query/useRetrieveCollectionDetails";
import { useFillDeck } from "@/hooks/react-query/useFillDeck";
import { assignSwaps, buildFillGroups } from "@/lib/fillDeck";
import { DeckWithCards } from "@/types/Deck";

interface FillDeckDialogProps {
  deck: DeckWithCards;
  /**
   * Scope the dialog to this one ephemeral card: pick a single existing copy to
   * replace it. Omit to fill every placeholder in the deck.
   */
  ephemeralId?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * Dialog that fills a deck's ephemeral placeholders from the active collection.
 * Each placeholder card is matched against the collection's unassigned real
 * copies (same printing prioritized, other printings of the same card allowed);
 * the selected copies replace their placeholders in place.
 *
 * With `ephemeralId` it serves one card's "use an existing card" action: only that
 * placeholder is listed and picking a candidate replaces the previous pick.
 */
export default function FillDeckDialog({
  deck,
  ephemeralId,
  open,
  onOpenChange
}: FillDeckDialogProps) {
  const single = ephemeralId !== undefined;
  const { activeCollection } = useOpenEntitiesContext();
  // Only fetch while the dialog is open.
  const { data, isLoading, isError } = useRetrieveCollectionDetails(
    open ? (activeCollection?._id ?? null) : null
  );
  const fillDeck = useFillDeck();

  const [selected, setSelected] = useState<Set<string>>(new Set());

  // Clear the selection whenever the dialog closes (adjust-state-in-render, as
  // in NewCollectionDialog).
  const [prevOpen, setPrevOpen] = useState(open);
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (!open) setSelected(new Set());
  }

  const collectionCards = data?.collection.cards;
  const groups = useMemo(
    () =>
      collectionCards
        ? buildFillGroups(deck, collectionCards, {
            onlyEphemeralIds: ephemeralId ? [ephemeralId] : undefined
          })
        : [],
    [deck, collectionCards, ephemeralId]
  );

  const toggle = (physicalCardId: string, checked: boolean) =>
    setSelected((prev) => {
      // One slot: a new pick replaces the old one rather than being capped.
      const next = new Set(single ? [] : prev);
      if (checked) next.add(physicalCardId);
      else next.delete(physicalCardId);
      return next;
    });

  const totalSelected = selected.size;

  const handleConfirm = async () => {
    const swaps = groups.flatMap((group) =>
      assignSwaps(
        group,
        group.candidates.map((c) => c.physicalCard._id).filter((cardId) => selected.has(cardId))
      )
    );
    if (swaps.length === 0) return;

    try {
      const { filled } = await fillDeck.mutateAsync({ deckId: deck._id, swaps });
      const from = activeCollection?.name ?? "the collection";
      if (single) {
        toast.success("Card replaced", {
          description: `Swapped the placeholder for your copy from ${from}.`
        });
      } else {
        toast.success("Deck filled", {
          description: `Replaced ${filled} ${filled === 1 ? "placeholder" : "placeholders"} with ${
            filled === 1 ? "a card" : "cards"
          } from ${from}.`
        });
      }
      setSelected(new Set());
      onOpenChange(false);
    } catch (err) {
      toast.error(single ? "Failed to replace card" : "Failed to fill deck", {
        description: err instanceof Error ? err.message : "An error occurred."
      });
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-120" data-testid="fill-deck-dialog">
        <DialogHeader>
          <DialogTitle>{single ? "Use a Card You Already Own" : "Fill Deck"}</DialogTitle>
          <DialogDescription>
            {single
              ? `Pick a copy already in ${activeCollection?.name ?? "your active collection"} (and not in another deck) to replace this placeholder.`
              : activeCollection
                ? `Replace this deck's placeholder cards with real copies from ${activeCollection.name}.`
                : "Replace this deck's placeholder cards with real copies from your active collection."}
          </DialogDescription>
        </DialogHeader>

        <div className="max-h-[50vh] space-y-4 overflow-y-auto py-2">
          {!activeCollection && (
            <p className="text-muted-foreground text-sm">
              Set an active collection to fill this deck from.
            </p>
          )}
          {activeCollection && isLoading && (
            <p className="text-muted-foreground text-sm">Loading collection…</p>
          )}
          {activeCollection && isError && (
            <p className="text-destructive text-sm">Failed to load the active collection.</p>
          )}
          {activeCollection && !isLoading && !isError && groups.length === 0 && (
            <p className="text-muted-foreground text-sm">
              {single
                ? "This card is no longer a placeholder in this deck."
                : "This deck has no ephemeral cards to fill."}
            </p>
          )}
          {groups.map((group) => {
            const selectedInGroup = group.candidates.filter((c) =>
              selected.has(c.physicalCard._id)
            ).length;
            const capReached = !single && selectedInGroup >= group.ephemerals.length;
            return (
              <div key={group.key} data-testid={`fill-group-${group.key}`}>
                <div className="mb-1 flex items-baseline gap-2">
                  <span className="text-sm font-medium">{group.card.name}</span>
                  {!single && (
                    <span className="text-muted-foreground text-xs">
                      needs {group.ephemerals.length}
                    </span>
                  )}
                </div>
                {group.candidates.length === 0 ? (
                  <p className="text-muted-foreground ml-1 text-xs">
                    No {single ? "unused copies" : "matching cards"} in{" "}
                    {activeCollection?.name ?? "the collection"}.
                  </p>
                ) : (
                  <div className="space-y-1">
                    {group.candidates.map(({ physicalCard, samePrinting }) => {
                      const isChecked = selected.has(physicalCard._id);
                      return (
                        <label
                          key={physicalCard._id}
                          className="hover:bg-muted/50 flex cursor-pointer items-center gap-2 rounded-sm p-1"
                        >
                          <Checkbox
                            checked={isChecked}
                            disabled={!isChecked && capReached}
                            onCheckedChange={(checked) =>
                              toggle(physicalCard._id, checked === true)
                            }
                            data-testid={`fill-candidate-${physicalCard._id}`}
                          />
                          {/* preventDefault stops the wrapping label from toggling the
                              checkbox, so clicking the art only flips multi-faced cards. */}
                          <div
                            className="w-16 shrink-0 cursor-default"
                            onClick={(e) => e.preventDefault()}
                          >
                            <CardArtView
                              card={physicalCard.card}
                              variant="small"
                              flippable
                              width="100%"
                              height="auto"
                            />
                          </div>
                          <div className="min-w-0 flex-1 text-sm">
                            <div className="flex items-baseline gap-2">
                              <div className="min-w-0 flex-1">
                                {physicalCard.card.set_name}{" "}
                                <span className="text-muted-foreground text-xs">
                                  ({physicalCard.card.set.toUpperCase()}) #
                                  {physicalCard.card.collector_number}
                                </span>
                              </div>
                              {samePrinting && (
                                <span className="text-muted-foreground flex shrink-0 items-center gap-1 text-xs">
                                  <Sparkles className="size-3" />
                                  Same printing
                                </span>
                              )}
                            </div>
                            {physicalCard.tags && physicalCard.tags.length > 0 && (
                              <div className="text-muted-foreground flex items-center gap-1 text-xs">
                                <Tag className="size-3 shrink-0" />
                                <span className="truncate">{physicalCard.tags.join(", ")}</span>
                              </div>
                            )}
                          </div>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={fillDeck.isPending}
          >
            Cancel
          </Button>
          <Button
            onClick={handleConfirm}
            disabled={totalSelected === 0 || fillDeck.isPending || !activeCollection}
            data-testid="fill-deck-confirm"
          >
            {fillDeck.isPending
              ? "Adding…"
              : single
                ? "Use this card"
                : totalSelected > 0
                  ? `Add ${totalSelected} to deck`
                  : "Add to deck"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

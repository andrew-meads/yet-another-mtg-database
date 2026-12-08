"use client";

import { useDragLayer } from "react-dnd";
import { Library, Layers, Sparkles } from "lucide-react";
import { SimpleCardArtView } from "@/components/CardArtView";
import { AnyDragItem, PHYSICAL_CARD } from "@/hooks/drag-drop/Types";
import { SlimMtgCard } from "@/types/MtgCard";
import { OVERLAY_MIN_ZOOM, ZOOM_DEFAULT, deckCardDimensions } from "@/lib/deckZoom";

const MAX_VISIBLE = 6;

/**
 * Drag preview for one or more existing physical cards. Renders an overlapping
 * stack with a ×N count badge plus the source collection / deck membership badges.
 * Collection-row drags repeat the single card; deck-run drags show each distinct
 * card from `item.cards`, at the deck editor's zoom level (`origin.previewScale`) so
 * the preview matches the stack it was lifted from. Collection drags stay at 100%.
 */
export default function DeckColumnDragLayer() {
  const { item, currentOffset, itemType } = useDragLayer((monitor) => ({
    item: monitor.getItem() as AnyDragItem | null,
    itemType: monitor.getItemType(),
    currentOffset: monitor.getClientOffset()
  }));

  if (!item || item.kind !== "physical" || !currentOffset || itemType !== PHYSICAL_CARD)
    return null;

  const isCollection = item.origin.type === "collection";
  const count = item.physicalCardIds.length;

  const stackCards: SlimMtgCard[] = isCollection
    ? Array.from({ length: Math.min(count, MAX_VISIBLE) }, () => item.card)
    : (item.cards ?? [item.card]).slice(0, MAX_VISIBLE);

  const zoom =
    item.origin.type === "deck" && item.origin.previewScale
      ? item.origin.previewScale * 100
      : ZOOM_DEFAULT;
  const { scale, cardWidth, cardHeight, overlapOffset } = deckCardDimensions(zoom);
  // Like the deck's own card overlays: badges shrink with small cards (never grow),
  // and are dropped once there's no room for them.
  const badgeStyle = scale < 1 ? { zoom: scale } : undefined;
  const showBadges = scale * 100 >= OVERLAY_MIN_ZOOM;

  // Deck drags reuse the image size the deck column shows (already loaded).
  const variant = isCollection ? "small" : scale > 1.25 ? "large" : "normal";

  const totalHeight = cardHeight + (stackCards.length - 1) * overlapOffset;
  const transform = `translate(${currentOffset.x - cardWidth / 2}px, ${currentOffset.y - cardHeight / 2}px)`;

  const hasBadges =
    showBadges && (item.sourceCollectionName || item.sourceDeckName || item.isEphemeral);

  return (
    <div
      style={{
        position: "fixed",
        pointerEvents: "none",
        zIndex: 100,
        left: 0,
        top: 0,
        transform,
        width: `${cardWidth}px`,
        height: `${totalHeight}px`,
        opacity: 0.9
      }}
    >
      {stackCards.map((c, i) => (
        <div
          key={i}
          style={{
            position: "absolute",
            top: i * overlapOffset,
            width: cardWidth,
            height: cardHeight
          }}
        >
          <SimpleCardArtView card={c} variant={variant} width={cardWidth} height={cardHeight} />
        </div>
      ))}

      {/* Count badge */}
      {count > 1 && (
        <div
          data-testid="drag-count-badge"
          className="bg-primary text-primary-foreground absolute rounded-full px-2 py-0.5 text-xs font-semibold shadow"
          style={{ top: -8, right: -8 }}
        >
          ×{count}
        </div>
      )}

      {/* Membership badges */}
      {hasBadges && (
        <div className="absolute top-1 left-1 flex flex-col gap-1" style={badgeStyle}>
          {item.isEphemeral && (
            <span className="inline-flex items-center gap-1 rounded bg-black/75 px-1.5 py-0.5 text-[10px] text-white">
              <Sparkles className="size-3 shrink-0" />
              <span className="truncate">Ephemeral</span>
            </span>
          )}
          {item.sourceCollectionName && (
            <span className="inline-flex max-w-[130px] items-center gap-1 rounded bg-black/75 px-1.5 py-0.5 text-[10px] text-white">
              <Library className="size-3 shrink-0" />
              <span className="truncate">{item.sourceCollectionName}</span>
            </span>
          )}
          {item.sourceDeckName && (
            <span className="inline-flex max-w-[130px] items-center gap-1 rounded bg-black/75 px-1.5 py-0.5 text-[10px] text-white">
              <Layers className="size-3 shrink-0" />
              <span className="truncate">{item.sourceDeckName}</span>
            </span>
          )}
        </div>
      )}
    </div>
  );
}

"use client";

import { SlimMtgCard } from "@/types/MtgCard";
import { useState } from "react";
import Image from "next/image";
import { ImageIcon } from "lucide-react";
import { useNewCardDragSource } from "@/hooks/drag-drop/useNewCardDragSource";
import { clsx } from "cn";
import { CARD_BORDER_RADIUS, CARD_CORNER_RADIUS_X, CARD_CORNER_RADIUS_Y } from "@/lib/cardCorners";

/**
 * Available image size variants from Scryfall API
 */
type ImageVariant = "png" | "border_crop" | "large" | "normal" | "small";

/**
 * Props for the CardArtView component
 */
interface CardArtViewProps {
  /** The MTG card to display */
  card: SlimMtgCard;
  /** Which image size variant to display */
  variant: ImageVariant;
  /** Optional CSS classes to apply to the root element */
  className?: string;
  /** Whether multi-faced cards should be flippable on click */
  flippable?: boolean;
  /** Whether the card should be draggable (for drag & drop) */
  draggable?: boolean;
  /** Optional explicit width (overrides h-full behavior) */
  width?: number | string;
  /** Optional explicit height (overrides h-full behavior) */
  height?: number | string;
  /** Whether to prioritize loading this image (for LCP optimization) */
  priority?: boolean;
}

/**
 * Dimensions for each image variant from Scryfall
 * Used to maintain proper aspect ratios
 */
const IMAGE_DIMENSIONS: Record<ImageVariant, { width: number; height: number }> = {
  png: { width: 745, height: 1040 },
  border_crop: { width: 480, height: 680 },
  large: { width: 672, height: 936 },
  normal: { width: 488, height: 680 },
  small: { width: 146, height: 204 }
};

/**
 * Props for the internal CardImage component
 */
interface CardImageProps {
  /** URI of the card image, or undefined if not available */
  imageUri: string | undefined;
  /** Alt text for the image */
  alt: string;
  /** Natural width of the image */
  width: number;
  /** Natural height of the image */
  height: number;
  /** Optional explicit container width */
  containerWidth?: number | string;
  /** Optional explicit container height */
  containerHeight?: number | string;
  /** Whether to prioritize loading this image (for LCP optimization) */
  priority?: boolean;
}

/**
 * CardArtView component - displays MTG card art with optional flipping for multi-faced cards
 *
 * Handles both single-faced and multi-faced cards (MDFCs, transforming cards, etc.)
 * When flippable is true and the card has multiple faces, clicking cycles through them
 */
export default function CardArtView({
  card,
  variant,
  className,
  flippable = false,
  draggable = false,
  width: explicitWidth,
  height: explicitHeight,
  priority = false
}: CardArtViewProps) {
  const dimensions = IMAGE_DIMENSIONS[variant];

  // Check if card faces have their own images (e.g., MDFCs, transforming cards)
  const cardFaces = card.card_faces;
  const hasFaceImages = cardFaces && cardFaces.length > 0 && cardFaces[0].image_uris;

  let images: CardImageProps[];

  if (hasFaceImages) {
    images = cardFaces.map((face) => ({
      imageUri: face.image_uris?.[variant],
      alt: face.name,
      width: dimensions.width,
      height: dimensions.height,
      containerWidth: explicitWidth,
      containerHeight: explicitHeight,
      priority
    }));
  } else {
    images = [
      {
        imageUri: card.image_uris?.[variant],
        alt: card.name,
        width: dimensions.width,
        height: dimensions.height,
        containerWidth: explicitWidth,
        containerHeight: explicitHeight,
        priority
      }
    ];
  }

  const isMultiFaced = images.length > 1;
  const shouldBeFlippable = flippable && isMultiFaced;

  // Make image draggable if specified
  const { isDragging, dragRef } = useNewCardDragSource(card, draggable);

  // Determine container style based on explicit dimensions
  const containerStyle: React.CSSProperties = {};
  if (explicitWidth) containerStyle.width = explicitWidth;
  if (explicitHeight) containerStyle.height = explicitHeight;
  // If no explicit dimensions, default to h-full (existing behavior)
  if (!explicitWidth && !explicitHeight) containerStyle.height = "100%";

  if (shouldBeFlippable) {
    return (
      <div
        ref={dragRef as unknown as React.LegacyRef<HTMLDivElement>}
        className={clsx(
          "flex items-center justify-center",
          isDragging && "opacity-50",
          className // eslint-disable-line tailwindcss/no-custom-classname
        )}
        style={containerStyle}
      >
        <FlippableCard faces={images} />
      </div>
    );
  }

  return (
    <div
      ref={dragRef as unknown as React.LegacyRef<HTMLDivElement>}
      className={clsx(
        "flex flex-row items-center justify-center gap-2",
        isDragging && "opacity-50",
        className // eslint-disable-line tailwindcss/no-custom-classname
      )}
      style={containerStyle}
    >
      {images.map((image, index) => (
        <div key={index} className="flex size-full items-center justify-center">
          <CardImage {...image} />
        </div>
      ))}
    </div>
  );
}

/**
 * A multi-faced card that turns over in 3D when clicked (or activated from the keyboard).
 *
 * The classic CSS card flip: the card-shaped flip target sets the `perspective`, and inside
 * it a `preserve-3d` "rotor" holds two stacked faces with `backface-visibility: hidden`, the
 * back one pre-turned by 180°. Each flip adds another 180° to the rotor, so the card keeps
 * turning the same way rather than rewinding. Both faces stay mounted, so the back image
 * has already loaded by the time it's turned over. With reduced motion the flip is instant.
 *
 * The "Click to flip" hover overlay is part of each face, so it covers exactly the card
 * (never the possibly much larger area around it) and turns over with it.
 */
function FlippableCard({ faces }: { faces: CardImageProps[] }) {
  // How many half-turns the card has made; the face showing is `flips % faces.length`.
  const [flips, setFlips] = useState(0);
  const n = faces.length;
  const showingBack = flips % 2 === 1;
  // The face up now, and the one the next flip reveals. With the usual two faces these
  // never change slot: the front is always face 0 and the back always face 1.
  const current = flips % n;
  const next = (flips + 1) % n;
  const slots = showingBack ? [next, current] : [current, next];
  const flip = () => setFlips((f) => f + 1);
  const { width, height, containerWidth, containerHeight } = faces[0];

  return (
    <CardShape
      width={width}
      height={height}
      containerWidth={containerWidth}
      containerHeight={containerHeight}
    >
      <div
        role="button"
        tabIndex={0}
        aria-label={`Flip card (showing ${faces[current].alt})`}
        onClick={flip}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            flip();
          }
        }}
        className="group focus-visible:ring-ring absolute inset-0 cursor-pointer outline-none focus-visible:ring-2"
        style={{
          borderRadius: CARD_BORDER_RADIUS,
          // On the rotor's parent (perspective only applies to direct children), and three
          // card-heights deep (the card box's height, in units of the size container
          // around it) so thumbnails and the big view turn over with the same depth.
          perspective: `calc(min(100cqh, 100cqw * ${height} / ${width}) * 3)`
        }}
        data-testid="card-flipper"
        data-face={current}
      >
        <div
          className="absolute inset-0 transition-transform duration-600 ease-in-out transform-3d motion-reduce:transition-none"
          style={{ transform: `rotateY(${flips * 180}deg)` }}
          data-testid="card-flip-rotor"
        >
          {slots.map((faceIndex, slot) => (
            <div
              key={slot}
              className="absolute inset-0 backface-hidden"
              style={slot === 1 ? { transform: "rotateY(180deg)" } : undefined}
              aria-hidden={slot !== (showingBack ? 1 : 0)}
            >
              <CardFace {...faces[faceIndex]} />
              {/* On each face, so it turns over with the card instead of hanging flat
                  in front of it mid-flip. */}
              <div
                className="pointer-events-none absolute inset-0 flex items-center justify-center bg-gray-700/20 text-center text-lg font-semibold text-white opacity-0 transition-opacity group-hover:opacity-100"
                style={{ borderRadius: CARD_BORDER_RADIUS }}
                aria-hidden="true"
              >
                Click to flip
              </div>
            </div>
          ))}
        </div>
      </div>
    </CardShape>
  );
}

/**
 * CardShape - sizes a card-shaped box inside whatever space its caller gives it.
 *
 * The outer box fills that space, which isn't always card-shaped (the details pane hands
 * it the whole pane). The inner box is the largest card-shaped rectangle that fits,
 * centred, so rounded corners, overlays and the flip all land on the card itself rather
 * than a letterboxed area around it. `cq` units measure the outer box (a size container);
 * in the common case where the outer box already has the card's aspect ratio, the inner
 * box simply fills it.
 */
function CardShape({
  width,
  height,
  containerWidth,
  containerHeight,
  children
}: {
  width: number;
  height: number;
  containerWidth?: number | string;
  containerHeight?: number | string;
  children: React.ReactNode;
}) {
  const style: React.CSSProperties = {
    aspectRatio: `${width} / ${height}`,
    // A size container, so the card-shaped inner box below can measure it.
    containerType: "size"
  };

  if (containerWidth) style.width = "100%";
  if (containerHeight) style.height = "100%";
  // Default to h-full if no explicit dimensions provided (backward compatibility)
  if (!containerWidth && !containerHeight) style.height = "100%";

  return (
    <div className="relative" style={style}>
      <div
        className="absolute inset-0 m-auto"
        style={{
          width: `min(100cqw, 100cqh * ${width} / ${height})`,
          height: `min(100cqh, 100cqw * ${height} / ${width})`
        }}
      >
        {children}
      </div>
    </div>
  );
}

/**
 * CardImage component - renders a single card image or placeholder
 *
 * Uses Next.js Image component for optimization
 * Maintains aspect ratio using CSS aspect-ratio property
 */
function CardImage(props: CardImageProps) {
  return (
    <CardShape
      width={props.width}
      height={props.height}
      containerWidth={props.containerWidth}
      containerHeight={props.containerHeight}
    >
      <CardFace {...props} />
    </CardShape>
  );
}

/**
 * CardFace - one card image filling its (card-shaped) parent, clipped to a real card's
 * rounded corners: Scryfall scans fill the area outside the corners with white or black.
 * Shows a placeholder until the image loads, and a "No image available" box if there is
 * no image or it fails to load.
 */
function CardFace({ imageUri, alt, width, height, priority = false }: CardImageProps) {
  // Which source has finished loading (or failed). Keyed by URI rather than a bare
  // boolean so that switching to a different card automatically counts as "not loaded"
  // again without an effect: the placeholder shows the moment the source changes.
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const loaded = imageUri !== undefined && loadedSrc === imageUri;
  const failed = imageUri !== undefined && failedSrc === imageUri;

  if (!imageUri || failed) {
    return (
      <div
        className="bg-muted text-foreground/70 absolute inset-0 flex items-center justify-center overflow-hidden border p-4 text-center text-sm"
        style={{ borderRadius: CARD_BORDER_RADIUS }}
        data-testid="card-image-unavailable"
      >
        No image available{alt !== "" && ` for ${alt}`}
      </div>
    );
  }

  // The image is keyed by its URI so a new card never keeps showing the previous card's
  // bitmap while its own is still downloading; the placeholder sits beneath it until
  // `onLoad` fires (next/image also fires it for already-cached images).
  return (
    <div
      className="absolute inset-0 overflow-hidden"
      style={{ borderRadius: CARD_BORDER_RADIUS }}
      data-testid="card-image"
      data-loaded={loaded ? "true" : "false"}
    >
      {!loaded && <CardImagePlaceholder width={width} height={height} />}
      <Image
        key={imageUri}
        src={imageUri}
        alt={alt}
        fill
        // `cover`, not `contain`: the box already has the image's aspect ratio, and a
        // custom-set image that's slightly off still fills out to the corners.
        className={clsx(
          "object-cover transition-opacity duration-200",
          loaded ? "opacity-100" : "opacity-0"
        )}
        sizes="(max-width: 640px) 40vw, (max-width: 1024px) 25vw, 286px"
        // Same-origin images (custom-set cards, /api/custom-images/…) sit behind the
        // auth proxy, which the Next optimizer can't pass, so they load directly.
        unoptimized={imageUri.startsWith("/")}
        priority={priority}
        onLoad={() => setLoadedSrc(imageUri)}
        onError={() => setFailedSrc(imageUri)}
      />
    </div>
  );
}

/**
 * CardImagePlaceholder - a card-shaped, softly pulsing stand-in shown while a card
 * image is still downloading. It is an SVG drawn in the image's natural aspect ratio
 * and scaled with `xMidYMid meet`, which letterboxes it exactly like the real image's
 * `object-contain` does - so whatever box the image will occupy (a full-width pane, a
 * fixed deck-view slot), the placeholder is the same card-shaped area, never the whole box.
 */
export function CardImagePlaceholder({
  width,
  height,
  className
}: {
  /** Natural image width (defines the aspect ratio) */
  width: number;
  /** Natural image height (defines the aspect ratio) */
  height: number;
  className?: string;
}) {
  const cornerX = width * CARD_CORNER_RADIUS_X;
  const cornerY = height * CARD_CORNER_RADIUS_Y;
  const inset = width * 0.05;
  const iconSize = width * 0.22;
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="xMidYMid meet"
      className={clsx(
        "absolute inset-0 size-full animate-pulse",
        className // eslint-disable-line tailwindcss/no-custom-classname
      )}
      data-testid="card-image-placeholder"
      aria-hidden="true"
    >
      <rect width={width} height={height} rx={cornerX} ry={cornerY} className="fill-muted" />
      <rect
        x={inset}
        y={inset}
        width={width - inset * 2}
        height={height - inset * 2}
        rx={cornerX * 0.6}
        ry={cornerY * 0.6}
        className="stroke-muted-foreground/20 fill-none"
        strokeWidth={width * 0.006}
      />
      <ImageIcon
        x={(width - iconSize) / 2}
        y={(height - iconSize) / 2}
        width={iconSize}
        height={iconSize}
        strokeWidth={1.5}
        className="text-muted-foreground/40"
      />
    </svg>
  );
}

/**
 * Props for SimpleCardArtView component
 */
interface SimpleCardArtViewProps {
  /** The MTG card to display */
  card: SlimMtgCard;
  /** Which image size variant to display */
  variant: ImageVariant;
  /** Width of the image container */
  width: number | string;
  /** Height of the image container */
  height: number | string;
}

/**
 * SimpleCardArtView component - renders a card image without flipping or dragging logic
 *
 * For cards with multiple faces, displays the first face's image
 */
export function SimpleCardArtView({ card, variant, width, height }: SimpleCardArtViewProps) {
  const dimensions = IMAGE_DIMENSIONS[variant];

  // Check if card faces have their own images
  const cardFaces = card.card_faces;
  const hasFaceImages = cardFaces && cardFaces.length > 0 && cardFaces[0].image_uris;

  const imageUri = hasFaceImages ? cardFaces[0].image_uris?.[variant] : card.image_uris?.[variant];

  const alt = hasFaceImages ? cardFaces[0].name : card.name;

  return (
    <CardImage
      imageUri={imageUri}
      alt={alt}
      width={dimensions.width}
      height={dimensions.height}
      containerWidth={width}
      containerHeight={height}
    />
  );
}

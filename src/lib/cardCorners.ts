/**
 * Rounded card corners, shared by every place that draws a card image.
 *
 * Scryfall's card scans are full rectangles, so the area outside a real card's rounded
 * corners is filled with white or black. Clipping each image to the card's corner radius
 * makes those corners transparent.
 *
 * A real card is 63 × 88 mm with ~3 mm corners. Expressed as a fraction of each side (an
 * elliptical radius) it scales with the image at any size: 3/63 ≈ 4.75% of the width and
 * 3/88 ≈ 3.5% of the height, the same values Scryfall's own site uses for these images.
 */
export const CARD_CORNER_RADIUS_X = 4.75 / 100;
export const CARD_CORNER_RADIUS_Y = 3.5 / 100;

/** The corner radius as a CSS `border-radius` value, for a box with the card's aspect ratio. */
export const CARD_BORDER_RADIUS = "4.75% / 3.5%";

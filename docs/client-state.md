# Client state, data fetching & UI

## TanStack Query

All server state goes through TanStack Query. Hooks live in `src/hooks/react-query/`
(e.g. `useCardsSearch`, `useRetrieveCollectionDetails`, `useRetrieveDeckDetails`,
`useCreatePhysicalCard`, `useDeckCardOp`, and the deck-arrangement hooks in
`useDeckSections` / `useDeckColumns`; `useSortSection` re-columns a section and `useReorderSections` reorders sections optimistically). Query keys: `["collection-summaries"]`,
`["collection-details", id]`, `["deck-summaries"]`, `["deck-details", id]`,
`["card-locations", name]`, `["tags"]`, `["user-settings"]`, `["ai-status"]`,
`["card-prices", ids]`, `["exchange-rate", target]`.

Cross-kind moves (deck placement ↔ collection membership) change a badge on the "other"
side, so the physical-card/deck mutations broadly invalidate both `["collection-details"]`
and `["deck-details"]` plus `["card-locations"]` (see `src/hooks/react-query/invalidate.ts`).
Provider in `src/context/QueryProvider.tsx`; all providers composed in
`src/context/Providers.tsx`.

## React Context (cross-component UI state)

- **`CardSelectionContext`** — the selected printing **plus, optionally, the physical
  copies it was clicked as** — `selectedCopies: { cardId, physicalCardIds, finish, condition, isProxy, copyPrice?, locationName? }`,
  set via `setSelectedCard(card, copies?)`; omitting `copies` (as the search page does)
  clears it, and a `cardId` mismatch is dropped; both persist in localStorage. Collection
  rows (`copiesFromRow`), deck cards (`copiesFromPhysical`, both in
  `src/lib/selectedCopies.ts`) and card-locations rows pass their copies.
- **`OpenEntitiesContext`** — tracks which collections **and** decks are pinned to the app
  bar. There is no "open" state: every collection/deck is either **pinned** (inline in the
  app bar as a drop target, its x button unpins) or **unpinned**. The app bar's "More" menu
  lists **every** collection and deck, pinned or not, arranged by
  [folder](data-model.md#folders): each folder is a submenu (subfolders nest further), and
  each level lists its subfolders, then collections, then decks, each alphabetically
  (`compareNames`: case-insensitive, numeric-aware). Each row has a pin toggle — a filled pin
  when pinned (click to unpin), disabled for the active collection/deck, which are always
  pinned. A folder holding the current page is highlighted, and the More trigger is
  highlighted when the current page is an entity without a visible inline button.
  **Overflow:** `OpenCollectionButtons` measures the pinned buttons (all stay mounted; a
  `ResizeObserver` on the strip re-fits on resize) and shows only the leading ones that fit
  beside More (`countFitting`); the rest get `data-overflowed`, are `invisible`/`inert` and
  absolutely positioned, and are reached through More — so pins never slide under the
  controls on the right. Below `lg` the Card Search / Scan / My cards links show icons only,
  and below `2xl` the title is the short "YAMTG DB", to leave the pins room. Each pin's
  unpin x is its own button beside the link (never nested inside it). Its `{ id, kind }` refs are server-synced via
  `useServerSetting("pinnedEntities", …)`, seeded once from the pinned entries of the legacy
  `openEntities` section (`migrate`) and union-merged with pins made while the settings query
  was in flight. Exposes `pinnedEntities` (active collection, active deck, then pin order) /
  `unpinnedEntities` (everything else, collections first), `isPinned` / `pinEntity` /
  `unpinEntity`, and `activeCollection`/`activeDeck` + `setActiveCollection`/`setActiveDeck`/
  `setActiveEntity`. The active entities are always pinned and `unpinEntity` refuses them; an
  effect persists their pin, so a formerly active entity stays pinned (and becomes
  unpinnable) once something else is active. `useCreateCollection` / `useCreateDeck` pin the
  new entity on success, so new collections/decks start pinned; visiting a detail page does
  not pin it. The
  card-search and collection-row "Add to collection/deck" submenus list the pinned entities.
- **`ScanContext`** — scan results between `/scan` and `/scan/results`.
- **`SettingsContext`** — server-synced user preferences (see
  [user-settings-and-ai.md](user-settings-and-ai.md)); `useCardPreviewSettings()` holds the
  card-preview preferences with safe defaults + delay clamping, persisted via
  `useServerSetting` with a one-time migration from the legacy `"settings/card-preview"`
  localStorage key. Currently controls the hover
  card preview (`CardPopup`): `enabled`, `size` (`small`/`normal`/`large`), and `delayMs`
  (500–2000, 100ms steps). `CardsTable` and `CollectionTable` read it to gate the popup,
  set the hover delay, and pass the size; `CardPopup` is **size-aware** (size → container
  height + Scryfall image variant). Edited live on the `/settings` page (saves immediately,
  no save button).
- **`SearchDocsContext`** — open-state + example-inserter bridge for the docked search-help
  panel (see [search-engine.md](search-engine.md)).
- **`AiChatContext`** — open-state + viewed-entity context for the docked AI chat panel;
  only one docked panel open at a time (see [user-settings-and-ai.md](user-settings-and-ai.md)).

## Device-local state (localStorage via `useLocalStorage`)

Deliberately **not** server-synced: panel layout, per-page search strings, the selected
card, the collection price toggle, the selected-card panel's tab, and the deck-editor zoom.

- **Search-string persistence**: the Card Search page persists its full
  `SearchControlsValues` under `"search-panel-params"`, and each collection's search string
  is persisted separately under `collection-search-<id>` (`collectionSearchStorageKey` in
  `src/lib/collectionUtils.tsx`). The collection detail page (`collections/[id]/page.tsx`)
  holds the keyed body in a `key={id}` child so the hook re-reads the right key per
  collection.
- **Collection price toggle**: `useLocalStorage("collection-show-prices")`.
- **Deck-editor zoom**: one value for every deck under `"deck-view-zoom"`
  (`DECK_ZOOM_STORAGE_KEY`), read through `clampZoom` so a bad stored value falls back to
  100%. See [Deck-editor zoom](#deck-editor-zoom).
- **Panel layout** (`react-resizable-panels` v4): `MainWorkspace` keeps the card-details
  column's width (a percentage) under `layout/main-panels` itself (`storedDetailsWidth`
  also accepts the pre-v4 `[details, content]` array); the image/details split is saved by
  the library's `useDefaultLayout` (`react-resizable-panels:layout/card-panel`); the
  selected-card tab under `layout/card-panel-tab`. The card-details column starts collapsed
  while no card is selected and opens at the remembered width when one is; a collapsed
  width is never saved as that width. v4 reads bare numeric sizes as **pixels**, so panel
  sizes are written as `"20%"` strings, and panels need an `id` to appear in a layout.

## Per-tab view state (sessionStorage)

"Where was I" state that should survive leaving a page and coming back (client navigation
or a reload), but should not follow the user into a new tab, lives in sessionStorage.
`useSessionStorage` is the sessionStorage twin of `useLocalStorage` (both wrap
`useStoredState` in `src/hooks/`), and **`usePersistentScroll(ref, { storageKey, ready,
resetKey })`** remembers a scroll container's position:

- It saves `{ key, top }` on scroll, but only once it has restored (or been reset), so the
  clamping scroll events while content loads can't overwrite the saved position.
- It restores the position the first time `ready` is true, and only if the saved `key`
  matches the current `resetKey`. A remount onto different results therefore starts at the
  top.
- When `resetKey` changes it scrolls to the top and saves `top: 0`.

Users:

- **Card Search (desktop)**: the results page number is `useSessionStorage`
  (`SEARCH_PAGE_STORAGE_KEY`). The table's scroll uses `SEARCH_SCROLL_STORAGE_KEY`, with
  `SearchResults`' `resultsKey` (query + sort + page length + owned + page) as the
  `resetKey`. So changing page or changing the search scrolls the table to the top, while
  leaving and coming back keeps both the page and the scroll. `SearchControls` re-emits its
  values on mount, so `onSearchChange` only resets to page 1 when the values actually
  differ (`sameSearch`). `storeSearchQuery` clears both keys, so links into search open on
  page 1, at the top. (The table scrolls inside its own `Table` container, reached through
  the `containerRef` prop, not the window.)
- **Collection view**: each collection's table scroll (`collection-scroll-<id>`) and its
  "hide cards in decks" toggle (`collection-hide-deck-cards-<id>`); the keys come from
  `src/lib/collectionUtils.tsx`. There is no `resetKey`.

The jsdom setup clears sessionStorage after every test.

Tests: jsdom `src/hooks/__tests__/usePersistentScroll.test.tsx`,
`useSessionStorage.test.ts`, `card-search-page/__tests__/SearchResults.test.tsx` and
`searchParamsStorage.test.ts`, and the toggle/scroll blocks in `CollectionTable.test.tsx`;
e2e `e2e/searchPageMemory.spec.ts` (fakes three pages of `/api/cards` results; page change
scrolls to the top, and the page and scroll survive leaving, coming back, and a reload).

## Selected-card panel

One shared component, **`src/components/card-details/CardDetailsPanel.tsx`**, renders the
selected card in `DesktopMainWorkspace`'s left column: the `CardArtView` image plus
**`CardDetailsTabs`** — **Text** (`CardTextView`, the default), **Copies**
(`CardLocationsView`, with the owned-copy count as a badge on the tab, read from the same
`useCardLocations` query so it costs nothing extra) and **Prices** (`CardPricesPanel`, see
[pricing.md](pricing.md)).

Tabs replaced the former three-way vertical split (image / locations / text), which at the
~340px column width the resizable layout encourages left the locations table scrolling
sideways and the rules text below the fold; each tab now gets the whole lower pane. Radix
unmounts inactive tab content, so the Copies and Prices tabs fetch only when shown. The
split layout is a vertical `ResizablePanelGroup` persisted by react-resizable-panels
itself via `useDefaultLayout` (**`layout/card-panel`**; image pane `collapsible`, min 20%, tabs
min 25%), and the last tab is remembered under **`layout/card-panel-tab`**
(`useLocalStorage`; unknown values fall back to Text).

**`CardLocationsView`** is a narrow-column **list**, not a table: one row per (collection,
printing, finish, condition, notes, tags) group (`data-testid="card-location-row"`,
`data-location-type`), deck rows nested (indented) under their collection row; line one is
the location name, `N (M free)` count and an explicit **open** icon button
(`aria-label="Open collection|deck <name>"`), line two (collection rows only) the set icon
+ code, `CardAttributeBadges`, tag chips and notes with **no "—" placeholders**, and the
copies' price (`data-testid="card-location-price"`, `data-price-kind` copy/estimate/proxy
via `copySetFromCopies` + `copyPriceView`, quotes from one `useCardPriceQuotes` over the
listed printings, with a `RefreshPriceButton physicalCardIds` for that row). Clicking a
row selects the card with those copies.

**Hydration:** the selection, the remembered tab and the workspace panel sizes come from
localStorage, which the server can't see, so `MainWorkspace` renders a blank frame until
**`useMounted()`** (`src/hooks/useMounted.ts`, a `useSyncExternalStore` with a `false`
server snapshot — no effect, no state, no lint suppression) reports true. **Use
`useMounted` for any other SSR'd client UI whose first frame depends on
`useLocalStorage`.**

**Loading placeholders:** the Copies tab's count badge is replaced by a same-sized pulsing
pill (`data-testid="copies-tab-count-pending"`) while `useCardLocations` is loading, so the
label never jumps; and every card image rendered through **`CardArtView`** /
`SimpleCardArtView` (the selected-card panel, deck-view stacks, drag previews, hover popup,
Fill dialog) goes through the internal `CardImage`, which keys the `next/image` by its URI
(so a newly selected card never keeps showing the previous card's bitmap) and shows the
pulsing **`CardImagePlaceholder`** (`data-testid="card-image-placeholder"`) beneath a
transparent image until `onLoad` fires — an SVG drawn in the variant's natural aspect ratio
with `preserveAspectRatio="xMidYMid meet"`, so it is always the card-shaped area the image
will occupy (`data-loaded` on the `card-image` wrapper; loaded/failed state is tracked per
URI so a card change resets it without an effect; `onError` falls back to the "No image
available" box, `data-testid="card-image-unavailable"`).

**Rounded card corners:** Scryfall scans are full rectangles with white or black outside a
real card's rounded corners, so `CardImage` clips every card image (and the "No image" box
and placeholder) to the card's corner radius from `src/lib/cardCorners.ts` — `4.75% / 3.5%`
(a 63×88 mm card's ~3 mm corners, the values Scryfall's own site uses), an elliptical
percentage radius that scales with the image. A percentage radius only matches the card
when the clipped box has the card's aspect ratio, and the outer `card-image` box doesn't
always (the selected-card pane hands it the whole pane). So the outer box is a size
container (`container-type: size`) and an absolutely positioned inner box, sized
`min(100cqw, 100cqh × w/h)` × `min(100cqh, 100cqw × h/w)` and centred with `m-auto`, is the
largest card-shaped rectangle that fits (`CardShape`). Inside it each `CardFace` carries the
radius and `overflow-hidden`, and the image fills it with `object-cover`. Callers should not
put a `bg-*` backdrop directly behind a card image, or it shows through the transparent
corners. The PDF deck export clips its images the same way (see
[deck-export.md](deck-export.md)).

**3D flip:** a `flippable` multi-faced `CardArtView` renders `FlippableCard`, a classic CSS
card flip inside that card-shaped box. The flip target (`data-testid="card-flipper"`,
`role="button"`, Enter/Space also flip, `data-face` = face showing) sets a `perspective` of
three card-heights (in `cq` units, so thumbnails and the big view turn with the same depth;
it must sit on the rotor's direct parent). Inside it a `transform-3d` rotor
(`card-flip-rotor`) holds two `backface-hidden` face slots, the back one pre-turned
`rotateY(180deg)`. Each flip adds 180° to the rotor (so it always turns the same way;
`motion-reduce` makes it instant), both faces stay mounted (the back image is preloaded),
and the face turned away is `aria-hidden`. The "Click to flip" hover overlay is part of each
face, so it covers exactly the card and turns with it. With more than two faces the hidden
slot always holds the next face.

Tests: jsdom `src/components/__tests__/CardArtView.test.tsx`,
`src/components/card-details/__tests__/CardDetailsPanel.test.tsx`,
`src/components/__tests__/CardLocationsView.test.tsx`,
`src/hooks/__tests__/useMounted.test.tsx`; e2e
`e2e/cardDetailsPanel.spec.ts` (Text tab first, nested deck row, no horizontal overflow,
tab persistence, open button).

## Search-page keyboard shortcuts & context menu

In `CardsTable.tsx` (desktop only — gated on the table container having focus): arrow
up/down move the selection, `+`/`=` adds the selected card to the **active collection**
(`handleAddToCollection`), and `d` adds it to the **active deck** via
`useAddCardToActiveDeck` (`src/hooks/useAddCardToActiveDeck.ts`), which mirrors the
search→deck drag — creates the copy in the active collection, places it into the deck's
first section/column, and toasts if either active entity is missing. `shift+d` calls the
same hook with `{ ephemeral: true }`, creating the copy as an **ephemeral** (no
`collectionId` sent, no active collection required). `CardsTableRow` surfaces all three as
context-menu items (plus "Add to collection"/"Add to deck" submenus over the open
entities). The collection table's equivalents are described in
[data-model.md](data-model.md#quantity-is-display-only).

## Drag-and-drop (react-dnd, HTML5 backend)

Sources/targets in `src/hooks/drag-drop/`. Two drag item types: `NEW_CARD` (from search)
and `PHYSICAL_CARD` (one or more existing copies). All drop targets delegate to a single
dispatcher, **`useDropDispatch`**, which implements the six drag scenarios:
search→collection (create), search→deck (create in active collection, then place — errors
via toast if no active collection), collection↔collection (change `collectionId`),
collection/deck→deck (place, clearing any prior deck), deck→collection (clear `deckId`,
optionally change collection). A multi-copy drag is batched: at most one
`POST /api/decks/[id]/cards` plus one bulk `PATCH /api/physical-cards`, never one request
per copy. Ephemeral cards may only be reordered within their own deck
(`PhysicalCardDragItem.isEphemeral`). The collection table shows each card's deck badge;
the deck view shows each card's collection badge. The collection table is **virtualized**
with `@tanstack/react-virtual` (no pagination, no manual row reorder).

**Move to section** (no drag): a deck card's right-click menu has a **Move to section**
submenu that lists the deck's other sections, in display order, with a muted kind label
for sideboards and scratch areas. The list comes from `DeckSectionTargetsProvider`
(`deck-view/DeckSectionTargetsContext.tsx`, provided by `DeckView`); outside a provider it
is empty, and the submenu is hidden when there's no other section. Choosing a section
moves just that card with `op: "move"`, using the target's last column id and no index,
so the card lands at the bottom of that column. For a section with no columns,
`columnId` is omitted and `findOrCreateColumn` makes one on the server. Tests: the
"move to section" block in `deck-view/__tests__/DeckColumn.test.tsx`; e2e
`e2e/moveToSection.spec.ts` (its own deck: move to a sideboard's last column, reload, move
back).

**Section reorder** is a separate, third item type, `DECK_SECTION`
(`DeckSectionDragItem`), in `useDeckSectionDrag.ts`; it never goes through
`useDropDispatch`, and no card target accepts it. The section header's grip handle is the
drag source, with the header row as the native drag image. Each whole section is the drop
target, and the pointer's half of it picks before/after. `moveSectionInOrder`
(`src/lib/deckUtils.ts`) computes the new order and returns null for no-op drops, which
hides the indicator and sends nothing. Sections are spaced with padding rather than
margins, so the gap between two sections is still a drop target, and the indicator line
sits centred in it. The dragged section fades to 40% while in flight. Persistence and
validation are in [data-model.md](data-model.md#reordering-sections).

Tests: unit `src/lib/__tests__/deckUtils.test.ts`; jsdom the reorder block in
`deck-view/__tests__/DeckSection.test.tsx` and
`src/hooks/react-query/__tests__/useReorderSections.test.tsx`; integration
`tests/integration/decks.test.ts`; e2e `e2e/sectionReorder.spec.ts` (drag, reload, drag
back; no request for no-op drops).

## Deck-editor zoom

The deck page header's **`DeckZoomSlider`** sets a zoom percent (20–200, default 100) that
the page passes to `DeckView`, which publishes it through **`DeckZoomProvider`**
(`deck-view/DeckZoomContext.tsx`). `DeckSection` and `DeckColumn` read the scaled
`cardWidth` / `cardHeight` / `overlapOffset` / `columnGap` from
**`useDeckCardDimensions()`** (100% outside a provider) instead of fixed constants. All the
math is pure and unit-tested in **`src/lib/deckZoom.ts`**, which also holds the 100% card
constants (`CARD_WIDTH`, `CARD_HEIGHT`, `OVERLAP_OFFSET`, `CONTAINER_OFFSET`).

- **Slider mapping:** the Radix slider runs over positions `0..200` and is piecewise
  linear (`sliderToZoom` / `zoomToSlider`): the left half is 20–100% and the right half
  100–200%, so 100% is exactly in the middle (marked with a tick).
- **Snapping:** pointer drags go through `sliderToSnappedZoom`, which pulls positions
  within `ZOOM_SNAP_DISTANCE` of the middle (≈91–111%) to exactly 100%. Keyboard input
  skips the snap, since an arrow-key step off 100% would land inside the zone and be
  pulled straight back. The percentage button resets to 100%.
- **Drop targeting** scales too: `DeckColumn`'s `computeIndex` and drop indicator use the
  zoomed `overlapOffset` (the column's 5px `CONTAINER_OFFSET` chrome is not scaled).
- **Small sizes:** the per-card overlay badges shrink with the card via CSS `zoom` (never
  enlarged past 100%) and are hidden below `OVERLAY_MIN_ZOOM` (40%); the empty-column
  placeholders drop their "Drop here" / "New column" labels below 50%. Above 125% the
  cards load Scryfall's `large` image instead of `normal`.
- The **drag preview** (`DeckColumnDragLayer`) is global, outside the provider, so
  `DeckColumn` records the zoom on the drag item (`origin.previewScale`). The preview is
  drawn at that size, with the same image variant and the same badge shrink/hide rules.
  Collection-row drags (no `previewScale`) and search-result drags stay at 100%.

Tests: unit `src/lib/__tests__/deckZoom.test.ts`; jsdom
`deck-view/__tests__/DeckZoomSlider.test.tsx`, the zoom block in `DeckColumn.test.tsx`, and
the zoom block in `dnd/__tests__/DeckColumnDragLayer.test.tsx`;
e2e `e2e/deckZoom.spec.ts` (keyboard ends, pointer snap, persistence across reload, reset).

## UI toolkit

**shadcn/ui** (shadcn CLI 4.x, `new-york` style, Radix base) in `src/components/ui/` +
**Tailwind CSS v4** (config in `globals.css` / `postcss.config.mjs`, no `tailwind.config`).
Components import Radix from the unified `radix-ui` package and `cn` from shadcn's `cn`
package (which replaced clsx + tailwind-merge; `@/lib/utils` re-exports it for app code).
A single `TooltipProvider` in `src/context/Providers.tsx` serves every `Tooltip`. `mana-font` renders mana
symbols. `sonner` toasts (through the themed `ui/sonner.tsx` `Toaster`, so they follow
light/dark) report every disallowed user action. Confirmations use
`src/components/ConfirmDialog.tsx` (an `AlertDialog` whose button names the action, with a
`destructive` style for irreversible deletes), never `window.confirm()`.

Accessibility conventions (enforced by `e2e/a11y.spec.ts`): every page has one `h1` (a
`sr-only` one where the design has no visible title) and headings don't skip levels; icon-only
buttons carry an `aria-label`; form controls are labelled by `htmlFor`/`id` or `aria-label`;
`ui/slider.tsx` forwards the slider's `aria-label` to its thumbs. Light-mode rarity colours
for set icons (`--rarity-*-fill` in `globals.css`) are darker than the dark-mode ones so they
keep 3:1 contrast on white.

### Colour themes

Besides light/dark mode (next-themes, device-local, the app bar's toggle), the user picks a
**colour theme** on the settings page, synced to their account (`appearance.theme`). The
registry is `src/lib/appThemes.ts`: `default` (plain shadcn neutral, the default) plus the
**mana family**, one theme per colour of Magic and colourless artifacts (`white`, `blue`,
`black`, `red`, `green`, `artifact`). Each has both a light and a dark mode.

- **Applying**: a theme is `<html data-app-theme="…">`; the default is the absence of the
  attribute and has no CSS. The root layout server-renders the attribute (no flash), and
  `SettingsContext` keeps it in step after a change (`applyAppTheme`). An unknown or removed
  id reads as the default (`normalizeAppTheme`), so old documents never break a page.
- **Styling**: everything lives in `src/app/themes.css`: per theme, the shadcn tokens for
  light and `.dark`, a display face (Figtree is the shared body face), and a signature in a
  fixed set of places: the app bar (`data-theme-slot="appbar"` on `AppBar`'s header), the
  wordmark (`data-theme-slot="wordmark"`, which also gets the theme's mana-symbol pip), the
  primary nav's active item, the selected card's image pane (`data-testid="card-image-pane"`)
  and the page ground. Keep those hooks stable when editing `AppBar` or the card panel.
- **Fonts**: `src/app/themeFonts.ts` loads every theme font with `preload: false` and puts
  their CSS variables on `<html>`; a browser downloads a font only once a rule using it
  applies, so the default theme loads none of them and a theme fetches only its own.
- **Adding a theme**: an id in `APP_THEME_IDS` and an `APP_THEMES` entry (the picker's
  name, description, swatch colours and mana symbol), its blocks in `themes.css` (a
  unit test checks both modes exist and the pip colour matches), any new font in
  `themeFonts.ts`, and it joins `e2e/themes.spec.ts`'s axe sweep automatically.

Regenerating components (`npx shadcn add <name> --overwrite`, then Prettier) overwrites three
deliberate local changes, each marked "Local change to the shadcn component" in its file:
`ui/slider.tsx` (labels on the thumbs, `thumbProps`), `ui/table.tsx` (`stickyHeader`,
`containerRef`) and `ui/context-menu.tsx`, below. Check `git diff` for them afterwards.

`ui/context-menu.tsx` differs from stock shadcn in one way: its items ignore the release of
any button but the primary one. Radix selects an item when a press that began elsewhere is
released over it, and a context menu opens on the right-button press. Near the bottom of the
window the menu shifts up (and during its zoom-in animation briefly spreads) under the
pointer, so the same right-click's release used to run an item such as "Remove from deck" or
"Delete card permanently". Keep this if the component is regenerated
(`ui/__tests__/context-menu.test.tsx` covers it).

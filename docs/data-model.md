# Data model: cards, physical copies, collections & decks

This is the core domain model. Read it before touching collections, decks, or
drag-and-drop.

## Data layer (`src/db/`, `src/types/`)

- **`src/db/mongoose.ts`** — `connectDB()` caches the connection on `global.mongoose` to
  survive Next.js hot-reload. **Every API route must `await connectDB()` before touching a
  model.**
- **`src/db/schema.ts`** — all Mongoose schemas/models, guarded with the
  `mongoose.models.X || mongoose.model(...)` pattern (required so re-imports during
  hot-reload don't throw). **Consequence: a running dev server keeps the first-registered
  schema for the life of the process** — after editing any schema (adding a field, a
  sub-schema, an enum) restart `next dev`, or writes silently drop the new field under
  `strict: true` while the reloaded route/zod code accepts it (symptom: the API returns 200
  but the response/document lacks the field). Models: `CardData`, `PhysicalCardModel`,
  `CollectionModel`, `DeckModel`, `UserModel`, `TagModel`, `SetSvgModel`,
  `CardRulingModel`, `RulesCacheModel`, `ExchangeRateModel`, `UserSettingsModel`.
- Plain TS interfaces in `src/types/` are the source of truth for document shapes; schemas
  are typed against them. The `MtgCard` shape mirrors Scryfall's card JSON.

## Entities

### `CardData` (`src/types/MtgCard.ts`)

Scryfall reference card data. The model is named `CardData` to disambiguate from physical
copies, but is **pinned to the Mongo collection `cards`** (`{ collection: "cards" }` in the
schema) so the bulk import and `$lookup`s stay stable. Cards are referenced everywhere by
Scryfall string `id`, **not** Mongo `_id`. Cards also carry `prices` /
`prices_updated_at` (see [pricing.md](pricing.md)) and `released_at`
(see [database-seeding.md](database-seeding.md)).

User-imported **custom-set** cards live in the same collection, flagged with a sparse
`custom: true` (absent = Scryfall); their set metadata is in `customsets`
(`CustomSetModel`) and their images in GridFS. They must survive Scryfall imports — see
[custom-sets.md](custom-sets.md).

### `PhysicalCard` (`src/types/PhysicalCard.ts`)

One document per physical card copy:
`{ owner, cardId, collectionId? (nullable), deckId? (optional), notes?, tags?, finish?, condition?, price? }`.

**Invariant: every physical card belongs to at most one collection and is assigned to at
most one deck.** The `collectionId`/`deckId` back-refs are the **source of truth for
membership** and power the cross-membership badges.

#### Finish & condition

Per-copy physical attributes, defined once in the pure, client-safe
**`src/lib/cardAttributes.ts`**: `finish` ∈ `nonfoil | foil | etched` (mirrors Scryfall's
`finishes` vocabulary, which its price fields key on: `usd` / `usd_foil` / `usd_etched`)
and `condition` ∈ `NM | LP | MP | HP | DMG` (the TCGplayer five-grade scale).

**Both are optional on the document and an absent value IS the default
(`nonfoil` / `NM`)** — there is deliberately no schema default and no backfill;
pre-existing copies are simply plain Near Mint. Always read them through
`effectiveFinish` / `effectiveCondition`, group/compare with `attributesKey` /
`attributesMatch`, and persist through `sparseAttributes` (which drops default values so
plain copies store nothing extra).

- `POST /api/physical-cards` and `PATCH /api/physical-cards/[id]` accept both fields (400
  on an unknown value via `isCardFinish` / `isCardCondition`); `remove-group` matches them
  by effective value.
- The collection table groups rows by `cardId + notes + tags + finish + condition + deckId`
  (`grouping.ts`; sort order within a printing is non-foil → foil → etched, then best
  condition first), `CardLocationsView` groups the same way and shows the badges on each
  row, and `detailPhysicalCards` passes the stored values through on every detail response.
- UI: **`CardAttributePickers`** (the two `Select`s; used by the search page's "applied on
  add" bar via `SearchAddMetaContext` — whose `createFields` is the sparse `NewCopyMeta`
  every search-page add path spreads into its create call — and by the collection row's
  expanded **`EntryDetailsEditor`**, which applies a change to every copy in the group) and
  **`CardAttributeBadges`** (renders only NON-default values — "Foil"/"Etched" and the
  condition code — inline in collection rows and the locations table, and as an overlay on
  deck-view card images).
- Not yet finish-aware: deck archive placeholders (an archived foil becomes a plain
  placeholder), Fill matching, deck export, the AI tools, and the scan-results add flow.
- A copy carrying the `Proxy` tag (`PROXY_TAG` / `isProxyCopy`, case-insensitive) is worth
  $0 by rule — see [pricing.md](pricing.md).

Tests: unit `src/lib/__tests__/cardAttributes.test.ts` + `grouping.test.ts`; integration
`physicalCards.test.ts` (create/patch/validation/remove-group matching) +
`serverHelpers.test.ts`; jsdom `CardAttributeBadges`, `EntryDetailsEditor`,
`SearchAddMetaContext`/`SearchAddMetaInput`, `CollectionTableRow`, `DeckColumn`,
`CardLocationsView`; e2e `e2e/cardAttributes.spec.ts`.

#### Ephemeral cards

A physical card with `collectionId === null` is **ephemeral**: it lives only inside its
deck (no collection). Created via `POST /api/physical-cards` with `collectionId` omitted
(then `deckId` is **required**). They are **deleted from existence** when they leave their
deck: the deck `cards` `op:"remove"` deletes an ephemeral card instead of clearing `deckId`,
and `DELETE /api/decks/[id]` deletes its ephemeral cards (collection-backed cards just lose
their deck).

In the deck view they carry a corner `Sparkles` badge (`DeckColumn.tsx`) and may only be
**reordered within their own deck** — dropping them on a collection or a different deck is
a no-op (guarded in `useDropDispatch` + the drop targets' `canDrop`; ephemeral state flows
via `PhysicalCardDragItem.isEphemeral`).

The create-any-card-as-ephemeral primitive is generic; its consumers are the per-section
**"Add land"** control (`AddBasicLandButton.tsx`, adds Unhinged basic lands resolved by
`getBasicLands()` in `src/lib/server/basicLands.ts` and served from
`GET /api/cards/basic-lands`), the search page's **shift+d** / "Add to active deck
(ephemeral)" quick-add, deck archiving (below), and the AI proposal card's "Placeholder"
action.

**Converting a single deck card** (deck card right-click menu, `DeckColumn.tsx`). Every
conversion keeps the card's exact place in the deck.
Each menu item has a muted second line (`MenuItemLabel`) saying what it does, naming the
card's collection where it matters ("Remove from deck" says the card stays in its
collection). An ephemeral card has no "Remove from deck": taking it out of the deck deletes it,
so its menu offers that as "Delete card permanently" (the same deck `remove` op). Both
cards' "Delete card permanently" items are styled destructive.

Ephemeral cards get two ways to become real, worded to make clear which one creates a card:

- **Add as new card to <active collection>**: the bulk collection move
  (`PATCH /api/physical-cards` via `useMovePhysicalCards`) sets `collectionId` to the active
  collection, so the ephemeral copy itself becomes a new collection card. The deck
  assignment is untouched, so no array write is needed.
- **Use a card already in <active collection>…**: opens `FillDeckDialog` scoped to this one
  card (`ephemeralId` prop; `buildFillGroups(..., { onlyEphemeralIds })`). It lists the
  active collection's copies of the same card (any printing) that aren't in a deck; the
  pick replaces the placeholder through `POST /api/decks/[id]/fill` like a whole-deck fill.
  The deck page passes the opener down as `DeckView`'s `onPickExistingCard`, exposed to the
  cards by `DeckCardActionsContext`; without it (outside a deck page) the item is hidden.
- With no active collection both items name no collection and toast instead of acting.

Real cards get one:

- **Replace with ephemeral copy**: `POST /api/decks/[id]/cards/ephemeralize`
  `{ physicalCardId }` → `{ ephemeralCardId }` (`ephemeralizeDeckCard` in
  `src/lib/server/deckEphemeral.ts`, client `useEphemeralizeDeckCard`).
  - It creates an ephemeral copy that keeps the real copy's `finish`, `condition`, `notes`,
    `tags` and stored `price`, unlike archiving.
  - It clears the real copy's `deckId`; that copy stays in its collection.
  - It then swaps the ids in place with one `arrayFilters` update
    (`sections.$[].columns.$[].cards.$[card]`).
  - Errors: 404 for an unknown or someone else's deck or card; 409 if the card isn't in
    this deck or is already ephemeral.

Tests: integration `tests/integration/deckEphemeralize.test.ts` and the "makes an
ephemeral deck card real" case in `physicalCards.test.ts`; unit the `onlyEphemeralIds` case
in `src/lib/__tests__/fillDeck.test.ts`; jsdom the "ephemeral <-> real conversions" block in
`deck-view/__tests__/DeckColumn.test.tsx`, the "for one card" block in
`FillDeckDialog.test.tsx`, and
`src/hooks/react-query/__tests__/useEphemeralizeDeckCard.test.tsx`; e2e
`e2e/ephemeralConversion.spec.ts`.

### `Collection` (`src/types/Collection.ts`)

`{ owner, name, description, isActive?, folder? }` (see [Folders](#folders)). No stored card order: membership is purely
`PhysicalCard.collectionId`, and the collection table groups + sorts deterministically
client-side.

### `Deck` (`src/types/Deck.ts`)

`{ owner, name, description, isActive?, folder?, sections: [{ name, kind?, columns: [{ cards: ObjectId[] }] }] }`.
A deck is an *arrangement* layered over physical cards that still live in their
collections: named sections, each with any number of unnamed columns, each an ordered list
of `PhysicalCard` ids. Sections/columns get auto `_id`s used by the UI/API.

#### Section kinds

Every section is one of `DECK_SECTION_KINDS` (`src/types/Deck.ts`):

- **`normal`** — the main deck (the default).
- **`sideboard`** — counts toward a separate sideboard total instead of the main count.
- **`scratch`** — a scratch area: counts toward nothing, and its cards render ~50%
  greyscale in the deck view (`DeckColumn`'s `muted` → `grayscale-50`).

Like a copy's finish/condition, **`kind` is sparse: absent means `normal`** and only the
other two are stored (setting `normal` unsets the field; no backfill). Read it through
`effectiveSectionKind` and validate input with `isDeckSectionKind` (both in
`src/lib/deckUtils.ts`); `loadDeckWithCards` passes it through only when non-normal.
The kind is chosen from a "Section type" `Select` beside each section's name
(`DeckSection.tsx`) and saved with `PATCH /api/decks/[id]/sections`
`{ sectionId, kind }` (also accepted on `POST` and alongside `name`; 400 on an unknown
value). Sections stay in the user's order in the deck view; exports reorder them (see
[deck-export.md](deck-export.md)), and the AI tools flag them (see
[user-settings-and-ai.md](user-settings-and-ai.md)).

#### Reordering sections

Each section header has a grip handle (`DeckSection.tsx`, shown when the deck has more than
one section) that drags the whole section with react-dnd's `DECK_SECTION` item type (see
[client-state.md](client-state.md#drag-and-drop-react-dnd-html5-backend)). The drop saves
with `PATCH /api/decks/[id]/sections` `{ order: sectionId[] }` through
`useReorderSections`, which reorders the cached deck optimistically and restores it if the
request fails. `order` must list every section of the deck exactly once
(`isSectionOrderFor` in `src/lib/deckUtils.ts`): a non-string-array is a 400, and a stale
order (a section added or deleted since the client loaded the deck, or a duplicate) is a
409 that leaves the deck untouched. Only the `sections` array order changes; ids, columns
and back-refs are untouched.

#### Sorting a section

Each section header has a **Sort** menu (`DeckSection.tsx` → `useSortSection`) that
rebuilds that section's columns in one `POST /api/decks/[id]/sections/sort`
`{ sectionId, mode }` (zod: `sectionSortSchema`). The modes are `SECTION_SORT_MODES` in
`src/lib/deckSectionSort.ts`. That pure, client-safe module holds the rules in
`arrangeSectionColumns`:

- **Mana value**: one column per MV from 1 up to the highest present. It starts at 0
  instead if any non-land has MV 0. MV 7 and above share one column, and every MV in the
  range gets a column, so missing MVs leave empty placeholder columns.
- **Color**: W, U, B, R, G, Multicolor, then Colorless, only for groups that have cards.
  Colors are the union of the top-level `colors` and every face's `colors`, as in
  `EFFECTIVE_COLORS_EXPR`.
- **Lands**: in both modes, cards whose front face is a land go in a final column.
- **Secondary key**: the "…, then color" and "…, then mana value" modes sort each column
  by the other key, then by name. The "…, then alphabetically" modes sort by name alone. The color order is `COLOR_COMBINATION_ORDER` from
  `src/lib/sortConfig.ts`. Without a secondary key, cards keep their current reading
  order.

The sort runs on the server (`src/lib/server/deckSectionSort.ts`), so the slim card
projection doesn't need `colors`. It only rewrites the deck's own arrays (back-refs are
untouched) in a single save. Column ids are regenerated. Arranged ids with no card data
are kept, at the end of the last column. Nothing about the mode is stored: it is
one-shot, and drag and drop works as usual afterwards.

#### Card counts

Card totals are derived client-side from the loaded `DeckWithCards` by
`src/lib/deckUtils.ts` — `countSectionCards`, `countDeckCardsByKind`
(`{ normal, sideboard, scratch }`), `countDeckCards` (**main deck only**),
`formatCardCount`, and `formatDeckCardCount` (`"60 cards"` / `"60 cards + 15 sideboard"`).
The deck name shows the main count plus any sideboard count; each section name shows its
own count, suffixed "in sideboard" or "(not counted)" by kind — nothing is stored. The
summary-list routes additionally return each entity's `description` and server-computed
counts from the `PhysicalCard` back-refs: `GET /api/decks` counts by `deckId` (typed
`DeckListSummary`), using the arrangement arrays only to bucket copies — `cardCount` is
the main deck (copies placed in sideboard/scratch sections excluded; unplaced copies count
as main) and `sideboardCount` the sideboard; `GET /api/collections/summaries` counts by
`collectionId` (typed `CollectionListSummary`). Both are shown on the My Cards landing
page's lists.

### Active collection / active deck

Both collections and decks carry an optional `isActive` flag, each with its own
single-active invariant enforced server-side by `PATCH /api/collections/[id]/isActive` and
`PATCH /api/decks/[id]/isActive` (activating one deactivates the user's others *of the
same kind* only). The two slots are independent: a collection and a deck can be active
simultaneously. Only the collection is auto-provisioned (`ensureMainCollection` on first
sign-in); having no active deck is normal. Both are set from the app-bar entity context
menu / mobile star (`OpenCollectionButtons.tsx` → `setActiveEntity`) and read from
`OpenEntitiesContext` as `activeCollection` / `activeDeck`.

### Folders

Collections and decks can be filed into folders, which nest. Both kinds share one folder
tree, so a deck and a collection can sit in the same folder. A folder is **not a document**:
each entity stores its own `folder` path — the folder names from the root, e.g.
`["Commander", "Retired"]` — and a folder exists exactly while something is filed in it or
in a subfolder. "Creating" a folder is just saving an entity with a new path, and moving the
last entity out makes the folder disappear (there are no empty folders, and nothing to
rename or delete).

Like a copy's finish/condition, **`folder` is sparse: absent (or empty) means the root**,
so collections/decks from before folders need no backfill. The schemas declare it with
`default: undefined` so Mongoose doesn't store `[]`, and reads omit it for root-level
entities.

- Pure, client-safe helpers in **`src/lib/folders.ts`**: `effectiveFolder`, `folderKey` /
  `sameFolder` (JSON keys, so a name may contain any character, including `/`),
  `formatFolderPath` (`"Commander / Retired"`, `"No folder"` for the root),
  `listFolderPaths` (every folder in use, ancestors included, parents first, alphabetical),
  `buildFolderTree` (the More menu's tree), and the zod `folderPathSchema` (names trimmed,
  non-empty, ≤ 100 chars; ≤ 10 levels; `null`/`[]` = root).
- API: `POST /api/collections`, `POST /api/decks` and both `PATCH [id]` routes accept
  `folder` (400 on an invalid path). On `PATCH`, `null` or `[]` moves the entity to the root
  (`$unset`), and an omitted `folder` leaves it alone. Parsing and the sparse
  write ops live in `src/lib/server/entityFolders.ts`. Every read that returns a summary
  (`GET /api/collections/summaries`, `GET /api/decks`, both `GET [id]` with and without
  `details`) includes `folder` when set.
- UI: **`FolderPicker`** (`src/components/my-cards-page/`) is a select over every folder in
  use (`useEntityFolders`, derived from the two summary queries) plus "No folder", with a
  "New folder" control that adds a subfolder inside the selected one (Enter adds it without
  submitting an enclosing form). It is the "Folder" field of the create/edit dialog
  (`NewCollectionDialog`), and the popover behind **`EntityFolderControl`**, the folder line
  above a collection/deck page's title, which saves a move immediately. The app bar's
  "More" menu shows folders as submenus (see [client-state.md](client-state.md)), the
  mobile drawer shows each foldered entity's path beneath its name, and the My Cards
  landing page lists collections and decks through **`FolderedEntityList`**: each folder is
  a collapsible heading (expanded by default, not persisted) with its total count, nested
  folders indented inside it, and folders listed before that level's entities.

Tests: unit `src/lib/__tests__/folders.test.ts`; integration
`tests/integration/entityFolders.test.ts`; jsdom `FolderPicker.test.tsx` (+
`EntityFolderControl`), `NewCollectionDialog.test.tsx`, the folder cases in
`OpenCollectionButtons.test.tsx` (More menu + mobile drawer) and in the My Cards
`page.test.tsx`; e2e `e2e/folders.spec.ts`.

## Write ordering & reconciliation

**No multi-doc transactions** (dev Mongo is a single mongod). Mutations write the
`PhysicalCard` back-ref **first**, then fix up the deck's ordered arrays.
`GET /api/decks/[id]?details=true` **reconciles** by appending any card whose `deckId`
points at the deck but is missing from the arrays into a default column — so a
mid-failure is always recoverable. Shared helpers: `src/lib/server/cardDetails.ts`
(`detailPhysicalCards`, `upsertTags`), `src/lib/server/deckArrange.ts`
(`findOrCreateColumn`, `pullCardFromAllDecks`), and `src/lib/server/deckLoad.ts`
(`loadDeckWithCards`, the reconciling loader shared by the details route and deck export).

## Archive & fill

- `POST /api/decks/[id]/archive` dismantles a deck while keeping the decklist: every
  collection-backed card gets `deckId` cleared (it stays in its collection) and is replaced
  **in place** in the `sections[].columns[].cards` arrays by a newly created ephemeral card
  of the same `cardId` (notes/tags are *not* copied).
- `POST /api/decks/[id]/fill` is the inverse: body `{ swaps: [{ ephemeralId, physicalCardId }] }`
  replaces each ephemeral in place with an owned collection-backed card (pulled from any
  prior deck), deleting the ephemeral; the whole body is validated before anything is
  written (400 `{ error, invalid }` with no partial application).
- Both follow the back-refs-first write order so `GET ?details=true` reconciliation
  self-heals a mid-failure.
- Client side: the deck page header has Archive (confirm + `useArchiveDeck`) and Fill
  buttons — Fill opens `FillDeckDialog.tsx`, which shows each candidate copy with a small
  flippable `CardArtView` thumbnail (the thumbnail `preventDefault`s its click so flipping
  doesn't toggle the row's checkbox) and matches the deck's ephemerals against the
  **active collection's** unassigned copies via the pure helper `src/lib/fillDeck.ts`
  (`buildFillGroups` groups by `oracle_id` with name fallback, same-printing candidates
  first, oldest printing first within a name; `assignSwaps` pairs selections to slots) and
  posts via `useFillDeck`.

Deck export is documented separately in [deck-export.md](deck-export.md).

## Detail responses are deduplicated + slim

The three detail endpoints (`GET /api/collections/[id]?details=true`,
`GET /api/decks/[id]?details=true`, `GET /api/cards/locations`) do **not** embed a card
object per physical copy. `detailPhysicalCards` returns `{ entries, cardData }`: entries
carry a `cardId` (typed `DetailedPhysicalCardEntry`), and each route adds a top-level
**`cardData`** map (`Record<scryfallId, SlimMtgCard>`) shipped **once** per response.

Card data is projected to `SLIM_CARD_PROJECTION` (`src/lib/server/cardDetails.ts`) — only
the fields the client renders, with `image_uris` limited to `small`/`normal`/`large`, plus
`prices` / `prices_updated_at`. The projection mirrors **`SlimMtgCard`** in
`src/types/MtgCard.ts`; **when a component starts reading a new card field, extend both.**

The client fetch hooks (`useRetrieveCollectionDetails`, `useRetrieveDeckDetails`,
`useCardLocations`) re-join entries with the map via `joinCardEntries`
(`src/lib/cardEntries.ts`) into the `DetailedPhysicalCard` shape (duplicate copies share
one card object reference), so components/grouping/dnd never see the wire shape.
`SlimMtgCard` includes the selected-card panel's text/image needs, so
`setSelectedCard(row.card)` works with no hydration fetch (a full `MtgCard` — e.g. from the
search page — remains assignable to `SlimMtgCard`). For a ~9k-card collection this cut the
details payload from ~16 MB to ~5 MB raw.

## API surface

- `/api/collections` — CRUD (create/patch accept a `folder`, see [Folders](#folders)) +
  `summaries` + `[id]/isActive`; `GET [id]?details=true`
  accepts an optional `q` Scryfall search param scoped to that collection (see
  [search-engine.md](search-engine.md)).
- `/api/decks` — CRUD (create/patch accept a `folder`) + `[id]/isActive` + `/sections` (`PATCH { order }` reorders, see
  [Reordering sections](#reordering-sections); `/sections/sort`, see
  [Sorting a section](#sorting-a-section)), `/columns`, `/cards` placement ops
  `place|move|remove`, `/archive`, `/fill`, `/export`. `/cards` is batched: the body is
  `{ op, physicalCardIds: string[] (≤ 500), sectionId?, columnId?, index? }`, validated by
  `deckCardOpSchema` in `src/lib/server/deckArrange.ts`. Every id is ownership-checked before
  any write (one unknown id 404s the batch). Placed copies keep their order, and `index` is a
  position in the column as displayed (copies being moved within that column are still
  counted), so a drag lands where the drop indicator showed.
- `POST /api/decks/[id]/cards/ephemeralize` — `{ physicalCardId }`: swap one real card in
  the deck for an ephemeral copy in the same spot (see [Ephemeral cards](#ephemeral-cards)).
- `/api/physical-cards` — POST create-N (`collectionId` optional, omit for ephemeral) /
  bulk PATCH `{ physicalCardIds, collectionId }` (collection move, deck kept, all-or-nothing;
  `src/lib/server/physicalCardMoves.ts`) / `[id]` PATCH notes·tags·collection·finish·condition
  / `[id]` DELETE / `remove-group` decrement / `prices/refresh`.
- `/api/cards/basic-lands` — the five Unhinged basic lands for the deck-view land picker.
- `/api/cards/locations` — every copy of a card name across the user's collections/decks.

The old `/api/collections/[id]/cards` action API is gone.

## "Quantity" is display-only

The collection table groups copies by `cardId + notes + tags + finish + condition + deckId`
(see `src/components/my-cards-page/collection-view/grouping.ts`) into one row with a count
and a single deck badge (loose copies sort before deck-assigned ones). There is no
`quantity` field on any document. A toggle button beside the collection search bar hides
deck-assigned rows (client-side `excludeDeckRows` in `grouping.ts`, applied on top of the
server-filtered cards; not persisted).

Collection rows also have a **right-click context menu + keyboard shortcuts** mirroring the
search page but acting on **existing copies, one per invocation** (never creating any):
`+`/`=` moves one copy to the active collection, `d` places one loose copy into the active
deck, and the menu adds submenus over the pinned entities plus "Remove copy from deck", "Add
another copy", and a destructive "Delete a copy". Shared action logic (with error toasts
for every disallowed case — deck-assigned rows can't be deck-placed, same-collection moves
refuse) lives in `src/hooks/useCollectionRowActions.ts`; menu items for disallowed deck
actions render disabled with a hint instead of toasting.

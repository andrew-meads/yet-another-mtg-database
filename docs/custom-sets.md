# Custom sets (`src/lib/customSets/`, `src/lib/server/customSets/`, `/custom-sets`)

Users can import their own cards (fan-made sets, gifts, playtest cards) as **custom
sets**: a card data file plus the card images. Imported cards are ordinary `cards`
documents, so search, collections, decks, the selected-card panel and deck export all
work unchanged, and they **survive every later Scryfall import**.

## Storage

- **Cards:** custom cards live in the `cards` collection next to Scryfall cards. They are
  flagged with a sparse, indexed `custom: true` (absent = Scryfall).
  - **Invariant:** anything that bulk-deletes or bulk-updates cards must filter on
    `custom: { $ne: true }`. Today that covers four places:
    - `init-db --clear`, through `clearScryfallCards` in
      `src/lib/server/clearScryfallCards.ts`.
    - `backfill-release-dates`.
    - Price lookups and refreshes (`cardPrices.ts`, `copyPrices.ts`). Custom cards resolve
      to `EMPTY_PRICES` with a null stamp, and no source is ever asked about them.
  - `init-db` also warns if the bulk data contains a set code a custom set already uses.
- **Card identity:**
  - **`id`** is deterministic: `customCardId(set, number, lang)` in
    `src/lib/server/customSets/ids.ts` (UUIDv5 under a fixed namespace). Re-importing a
    set therefore **updates cards in place**, and physical copies keep pointing at them.
    Never change the namespace.
  - **`oracle_id`** is `customOracleId(name)`. It never matches a Scryfall card, so
    `fillDeck` won't confuse a custom card with a real card of the same name.
  - A file can give a real `oracle_id` to declare a reprint. The gift set's basic Forest
    does this.
- **Set metadata:** stored in `customsets` (`CustomSetModel`, `src/types/CustomSet.ts`):
  - `code` (lowercase, unique), `name`, `released_at`, `card_count`, `owner`.
  - Custom sets are **global**: every whitelisted user sees them. Only the owner can
    re-import or delete a set.
- **Set icons:** stored in the existing `setsvgs` cache.
  - An uploaded SVG is checked strictly by `sanitizeSetIcon`. It rejects scripts, event
    handlers, external links and similar content rather than "cleaning" it, because
    `SetSvg` injects it as HTML.
  - Without an icon, a generated monogram of the set code is stored (`monogramSetIcon`).
    `SetSvg.module.css` colours its `<text>` by rarity.
  - `GET /api/sets/[code]/svg` never asks Scryfall about a custom set code. Unknown codes
    are a 404.
- **Images:** stored in MongoDB GridFS (bucket `customimages`), so the existing Mongo
  volume and `backup_cards_db.sh` cover them. `storeCustomImage` in
  `src/lib/server/customSets/customImages.ts` works like this:
  - It re-encodes each upload with sharp (auto-orient, **strips EXIF/GPS**).
  - It writes `small` (146 px wide), `normal` (488) and `large` (672) WebP plus a `png`
    (up to 1000 px). Each variant is a separate GridFS file.
  - Identical bytes reuse the stored upload.
  - Uploads start **staged**. An import commits the ones it uses; staged files older than
    24 h are swept on the next upload or import.
  - Cards reference images as `/api/custom-images/{fileId}`. Each id is immutable, so the
    route serves with a one-year `Cache-Control`.
  - These URLs sit behind the auth proxy, which the Next image optimizer can't pass, so
    `CardArtView` renders any same-origin `src` with `unoptimized`.
  - The deck PDF export (`fetchScryfallImage`) reads these URLs straight from GridFS and
    converts them to JPEG (`readCustomImageAsJpeg`), because pdf-lib can't embed WebP.

## The import file (`yamtgd-custom-sets/1`)

The file is a single JSON document. Card objects use **Scryfall's field names**, so any
card Scryfall can describe can be imported:
- Every layout: normal, split, flip, transform, modal_dfc, meld, adventure, saga, class,
  battle, and so on.
- Color indicators, hybrid, Phyrexian and custom mana symbols.
- Planeswalker loyalty and battle defense.

The zod schema is in `src/lib/customSets/schema.ts`. It is client-safe, so the import
dialog validates before uploading anything.

```jsonc
{
  "format": "yamtgd-custom-sets/1",
  "sets": [
    { "code": "aaw", "name": "Alice and Andrew", "released_at": "2026-09-15", "icon": "aaw.svg" }
  ],
  "cards": [
    {
      "set": "aaw", "collector_number": "13", "rarity": "uncommon", "layout": "meld",
      "name": "Andrew's Upper Half", "mana_cost": "{2}{U/P}{B/P}",
      "type_line": "Legendary Creature — Human", "oracle_text": "…",
      "power": "1", "toughness": "4", "image": "Andrews Upper Half.png",
      "related": [
        { "collector_number": "13", "component": "meld_part" },
        { "collector_number": "24", "component": "meld_part" },
        { "collector_number": "2", "component": "meld_result" }
      ]
    },
    {
      "set": "aaw", "collector_number": "50", "layout": "adventure", "name": "A // B",
      "image": "a.png",
      "card_faces": [
        { "name": "A", "mana_cost": "{2}{W}", "type_line": "Enchantment", "oracle_text": "…" },
        { "name": "B", "mana_cost": "{2}{G}", "type_line": "Instant — Adventure", "oracle_text": "…" }
      ]
    }
  ]
}
```

- **Sets:** `sets[]` declares every set the file uses.
  - `code` is 2–8 letters or digits, stored lowercase.
  - `released_at` (YYYY-MM-DD) and `icon` (an SVG filename) are optional.
  - One file can carry several sets.
- **Required card fields:**
  - `set`, `collector_number` and `name`.
  - A `type_line`, either on the card or on every face.
  - Identity is set + number + `lang`, so numbers may repeat across sets.
- **Images:** `image` is a filename from the upload, used for every face. For
  double-sided layouts, give `card_faces[].image` on **every** face instead.
  - A card with no image is only a warning; it renders "No image available".
- **Defaults:**

  | Field | Default |
  | --- | --- |
  | `lang` | en |
  | `layout` | normal |
  | `rarity` | common (Scryfall's values, including `special` and `bonus`) |
  | `border_color` | black |
  | `finishes` | [nonfoil] |
  | `released_at` | the set's |
  | `oracle_text` | `""` |
- **Derived when omitted** (`src/lib/customSets/derive.ts`):
  - `cmc`: front face for multi-face layouts, sum for split/aftermath. X = 0, `{2/W}` = 2,
    and Phyrexian or custom symbols count as 1.
  - `colors`: from the color indicator, otherwise the cost. Faces get their own colors;
    the top level holds their union.
  - `color_identity`: from costs, indicators and rules-text symbols.
  - `produced_mana`: from "Add …" clauses, including "mana of any color".
  - Explicit values always win (for example `"colors": []` for a colorless meld result).
- **`related` → `all_parts`:** each ref is `{ collector_number, set?, component }` for a
  card in the file, or `{ id, component }` for a card already in the database.
  - `component` is one of `token`, `meld_part`, `meld_result` or `combo_piece`.
  - Non-token links form groups (union-find), and every member gets the full symmetric
    `all_parts`, so a meld trio is declared once.
  - Token links are pairwise, so two cards that make the same token don't merge.
  - `buildCardDocuments` (`src/lib/customSets/build.ts`, pure, ids and URLs injected)
    does this.
- **Unsupported fields:** they are warnings and are ignored. The `cards` schema is
  strict, so anything not declared there (for example `artist`) is dropped.

## Import flow

`planImport` / `applyImport` in `src/lib/server/customSets/importCustomSets.ts` are shared
by the API and the script.

1. **Plan (dry run)** reports:
   - Every validation error and warning, with a readable path.
   - Ownership: re-importing someone else's set is an error.
   - **Set-code collisions:** a Scryfall card in the database already uses the code, or
     (for new sets) Scryfall itself knows it (`scryfallFetch /sets/{code}`; a network
     failure is only a warning).
   - Ids that clash with other cards.
   - The diff: new, updated and removed cards. **Removing a card that has physical copies
     is an error.**
2. **Apply** (only when the plan has no errors; no transactions, so every step is
   idempotent and re-running finishes a failed import):
   1. Resolve the upload ids.
   2. Sanitize the icons.
   3. Upsert the sets and the cards (`replaceOne` by `id`).
   4. Delete dropped cards.
   5. Commit the uploads.
   6. Delete images no custom card references any more.
   7. Store or generate the icons.
3. **`deleteCustomSet`:** owner only (403). Refused (409) while any copy of the set's
   cards exists. Removes the cards, images, icon and metadata.

## API

All routes are gated by `src/proxy.ts`.

- `GET /api/custom-sets`: every set, flagged `isOwner`.
- `POST /api/custom-sets/images`:
  - Multipart field `image`, **one image per request**, which stays under Next's 10 MB
    proxy body limit.
  - Responses: `201 { uploadId }`, `400` not an image, `413` over 9 MB.
- `POST /api/custom-sets/import`:
  - Body: `{ data, images: { [filename]: uploadId }, icons: { [filename]: svgText }, dryRun }`.
  - A dry run returns `{ plan }` (only the filenames in `images` matter).
  - An apply returns `200 { plan, applied: true }`, or `422 { plan, applied: false }` when
    the plan has errors.
- `DELETE /api/custom-sets/[code]`.
- `GET /api/custom-images/[id]`: streams a GridFS file.

## UI

- **`/custom-sets`** (`src/app/(with-app-bar)/custom-sets/`): reached from the layers
  icon in `AppBar` and a card on Settings.
  - `CustomSetList` shows each set's icon, name, code and count.
  - **Browse** stores `set:{code}` as the search query (`storeSearchQuery` in
    `src/components/card-search-page/searchParamsStorage.ts`; search state is
    localStorage-only by design) and opens `/search`.
  - **Delete** is owner only, with a confirmation.
- **`ImportCustomSetsDialog`:**
  1. Pick or drop the JSON plus images and icons, or choose a whole folder.
  2. Validate in the browser.
  3. Run a server dry run (`PlanView` shows the diff, errors and warnings).
  4. Upload the referenced images, three at a time, with progress.
  5. Apply. A refusal returns to the review with the server's errors.
- **Hooks:** `src/hooks/react-query/useCustomSets.ts`.
- **Elsewhere:**
  - `CardTextView` shows a "Custom card · {set}" badge (`custom` is in
    `SLIM_CARD_PROJECTION`).
  - `CardPricesPanel` says the card has no market price.
  - Search: `is:custom`, and `set:{code}` works as for any set.

## AI

- `findCardByName` sorts Scryfall printings before custom ones, so a custom card never
  shadows a real card of the same name.
- `getRulings` answers "no official rulings" for custom cards without calling Scryfall.
- `slimCardForLlm` includes `custom: true`.

## Script

```bash
npm run import-custom-sets -- path/to/custom-sets.json --owner you@example.com        # dry run
npm run import-custom-sets -- path/to/custom-sets.json --owner you@example.com --yes  # apply
```

- Image and icon filenames resolve relative to the JSON file.
- `--no-scryfall-check` skips the Scryfall code lookup.
- The owner must be a whitelisted user.

## Not supported (yet)

- **Images only, with an LLM drafting the data file:** a vision call per image that
  produces the same JSON, reviewed in the import dialog. The data file is the contract, so
  this only adds a drafting step.
- **Scanning custom cards:** the scanner's index is built from Scryfall.
- **A related-cards / meld view** in the card panel (`all_parts` is stored but not shown).
- **Exporting a custom set** back to JSON plus images.

## Tests

- **Unit:**
  - `src/lib/customSets/__tests__/`: `derive.test.ts` (symbols, mana value, colors,
    identity, produced mana), `schema.test.ts` (validation, cross-card checks, image
    references), `build.test.ts` (defaults, derivations, adventure and DFC images, meld
    groups, token links, external refs).
  - `src/lib/search/__tests__/operators.test.ts`: `is:custom`.
- **Integration:** `tests/integration/customSets.test.ts`:
  - Image upload (variants, dedupe, EXIF stripped, bad input, staged sweep).
  - Dry run vs apply.
  - Icons (sanitized and rejected).
  - Re-import in place with copies kept.
  - Removals blocked by copies.
  - Owner checks, code collisions, list and delete.
  - The set-SVG route.
  - `clearScryfallCards`, price lookups, PDF image reading, AI name preference.
- **Components (jsdom):**
  - `src/components/custom-sets/__tests__/` (`ImportCustomSetsDialog`, `CustomSetList`).
  - `CardTextView.test.tsx` (badge, no rules text, defense).
  - `CardArtView.test.tsx` (`unoptimized` branch).
  - `CardPricesPanel.test.tsx` (custom card).
- **E2E:** `e2e/customSets.spec.ts`, using the custom set seeded in `e2e/global-setup.ts`:
  `set:` and `is:` search, the badge, the Prices tab, and the custom sets page and Browse.

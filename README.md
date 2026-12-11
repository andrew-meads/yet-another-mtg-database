# Yet Another MTG Database

![Next.js](https://img.shields.io/badge/Next.js-16-black?logo=nextdotjs)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-Mongoose-47A248?logo=mongodb&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?logo=tailwindcss&logoColor=white)
![shadcn/ui](https://img.shields.io/badge/shadcn%2Fui-Radix-black)
![TanStack Query](https://img.shields.io/badge/TanStack_Query-v5-FF4154?logo=reactquery&logoColor=white)
![NextAuth](https://img.shields.io/badge/NextAuth-v4-purple?logo=auth0&logoColor=white)
![Vitest](https://img.shields.io/badge/Tested_with-Vitest-6E9F18?logo=vitest&logoColor=white)
![Playwright](https://img.shields.io/badge/E2E-Playwright-2EAD33?logo=playwright&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white)

A personal **Magic: The Gathering** card database and collection manager. Search the
entire Scryfall card pool with a Scryfall-style query language, organize your
collection / decks / wishlist with drag-and-drop, and add cards straight from your
phone's camera with image-based card scanning.

Built with Next.js 16 (App Router + API routes) and MongoDB.

## Features

- **Scryfall-style search** — a full query parser supporting `key:value` operators
  (color, type, oracle text, flavor text, mana value, set, rarity, produced mana,
  release year, `is:` card properties, …), comparison operators (`>= <= > < =`),
  negation, `or`, parenthesized groups, and Scryfall-style **regular-expression
  matching on oracle text, names, type lines, and flavor text**
  (`o:/draw . cards?/`, `t:/^legendary creature/`, case-insensitive, `\/` for a
  literal slash), plus configurable sorting. Multi-faced cards (transform, modal
  DFC, adventure, split) are matched on **both faces** — text, names, and colors.
  The same search bar works on both the card-search page and inside a collection
  (collection results are filtered server-side by the same engine), with an
  **Advanced Search** dialog that builds the query string from form fields and a
  **Search help** panel (the `?` button) that docks beside the workspace —
  reflowing the page instead of overlaying it, so the reference stays visible
  while you type. It documents every operator with click-to-add examples that
  append to your query, and includes a second tab with a practical
  regular-expression primer (anchors, alternation, character classes, escaping —
  all with runnable MTG examples).
- **Collections, decks & wishlists** — group cards into named collections of type
  `collection`, `deck`, or `wishlist`, each card carrying a quantity, notes, and tags.
  The collection table has a toggle next to its search bar that hides cards already
  assigned to a deck, so you can see what's actually free to build with.
- **Finish & condition per copy** — every physical copy can record its finish
  (non-foil, foil, or etched foil) and condition (NM, LP, MP, HP, or DMG on the
  TCGplayer scale). Pick them in the search page's "Adding as" menu so new copies
  carry them, or change them later from a collection row's expanded editor (applies
  to every copy in that row). Copies with different finishes or conditions get their
  own rows, and non-default values show as small badges in the collection table, on
  deck-view cards, and in the card-locations panel. Unset values mean non-foil /
  Near Mint, so existing collections need no migration.
- **Selected-card panel** — clicking any card (search result, collection row, deck
  card) shows it in the side column: the card image on top, then **Text / Copies /
  Prices** tabs. Text is the rules text; Copies lists every collection and deck that
  holds a copy (deck rows nested under their collection, with the set, finish and
  condition badges, tags, notes, each row's price, and an open button); Prices holds
  the printing's per-finish prices and the selected copies' price. The image/tabs
  split and the last-used tab are remembered per device. On phones the same panel
  is a full-screen page.
- **Drag-and-drop organization** — move and copy cards between collections with
  react-dnd.
- **Pinned collections & decks** — pin collections and decks to the app bar, where they
  act as drop targets. The app bar's **More** menu lists every collection and deck,
  pinned or not (a filled pin marks the pinned ones; click a pin to toggle it, or a
  pinned item's ✕ to unpin it). New collections and
  decks start pinned, and the active collection and deck are always pinned.
- **Folders** — file collections and decks (side by side) into folders, which can nest.
  Pick or create a folder when creating one, or change it from the folder line above
  the title on its page. The **More** menu shows each folder as a submenu, and the My Cards
  page lists collections and decks under collapsible folder headings.
- **Active collection & active deck** — mark one collection and one deck as "active"
  from the app bar (right-click a pinned collection/deck → **Make active**). The two are independent, and they become the default target for
  quick-add actions. On the card-search page, select a card and press `+` (or `=`) to
  add it to the active collection, or `d` to add it to the active deck — the deck copy
  is created in your active collection and placed in the deck's first column, exactly
  like dragging the search result onto the deck. Press `shift+d` to add the card to the
  active deck as an ephemeral (deck-only) copy instead, with no collection needed.
  Collection rows have the same shortcuts, reinterpreted for copies you already own
  (one copy per press, never creating new ones): `+`/`=` moves a copy to the active
  collection and `d` places a loose copy into the active deck; disallowed cases (row
  already in a deck, no active entity) show an error toast. Right-clicking a collection
  row opens a context menu with those actions, submenus targeting any open
  collection/deck, "Remove copy from deck", "Add another copy", and "Delete a copy".
- **Deck card counts** — the deck view shows a running total of cards next to the deck's
  name, and next to each section's name. The My Cards landing page also lists each
  collection and deck with its description and total card count.
- **Deck zoom** — a **Zoom** slider in the deck editor's header shrinks or enlarges the
  cards from 20% to 200%. 100% sits in the middle of the slider and the thumb snaps to it
  when dragged nearby; click the percentage to reset. The zoom is remembered per device.
  Cards you drag around the deck are shown at the same zoom while they're in flight.
- **Move a card to another section** — right-click a card in the deck view and pick
  **Move to section** to send it to the bottom of another section's last column.
- **Pick up where you left off** — the card search page remembers which page of results
  you were on and how far you'd scrolled, and each collection remembers its scroll
  position and "hide cards in decks" toggle, when you leave and come back (per browser
  tab). Changing page or changing the search scrolls the results back to the top.
- **Sideboards & scratch areas** — each deck section has a type, picked from a dropdown
  beside its name: **Normal** (the main deck), **Sideboard** (counted as the deck's
  sideboard, e.g. "60 cards + 15 sideboard"), or **Scratch area** (not counted at all; its
  cards are shown partly greyed out — handy for candidates and ideas). Every export lists
  sideboard sections after the main deck and scratch areas last, clearly marked, and the
  AI advisor knows neither belongs to the main deck.
- **Sort a section into columns** — each deck section's **Sort** menu re-lays its cards
  into columns by **Mana value** or by **Color**, optionally sorting inside each column by
  the other one or alphabetically. Mana value gives one column per value from 1 (or 0) up to 7+, with empty
  columns for any missing values in between. Color gives white, blue, black, red, green,
  multicolor and colorless columns. Lands always get their own column at the end. It's a
  one-off rearrangement: drag cards around freely afterwards.
- **Reorder sections** — drag a deck section up or down by the grip handle beside its name;
  a line shows where it will land.
- **Basic lands in decks** — add basic lands (Plains/Island/Swamp/Mountain/Forest)
  straight into a deck from a per-section "Add land" picker, without first adding them
  to a collection. These "ephemeral" copies live only in the deck and are removed from
  existence when taken out of it; they can only be reordered within their own deck.
  Right-click a deck card to convert it in place. An ephemeral card can be **added as a new
  card** to your active collection, or swapped for **a card already in** that collection
  (same card, any printing, not in another deck). **Replace with ephemeral copy** puts a real card back
  in its collection, leaving an ephemeral copy (same finish, condition, notes and tags) in
  its spot.
- **Archive & fill decks** — **Archive** dismantles a deck while keeping the decklist:
  every real card returns to its collection and is replaced in place by an ephemeral
  placeholder of the same printing. **Fill** rebuilds it: a dialog matches the deck's
  placeholders against real copies in your active collection (same printing prioritized,
  other printings of the same card allowed) and swaps the ones you pick back in,
  preserving every card's exact position. Each suggested copy shows a small card
  image (click to flip multi-faced cards) so you can see exactly which printing it is.
- **Export decks** — the download button on a deck page opens an export dialog that saves the
  decklist as **TXT**, **CSV**, **XLSX**, or **PDF**. Cards are aggregated per section
  (`3x Godless Shrine`) in the order they appear in the deck — every column top to bottom,
  then the next column, then the next section. Options: **separate by printing** (one line per
  set/collector number instead of folding copies by name), **include ownership** (how many
  copies are real cards you own versus deck-only placeholders), and, for PDF only, **include
  card images** (two cards per row, each a small Scryfall image beside its count, name, printing,
  and ownership details, with a placeholder box for any image that can't be fetched). CSV and XLSX share the same columns
  (Section / Count / Name, plus printing and ownership columns when chosen, and a Board
  column when the deck has a sideboard or scratch area); the XLSX adds a `Summary` sheet.
- **Camera card scanning** — capture one or more physical cards (or upload an image)
  and get de-skewed crops plus ranked candidate Scryfall printings to add with one tap.
- **Set-symbol rendering** — Scryfall set-symbol SVGs are lazily cached and served from
  the database; mana symbols rendered via `mana-font`.
- **Card pricing** — Scryfall market prices are kept on the card records (seeded by the
  bulk import) and refreshed from Scryfall once they are older than 24h. Prices show in
  the currency you pick in Settings (USD by default, converted with a daily reference
  rate from Frankfurter) on the card-search page and in the selected-card panel, and a
  toggle on each collection page adds a price column (each copy priced by its finish)
  plus the total value of the listed cards. Every price carries a small coloured dot
  showing how old it is: green under a day, amber under a week, red older, grey never
  fetched — and a small refresh icon beside it re-fetches that card's price on
  demand. Three price sources are built in, all free and key-less: Scryfall,
  TCGplayer market prices (via the daily TCGCSV mirror), and Mana Pool. In
  Settings you order them by priority and switch any off; a refresh tries them
  top to bottom until one has a price for the card, and each stored price
  remembers which source it came from. On a collection page each row is priced
  for its copies' own finish and condition (Mana Pool offers condition tiers;
  Scryfall and TCGplayer are Near Mint market prices, used as a finish-level
  fallback and flagged as such): until a row's copies have been priced, the
  printing's price is shown as an estimate and always marked stale, and
  changing a row's finish or condition re-fetches its price automatically. Copies
  tagged `Proxy` are always worth $0, whatever the market says. Clicking a
  collection row, a deck card, or a card-locations row shows those copies' price
  on the card panel's Prices tab, above the printing's prices, and the panel's
  Copies tab prices every row.
- **Loading placeholders** — while a card image is still downloading (the selected-card
  panel, deck-view card stacks, drag previews) a card-shaped pulsing placeholder stands
  in for it, so switching cards never leaves the previous card's picture on screen, and
  the Copies tab keeps a placeholder pill where its count goes until the copies have
  loaded.
- **Colour themes** — besides light and dark mode, pick a theme on the Settings page: the
  plain default, or one of the mana family, a theme for each colour of Magic (White,
  Blue, Black, Red, Green) and one for colourless artifacts, each with its own palette,
  lettering and finishing touches in both light and dark mode. Your choice syncs to your
  account.
- **Hover card preview** — hovering a row in search results or a collection shows a card
  image preview, configurable on the **Settings page** (`/settings`, gear icon in the app
  bar): toggle it on/off, pick a size (small/normal/large), and set the show delay
  (500–2000 ms). Preferences apply immediately and sync to your account, so they (and
  your pinned collections/decks) follow you across browsers and devices.
- **AI natural-language search** — the sparkle button in the search bar turns a plain-
  English request ("cheap green creatures that make mana") into an editable query
  string using your own OpenAI-compatible endpoint, configured under **Settings → AI
  Assistant** (base URL, model, and API key — works with OpenAI, OpenRouter, local
  servers, etc.). AI features are optional: until an endpoint is configured they show
  setup guidance instead. Your API key is stored server-side, never shown again, and
  can be encrypted at rest (`SETTINGS_ENCRYPTION_KEY`).
- **AI deck advisor** — the sparkle button on a deck page opens a docked chat panel
  where an AI agent answers deckbuilding questions about *your* cards: mana-base
  health (exact land/source/pip/curve numbers computed in code, not guessed by the
  model), what to cut or add, alternatives you already own, card prices, official
  card rulings, Comprehensive Rules lookups, and combo detection (Commander
  Spellbook — combos your deck contains and near-misses with the missing cards).
  When you ask for deck changes it drafts a **proposal** rendered in the chat, and
  the conversation pauses until you decide each card individually: for added cards,
  place real copies you already own in your active collection (no new copies are
  created), create deck-only placeholder copies (always a native-language
  printing), or skip; removes and moves get apply/skip buttons; **Done** auto-skips
  anything left undecided. Once everything is decided, the advisor is automatically
  told exactly what was applied so its follow-up advice matches reality. The AI
  itself can never write anything — applies go through the app's normal
  add/remove/move machinery. Every tool call is shown as
  an activity chip (click to inspect the raw input/result), answers stream in live
  as Markdown. Uses the same OpenAI-compatible endpoint as AI search.
- **Custom sets** — import your own cards (fan-made sets, gifts, playtest cards) from a
  JSON data file plus their images on the **Custom sets** page (layers icon in the app
  bar) or with `npm run import-custom-sets`. The file uses Scryfall's card fields, so any
  card shape works — split, flip, adventure, transform/MDFC, meld, sagas, battles, colour
  indicators, hybrid/Phyrexian mana — and mana value, colours and colour identity are
  derived when left out. A dry run shows exactly what will change before anything is
  saved; re-importing a set updates its cards in place (your copies stay put). Custom
  cards then work everywhere — search (`set:<code>`, `is:custom`), collections, decks,
  exports — and survive every later Scryfall import. See
  [docs/custom-sets.md](docs/custom-sets.md).
- **Google sign-in** — NextAuth Google OAuth with a deny-by-default email whitelist.

## Tech stack

- **Framework:** Next.js 16 (App Router, API routes), React 19, TypeScript
- **Database:** MongoDB via Mongoose
- **Auth:** NextAuth v4 (Google provider, JWT sessions)
- **Server state:** TanStack Query
- **UI:** shadcn/ui (Radix primitives) + Tailwind CSS v4, `mana-font`, `lucide-react`
- **Drag & drop:** react-dnd (HTML5 backend)
- **Card data:** Scryfall bulk JSON
- **Card scanner:** Python service in [`card-scanner/`](card-scanner/) (FastAPI + OpenCV +
  a PostgreSQL image index; shipped as `ghcr.io/andrew-meads/card-scanner-backend`),
  proxied by `POST /api/scan`

## Prerequisites

- **Node.js 22+**
- **Docker** (to run MongoDB and the card-scanner backend locally)
- A **Google OAuth client** (Client ID + Secret) for sign-in
- A **Scryfall bulk data file** (e.g. "Oracle Cards" or "All Cards" JSON) to seed the
  database — download from [scryfall.com/docs/api/bulk-data](https://scryfall.com/docs/api/bulk-data)
  and place it in `bulk-data/` (gitignored)

## Getting started (local development)

```bash
# 1. Clone & install
git clone https://github.com/andrew-meads/yet-another-mtg-database.git
cd yet-another-mtg-database
npm install

# 2. Configure environment
cp .env.example .env
# then edit .env — see Environment variables below

# 3. Start backing services (MongoDB + card-scanner backend)
docker compose -f docker-compose-dev.yml up -d

# 3b. (Optional — needed for card scanning) build the scanner's Scryfall image index.
#     Slow for --all (~100k images); pass set codes instead to index just a few sets.
docker compose -f docker-compose-dev.yml exec card-scanner python -m app.build_index --all

# 4. Seed the database from a Scryfall bulk file
npm run init-db -- -f bulk-data/oracle-cards-XXXX.jsonl.gz

# 5. Whitelist your Google account so you're allowed to sign in
npm run whitelist-user -- you@example.com

# 6. Run the app
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

`docker-compose-dev.yml` runs only the backing services (MongoDB on `27017`, the
card-scanner Postgres DB, and the scanner backend on `8000`) — **not** the Next.js app,
which you run on the host with `npm run dev`.

## Environment variables

Copy `.env.example` to `.env` and fill in the values:

| Variable | Description |
| --- | --- |
| `MONGO_DB_URI` | MongoDB connection string (default `mongodb://127.0.0.1:27017/yet-another-mtg-database`) |
| `ALL_CARDS_FILE` | Default path to the Scryfall bulk file (`*.jsonl.gz`, or a legacy `*.json`) used by `init-db` |
| `SCRYFALL_API_BASE_URL` | Base URL of the Scryfall API (default `https://api.scryfall.com`), used to fetch individual cards, set icons, and card prices on demand |
| `TCGCSV_BASE_URL` | Base URL of the TCGCSV mirror of TCGplayer prices used by the TCGplayer price source (default `https://tcgcsv.com` — free, no API key) |
| `MANAPOOL_API_BASE_URL` | Base URL of Mana Pool, used by the Mana Pool price source (default `https://manapool.com` — free, no API key) |
| `EXCHANGE_RATE_API_BASE_URL` | Base URL of the currency exchange-rate API used to convert USD card prices (default `https://api.frankfurter.dev/v1` — free, no API key) |
| `ACADEMY_RUINS_API_BASE_URL` | Base URL of the Academy Ruins API used by the AI deck advisor's Comprehensive-Rules lookups (default `https://api.academyruins.com` — free, no API key) |
| `COMMANDER_SPELLBOOK_API_BASE_URL` | Base URL of the Commander Spellbook API used by the AI deck advisor's combo lookups (default `https://backend.commanderspellbook.com` — free, no API key) |
| `AI_CHAT_DEBUG` | Set to `"true"` to dump every AI tool's full result JSON to the server console; a one-line summary with timing is always logged |
| `AUTH_DEV_LOGIN` | Dev only: set to `"true"` to add a "Continue as dev user" button to the login page (see [Authentication](#authentication)). Ignored when `NODE_ENV=production`. Requires `AUTH_SECRET` and `NEXTAUTH_URL`, but not the Google OAuth vars |
| `GOOGLE_CLIENT_ID` | Google OAuth client ID |
| `GOOGLE_CLIENT_SECRET` | Google OAuth client secret |
| `AUTH_SECRET` | Random secret used to sign NextAuth JWTs |
| `NEXTAUTH_URL` | Public base URL of the app (e.g. `http://localhost:3000` in dev) |
| `SCANNER_BASE_URL` | Base URL of the external card-scanner backend (default `http://localhost:8000`) |
| `SETTINGS_ENCRYPTION_KEY` | Optional: 64 hex chars (`openssl rand -hex 32`) used to AES-256-GCM-encrypt secrets stored in user settings (the per-user AI API key). Without it, stored secrets are plaintext in Mongo and a one-time warning is logged |

## npm scripts

| Script | Description |
| --- | --- |
| `npm run dev` | Start the dev server at http://localhost:3000 |
| `npm run build` | Production build |
| `npm run start` | Run the production build |
| `npm run lint` | Run ESLint (`eslint-config-next`) |
| `npm run init-db` | Import Scryfall bulk card data into MongoDB |
| `npm run whitelist-user` | Whitelist a user by email so they can sign in |
| `npm run backfill-release-dates` | One-off upgrade: stamp `released_at` on existing cards from Scryfall's set list (new imports include it natively) |
| `npm run import-custom-sets` | Dry-run (or, with `--yes`, apply) a custom-set import: `-- <file.json> --owner <email>` |

### Seeding the database

`init-db` streams a Scryfall bulk-data file into the `cards` collection. Scryfall now
ships these as gzipped JSON Lines (`*.jsonl.gz`); the importer sniffs the file, so
gzipped or plain, JSON Lines or the legacy JSON array all work. Each card keeps its
Scryfall `prices` object on the card document; on a re-import without `--clear`,
cards that already exist get their prices overwritten from the new file, so a fresh
import doubles as a price refresh:

```bash
npm run init-db -- -f bulk-data/oracle-cards-XXXX.jsonl.gz   # import from a local file
npm run init-db -- --data-url <url>                           # download + import
npm run init-db -- --bulk-type oracle_cards                   # fetch today's file for a bulk type
npm run init-db -- -f <file> --clear                          # wipe Scryfall cards first
```

`--clear` only removes Scryfall cards; custom-set cards are always kept.

`--bulk-type` asks Scryfall's bulk-data API for the current download URL of a type
(`oracle_cards`, `default_cards`, `all_cards`, …), since the file names change daily.

## Authentication

Sign-in is **deny-by-default**: only emails present in the `users` collection can log
in. Add one with `npm run whitelist-user -- you@example.com`. On a user's first
successful sign-in, a "Main Collection" is created for them automatically. API routes
are gated by the Next.js middleware (`src/proxy.ts`).

### Dev login (`AUTH_DEV_LOGIN`)

For local development without Google OAuth, run `npm run dev:devlogin` (or set
`AUTH_DEV_LOGIN=true`). This registers a dev-only NextAuth Credentials provider and the
login page shows a **"Continue as dev user"** button that signs in as a fixed local user
(`_id 000000000000000000000001`). That user and an active "Main Collection" are
provisioned automatically on sign-in. Unlike the old no-auth mode, this is a **real
NextAuth session** — a normal JWT cookie, the middleware auth gate stays fully active,
and sign-out works as usual — so `AUTH_SECRET` and `NEXTAUTH_URL`
(`http://localhost:3000` in dev) are still required, but the Google OAuth vars are not.
The provider is registered only when `NODE_ENV !== "production"`, so it can never appear
in a production build; deployments (see `docker-compose.yml`) use real Google login and
need real OAuth values in the host's `.env`.

## Card scanning

The recognition service lives in [`card-scanner/`](card-scanner/): a FastAPI + OpenCV
backend that finds and de-skews every card in a photo, then identifies each crop against a
PostgreSQL index of Scryfall card images (a perceptual-hash shortlist re-ranked by ORB
feature matching). `POST /api/scan` is a thin, auth-guarded proxy to it: it forwards the
uploaded image to `${SCANNER_BASE_URL}/api/scan`, then re-hydrates each ranked candidate
from this app's own `cards` collection by Scryfall id, so the results page shows the same
card data as everywhere else. The scanner runs from the dev/prod compose files (as the
prebuilt `ghcr.io/andrew-meads/card-scanner-backend` image plus its own Postgres) and
**returns no matches until its index has been built** — see
[`card-scanner/README.md`](card-scanner/README.md) for indexing, tuning, and the accuracy
harness.

## Project structure

```
src/
├── app/          # Next.js App Router: pages, route groups, and /api routes
│                 # (favicon.ico / icon.png / apple-icon.png = site icons, cropped from the mascot
│                 #  public/noughty.png — which also hides somewhere in the app as an easter egg;
│                 #  not-found.tsx is the 404 page, starring public/noughty-404.png)
├── components/   # React components (UI, search page, my-cards page, scan, dnd)
├── context/      # React context providers + TanStack Query provider
├── db/           # Mongoose connection (mongoose.ts) and schemas (schema.ts)
├── hooks/        # TanStack Query hooks and react-dnd drag/drop hooks
├── lib/          # Search query parser/builder, sort config, utilities
├── scripts/      # CLI scripts (init-db, whitelist-user) run via tsx
├── types/        # TypeScript interfaces — source of truth for document shapes
└── instrumentation.ts  # Server boot hook: gives the global fetch a custom User-Agent
                        # so Next's image optimizer can load Scryfall card images
card-scanner/     # The Python card-scanner backend (FastAPI + OpenCV + Postgres index) that
                  # /api/scan proxies to — a separate service with its own README and Dockerfile
```

See [`CLAUDE.md`](CLAUDE.md) for the architecture map and cross-cutting conventions, and the
reference docs under [`docs/`](docs/) for a deeper tour of each area (data model, search
engine, auth, pricing, AI features, scanning, deployment).

## Deployment

`docker-compose.yml` defines the full production stack — the Next.js app, MongoDB, and
the card-scanner backend (the prebuilt image, built from `card-scanner/backend`, with its
Postgres DB) — behind a Caddy reverse proxy:

```bash
docker compose up -d --build
```

The app image is built from the multi-stage `Dockerfile` (Node 22).

## License

Licensed under the [Apache License 2.0](LICENSE).

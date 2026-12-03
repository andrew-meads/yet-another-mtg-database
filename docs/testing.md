# Testing

The suite (Vitest 4 + Playwright) lives in three Vitest projects plus E2E. Config:
`vitest.config.ts`, `playwright.config.ts`. Run a single project with
`vitest run --project <name>`.

## Vitest projects

- **`unit`** (node) — pure functions: `src/lib/search/**`, `src/lib/sortConfig.ts`,
  `grouping.ts`, etc. Tests co-located in `__tests__/` next to the code.
- **`integration`** (node) — API route handlers and `src/lib/server/**` against an
  in-memory MongoDB (`mongodb-memory-server`); `getServerSession` is mocked. Files in
  `tests/integration/`; shared lifecycle/auth/seed helpers in `tests/integration/setup.ts`
  and `helpers.ts`. Runs single-fork with isolation off so one DB connection is shared.
  External HTTP (Scryfall, price sources, the OpenAI-compatible AI endpoint) is mocked
  with MSW or a URL-dispatching `mockFetch`.
- **`jsdom`** (jsdom) — components, hooks, contexts, and app pages (`src/app/**`) via
  Testing Library + MSW. Global mocks (`next/navigation`, `next/image`, `matchMedia`)
  in `vitest.setup.jsdom.ts`; the `next/image` mock renders `unoptimized` as
  `data-unoptimized="true"`.

## E2E (`e2e/`, Playwright)

- Run `npm run test:e2e:install` once, then `npm run test:e2e`.
- Runs the app on port **3100** with its own `distDir` (`E2E_DIST_DIR`), so it never
  collides with a running dev server.
- `e2e/global-setup.ts` starts a fixed-port in-memory Mongo, seeds a user + an active
  "Main Collection" + cards (every seeded card is stamped with fresh prices so the price
  routes never call Scryfall; the two Grizzly Bears copies carry a per-copy price record),
  and mints a NextAuth session cookie. No production auth changes are involved. It also
  seeds one custom-set card (`e2e-apple-pie`, set `aaw`, no image) with its `customsets`
  and `setsvgs` documents.
- Specs that need particular entities pinned in the app bar seed them with
  `seedPinnedEntities(page, refs)` from `e2e/pinnedEntities.ts`, which writes the
  `pinnedEntities` settings section through the real `PATCH /api/settings` route using the
  test's session cookie (replacing whatever earlier specs left). The active collection/deck
  needn't be listed — they are always pinned.
- Specs that would hit external services intercept the route with `page.route`
  (e.g. `pricing.spec.ts` intercepts the price refresh route).

## Where feature tests live

Each feature doc under `docs/` ends with (or embeds) the list of its unit / integration /
jsdom / e2e test files. When you add a feature, add tests at every applicable layer and
list them in the relevant doc.

The Python card-scanner in `card-scanner/` is outside all of the above (Vitest, ESLint,
and `tsconfig.json` exclude it) and has no automated suite of its own; its accuracy harness
is `python -m app.evaluate` — see [card-scanner/README.md](../card-scanner/README.md).

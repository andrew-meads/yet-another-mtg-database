import type { SearchControlsValues } from "./SearchControls";

/**
 * The search page keeps its query, sort and paging in localStorage (by design:
 * see CLAUDE.md), shared by the desktop and mobile result contexts under this key.
 */
export const SEARCH_PARAMS_STORAGE_KEY = "search-panel-params";

const DEFAULTS: SearchControlsValues = {
  q: "",
  order: "name",
  dir: "asc",
  pageLen: 25,
  owned: false,
  useDefaultFilters: true
};

/**
 * Stores `q` as the search page's query (keeping the user's other search
 * settings), so the next visit to /search shows its results. Used by links
 * into search from elsewhere, e.g. "Browse" on a custom set.
 */
export function storeSearchQuery(q: string): void {
  try {
    const raw = window.localStorage.getItem(SEARCH_PARAMS_STORAGE_KEY);
    const current = raw ? (JSON.parse(raw) as Partial<SearchControlsValues>) : {};
    window.localStorage.setItem(
      SEARCH_PARAMS_STORAGE_KEY,
      JSON.stringify({ ...DEFAULTS, ...current, q })
    );
  } catch {
    // Storage unavailable: the search page just opens with its previous query.
  }
}

import type { SearchControlsValues } from "./SearchControls";

/**
 * The search page keeps its query, sort and paging in localStorage (by design:
 * see CLAUDE.md), shared by the desktop and mobile result contexts under this key.
 */
export const SEARCH_PARAMS_STORAGE_KEY = "search-panel-params";

/**
 * The desktop results page number and table scroll position are per-tab view state
 * (sessionStorage): they survive navigating away and back, but a new tab starts at
 * page 1, top.
 */
export const SEARCH_PAGE_STORAGE_KEY = "search-results-page";
export const SEARCH_SCROLL_STORAGE_KEY = "search-results-scroll";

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
 * settings), so the next visit to /search shows its results from page 1, top.
 * Used by links into search from elsewhere, e.g. "Browse" on a custom set.
 */
export function storeSearchQuery(q: string): void {
  try {
    const raw = window.localStorage.getItem(SEARCH_PARAMS_STORAGE_KEY);
    const current = raw ? (JSON.parse(raw) as Partial<SearchControlsValues>) : {};
    window.localStorage.setItem(
      SEARCH_PARAMS_STORAGE_KEY,
      JSON.stringify({ ...DEFAULTS, ...current, q })
    );
    window.sessionStorage.removeItem(SEARCH_PAGE_STORAGE_KEY);
    window.sessionStorage.removeItem(SEARCH_SCROLL_STORAGE_KEY);
  } catch {
    // Storage unavailable: the search page just opens with its previous query.
  }
}

import { describe, it, expect, vi, beforeEach } from "vitest";
import React, { useEffect } from "react";
import { render, screen, act, cleanup } from "@testing-library/react";
import type { SearchControlsValues } from "@/components/card-search-page/SearchControls";

const h = vi.hoisted(() => ({
  calls: [] as Array<{ q?: string | null; page?: number }>
}));

vi.mock("@/hooks/react-query/useCardsSearch", () => ({
  useCardsSearch: (params: { q?: string | null; page?: number }) => {
    h.calls.push(params);
    return {
      data: {
        cards: [],
        pagination: { page: params.page ?? 1, totalPages: 10, total: 250, hasMore: true }
      },
      isLoading: false,
      error: null
    };
  }
}));

import SearchResults, { useSearchResults } from "@/components/card-search-page/SearchResults";
import {
  SEARCH_PAGE_STORAGE_KEY,
  SEARCH_PARAMS_STORAGE_KEY
} from "@/components/card-search-page/searchParamsStorage";

const STORED: SearchControlsValues = {
  q: "t:goblin",
  order: "name",
  dir: "asc",
  pageLen: 25,
  owned: false,
  useDefaultFilters: true
};

let ctx: ReturnType<typeof useSearchResults>;
function Probe() {
  const value = useSearchResults();
  useEffect(() => {
    ctx = value;
  });
  return <span data-testid="page">{value.page}</span>;
}

function renderResults() {
  return render(
    <SearchResults>
      <Probe />
    </SearchResults>
  );
}

beforeEach(() => {
  h.calls = [];
  window.localStorage.clear();
  window.localStorage.setItem(SEARCH_PARAMS_STORAGE_KEY, JSON.stringify(STORED));
});

describe("SearchResults page memory", () => {
  it("starts on page 1 in a fresh tab", () => {
    renderResults();
    expect(screen.getByTestId("page")).toHaveTextContent("1");
  });

  it("remembers the page across a remount (leaving the search page and coming back)", () => {
    renderResults();
    act(() => ctx.onPageClick(4));
    expect(window.sessionStorage.getItem(SEARCH_PAGE_STORAGE_KEY)).toBe("4");
    cleanup();

    renderResults();
    expect(screen.getByTestId("page")).toHaveTextContent("4");
    expect(h.calls.at(-1)).toMatchObject({ page: 4 });
  });

  it("keeps the page when the search controls re-emit the same values on mount", () => {
    window.sessionStorage.setItem(SEARCH_PAGE_STORAGE_KEY, "3");
    renderResults();
    act(() => ctx.onSearchChange({ ...STORED }));
    expect(screen.getByTestId("page")).toHaveTextContent("3");
  });

  it("goes back to page 1 when the search actually changes", () => {
    window.sessionStorage.setItem(SEARCH_PAGE_STORAGE_KEY, "3");
    renderResults();
    act(() => ctx.onSearchChange({ ...STORED, q: "t:elf" }));
    expect(screen.getByTestId("page")).toHaveTextContent("1");
  });

  it("steps pages with next / previous", () => {
    renderResults();
    act(() => ctx.onNextPage());
    act(() => ctx.onNextPage());
    expect(screen.getByTestId("page")).toHaveTextContent("3");
    act(() => ctx.onPrevPage());
    expect(screen.getByTestId("page")).toHaveTextContent("2");
  });
});

describe("SearchResults resultsKey", () => {
  it("changes with the page and with the search, so the table scrolls to the top", () => {
    renderResults();
    const initial = ctx.resultsKey;
    act(() => ctx.onPageClick(2));
    const page2 = ctx.resultsKey;
    expect(page2).not.toBe(initial);

    act(() => ctx.onSearchChange({ ...STORED, order: "cmc" }));
    expect(ctx.resultsKey).not.toBe(page2);
    expect(ctx.resultsKey).not.toBe(initial);
  });

  it("is stable across a remount on the same page", () => {
    renderResults();
    act(() => ctx.onPageClick(5));
    const before = ctx.resultsKey;
    cleanup();
    renderResults();
    expect(ctx.resultsKey).toBe(before);
  });
});

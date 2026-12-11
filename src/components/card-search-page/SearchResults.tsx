"use client";

import { useCallback, useRef, useEffect, createContext, useContext, useMemo } from "react";
import type { SearchControlsValues } from "@/components/card-search-page/SearchControls";
import { useCardsSearch } from "@/hooks/react-query/useCardsSearch";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import { useSessionStorage } from "@/hooks/useSessionStorage";
import { SEARCH_PAGE_STORAGE_KEY, SEARCH_PARAMS_STORAGE_KEY } from "./searchParamsStorage";
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationPrevious,
  PaginationNext,
  PaginationLink,
  PaginationEllipsis
} from "@/components/ui/pagination";

/**
 * Context value for SearchResults
 */
interface SearchResultsContextValue {
  /** Array of cards from the search results */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  cards: any[];
  /** Whether the search is currently loading */
  isLoading: boolean;
  /** Error object if the search failed */
  error: Error | null;
  /** Current page number */
  page: number;
  /** Search parameters */
  searchParams: SearchControlsValues;
  /**
   * Changes whenever the visible results do (new search or new page) — the results
   * table scrolls back to the top when it changes.
   */
  resultsKey: string;
  /** Pagination data */
  pagination: {
    page: number;
    totalPages: number;
    total: number;
    hasMore: boolean;
  } | null;
  /** Function to update search parameters */
  onSearchChange: (values: SearchControlsValues) => void;
  /** Function to go to previous page */
  onPrevPage: () => void;
  /** Function to go to next page */
  onNextPage: () => void;
  /** Function to go to specific page */
  onPageClick: (page: number) => void;
}

const SearchResultsContext = createContext<SearchResultsContextValue | null>(null);

/**
 * Hook to access SearchResults context
 */
export function useSearchResults() {
  const context = useContext(SearchResultsContext);
  if (!context) {
    throw new Error("useSearchResults must be used within SearchResults provider");
  }
  return context;
}

/**
 * Props for the SearchResults component
 */
export interface SearchResultsProps {
  /** Child components that can access search results via context */
  children: React.ReactNode;
}

const DEFAULT_FILTERS = "lang:en exclude:extras";

function sameSearch(a: SearchControlsValues, b: SearchControlsValues): boolean {
  return (
    a.q === b.q &&
    a.order === b.order &&
    a.dir === b.dir &&
    a.pageLen === b.pageLen &&
    a.owned === b.owned &&
    a.useDefaultFilters === b.useDefaultFilters
  );
}

/**
 * SearchResults Component
 *
 * Provides search state and logic via context, including:
 * - Search parameters (query, sort order, page length, etc.)
 * - Pagination state and controls (the page is kept per tab in sessionStorage, so
 *   leaving the search page and coming back returns to the same page)
 * - A `resultsKey` the results table uses to scroll back to the top on a new page
 * - Data fetching via useCardsSearch hook
 *
 * Use the useSearchResults hook to access the context in child components.
 * Use SearchResults.PaginationControls to render pagination controls anywhere.
 */
export default function SearchResults({ children }: SearchResultsProps) {
  const [searchParams, setSearchParams] = useLocalStorage<SearchControlsValues>(
    SEARCH_PARAMS_STORAGE_KEY,
    {
      q: "lang:en exclude:extras",
      order: "name",
      dir: "asc",
      pageLen: 25,
      owned: false,
      useDefaultFilters: true
    }
  );
  const [page, setPage] = useSessionStorage<number>(SEARCH_PAGE_STORAGE_KEY, 1);

  // SearchControls emits its values on mount (and whenever any of them is touched),
  // so only an actual change of search sends the user back to page 1 — otherwise
  // coming back to the search page would forget which page they were on.
  const searchParamsRef = useRef(searchParams);
  useEffect(() => {
    searchParamsRef.current = searchParams;
  }, [searchParams]);

  const q = searchParams.useDefaultFilters
    ? `${DEFAULT_FILTERS} ${searchParams.q}`.trim()
    : searchParams.q;

  const { data, isLoading, error } = useCardsSearch({
    q,
    order: searchParams.order,
    dir: searchParams.dir,
    pageLen: searchParams.pageLen,
    owned: searchParams.owned,
    page
  });

  const handleSearchChange = useCallback(
    (values: SearchControlsValues) => {
      if (sameSearch(values, searchParamsRef.current)) return;
      searchParamsRef.current = values;
      setSearchParams(values);
      setPage(1);
    },
    // The setters only close over their stored value for the functional form, which
    // isn't used here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const handlePrevPage = useCallback(() => {
    setPage(Math.max(1, page - 1));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page]);

  const handleNextPage = useCallback(() => {
    if (data?.pagination.hasMore) setPage(page + 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data?.pagination.hasMore, page]);

  const handlePageClick = useCallback((pageNum: number) => {
    setPage(pageNum);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const resultsKey = JSON.stringify([
    q,
    searchParams.order,
    searchParams.dir,
    searchParams.pageLen,
    searchParams.owned,
    page
  ]);

  const contextValue: SearchResultsContextValue = useMemo(
    () => ({
      cards: data?.cards ?? [],
      isLoading,
      error: error ?? null,
      page,
      searchParams,
      resultsKey,
      pagination: data?.pagination ?? null,
      onSearchChange: handleSearchChange,
      onPrevPage: handlePrevPage,
      onNextPage: handleNextPage,
      onPageClick: handlePageClick
    }),
    [
      data?.cards,
      data?.pagination,
      isLoading,
      error,
      page,
      searchParams,
      resultsKey,
      handleSearchChange,
      handlePrevPage,
      handleNextPage,
      handlePageClick
    ]
  );

  return (
    <SearchResultsContext.Provider value={contextValue}>{children}</SearchResultsContext.Provider>
  );
}

/**
 * PaginationControls Component
 *
 * Renders pagination controls for SearchResults.
 * Must be used within a SearchResults provider.
 */
function PaginationControls() {
  const { page, pagination, onPrevPage, onNextPage, onPageClick } = useSearchResults();

  if (!pagination || pagination.total === 0) return null;

  const currentPage = pagination.page;
  const totalPages = pagination.totalPages;

  // Calculate which page numbers to show
  const getPageNumbers = () => {
    const pages: (number | "ellipsis")[] = [];
    const maxVisible = 7; // Max page numbers to show including ellipsis

    if (totalPages <= maxVisible) {
      // Show all pages if we have few enough
      for (let i = 1; i <= totalPages; i++) {
        pages.push(i);
      }
    } else {
      // Always show first page
      pages.push(1);

      // Calculate range around current page
      let startPage = Math.max(2, currentPage - 1);
      const endPage = Math.min(totalPages - 1, currentPage + 1);

      // Add ellipsis after first page if needed
      if (startPage > 2) {
        pages.push("ellipsis");
        startPage = Math.max(startPage, currentPage - 1);
      }

      // Add middle pages
      for (let i = startPage; i <= endPage; i++) {
        pages.push(i);
      }

      // Add ellipsis before last page if needed
      if (endPage < totalPages - 1) {
        pages.push("ellipsis");
      }

      // Always show last page
      pages.push(totalPages);
    }

    return pages;
  };

  const pageNumbers = getPageNumbers();

  return (
    <div className="ml-auto flex items-center gap-4">
      <p className="text-muted-foreground text-sm whitespace-nowrap tabular-nums">
        {pagination.total.toLocaleString()} cards · Page {currentPage} of {totalPages}
      </p>
      <Pagination
        key={`pages-${totalPages}`}
        className="mx-0 w-auto"
        aria-label="Search results pages"
      >
        <PaginationContent>
          <PaginationItem>
            <PaginationPrevious
              href="#"
              onClick={(e) => {
                e.preventDefault();
                if (page > 1) onPrevPage();
              }}
              aria-disabled={page === 1}
              className={page === 1 ? "pointer-events-none opacity-50" : undefined}
            />
          </PaginationItem>

          {pageNumbers.map((pageNum, idx) =>
            pageNum === "ellipsis" ? (
              <PaginationItem key={`ellipsis-${idx}`}>
                <PaginationEllipsis />
              </PaginationItem>
            ) : (
              <PaginationItem key={pageNum}>
                <PaginationLink
                  href="#"
                  onClick={(e) => {
                    e.preventDefault();
                    onPageClick(pageNum);
                  }}
                  isActive={pageNum === currentPage}
                >
                  {pageNum}
                </PaginationLink>
              </PaginationItem>
            )
          )}

          <PaginationItem>
            <PaginationNext
              href="#"
              onClick={(e) => {
                e.preventDefault();
                if (pagination.hasMore) onNextPage();
              }}
              aria-disabled={!pagination.hasMore}
              className={!pagination.hasMore ? "pointer-events-none opacity-50" : undefined}
            />
          </PaginationItem>
        </PaginationContent>
      </Pagination>
    </div>
  );
}

// Attach PaginationControls as a property of SearchResults
SearchResults.PaginationControls = PaginationControls;

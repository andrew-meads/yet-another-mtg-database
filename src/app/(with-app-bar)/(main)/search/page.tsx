"use client";

import SearchControls from "@/components/card-search-page/SearchControls";
import CardsTable from "@/components/card-search-page/CardsTable";
import SearchResults, { useSearchResults } from "@/components/card-search-page/SearchResults";
import { SearchAddMetaProvider } from "@/context/SearchAddMetaContext";
import { SearchAddMetaButton } from "@/components/card-search-page/SearchAddMetaInput";
import { SEARCH_SCROLL_STORAGE_KEY } from "@/components/card-search-page/searchParamsStorage";

function SearchPageContent() {
  const { cards, isLoading, error, searchParams, resultsKey, onSearchChange } = useSearchResults();

  return (
    <div className="flex h-full flex-col gap-4">
      <h1 className="sr-only">Card search</h1>
      <SearchControls onChange={onSearchChange} initial={searchParams}>
        <SearchAddMetaButton />
        <SearchResults.PaginationControls />
      </SearchControls>

      <div className="min-h-0 flex-1">
        <CardsTable
          cards={cards}
          isLoading={isLoading}
          error={error}
          query={searchParams.q}
          scrollStorageKey={SEARCH_SCROLL_STORAGE_KEY}
          scrollResetKey={resultsKey}
        />
      </div>
    </div>
  );
}

export default function SearchPage() {
  return (
    <SearchAddMetaProvider>
      <SearchResults>
        <SearchPageContent />
      </SearchResults>
    </SearchAddMetaProvider>
  );
}

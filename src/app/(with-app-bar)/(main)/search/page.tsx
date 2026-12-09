"use client";

import SearchControls from "@/components/card-search-page/SearchControls";
import CardsTable from "@/components/card-search-page/CardsTable";
import SearchResults, { useSearchResults } from "@/components/card-search-page/SearchResults";
import { SearchAddMetaProvider } from "@/context/SearchAddMetaContext";
import SearchAddMetaInput from "@/components/card-search-page/SearchAddMetaInput";
import { SEARCH_SCROLL_STORAGE_KEY } from "@/components/card-search-page/searchParamsStorage";

function SearchPageContent() {
  const { cards, isLoading, error, searchParams, resultsKey, onSearchChange } = useSearchResults();

  return (
    <div className="flex h-full flex-col gap-6">
      <SearchControls onChange={onSearchChange} initial={searchParams} />
      <SearchAddMetaInput />

      <SearchResults.PaginationControls />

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

      <SearchResults.PaginationControls />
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

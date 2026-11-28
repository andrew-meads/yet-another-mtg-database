"use client";

import { useMemo } from "react";
import { useRetrieveCollectionSummaries } from "@/hooks/react-query/useRetrieveCollectionSummaries";
import { useRetrieveDeckSummaries } from "@/hooks/react-query/useRetrieveDeckSummaries";
import { FolderPath, listFolderPaths } from "@/lib/folders";

/**
 * Every folder in use by the user's collections and decks (the two share one
 * folder tree), parents before children, alphabetically. Derived from the
 * cached summary queries.
 */
export function useEntityFolders(): FolderPath[] {
  const { data: collectionsData } = useRetrieveCollectionSummaries();
  const { data: decksData } = useRetrieveDeckSummaries();
  return useMemo(
    () => listFolderPaths([...(collectionsData?.collections ?? []), ...(decksData?.decks ?? [])]),
    [collectionsData, decksData]
  );
}

import { DetailedPhysicalCard, DetailedPhysicalCardEntry } from "./PhysicalCard";
import { FolderPath } from "@/lib/folders";

export interface CollectionSummary {
  _id: string;
  name: string;
  kind: "collection";
  isActive?: boolean;
  owner: string;
  /** Folder path from the root; absent (or empty) means the root. See `src/lib/folders.ts`. */
  folder?: FolderPath;
}

export interface Collection extends CollectionSummary {
  description: string;
}

/** What GET /api/collections/summaries returns per collection: the summary plus description and live card count. */
export interface CollectionListSummary extends Collection {
  cardCount: number;
}

export interface CollectionWithCards extends Collection {
  /** Flat list of this collection's physical cards (client groups + sorts them) */
  cards: DetailedPhysicalCard[];
}

/** Wire form of CollectionWithCards: entries reference cards by id; the response ships a CardDataMap alongside. */
export interface CollectionWithCardEntries extends Collection {
  cards: DetailedPhysicalCardEntry[];
}

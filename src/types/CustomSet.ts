/**
 * A user-imported custom set (see docs/custom-sets.md). Set metadata lives
 * here; the cards themselves are ordinary `cards` documents flagged
 * `custom: true` whose `set` equals `code`.
 */
export interface CustomSet {
  _id: string;
  /** Lowercase set code, unique across custom sets and never a Scryfall code. */
  code: string;
  name: string;
  /** "YYYY-MM-DD" */
  released_at: string;
  /** The user who imported the set; only they may re-import or delete it. */
  owner: string;
  /** Number of cards in the set, refreshed on every import. */
  card_count: number;
  createdAt?: string;
  updatedAt?: string;
}

/** What GET /api/custom-sets returns per set. */
export interface CustomSetSummary extends CustomSet {
  /** True when the requesting user owns the set (may re-import / delete it). */
  isOwner: boolean;
}

/** One problem with an import file, located by a human-readable path. */
export interface ImportIssue {
  /** e.g. "cards[3] (aaw #13 Andrew's Upper Half).mana_cost" */
  path: string;
  message: string;
}

/** A card as listed in an import plan. */
export interface PlannedCard {
  id: string;
  set: string;
  collector_number: string;
  name: string;
}

/** The dry-run result of an import: what would change, and why it can't (errors). */
export interface ImportPlan {
  sets: Array<{ code: string; name: string; status: "new" | "updated" }>;
  added: PlannedCard[];
  updated: PlannedCard[];
  removed: PlannedCard[];
  errors: ImportIssue[];
  warnings: ImportIssue[];
}

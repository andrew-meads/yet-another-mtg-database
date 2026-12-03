import { createHash } from "node:crypto";

/** Namespace for custom-card ids (a fixed random UUID; never change it — ids must stay stable). */
const CUSTOM_CARD_NAMESPACE = "6f0f6b8e-2f4e-4c5b-9a57-3a8f7c1d9e21";

/** RFC 4122 version-5 (SHA-1, name-based) UUID. */
export function uuidV5(name: string, namespace: string = CUSTOM_CARD_NAMESPACE): string {
  const ns = Buffer.from(namespace.replace(/-/g, ""), "hex");
  const hash = createHash("sha1").update(ns).update(name, "utf8").digest();
  hash[6] = (hash[6] & 0x0f) | 0x50;
  hash[8] = (hash[8] & 0x3f) | 0x80;
  const hex = hash.subarray(0, 16).toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/**
 * Deterministic card id for a custom card: the same set + number + language
 * always maps to the same id, so re-importing a set updates cards in place and
 * physical copies keep pointing at them.
 */
export function customCardId(set: string, collectorNumber: string, lang: string): string {
  return uuidV5(`custom:${set.toLowerCase()}:${collectorNumber}:${lang.toLowerCase()}`);
}

/**
 * Deterministic oracle id for a custom card name. Distinct from any Scryfall
 * oracle id, so a custom card never matches a real card of the same name
 * (e.g. in fillDeck) unless the import file sets the real oracle_id.
 */
export function customOracleId(name: string): string {
  return uuidV5(`custom-oracle:${name.trim().toLowerCase()}`);
}

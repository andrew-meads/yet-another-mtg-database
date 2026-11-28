import { FolderPath, folderPathSchema } from "@/lib/folders";

export type FolderInput =
  | { ok: true; provided: false }
  | { ok: true; provided: true; folder: FolderPath }
  | { ok: false; error: string };

/**
 * Validate the optional `folder` field of a collection/deck create or update
 * body. Absent means "not provided"; `null` or `[]` mean the root (normalized
 * to `[]`). Names are trimmed.
 */
export function parseFolderInput(value: unknown): FolderInput {
  if (value === undefined) return { ok: true, provided: false };
  const parsed = folderPathSchema.safeParse(value);
  if (!parsed.success) {
    return { ok: false, error: `Invalid folder: ${parsed.error.issues[0]?.message}` };
  }
  return { ok: true, provided: true, folder: parsed.data ?? [] };
}

/** Fields to spread into a create: the root stores nothing (`folder` is sparse). */
export function folderCreateFields(folder: FolderPath): { folder?: FolderPath } {
  return folder.length > 0 ? { folder } : {};
}

/** Update operators that move an entity to `folder`; the root unsets the field. */
export function folderUpdateOps(folder: FolderPath): {
  $set?: { folder: FolderPath };
  $unset?: { folder: 1 };
} {
  return folder.length > 0 ? { $set: { folder } } : { $unset: { folder: 1 } };
}

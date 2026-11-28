import { z } from "zod";

/**
 * Folders for collections and decks. A folder is just a path — an ordered list
 * of folder names from the root — stored on the entity itself (`folder`).
 * Folders have no documents of their own: a folder exists while something is
 * filed in it (or in one of its subfolders).
 *
 * Like a copy's finish/condition, `folder` is sparse: absent (or empty) means
 * the root, so entities created before folders existed need no backfill.
 */
export type FolderPath = string[];

export const MAX_FOLDER_NAME_LENGTH = 100;
export const MAX_FOLDER_DEPTH = 10;

/** One folder name: trimmed, non-empty, and bounded. */
export const folderNameSchema = z
  .string()
  .trim()
  .min(1, "Folder names cannot be empty")
  .max(MAX_FOLDER_NAME_LENGTH, `Folder names are at most ${MAX_FOLDER_NAME_LENGTH} characters`);

/**
 * A folder path as accepted on create/update requests. `null` and `[]` both
 * mean the root; names are trimmed.
 */
export const folderPathSchema = z
  .array(folderNameSchema)
  .max(MAX_FOLDER_DEPTH, `Folders nest at most ${MAX_FOLDER_DEPTH} deep`)
  .nullable();

/** An entity's folder with the sparse default applied: the root is `[]`. */
export function effectiveFolder(folder: FolderPath | null | undefined): FolderPath {
  return folder ?? [];
}

/** A stable string key for a path (names may contain any character). */
export function folderKey(folder: FolderPath | null | undefined): string {
  return JSON.stringify(effectiveFolder(folder));
}

export function sameFolder(a: FolderPath | null | undefined, b: FolderPath | null | undefined) {
  return folderKey(a) === folderKey(b);
}

/** Human-readable path, e.g. "Commander / Retired"; the root reads "No folder". */
export function formatFolderPath(folder: FolderPath | null | undefined): string {
  const path = effectiveFolder(folder);
  return path.length === 0 ? "No folder" : path.join(" / ");
}

/** Case-insensitive, numeric-aware name order ("Deck 2" before "deck 10"). */
export const compareNames = (a: string, b: string) =>
  a.localeCompare(b, undefined, { sensitivity: "base", numeric: true });

function comparePaths(a: FolderPath, b: FolderPath): number {
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    const cmp = compareNames(a[i], b[i]) || a[i].localeCompare(b[i]);
    if (cmp !== 0) return cmp;
  }
  return a.length - b.length;
}

/**
 * Every folder that exists given the entities' paths — including the ancestors
 * of each path — in depth-first, alphabetical order (a parent precedes its
 * children). The root is not included.
 */
export function listFolderPaths(entities: { folder?: FolderPath | null }[]): FolderPath[] {
  const byKey = new Map<string, FolderPath>();
  for (const entity of entities) {
    const path = effectiveFolder(entity.folder);
    for (let depth = 1; depth <= path.length; depth++) {
      const prefix = path.slice(0, depth);
      byKey.set(folderKey(prefix), prefix);
    }
  }
  return [...byKey.values()].sort(comparePaths);
}

export interface FolderNode<T> {
  /** This folder's own name ("" for the root). */
  name: string;
  path: FolderPath;
  /** Subfolders, alphabetically. */
  folders: FolderNode<T>[];
  /** Entities filed directly in this folder, in their input order. */
  entities: T[];
  /** Entities in this folder and all of its subfolders. */
  totalCount: number;
}

/**
 * Arrange entities into a folder tree rooted at `[]`. Only folders that
 * contain something (directly or via a subfolder) appear.
 */
export function buildFolderTree<T extends { folder?: FolderPath | null }>(
  entities: T[]
): FolderNode<T> {
  const root: FolderNode<T> = { name: "", path: [], folders: [], entities: [], totalCount: 0 };

  for (const entity of entities) {
    let node = root;
    node.totalCount++;
    for (const name of effectiveFolder(entity.folder)) {
      let child = node.folders.find((f) => f.name === name);
      if (!child) {
        child = { name, path: [...node.path, name], folders: [], entities: [], totalCount: 0 };
        node.folders.push(child);
      }
      node = child;
      node.totalCount++;
    }
    node.entities.push(entity);
  }

  const sortFolders = (node: FolderNode<T>) => {
    node.folders.sort((a, b) => comparePaths([a.name], [b.name]));
    node.folders.forEach(sortFolders);
  };
  sortFolders(root);
  return root;
}

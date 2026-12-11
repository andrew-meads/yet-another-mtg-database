"use client";

import { Fragment, ReactNode, useState } from "react";
import { ChevronRight, Folder } from "lucide-react";
import { FolderNode, FolderPath, buildFolderTree, folderKey } from "@/lib/folders";
import { clsx } from "cn";

interface FolderedEntityListProps<T extends { _id: string; folder?: FolderPath }> {
  entities: T[];
  /** Renders one entity as an `<li>`. */
  renderEntity: (entity: T) => ReactNode;
}

/**
 * A list of collections or decks arranged by folder: each folder is a
 * collapsible heading (subfolders nest inside it), listed before the entities
 * filed directly at that level. Folders start expanded; the collapsed state is
 * not persisted.
 */
export function FolderedEntityList<T extends { _id: string; folder?: FolderPath }>({
  entities,
  renderEntity
}: FolderedEntityListProps<T>) {
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(() => new Set());

  const toggle = (path: FolderPath) => {
    const key = folderKey(path);
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  return (
    <FolderLevel
      node={buildFolderTree(entities)}
      renderEntity={renderEntity}
      collapsed={collapsed}
      onToggle={toggle}
    />
  );
}

interface FolderLevelProps<T extends { _id: string }> {
  node: FolderNode<T>;
  renderEntity: (entity: T) => ReactNode;
  collapsed: ReadonlySet<string>;
  onToggle: (path: FolderPath) => void;
}

function FolderLevel<T extends { _id: string }>({
  node,
  renderEntity,
  collapsed,
  onToggle
}: FolderLevelProps<T>) {
  const isRoot = node.path.length === 0;

  return (
    <ul className={clsx("space-y-1", !isRoot && "border-border ml-4 border-l pl-2")}>
      {node.folders.map((folder) => {
        const expanded = !collapsed.has(folderKey(folder.path));
        return (
          <li key={folder.name}>
            <button
              type="button"
              onClick={() => onToggle(folder.path)}
              aria-expanded={expanded}
              data-testid={`folder-${folder.path.join("/")}`}
              className="hover:bg-accent flex w-full cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm font-medium transition-colors"
            >
              <ChevronRight
                className={clsx("size-4 shrink-0 transition-transform", expanded && "rotate-90")}
              />
              <Folder className="text-muted-foreground size-4 shrink-0" />
              <span className="min-w-0 flex-1 truncate text-left">{folder.name}</span>
              <span className="text-muted-foreground shrink-0 text-xs font-normal tabular-nums">
                {folder.totalCount}
              </span>
            </button>
            {expanded && (
              <FolderLevel
                node={folder}
                renderEntity={renderEntity}
                collapsed={collapsed}
                onToggle={onToggle}
              />
            )}
          </li>
        );
      })}
      {node.entities.map((entity) => (
        <Fragment key={entity._id}>{renderEntity(entity)}</Fragment>
      ))}
    </ul>
  );
}

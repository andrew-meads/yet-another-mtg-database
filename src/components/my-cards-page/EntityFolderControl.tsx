"use client";

import { useState } from "react";
import { Folder } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Label } from "@/components/ui/label";
import { FolderPicker } from "@/components/my-cards-page/FolderPicker";
import { FolderPath, effectiveFolder, formatFolderPath, sameFolder } from "@/lib/folders";

interface EntityFolderControlProps {
  /** The entity's stored folder (absent = root). */
  folder: FolderPath | undefined;
  /** "collection" or "deck", for labels. */
  entityLabel: string;
  /** Persist a new folder; called only when it differs from the current one. */
  onChange: (folder: FolderPath) => void;
  disabled?: boolean;
}

/**
 * The folder line above a collection/deck page's title: shows the entity's
 * folder path and, on click, a picker that moves it to another folder (saved
 * immediately).
 */
export function EntityFolderControl({
  folder,
  entityLabel,
  onChange,
  disabled = false
}: EntityFolderControlProps) {
  const [open, setOpen] = useState(false);
  const path = effectiveFolder(folder);

  const handleChange = (next: FolderPath) => {
    if (!sameFolder(next, path)) onChange(next);
    setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          disabled={disabled}
          data-testid="entity-folder"
          // Filed: the path alone wouldn't say what clicking does. Unfiled: the visible
          // "Add to a folder" already does.
          aria-label={
            path.length > 0 ? `Folder: ${formatFolderPath(path)}. Change folder` : undefined
          }
          className="text-muted-foreground hover:text-foreground mb-1 flex max-w-full cursor-pointer items-center gap-1.5 rounded-sm text-sm transition-colors disabled:cursor-default"
        >
          <Folder className="size-3.5 shrink-0" />
          <span className="truncate">
            {path.length === 0 ? "Add to a folder" : formatFolderPath(path)}
          </span>
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-80">
        <div className="grid gap-2">
          <Label htmlFor="entity-folder-picker">Move {entityLabel} to folder</Label>
          <FolderPicker id="entity-folder-picker" value={path} onChange={handleChange} />
        </div>
      </PopoverContent>
    </Popover>
  );
}

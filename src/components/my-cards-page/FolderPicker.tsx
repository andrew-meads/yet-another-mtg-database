"use client";

import { useState } from "react";
import { Check, FolderPlus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from "@/components/ui/select";
import { useEntityFolders } from "@/hooks/useEntityFolders";
import {
  FolderPath,
  MAX_FOLDER_DEPTH,
  folderKey,
  folderNameSchema,
  formatFolderPath,
  listFolderPaths
} from "@/lib/folders";

interface FolderPickerProps {
  value: FolderPath;
  onChange: (folder: FolderPath) => void;
  /** Id for the select trigger, so a `<Label htmlFor>` can name it. */
  id?: string;
  disabled?: boolean;
}

/**
 * Choose a collection/deck's folder: a select over every existing folder (and
 * "No folder"), plus a "New folder" control that creates a subfolder inside
 * the currently selected folder. A new folder only becomes real once something
 * is saved into it.
 */
export function FolderPicker({ value, onChange, id, disabled = false }: FolderPickerProps) {
  const existing = useEntityFolders();
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");

  // Offer the current value too, even when it is a not-yet-saved new folder.
  const options = listFolderPaths([...existing.map((folder) => ({ folder })), { folder: value }]);
  const byKey = new Map(options.map((path) => [folderKey(path), path]));

  const parsedName = folderNameSchema.safeParse(newName);
  const atMaxDepth = value.length >= MAX_FOLDER_DEPTH;
  const canAdd = parsedName.success && !atMaxDepth;

  const closeCreate = () => {
    setCreating(false);
    setNewName("");
  };

  const addFolder = () => {
    if (!parsedName.success || atMaxDepth) return;
    onChange([...value, parsedName.data]);
    closeCreate();
  };

  return (
    <div className="grid gap-2">
      <div className="flex items-center gap-2">
        <Select
          value={folderKey(value)}
          onValueChange={(key) => onChange(byKey.get(key) ?? [])}
          disabled={disabled}
        >
          {/* A <Label htmlFor={id}> names the trigger when given; otherwise label it here. */}
          <SelectTrigger id={id} className="min-w-0 flex-1" aria-label={id ? undefined : "Folder"}>
            <SelectValue>{formatFolderPath(value)}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={folderKey([])}>
              <span className="text-muted-foreground">No folder</span>
            </SelectItem>
            {options.map((path) => (
              <SelectItem
                key={folderKey(path)}
                value={folderKey(path)}
                // Indent by depth: the leaf name is enough beneath its parent visually,
                // while screen readers get the full path.
                style={{ paddingLeft: `${0.5 + (path.length - 1) * 1}rem` }}
              >
                <span aria-hidden="true">{path[path.length - 1]}</span>
                <span className="sr-only">{formatFolderPath(path)}</span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {!creating && (
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={() => setCreating(true)}
            disabled={disabled || atMaxDepth}
            aria-label="New folder"
            title={atMaxDepth ? `Folders nest at most ${MAX_FOLDER_DEPTH} deep` : "New folder"}
          >
            <FolderPlus className="size-4" />
          </Button>
        )}
      </div>
      {creating && (
        <div className="grid gap-1">
          <div className="flex items-center gap-2">
            <Input
              autoFocus
              placeholder="New folder name"
              aria-label="New folder name"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  // Don't let Enter also submit an enclosing dialog's form.
                  e.preventDefault();
                  e.stopPropagation();
                  addFolder();
                }
              }}
              disabled={disabled}
            />
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={addFolder}
              disabled={disabled || !canAdd}
              aria-label="Add folder"
            >
              <Check className="size-4" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={closeCreate}
              disabled={disabled}
              aria-label="Cancel new folder"
            >
              <X className="size-4" />
            </Button>
          </div>
          <p className="text-muted-foreground text-xs">
            {value.length === 0
              ? "Creates a top-level folder."
              : `Creates a subfolder inside ${formatFolderPath(value)}.`}
          </p>
        </div>
      )}
    </div>
  );
}

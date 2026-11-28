"use client";

import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { FolderPicker } from "@/components/my-cards-page/FolderPicker";
import { FolderPath, effectiveFolder } from "@/lib/folders";

export interface EntityFormData {
  name: string;
  description: string;
  /** Folder path; `[]` is the root. */
  folder: FolderPath;
}

interface NewEntityDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** "Collection" or "Deck" — drives the title and labels. */
  entityLabel: string;
  onCreate?: (data: EntityFormData) => void;
  isCreating?: boolean;
  /** When provided, activates edit mode: pre-populates the form and calls onSave on submit. */
  initialValues?: { name: string; description: string; folder?: FolderPath };
  onSave?: (data: EntityFormData) => void;
  isSaving?: boolean;
}

export function NewCollectionDialog({
  open,
  onOpenChange,
  entityLabel,
  onCreate,
  isCreating = false,
  initialValues,
  onSave,
  isSaving = false
}: NewEntityDialogProps) {
  const isEditMode = !!initialValues;
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [folder, setFolder] = useState<FolderPath>([]);

  // Sync the form to the `open` prop as it changes, without an effect: in edit mode
  // seed the fields from initialValues when opening; in create mode clear them on close.
  // See https://react.dev/learn/you-might-not-need-an-effect (adjusting state on prop change).
  const [prevOpen, setPrevOpen] = useState(open);
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) {
      if (isEditMode) {
        setName(initialValues.name);
        setDescription(initialValues.description);
        setFolder(effectiveFolder(initialValues.folder));
      }
      // In create mode, leave fields empty (they were reset on close)
    } else if (!isEditMode) {
      resetFields();
    }
  }

  function resetFields() {
    setName("");
    setDescription("");
    setFolder([]);
  }

  const handleSubmit = () => {
    if (!name.trim()) return;
    const data = { name: name.trim(), description: description.trim(), folder };
    if (isEditMode) {
      onSave?.(data);
      onOpenChange(false);
    } else {
      onCreate?.(data);
      resetFields();
      onOpenChange(false);
    }
  };

  const handleCancel = () => {
    if (isEditMode) {
      setName(initialValues.name);
      setDescription(initialValues.description);
      setFolder(effectiveFolder(initialValues.folder));
    } else {
      resetFields();
    }
    onOpenChange(false);
  };

  const isPending = isCreating || isSaving;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>
            {isEditMode ? `Edit ${entityLabel}` : `Create New ${entityLabel}`}
          </DialogTitle>
          <DialogDescription>
            {isEditMode
              ? `Update the details for this ${entityLabel.toLowerCase()}.`
              : `Enter the details for your new ${entityLabel.toLowerCase()}.`}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 py-4">
          <div className="grid gap-2">
            <Label htmlFor="name">Name</Label>
            <Input
              id="name"
              placeholder={`Enter ${entityLabel.toLowerCase()} name`}
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && name.trim()) handleSubmit();
              }}
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="description">Description</Label>
            <Textarea
              id="description"
              placeholder="Enter description (optional)"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="folder">Folder</Label>
            <FolderPicker id="folder" value={folder} onChange={setFolder} disabled={isPending} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={handleCancel} disabled={isPending}>
            Cancel
          </Button>
          <Button onClick={handleSubmit} disabled={!name.trim() || isPending}>
            {isEditMode ? (isSaving ? "Saving..." : "Save") : isCreating ? "Creating..." : "Create"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

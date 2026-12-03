"use client";

import { useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle
} from "@/components/ui/alert-dialog";
import { SetSvg } from "@/components/SetSvg";
import { storeSearchQuery } from "@/components/card-search-page/searchParamsStorage";
import { useCustomSets, useDeleteCustomSet } from "@/hooks/react-query/useCustomSets";
import { CustomSetSummary } from "@/types/CustomSet";

/** Every custom set, with Browse (a set: search) and, for its owner, Delete. */
export function CustomSetList() {
  const { data: sets, isLoading, error } = useCustomSets();
  const deleteSet = useDeleteCustomSet();
  const [pendingDelete, setPendingDelete] = useState<CustomSetSummary | null>(null);

  if (isLoading) return <p className="text-muted-foreground text-sm">Loading custom sets…</p>;
  if (error) return <p className="text-destructive text-sm">{error.message}</p>;
  if (!sets || sets.length === 0) {
    return (
      <p className="text-muted-foreground text-sm" data-testid="custom-sets-empty">
        No custom sets yet. Import one to add its cards to search, collections and decks.
      </p>
    );
  }

  return (
    <>
      <ul className="divide-y rounded-md border" data-testid="custom-set-list">
        {sets.map((set) => (
          <li key={set.code} className="flex items-center gap-3 p-3">
            <SetSvg setCode={set.code} rarityCode="rare" width={28} height={28} />
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{set.name}</p>
              <p className="text-muted-foreground text-xs">
                <span className="uppercase">{set.code}</span> · {set.card_count} card
                {set.card_count === 1 ? "" : "s"} · released {set.released_at}
              </p>
            </div>
            <Button variant="outline" size="sm" asChild>
              <Link href="/search" onClick={() => storeSearchQuery(`set:${set.code}`)}>
                Browse
              </Link>
            </Button>
            {set.isOwner && (
              <Button variant="outline" size="sm" onClick={() => setPendingDelete(set)}>
                Delete
              </Button>
            )}
          </li>
        ))}
      </ul>

      <AlertDialog open={!!pendingDelete} onOpenChange={(o) => !o && setPendingDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {pendingDelete?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              This removes the set&apos;s {pendingDelete?.card_count} cards and their images. It
              can&apos;t be undone, but you can import the set again from its files. Sets with
              copies in your collections or decks can&apos;t be deleted until those copies are
              removed.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                const set = pendingDelete!;
                deleteSet.mutate(set.code, {
                  onSuccess: () => toast.success(`Deleted ${set.name}`),
                  onError: (e) => toast.error(e.message)
                });
              }}
            >
              Delete set
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

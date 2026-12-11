"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  EntityFormData,
  NewCollectionDialog
} from "@/components/my-cards-page/NewCollectionDialog";
import { useCreateCollection } from "@/hooks/react-query/useCreateCollection";
import { useCreateDeck } from "@/hooks/react-query/useCreateDeck";
import { useRetrieveCollectionSummaries } from "@/hooks/react-query/useRetrieveCollectionSummaries";
import { useRetrieveDeckSummaries } from "@/hooks/react-query/useRetrieveDeckSummaries";
import { FolderedEntityList } from "@/components/my-cards-page/FolderedEntityList";
import { getEntityIcon } from "@/lib/collectionUtils";
import { formatDeckCardCount } from "@/lib/deckUtils";
import { HomeIcon, Plus } from "lucide-react";

type CreateKind = "collection" | "deck";

/**
 * One collection/deck list entry: name + card count (plus a deck's sideboard
 * count), with the description underneath.
 */
function EntityRow({
  href,
  name,
  description,
  cardCount,
  sideboardCount = 0
}: {
  href: string;
  name: string;
  description: string;
  cardCount: number;
  sideboardCount?: number;
}) {
  return (
    <li>
      <Button variant="ghost" className="h-auto w-full justify-start py-2" asChild>
        <Link href={href}>
          <span className="flex min-w-0 flex-1 flex-col items-start gap-0.5">
            <span className="flex w-full items-baseline justify-between gap-2">
              <span className="truncate">{name}</span>
              <span className="text-muted-foreground shrink-0 text-xs font-normal tabular-nums">
                {formatDeckCardCount(cardCount, sideboardCount)}
              </span>
            </span>
            {description && (
              <span className="text-muted-foreground w-full truncate text-xs font-normal">
                {description}
              </span>
            )}
          </span>
        </Link>
      </Button>
    </li>
  );
}

export default function Page() {
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [dialogKind, setDialogKind] = useState<CreateKind | null>(null);
  const router = useRouter();

  const createCollection = useCreateCollection();
  const createDeck = useCreateDeck();
  const { data: collectionsData } = useRetrieveCollectionSummaries();
  const { data: decksData } = useRetrieveDeckSummaries();

  const collections = collectionsData?.collections ?? [];
  const decks = decksData?.decks ?? [];

  const handleCreate = (data: EntityFormData) => {
    if (dialogKind === "collection") {
      createCollection.mutate(data, {
        onSuccess: (res) => router.push(`/my-cards/collections/${res.collection._id}`),
        onError: (err) => setErrorMessage(err.message || "Failed to create collection")
      });
    } else if (dialogKind === "deck") {
      createDeck.mutate(data, {
        onSuccess: (res) => router.push(`/my-cards/decks/${res.deck._id}`),
        onError: (err) => setErrorMessage(err.message || "Failed to create deck")
      });
    }
  };

  return (
    <>
      <div className="mx-auto h-full space-y-6 overflow-y-auto">
        <div>
          <h1 className="mb-2 flex items-center gap-2 text-2xl font-bold">
            <HomeIcon className="size-6" aria-hidden />
            My Cards
          </h1>
          <p className="text-muted-foreground">
            Manage your Magic: The Gathering collections and decks.
          </p>
        </div>

        <div className="grid grid-cols-2 items-start gap-4">
          <EntityListCard
            kind="collection"
            title="Collections"
            description="Track which cards you own and their quantities."
            newLabel="New Collection"
            onNew={() => setDialogKind("collection")}
          >
            {collections.length === 0 ? (
              <p className="text-muted-foreground text-sm">No collections yet.</p>
            ) : (
              <FolderedEntityList
                entities={collections}
                renderEntity={(c) => (
                  <EntityRow
                    href={`/my-cards/collections/${c._id}`}
                    name={c.name}
                    description={c.description}
                    cardCount={c.cardCount}
                  />
                )}
              />
            )}
          </EntityListCard>

          <EntityListCard
            kind="deck"
            title="Decks"
            description="Arrange your cards into decks with sections and columns."
            newLabel="New Deck"
            onNew={() => setDialogKind("deck")}
          >
            {decks.length === 0 ? (
              <p className="text-muted-foreground text-sm">No decks yet.</p>
            ) : (
              <FolderedEntityList
                entities={decks}
                renderEntity={(d) => (
                  <EntityRow
                    href={`/my-cards/decks/${d._id}`}
                    name={d.name}
                    description={d.description}
                    cardCount={d.cardCount}
                    sideboardCount={d.sideboardCount}
                  />
                )}
              />
            )}
          </EntityListCard>
        </div>
      </div>

      <NewCollectionDialog
        open={dialogKind !== null}
        onOpenChange={(open) => !open && setDialogKind(null)}
        entityLabel={dialogKind === "deck" ? "Deck" : "Collection"}
        onCreate={handleCreate}
        isCreating={createCollection.isPending || createDeck.isPending}
      />

      <AlertDialog open={!!errorMessage} onOpenChange={(open) => !open && setErrorMessage(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Failed to Create</AlertDialogTitle>
            <AlertDialogDescription>{errorMessage}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogAction onClick={() => setErrorMessage(null)}>Close</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

/** One kind's card: heading, a one-line explanation, the "New" action, then the list. */
function EntityListCard({
  kind,
  title,
  description,
  newLabel,
  onNew,
  children
}: React.PropsWithChildren<{
  kind: "collection" | "deck";
  title: string;
  description: string;
  newLabel: string;
  onNew: () => void;
}>) {
  return (
    <section className="rounded-lg border p-6" aria-labelledby={`my-cards-${kind}s`}>
      <div className="mb-1 flex items-center justify-between gap-4">
        <h2 id={`my-cards-${kind}s`} className="flex items-center gap-2 text-xl font-semibold">
          {getEntityIcon(kind)} {title}
        </h2>
        <Button size="sm" onClick={onNew}>
          <Plus aria-hidden />
          {newLabel}
        </Button>
      </div>
      <p className="text-muted-foreground mb-4 text-sm">{description}</p>
      {children}
    </section>
  );
}

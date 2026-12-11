"use client";

import { use, useEffect, useState } from "react";
import { toast } from "sonner";
import { useAiChat } from "@/context/AiChatContext";
import { useRetrieveDeckDetails } from "@/hooks/react-query/useRetrieveDeckDetails";
import { useDeleteDeck } from "@/hooks/react-query/useDeleteEntity";
import { useUpdateDeck } from "@/hooks/react-query/useUpdateDeck";
import { useArchiveDeck } from "@/hooks/react-query/useArchiveDeck";
import { getEntityIcon } from "@/lib/collectionUtils";
import { countDeckCardsByKind, formatDeckCardCount } from "@/lib/deckUtils";
import DeckView from "@/components/my-cards-page/deck-view/DeckView";
import FillDeckDialog from "@/components/my-cards-page/deck-view/FillDeckDialog";
import ExportDeckDialog from "@/components/my-cards-page/deck-view/ExportDeckDialog";
import DeckZoomSlider from "@/components/my-cards-page/deck-view/DeckZoomSlider";
import { NewCollectionDialog } from "@/components/my-cards-page/NewCollectionDialog";
import { EntityFolderControl } from "@/components/my-cards-page/EntityFolderControl";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Archive, Download, PackagePlus, Pencil, Sparkles, Trash2 } from "lucide-react";
import { notFound, useRouter } from "next/navigation";
import { isNotFoundError } from "@/lib/apiError";
import { FolderPath } from "@/lib/folders";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import { DECK_ZOOM_STORAGE_KEY, ZOOM_DEFAULT, clampZoom } from "@/lib/deckZoom";
import ConfirmDialog from "@/components/ConfirmDialog";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";

interface PageProps {
  params: Promise<{ id: string }>;
}

export default function DeckPage({ params }: PageProps) {
  const { id } = use(params);
  const router = useRouter();
  const { data, isLoading, error } = useRetrieveDeckDetails(id);
  useDocumentTitle(data?.deck?.name);
  const deleteDeck = useDeleteDeck();
  const updateDeck = useUpdateDeck();
  const archiveDeck = useArchiveDeck();
  const [editOpen, setEditOpen] = useState(false);
  const [fillOpen, setFillOpen] = useState(false);
  // Set when the fill dialog was opened from one ephemeral card's menu.
  const [fillEphemeralId, setFillEphemeralId] = useState<string | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [confirming, setConfirming] = useState<"delete" | "archive" | null>(null);
  // Device-local (one zoom for every deck): the right size depends on the screen.
  const [storedZoom, setZoom] = useLocalStorage<number>(DECK_ZOOM_STORAGE_KEY, ZOOM_DEFAULT);
  const zoom = clampZoom(storedZoom);
  const { toggle: toggleAiChat, setChatContext } = useAiChat();

  // Keep the AI chat pointed at the deck currently in view.
  useEffect(() => {
    setChatContext({ deckId: id });
  }, [id, setChatContext]);

  // An unknown (or someone else's) deck id renders the app's 404 page.
  if (isNotFoundError(error)) notFound();

  if (isLoading) {
    return <p className="text-muted-foreground">Loading deck...</p>;
  }
  if (error) {
    return (
      <div className="border-destructive bg-destructive/10 rounded-lg border p-4">
        <h1 className="text-destructive mb-2 text-lg font-semibold">Error Loading Deck</h1>
        <p className="text-destructive/90 text-sm">{error.message}</p>
      </div>
    );
  }
  if (!data?.deck) {
    return <p className="text-muted-foreground">Deck not found</p>;
  }

  const { deck } = data;
  const counts = countDeckCardsByKind(deck);

  const handleDelete = () => {
    deleteDeck.mutate(deck._id, { onSuccess: () => router.push("/my-cards") });
  };

  const handleArchive = async () => {
    try {
      const { archived } = await archiveDeck.mutateAsync(deck._id);
      toast.success("Deck archived", {
        description: `Returned ${archived} ${archived === 1 ? "card" : "cards"} to ${
          archived === 1 ? "its collection" : "their collections"
        }.`
      });
    } catch (err) {
      toast.error("Failed to archive deck", {
        description: err instanceof Error ? err.message : "An error occurred."
      });
    }
  };

  const handleMoveToFolder = (folder: FolderPath) => {
    updateDeck.mutate(
      { deckId: id, folder },
      { onError: (err) => toast.error("Failed to move deck", { description: err.message }) }
    );
  };

  return (
    <div className="mx-auto flex h-full flex-col space-y-6">
      {/* Wraps: on a narrow pane the toolbar drops below the title instead of squeezing it. */}
      <div className="flex shrink-0 flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="min-w-64 flex-1">
          <EntityFolderControl
            folder={deck.folder}
            entityLabel="deck"
            onChange={handleMoveToFolder}
            disabled={updateDeck.isPending}
          />
          <h1 className="mb-2 flex items-baseline gap-2 text-2xl font-bold">
            {getEntityIcon("deck", "h-6 w-6 self-center")}
            {deck.name}
            <span
              className="text-muted-foreground text-base font-normal tabular-nums"
              data-testid="deck-card-count"
            >
              {formatDeckCardCount(counts.normal, counts.sideboard)}
            </span>
          </h1>
          <p className="text-muted-foreground">{deck.description || "No description provided"}</p>
        </div>
        <div className="flex shrink-0 items-center gap-2 lg:mr-3">
          <DeckZoomSlider zoom={zoom} onZoomChange={setZoom} className="mr-2" />
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="outline"
                size="icon"
                className="cursor-pointer"
                onClick={toggleAiChat}
                aria-label="AI deck advisor"
              >
                <Sparkles className="size-[1.2rem]" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>AI deck advisor</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="outline"
                size="icon"
                className="cursor-pointer"
                onClick={() => {
                  setFillEphemeralId(null);
                  setFillOpen(true);
                }}
                aria-label="Fill deck"
              >
                <PackagePlus className="size-[1.2rem]" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Fill deck from your active collection</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="outline"
                size="icon"
                className="cursor-pointer"
                onClick={() => setExportOpen(true)}
                aria-label="Export deck"
              >
                <Download className="size-[1.2rem]" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Export deck as TXT, XLSX, or PDF</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="outline"
                size="icon"
                className="cursor-pointer"
                onClick={() => setConfirming("archive")}
                disabled={archiveDeck.isPending}
                aria-label="Archive deck"
              >
                <Archive className="size-[1.2rem]" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Archive deck — return cards to their collections</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="outline"
                size="icon"
                className="cursor-pointer"
                onClick={() => setEditOpen(true)}
                aria-label="Edit deck"
              >
                <Pencil className="size-[1.2rem]" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Edit deck</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="outline"
                size="icon"
                className="cursor-pointer"
                onClick={() => setConfirming("delete")}
                aria-label="Delete deck"
              >
                <Trash2 className="size-[1.2rem]" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Delete deck</TooltipContent>
          </Tooltip>
        </div>
      </div>
      <div className="min-h-0 flex-1">
        <DeckView
          deck={deck}
          zoom={zoom}
          onPickExistingCard={(ephemeralId) => {
            setFillEphemeralId(ephemeralId);
            setFillOpen(true);
          }}
        />
      </div>
      <FillDeckDialog
        deck={deck}
        ephemeralId={fillEphemeralId ?? undefined}
        open={fillOpen}
        onOpenChange={setFillOpen}
      />
      <ExportDeckDialog deck={deck} open={exportOpen} onOpenChange={setExportOpen} />
      <NewCollectionDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        entityLabel="Deck"
        initialValues={{ name: deck.name, description: deck.description, folder: deck.folder }}
        onSave={(data) => updateDeck.mutate({ deckId: id, ...data })}
        isSaving={updateDeck.isPending}
      />
      <ConfirmDialog
        open={confirming !== null}
        onOpenChange={(open) => !open && setConfirming(null)}
        {...(confirming === "archive"
          ? {
              title: `Archive ${deck.name}?`,
              description:
                "Its cards go back to their collections and are replaced with placeholders, so you can fill the deck again later.",
              confirmLabel: "Archive deck",
              onConfirm: handleArchive
            }
          : {
              title: `Delete ${deck.name}?`,
              description:
                "The deck and its layout will be deleted. Its cards stay in their collections.",
              confirmLabel: "Delete deck",
              destructive: true,
              onConfirm: handleDelete
            })}
      />
    </div>
  );
}

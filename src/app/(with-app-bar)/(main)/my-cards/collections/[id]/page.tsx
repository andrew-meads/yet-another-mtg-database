"use client";

import { use, useState } from "react";
import { useRetrieveCollectionDetails } from "@/hooks/react-query/useRetrieveCollectionDetails";
import { useDeleteCollection } from "@/hooks/react-query/useDeleteEntity";
import { useUpdateCollection } from "@/hooks/react-query/useUpdateCollection";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import { getEntityIcon, collectionSearchStorageKey } from "@/lib/collectionUtils";
import CollectionTable from "@/components/my-cards-page/collection-view/CollectionTable";
import { NewCollectionDialog } from "@/components/my-cards-page/NewCollectionDialog";
import { EntityFolderControl } from "@/components/my-cards-page/EntityFolderControl";
import { Button } from "@/components/ui/button";
import { Pencil, Trash2 } from "lucide-react";
import { notFound, useRouter } from "next/navigation";
import { isNotFoundError } from "@/lib/apiError";
import { FolderPath } from "@/lib/folders";
import { toast } from "sonner";
import ConfirmDialog from "@/components/ConfirmDialog";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";

interface PageProps {
  params: Promise<{ id: string }>;
}

export default function CollectionPage({ params }: PageProps) {
  const { id } = use(params);
  // Keyed by id so the body (and its persisted search state) remounts when the
  // route param changes — App Router does not remount the page component itself.
  return <CollectionPageContent key={id} id={id} />;
}

function CollectionPageContent({ id }: { id: string }) {
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useLocalStorage(collectionSearchStorageKey(id), "");
  const { data, isLoading, error } = useRetrieveCollectionDetails(id, searchQuery);
  useDocumentTitle(data?.collection?.name);
  const deleteCollection = useDeleteCollection();
  const updateCollection = useUpdateCollection();
  const [editOpen, setEditOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  // An unknown (or someone else's) collection id renders the app's 404 page.
  if (isNotFoundError(error)) notFound();

  if (isLoading) {
    return <p className="text-muted-foreground">Loading collection...</p>;
  }
  if (error) {
    return (
      <div className="border-destructive bg-destructive/10 rounded-lg border p-4">
        <h1 className="text-destructive mb-2 text-lg font-semibold">Error Loading Collection</h1>
        <p className="text-destructive/90 text-sm">{error.message}</p>
      </div>
    );
  }
  if (!data?.collection) {
    return <p className="text-muted-foreground">Collection not found</p>;
  }

  const { collection } = data;

  const handleDelete = () => {
    deleteCollection.mutate(collection._id, { onSuccess: () => router.push("/my-cards") });
  };

  const handleMoveToFolder = (folder: FolderPath) => {
    updateCollection.mutate(
      { collectionId: id, folder },
      {
        onError: (err) => toast.error("Failed to move collection", { description: err.message })
      }
    );
  };

  return (
    <div className="mx-auto flex h-full flex-col space-y-6">
      <div className="flex shrink-0 flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="min-w-64 flex-1">
          <EntityFolderControl
            folder={collection.folder}
            entityLabel="collection"
            onChange={handleMoveToFolder}
            disabled={updateCollection.isPending}
          />
          <h1 className="mb-2 flex items-center gap-2 text-2xl font-bold">
            {getEntityIcon("collection", "h-6 w-6")}
            {collection.name}
          </h1>
          <p className="text-muted-foreground">
            {collection.description || "No description provided"}
          </p>
        </div>
        <div className="flex items-center gap-2 lg:mr-3">
          <Button
            variant="outline"
            size="icon"
            className="cursor-pointer"
            onClick={() => setEditOpen(true)}
            aria-label="Edit collection"
          >
            <Pencil className="size-[1.2rem]" />
          </Button>
          <Button
            variant="outline"
            size="icon"
            className="cursor-pointer"
            onClick={() => setConfirmDelete(true)}
            aria-label="Delete collection"
          >
            <Trash2 className="size-[1.2rem]" />
          </Button>
        </div>
      </div>
      <div className="min-h-0 flex-1">
        <CollectionTable
          collection={collection}
          initialQuery={searchQuery}
          onSearchChange={setSearchQuery}
        />
      </div>
      <NewCollectionDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        entityLabel="Collection"
        initialValues={{
          name: collection.name,
          description: collection.description,
          folder: collection.folder
        }}
        onSave={(data) => updateCollection.mutate({ collectionId: id, ...data })}
        isSaving={updateCollection.isPending}
      />
      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={`Delete ${collection.name}?`}
        description="The collection and every card in it will be deleted. This can't be undone."
        confirmLabel="Delete collection"
        destructive
        onConfirm={handleDelete}
      />
    </div>
  );
}

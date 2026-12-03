"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { CustomSetList } from "@/components/custom-sets/CustomSetList";
import { ImportCustomSetsDialog } from "@/components/custom-sets/ImportCustomSetsDialog";

/**
 * /custom-sets — manage user-imported custom sets (docs/custom-sets.md):
 * list them, import or re-import from a data file plus images, delete.
 */
export default function CustomSetsPage() {
  const [importOpen, setImportOpen] = useState(false);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Custom sets</h1>
          <p className="text-muted-foreground text-sm">
            Cards you import here work like any other card: search them, collect them, and build
            decks with them. Re-importing a set updates its cards in place.
          </p>
        </div>
        <Button onClick={() => setImportOpen(true)}>Import</Button>
      </div>
      <CustomSetList />
      <ImportCustomSetsDialog open={importOpen} onOpenChange={setImportOpen} />
    </div>
  );
}

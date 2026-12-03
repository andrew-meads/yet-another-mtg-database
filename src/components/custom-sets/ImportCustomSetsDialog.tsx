"use client";

import { useRef, useState } from "react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import {
  CustomSetFile,
  iconImageNames,
  referencedImageNames,
  validateImportFile
} from "@/lib/customSets/schema";
import { ImportIssue, ImportPlan, PlannedCard } from "@/types/CustomSet";
import { uploadCustomImage, useImportCustomSets } from "@/hooks/react-query/useCustomSets";

/** Uploads in flight at once. */
const UPLOAD_CONCURRENCY = 3;

type Phase = "pick" | "review" | "importing";

interface Picked {
  /** The parsed import file. */
  data: unknown;
  jsonName: string;
  /** Every non-JSON file, by name. */
  files: Map<string, File>;
}

/**
 * The custom-set import flow: pick the data file plus its images (or a whole
 * folder), validate in the browser, dry-run on the server to show what will
 * change, then upload the images one at a time and apply the import. See
 * docs/custom-sets.md for the file format.
 */
export function ImportCustomSetsDialog({
  open,
  onOpenChange
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [phase, setPhase] = useState<Phase>("pick");
  const [picked, setPicked] = useState<Picked | null>(null);
  const [pickError, setPickError] = useState<string | null>(null);
  const [plan, setPlan] = useState<ImportPlan | null>(null);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const importMutation = useImportCustomSets();
  const fileInput = useRef<HTMLInputElement>(null);
  const folderInput = useRef<HTMLInputElement>(null);

  const reset = () => {
    setPhase("pick");
    setPicked(null);
    setPickError(null);
    setPlan(null);
    setProgress({ done: 0, total: 0 });
    importMutation.reset();
  };

  const close = (next: boolean) => {
    if (phase === "importing") return; // don't abandon an upload half-way
    if (!next) reset();
    onOpenChange(next);
  };

  /** Reads the picked files, validates locally, then asks the server for a dry run. */
  const handleFiles = async (list: FileList | File[] | null) => {
    const all = [...(list ?? [])].filter((f) => !f.name.startsWith("."));
    setPickError(null);
    setPlan(null);
    const jsonFiles = all.filter((f) => f.name.toLowerCase().endsWith(".json"));
    if (jsonFiles.length !== 1) {
      setPickError(
        jsonFiles.length === 0
          ? "Include the card data file (.json) with the images."
          : `Pick one data file; found ${jsonFiles.length} .json files.`
      );
      return;
    }
    let data: unknown;
    try {
      data = JSON.parse(await jsonFiles[0].text());
    } catch {
      setPickError(`${jsonFiles[0].name} isn't valid JSON.`);
      return;
    }
    const files = new Map(all.filter((f) => f !== jsonFiles[0]).map((f) => [f.name, f]));
    const next = { data, jsonName: jsonFiles[0].name, files };
    setPicked(next);
    setPhase("review");

    const local = validateImportFile(data, files.keys());
    if (!local.file) {
      setPlan({
        sets: [],
        added: [],
        updated: [],
        removed: [],
        errors: local.errors,
        warnings: local.warnings
      });
      return;
    }
    try {
      const icons = await readIcons(local.file, files);
      const res = await importMutation.mutateAsync({
        data,
        images: Object.fromEntries([...files.keys()].map((name) => [name, "pending"])),
        icons,
        dryRun: true
      });
      setPlan(res.plan);
    } catch (e) {
      setPickError((e as Error).message);
    }
  };

  const runImport = async () => {
    if (!picked || !plan) return;
    const file = validateImportFile(picked.data).file;
    if (!file) return;
    setPhase("importing");
    try {
      const iconNames = new Set(iconImageNames(file));
      const names = referencedImageNames(file).filter((n) => !iconNames.has(n));
      setProgress({ done: 0, total: names.length });
      const images: Record<string, string> = {};
      let next = 0;
      const worker = async () => {
        while (next < names.length) {
          const name = names[next++];
          images[name] = await uploadCustomImage(picked.files.get(name)!, name);
          setProgress((p) => ({ ...p, done: p.done + 1 }));
        }
      };
      await Promise.all(Array.from({ length: UPLOAD_CONCURRENCY }, worker));

      const res = await importMutation.mutateAsync({
        data: picked.data,
        images,
        icons: await readIcons(file, picked.files),
        dryRun: false
      });
      if (!res.applied) {
        setPlan(res.plan);
        setPhase("review");
        return;
      }
      const count = res.plan.added.length + res.plan.updated.length;
      toast.success(
        `Imported ${count} card${count === 1 ? "" : "s"} into ${res.plan.sets.map((s) => s.name).join(", ")}`
      );
      reset();
      onOpenChange(false);
    } catch (e) {
      setPickError((e as Error).message);
      setPhase("review");
    }
  };

  const canImport =
    phase === "review" && !!plan && plan.errors.length === 0 && plan.sets.length > 0;

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Import custom sets</DialogTitle>
          <DialogDescription>
            Pick the card data file (.json) together with its card images and any set-symbol SVGs,
            or choose the folder that holds them. Nothing is saved until you confirm.
          </DialogDescription>
        </DialogHeader>

        {phase === "pick" && (
          <div
            className="border-muted-foreground/30 flex flex-col items-center gap-3 rounded-lg border-2 border-dashed p-8 text-center text-sm"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              handleFiles(e.dataTransfer.files);
            }}
            data-testid="custom-set-dropzone"
          >
            <p className="text-muted-foreground">Drop the files here, or</p>
            <div className="flex flex-wrap justify-center gap-2">
              <Button variant="outline" onClick={() => fileInput.current?.click()}>
                Choose files
              </Button>
              <Button variant="outline" onClick={() => folderInput.current?.click()}>
                Choose folder
              </Button>
            </div>
            <input
              ref={fileInput}
              type="file"
              multiple
              accept=".json,application/json,image/*,.svg"
              className="hidden"
              data-testid="custom-set-file-input"
              onChange={(e) => handleFiles(e.target.files)}
            />
            <input
              ref={folderInput}
              type="file"
              className="hidden"
              // Non-standard but supported by every current browser.
              {...{ webkitdirectory: "", directory: "" }}
              onChange={(e) => handleFiles(e.target.files)}
            />
          </div>
        )}

        {pickError && (
          <p className="text-destructive text-sm" role="alert">
            {pickError}
          </p>
        )}

        {phase !== "pick" && picked && (
          <div className="space-y-4 text-sm">
            <p className="text-muted-foreground">
              {picked.jsonName} with {picked.files.size} other file
              {picked.files.size === 1 ? "" : "s"}.
            </p>
            {!plan && <p className="text-muted-foreground">Checking the file…</p>}
            {plan && <PlanView plan={plan} />}
            {phase === "importing" && (
              <div className="space-y-1" data-testid="custom-set-progress">
                <p>
                  Uploading images: {progress.done} of {progress.total}
                  {progress.done === progress.total && progress.total > 0 && " — saving cards…"}
                </p>
                <div className="bg-muted h-2 overflow-hidden rounded">
                  <div
                    className="bg-primary h-full transition-all"
                    style={{
                      width: `${progress.total ? (progress.done / progress.total) * 100 : 100}%`
                    }}
                  />
                </div>
              </div>
            )}
          </div>
        )}

        <DialogFooter>
          {phase !== "pick" && (
            <Button variant="outline" onClick={reset} disabled={phase === "importing"}>
              Start over
            </Button>
          )}
          <Button variant="outline" onClick={() => close(false)} disabled={phase === "importing"}>
            Cancel
          </Button>
          {phase !== "pick" && (
            <Button onClick={runImport} disabled={!canImport}>
              {phase === "importing" ? "Importing…" : "Import"}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Reads the SVG text of every set icon the file references. */
async function readIcons(
  file: CustomSetFile,
  files: Map<string, File>
): Promise<Record<string, string>> {
  const icons: Record<string, string> = {};
  for (const name of iconImageNames(file)) {
    const f = files.get(name);
    if (f) icons[name] = await f.text();
  }
  return icons;
}

/** The dry-run result: sets, card changes, and every error and warning. */
export function PlanView({ plan }: { plan: ImportPlan }) {
  return (
    <div className="space-y-3" data-testid="custom-set-plan">
      {plan.sets.length > 0 && (
        <ul className="space-y-0.5">
          {plan.sets.map((s) => (
            <li key={s.code}>
              <span className="font-medium">{s.name}</span>{" "}
              <span className="text-muted-foreground uppercase">{s.code}</span>{" "}
              <span className="text-muted-foreground">
                — {s.status === "new" ? "new set" : "update"}
              </span>
            </li>
          ))}
        </ul>
      )}
      {plan.sets.length > 0 && (
        <div className="space-y-1">
          <CardGroup label="New cards" cards={plan.added} />
          <CardGroup label="Updated cards" cards={plan.updated} />
          <CardGroup label="Removed cards" cards={plan.removed} />
        </div>
      )}
      <IssueList title="Errors" issues={plan.errors} tone="error" />
      <IssueList title="Warnings" issues={plan.warnings} tone="warning" />
    </div>
  );
}

function CardGroup({ label, cards }: { label: string; cards: PlannedCard[] }) {
  if (cards.length === 0) return null;
  return (
    <details>
      <summary className="cursor-pointer">
        {label}: {cards.length}
      </summary>
      <ul className="text-muted-foreground mt-1 max-h-48 overflow-y-auto pl-4">
        {cards.map((c) => (
          <li key={c.id}>
            {c.set.toUpperCase()} #{c.collector_number} {c.name}
          </li>
        ))}
      </ul>
    </details>
  );
}

function IssueList({
  title,
  issues,
  tone
}: {
  title: string;
  issues: ImportIssue[];
  tone: "error" | "warning";
}) {
  if (issues.length === 0) return null;
  return (
    <div>
      <p className={tone === "error" ? "text-destructive font-medium" : "font-medium"}>
        {title} ({issues.length})
      </p>
      <ul className="mt-1 max-h-48 list-disc space-y-0.5 overflow-y-auto pl-5">
        {issues.map((issue, i) => (
          <li key={i}>
            <span className="text-muted-foreground">{issue.path}:</span> {issue.message}
          </li>
        ))}
      </ul>
    </div>
  );
}

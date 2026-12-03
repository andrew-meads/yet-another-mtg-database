"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CustomSetSummary } from "@/types/CustomSet";
import { ImportPlan } from "@/types/CustomSet";
import { invalidateCardMembership } from "./invalidate";

/**
 * TanStack Query hooks for custom sets (docs/custom-sets.md): list, upload one
 * image, dry-run / apply an import, and delete a set.
 */

export const CUSTOM_SETS_KEY = ["custom-sets"] as const;

async function errorFrom(res: Response, fallback: string): Promise<Error> {
  const body = await res.json().catch(() => null);
  return new Error(body?.error || `${fallback} (${res.status})`);
}

/** Every custom set, newest first. */
export function useCustomSets() {
  return useQuery<CustomSetSummary[], Error>({
    queryKey: CUSTOM_SETS_KEY,
    queryFn: async ({ signal }) => {
      const res = await fetch("/api/custom-sets", { signal });
      if (!res.ok) throw await errorFrom(res, "Couldn't load custom sets");
      return (await res.json()).sets;
    }
  });
}

/** Uploads one card image; resolves to its uploadId. */
export async function uploadCustomImage(file: Blob, name: string): Promise<string> {
  const form = new FormData();
  form.append("image", file, name);
  const res = await fetch("/api/custom-sets/images", { method: "POST", body: form });
  if (!res.ok) throw await errorFrom(res, `Couldn't upload ${name}`);
  return (await res.json()).uploadId;
}

export interface ImportRequest {
  data: unknown;
  /** Card image filename → uploadId (dry runs may pass placeholder ids: only the names matter). */
  images: Record<string, string>;
  /** Set icon filename → SVG text. */
  icons: Record<string, string>;
  dryRun: boolean;
}

export interface ImportResponse {
  plan: ImportPlan;
  applied?: boolean;
}

async function postImport(body: ImportRequest): Promise<ImportResponse> {
  const res = await fetch("/api/custom-sets/import", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  // 422 = the plan has errors; it still carries the plan to show.
  if (!res.ok && res.status !== 422) throw await errorFrom(res, "Import failed");
  return res.json();
}

/** Dry-runs or applies an import. A successful apply refreshes everything that shows cards. */
export function useImportCustomSets() {
  const queryClient = useQueryClient();
  return useMutation<ImportResponse, Error, ImportRequest>({
    mutationFn: postImport,
    onSuccess: (res, req) => {
      if (req.dryRun || !res.applied) return;
      queryClient.invalidateQueries({ queryKey: CUSTOM_SETS_KEY });
      queryClient.invalidateQueries({ queryKey: ["cards"] });
      queryClient.invalidateQueries({ queryKey: ["cards-infinite"] });
      queryClient.invalidateQueries({ queryKey: ["setSvg"] });
      invalidateCardMembership(queryClient);
    }
  });
}

/** Deletes a custom set (owner only; refused while copies exist). */
export function useDeleteCustomSet() {
  const queryClient = useQueryClient();
  return useMutation<void, Error, string>({
    mutationFn: async (code) => {
      const res = await fetch(`/api/custom-sets/${encodeURIComponent(code)}`, {
        method: "DELETE"
      });
      if (!res.ok) throw await errorFrom(res, "Couldn't delete the set");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: CUSTOM_SETS_KEY });
      queryClient.invalidateQueries({ queryKey: ["cards"] });
      queryClient.invalidateQueries({ queryKey: ["cards-infinite"] });
    }
  });
}

import { describe, it, expect, beforeEach, vi } from "vitest";
import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { server } from "../../../../tests/msw/server";
import type { ImportPlan } from "@/types/CustomSet";

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

import { ImportCustomSetsDialog } from "@/components/custom-sets/ImportCustomSetsDialog";

const FILE = {
  sets: [{ code: "cats", name: "Cats", released_at: "2026-09-15" }],
  cards: [
    {
      set: "cats",
      collector_number: "1",
      name: "Chonky Neighbour",
      mana_cost: "{1}{W}",
      type_line: "Creature — Cat",
      image: "Chonky Neighbour.png"
    }
  ]
};

const PLAN: ImportPlan = {
  sets: [{ code: "cats", name: "Cats", status: "new" }],
  added: [{ id: "a", set: "cats", collector_number: "1", name: "Chonky Neighbour" }],
  updated: [],
  removed: [],
  errors: [],
  warnings: []
};

const h = {
  importBodies: [] as Array<Record<string, unknown>>,
  uploads: [] as string[],
  applyPlan: PLAN,
  applied: true
};

function renderDialog(onOpenChange = vi.fn()) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } }
  });
  render(
    <QueryClientProvider client={client}>
      <ImportCustomSetsDialog open onOpenChange={onOpenChange} />
    </QueryClientProvider>
  );
  return onOpenChange;
}

function pick(files: File[]) {
  fireEvent.change(screen.getByTestId("custom-set-file-input"), { target: { files } });
}

const jsonFile = (data: unknown, name = "cats.json") =>
  new File([typeof data === "string" ? data : JSON.stringify(data)], name, {
    type: "application/json"
  });
const image = (name: string) => new File([new Uint8Array([1, 2, 3])], name, { type: "image/png" });

beforeEach(() => {
  h.importBodies = [];
  h.uploads = [];
  h.applyPlan = PLAN;
  h.applied = true;
  toast.success.mockReset();
  server.use(
    http.post("/api/custom-sets/import", async ({ request }) => {
      const body = (await request.json()) as Record<string, unknown>;
      h.importBodies.push(body);
      if (body.dryRun) return HttpResponse.json({ plan: PLAN });
      return HttpResponse.json(
        { plan: h.applyPlan, applied: h.applied },
        { status: h.applied ? 200 : 422 }
      );
    }),
    http.post("/api/custom-sets/images", async ({ request }) => {
      // jsdom's File isn't undici's, so the body can't be parsed (or its filename
      // read) here; count the uploads and hand out sequential ids instead.
      await request.arrayBuffer();
      h.uploads.push(`up-${h.uploads.length + 1}`);
      return HttpResponse.json({ uploadId: h.uploads.at(-1) }, { status: 201 });
    })
  );
});

describe("ImportCustomSetsDialog", () => {
  it("asks for exactly one data file", async () => {
    renderDialog();
    pick([image("a.png")]);
    expect(await screen.findByRole("alert")).toHaveTextContent(/Include the card data file/);
  });

  it("reports invalid JSON", async () => {
    renderDialog();
    pick([jsonFile("{nope")]);
    expect(await screen.findByRole("alert")).toHaveTextContent("cats.json isn't valid JSON.");
  });

  it("shows local validation errors without calling the server", async () => {
    renderDialog();
    pick([jsonFile(FILE)]); // the image is missing
    expect(
      await screen.findByText(/Missing image file "Chonky Neighbour.png"/)
    ).toBeInTheDocument();
    expect(h.importBodies).toEqual([]);
    expect(screen.getByRole("button", { name: "Import" })).toBeDisabled();
  });

  it("dry-runs, shows the plan, then uploads and applies", async () => {
    const onOpenChange = renderDialog();
    pick([jsonFile(FILE), image("Chonky Neighbour.png"), image("unused.png")]);

    expect(await screen.findByText("New cards: 1")).toBeInTheDocument();
    expect(h.importBodies[0]).toMatchObject({ dryRun: true, data: FILE });
    expect(Object.keys(h.importBodies[0].images as object).sort()).toEqual([
      "Chonky Neighbour.png",
      "unused.png"
    ]);

    fireEvent.click(screen.getByRole("button", { name: "Import" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalled());
    // Only referenced images are uploaded (not unused.png).
    expect(h.uploads).toEqual(["up-1"]);
    expect(h.importBodies[1]).toMatchObject({
      dryRun: false,
      images: { "Chonky Neighbour.png": "up-1" }
    });
    expect(toast.success).toHaveBeenCalledWith("Imported 1 card into Cats");
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("returns to the review with the server's errors when the apply is refused", async () => {
    h.applied = false;
    h.applyPlan = { ...PLAN, errors: [{ path: "sets (cats)", message: "Taken" }] };
    renderDialog();
    pick([jsonFile(FILE), image("Chonky Neighbour.png")]);
    fireEvent.click(await screen.findByRole("button", { name: "Import" }));
    expect(await screen.findByText(/Taken/)).toBeInTheDocument();
    expect(toast.success).not.toHaveBeenCalled();
  });
});

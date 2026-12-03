import { describe, it, expect, beforeEach, vi } from "vitest";
import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { server } from "../../../../tests/msw/server";
import type { CustomSetSummary } from "@/types/CustomSet";

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));
vi.mock("@/components/SetSvg", () => ({
  SetSvg: ({ setCode }: { setCode: string }) => <span data-testid={`icon-${setCode}`} />
}));

import { CustomSetList } from "@/components/custom-sets/CustomSetList";

const set = (code: string, isOwner: boolean): CustomSetSummary => ({
  _id: code,
  code,
  name: code === "aaw" ? "Alice and Andrew" : "Cats",
  released_at: "2026-09-15",
  owner: "u1",
  card_count: code === "aaw" ? 38 : 7,
  isOwner
});

const h = { sets: [] as CustomSetSummary[], deleted: [] as string[], deleteStatus: 200 };

function renderList() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } }
  });
  render(
    <QueryClientProvider client={client}>
      <CustomSetList />
    </QueryClientProvider>
  );
}

beforeEach(() => {
  h.sets = [];
  h.deleted = [];
  h.deleteStatus = 200;
  toast.success.mockReset();
  toast.error.mockReset();
  server.use(
    http.get("/api/custom-sets", () => HttpResponse.json({ sets: h.sets })),
    http.delete("/api/custom-sets/:code", ({ params }) => {
      h.deleted.push(params.code as string);
      return h.deleteStatus === 200
        ? HttpResponse.json({ deleted: params.code, cards: 7 })
        : HttpResponse.json({ error: "2 copies are in collections" }, { status: h.deleteStatus });
    })
  );
});

describe("CustomSetList", () => {
  it("shows an empty state", async () => {
    renderList();
    expect(await screen.findByTestId("custom-sets-empty")).toBeInTheDocument();
  });

  it("lists sets with a Browse link that searches the set, and Delete only for the owner", async () => {
    h.sets = [set("aaw", true), set("cats", false)];
    renderList();
    expect(await screen.findByText("Alice and Andrew")).toBeInTheDocument();
    expect(screen.getByText(/38 cards/)).toBeInTheDocument();
    const browse = screen.getAllByRole("link", { name: "Browse" });
    expect(browse[0]).toHaveAttribute("href", "/search");
    fireEvent.click(browse[0]);
    expect(JSON.parse(localStorage.getItem("search-panel-params")!)).toMatchObject({
      q: "set:aaw"
    });
    expect(screen.getAllByRole("button", { name: "Delete" })).toHaveLength(1);
  });

  it("deletes after confirmation", async () => {
    h.sets = [set("cats", true)];
    renderList();
    fireEvent.click(await screen.findByRole("button", { name: "Delete" }));
    fireEvent.click(await screen.findByRole("button", { name: "Delete set" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Deleted Cats"));
    expect(h.deleted).toEqual(["cats"]);
  });

  it("shows why a delete was refused", async () => {
    h.sets = [set("cats", true)];
    h.deleteStatus = 409;
    renderList();
    fireEvent.click(await screen.findByRole("button", { name: "Delete" }));
    fireEvent.click(await screen.findByRole("button", { name: "Delete set" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("2 copies are in collections"));
  });
});

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import React from "react";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEphemeralizeDeckCard } from "@/hooks/react-query/useEphemeralizeDeckCard";

function wrapper(client: QueryClient) {
  const Wrapper = ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client }, children);
  Wrapper.displayName = "TestQueryWrapper";
  return Wrapper;
}

let fetchMock: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(
    new Response(JSON.stringify({ ephemeralCardId: "eph-1" }), {
      status: 200,
      headers: { "content-type": "application/json" }
    })
  );
});

afterEach(() => fetchMock.mockRestore());

describe("useEphemeralizeDeckCard", () => {
  it("POSTs the card to the deck's ephemeralize endpoint and invalidates membership", async () => {
    const client = new QueryClient();
    const invalidate = vi.spyOn(client, "invalidateQueries");
    const { result } = renderHook(() => useEphemeralizeDeckCard(), { wrapper: wrapper(client) });

    const response = await result.current.mutateAsync({ deckId: "deck-1", physicalCardId: "pc-1" });
    expect(response).toEqual({ ephemeralCardId: "eph-1" });

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/decks/deck-1/cards/ephemeralize");
    expect(init).toMatchObject({
      method: "POST",
      body: JSON.stringify({ physicalCardId: "pc-1" })
    });

    await waitFor(() => expect(invalidate).toHaveBeenCalledWith({ queryKey: ["deck-details"] }));
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["collection-details"] });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["card-locations"] });
  });

  it("throws the server's error on a non-ok response", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ error: "That card is already ephemeral" }), { status: 409 })
    );
    const client = new QueryClient();
    const { result } = renderHook(() => useEphemeralizeDeckCard(), { wrapper: wrapper(client) });

    await expect(
      result.current.mutateAsync({ deckId: "deck-1", physicalCardId: "pc-1" })
    ).rejects.toThrow("That card is already ephemeral");
  });
});

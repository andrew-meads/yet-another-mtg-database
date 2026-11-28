import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import MyCardsPage from "@/app/(with-app-bar)/(main)/my-cards/page";
import type { DeckListSummary } from "@/types/Deck";
import type { CollectionListSummary } from "@/types/Collection";

const mocks = vi.hoisted(() => ({
  decks: [] as DeckListSummary[],
  collections: [] as CollectionListSummary[]
}));

vi.mock("@/hooks/react-query/useRetrieveDeckSummaries", () => ({
  useRetrieveDeckSummaries: () => ({ data: { decks: mocks.decks } })
}));
vi.mock("@/hooks/react-query/useRetrieveCollectionSummaries", () => ({
  useRetrieveCollectionSummaries: () => ({ data: { collections: mocks.collections } })
}));
vi.mock("@/hooks/react-query/useCreateCollection", () => ({
  useCreateCollection: () => ({ mutate: vi.fn(), isPending: false })
}));
vi.mock("@/hooks/react-query/useCreateDeck", () => ({
  useCreateDeck: () => ({ mutate: vi.fn(), isPending: false })
}));

function deck(fields: Partial<DeckListSummary> & { _id: string; name: string }): DeckListSummary {
  return {
    kind: "deck",
    owner: "owner-1",
    description: "",
    cardCount: 0,
    sideboardCount: 0,
    ...fields
  };
}

beforeEach(() => {
  mocks.decks = [];
  mocks.collections = [];
});

describe("My Cards page", () => {
  it("lists each deck with its description and card count", () => {
    mocks.decks = [
      deck({ _id: "d1", name: "Mono Red", description: "Aggro brew", cardCount: 60 }),
      deck({ _id: "d2", name: "Sketchpad", cardCount: 1 })
    ];

    render(<MyCardsPage />);

    const monoRed = screen.getByRole("link", { name: /Mono Red/ });
    expect(monoRed).toHaveAttribute("href", "/my-cards/decks/d1");
    expect(monoRed).toHaveTextContent("Aggro brew");
    expect(monoRed).toHaveTextContent("60 cards");

    // Singular count, and no description line when the deck has none.
    const sketchpad = screen.getByRole("link", { name: /Sketchpad/ });
    expect(sketchpad).toHaveTextContent("1 card");
    expect(sketchpad).not.toHaveTextContent("Aggro brew");
    expect(sketchpad).not.toHaveTextContent("sideboard");
  });

  it("shows a deck's sideboard count beside its main-deck count", () => {
    mocks.decks = [deck({ _id: "d1", name: "Modern Burn", cardCount: 60, sideboardCount: 15 })];

    render(<MyCardsPage />);

    expect(screen.getByRole("link", { name: /Modern Burn/ })).toHaveTextContent(
      "60 cards + 15 sideboard"
    );
  });

  it("lists each collection with its description, card count, and detail-page link", () => {
    mocks.collections = [
      {
        _id: "c1",
        name: "Main Collection",
        kind: "collection",
        owner: "owner-1",
        description: "Everything I own",
        cardCount: 1234
      }
    ];

    render(<MyCardsPage />);

    const main = screen.getByRole("link", { name: /Main Collection/ });
    expect(main).toHaveAttribute("href", "/my-cards/collections/c1");
    expect(main).toHaveTextContent("Everything I own");
    expect(main).toHaveTextContent("1234 cards");
  });

  it("groups decks by folder, folders (nested) before root-level decks", () => {
    mocks.decks = [
      deck({ _id: "d1", name: "Root Deck" }),
      deck({ _id: "d2", name: "Atraxa", folder: ["Commander"] }),
      deck({ _id: "d3", name: "Krenko", folder: ["Commander", "Retired"] })
    ];

    render(<MyCardsPage />);

    const commander = screen.getByTestId("folder-Commander");
    expect(commander).toHaveTextContent("Commander");
    // Counts everything inside, subfolders included.
    expect(commander).toHaveTextContent("2");
    expect(commander).toHaveAttribute("aria-expanded", "true");

    const commanderItem = commander.closest("li")!;
    expect(within(commanderItem).getByRole("link", { name: /Atraxa/ })).toBeInTheDocument();
    const retired = within(commanderItem).getByTestId("folder-Commander/Retired");
    expect(within(retired.closest("li")!).getByRole("link", { name: /Krenko/ })).toHaveAttribute(
      "href",
      "/my-cards/decks/d3"
    );
    // The root-level deck is not inside any folder, and comes after the folders.
    expect(within(commanderItem).queryByRole("link", { name: /Root Deck/ })).toBeNull();
    const rootDeck = screen.getByRole("link", { name: /Root Deck/ });
    expect(
      commander.compareDocumentPosition(rootDeck) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
  });

  it("collapses and expands a folder", async () => {
    const user = userEvent.setup();
    mocks.decks = [deck({ _id: "d2", name: "Atraxa", folder: ["Commander"] })];

    render(<MyCardsPage />);

    const commander = screen.getByTestId("folder-Commander");
    await user.click(commander);
    expect(commander).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("link", { name: /Atraxa/ })).toBeNull();

    await user.click(commander);
    expect(screen.getByRole("link", { name: /Atraxa/ })).toBeInTheDocument();
  });

  it("groups collections by folder too", () => {
    mocks.collections = [
      {
        _id: "c1",
        name: "Trade Binder",
        kind: "collection",
        owner: "owner-1",
        description: "",
        cardCount: 5,
        folder: ["Trade"]
      }
    ];

    render(<MyCardsPage />);

    const trade = screen.getByTestId("folder-Trade");
    expect(
      within(trade.closest("li")!).getByRole("link", { name: /Trade Binder/ })
    ).toHaveAttribute("href", "/my-cards/collections/c1");
  });

  it("shows empty states when there are no collections or decks", () => {
    render(<MyCardsPage />);

    expect(screen.getByText("No collections yet.")).toBeInTheDocument();
    expect(screen.getByText("No decks yet.")).toBeInTheDocument();
  });
});

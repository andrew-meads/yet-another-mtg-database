import { describe, it, expect } from "vitest";
import React from "react";
import { render, screen } from "@testing-library/react";
import type { SlimMtgCard } from "@/types/MtgCard";
import { CardTextView } from "@/components/CardTextView";

describe("CardTextView", () => {
  it("badges custom-set cards with their set name", () => {
    const card = {
      id: "c1",
      name: "Apple Pie",
      type_line: "Artifact — Food",
      oracle_text: "When Apple Pie enters, create a copy of it for each opponent.",
      set_name: "Alice and Andrew",
      custom: true
    } as SlimMtgCard;
    render(<CardTextView card={card} />);
    expect(screen.getByTestId("custom-card-badge")).toHaveTextContent(
      "Custom card · Alice and Andrew"
    );
  });

  it("shows no badge for Scryfall cards", () => {
    const card = {
      id: "c2",
      name: "Shock",
      type_line: "Instant",
      oracle_text: "Shock deals 2 damage to any target.",
      set_name: "Magic 2010"
    } as SlimMtgCard;
    render(<CardTextView card={card} />);
    expect(screen.queryByTestId("custom-card-badge")).not.toBeInTheDocument();
  });

  it("renders a card with no rules text, only flavor", () => {
    const card = {
      id: "c3",
      name: "Forest",
      type_line: "Basic Land — Forest",
      flavor_text: "Dear Andrew & Alice,",
      set_name: "Alice and Andrew",
      custom: true
    } as SlimMtgCard;
    render(<CardTextView card={card} />);
    expect(screen.getByText("Forest")).toBeInTheDocument();
    expect(screen.getByText("Dear Andrew & Alice,")).toBeInTheDocument();
  });

  it("shows a battle's defense", () => {
    const card = {
      id: "c4",
      name: "Invasion of Somewhere",
      type_line: "Battle — Siege",
      oracle_text: "When this enters, draw a card.",
      defense: "5"
    } as SlimMtgCard;
    render(<CardTextView card={card} />);
    expect(screen.getByTitle("Defense")).toHaveTextContent("5");
  });
});

import { describe, expect, it } from "vitest";
import {
  cardManaValue,
  colorIdentity,
  colorsFromManaCost,
  faceColors,
  manaValue,
  parseSymbols,
  producedMana,
  symbolManaValue
} from "../derive";

describe("parseSymbols", () => {
  it("extracts symbols without braces, uppercased", () => {
    expect(parseSymbols("{2}{u/p}{G/W}")).toEqual(["2", "U/P", "G/W"]);
    expect(parseSymbols(undefined)).toEqual([]);
    expect(parseSymbols("no symbols")).toEqual([]);
  });
});

describe("symbolManaValue / manaValue", () => {
  it.each([
    ["5", 5],
    ["X", 0],
    ["W", 1],
    ["C", 1],
    ["S", 1],
    ["U/P", 1],
    ["B/P", 1],
    ["P", 1],
    ["G/W", 1],
    ["2/W", 2],
    ["HW", 0.5],
    ["PURPLE", 1]
  ])("{%s} = %d", (symbol, value) => {
    expect(symbolManaValue(symbol)).toBe(value);
  });

  it("sums a whole cost", () => {
    expect(manaValue("{2}{U/P}{B/P}")).toBe(4);
    expect(manaValue("{X}{U}{U}")).toBe(2);
    expect(manaValue("{G/W}{G/W}")).toBe(2);
    expect(manaValue("{6}{U}{U}{U}")).toBe(9);
    expect(manaValue(undefined)).toBe(0);
  });
});

describe("colors", () => {
  it("reads every colored part of hybrid and Phyrexian symbols in WUBRG order", () => {
    expect(colorsFromManaCost("{2}{U/P}{B/P}")).toEqual(["U", "B"]);
    expect(colorsFromManaCost("{G/W}{G/W}")).toEqual(["W", "G"]);
    expect(colorsFromManaCost("{R}{G}{W}{U}")).toEqual(["W", "U", "R", "G"]);
    expect(colorsFromManaCost("{5}{B/R}")).toEqual(["B", "R"]);
    expect(colorsFromManaCost("{3}")).toEqual([]);
  });

  it("prefers a color indicator over the mana cost", () => {
    expect(faceColors({ color_indicator: ["W", "R"] })).toEqual(["W", "R"]);
    expect(faceColors({ mana_cost: "{1}{G}", color_indicator: ["U"] })).toEqual(["U"]);
  });
});

describe("colorIdentity", () => {
  it("includes costs, indicators and rules-text symbols on every face", () => {
    expect(
      colorIdentity({
        mana_cost: "{2}{W}",
        card_faces: [
          { mana_cost: "{2}{W}", oracle_text: "" },
          { mana_cost: "{2}{G}", oracle_text: "" }
        ]
      })
    ).toEqual(["W", "G"]);
    expect(colorIdentity({ oracle_text: "({T}: Add {R} or {G}.)" })).toEqual(["R", "G"]);
    expect(colorIdentity({ color_indicator: ["R", "W"] })).toEqual(["W", "R"]);
    expect(colorIdentity({ mana_cost: "{2}", oracle_text: "Equip {2}" })).toEqual([]);
  });
});

describe("cardManaValue", () => {
  it("uses the front face for adventures and DFCs, the sum for split cards", () => {
    const faces = [{ mana_cost: "{2}{W}" }, { mana_cost: "{2}{G}" }];
    expect(cardManaValue({ layout: "adventure", card_faces: faces })).toBe(3);
    expect(cardManaValue({ layout: "transform", card_faces: faces })).toBe(3);
    expect(cardManaValue({ layout: "split", card_faces: faces })).toBe(6);
    expect(cardManaValue({ layout: "meld" })).toBe(0);
  });
});

describe("producedMana", () => {
  it("collects symbols from Add clauses", () => {
    expect(producedMana(["({T}: Add {U} or {G}.)"])).toEqual(["U", "G"]);
    expect(producedMana(["({T}: Add {C}.)"])).toEqual(["C"]);
    expect(producedMana(["{2}{R}, {T}: Add {R}{R}{R}{R}{R} to your mana pool."])).toEqual(["R"]);
  });

  it("treats 'mana of any color' as all five colors", () => {
    expect(producedMana(["When this attacks, add 1 mana of any color."])).toEqual([
      "W",
      "U",
      "B",
      "R",
      "G"
    ]);
  });

  it("ignores text without an Add clause", () => {
    expect(producedMana(["Draw a card.", undefined])).toEqual([]);
  });
});

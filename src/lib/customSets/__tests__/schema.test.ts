import { describe, expect, it } from "vitest";
import { referencedImageNames, validateImportFile } from "../schema";

const baseFile = () => ({
  format: "yamtgd-custom-sets/1",
  sets: [{ code: "AAW", name: "Alice and Andrew", released_at: "2026-09-15" }],
  cards: [
    {
      set: "aaw",
      collector_number: 9,
      name: "Dracarys",
      mana_cost: "{2}{R}",
      type_line: "Instant",
      oracle_text: "Target Dragon you control deals damage equal to its power to any target.",
      image: "Dracarys.png"
    }
  ]
});

describe("validateImportFile", () => {
  it("accepts a minimal file and applies defaults", () => {
    const result = validateImportFile(baseFile(), ["Dracarys.png"]);
    expect(result.errors).toEqual([]);
    expect(result.warnings).toEqual([]);
    const card = result.file!.cards[0];
    expect(result.file!.sets[0].code).toBe("aaw");
    expect(card.collector_number).toBe("9");
    expect(card).toMatchObject({
      lang: "en",
      layout: "normal",
      rarity: "common",
      border_color: "black",
      finishes: ["nonfoil"]
    });
  });

  it("reports every schema issue with a readable card path", () => {
    const file = baseFile();
    (file.cards[0] as Record<string, unknown>).rarity = "legendary";
    (file.cards[0] as Record<string, unknown>).name = "";
    const result = validateImportFile(file);
    expect(result.file).toBeUndefined();
    const paths = result.errors.map((e) => e.path);
    expect(paths).toContain("cards[0] (aaw #9).rarity");
    expect(paths).toContain("cards[0] (aaw #9).name");
  });

  it("rejects bad set codes", () => {
    const file = baseFile();
    file.sets[0].code = "a";
    expect(validateImportFile(file).errors[0].path).toBe("sets[0].code");
  });

  it("requires cards to belong to a declared set", () => {
    const file = baseFile();
    file.cards[0].set = "cats";
    expect(validateImportFile(file).errors[0].message).toMatch(/isn't declared/);
  });

  it("rejects duplicate set + number", () => {
    const file = baseFile();
    file.cards.push({ ...file.cards[0], name: "Other" });
    expect(validateImportFile(file).errors[0].message).toMatch(/appears twice/);
  });

  it("allows the same number in different sets", () => {
    const file = baseFile();
    file.sets.push({ code: "cats", name: "Cats", released_at: "2026-09-15" });
    file.cards.push({ ...file.cards[0], set: "cats", name: "Alice, Quirky Cat" });
    expect(validateImportFile(file).errors).toEqual([]);
  });

  it("needs a type line on the card or every face", () => {
    const file = baseFile();
    delete (file.cards[0] as Record<string, unknown>).type_line;
    expect(validateImportFile(file).errors[0].path).toBe("cards[0] (aaw #9 Dracarys).type_line");

    const adventure = baseFile();
    Object.assign(adventure.cards[0], {
      type_line: undefined,
      layout: "adventure",
      card_faces: [
        { name: "Forever Home", type_line: "Enchantment" },
        { name: "Well-Travelled", type_line: "Instant — Adventure" }
      ]
    });
    expect(validateImportFile(adventure).errors).toEqual([]);
  });

  it("checks related refs resolve inside the file", () => {
    const file = baseFile();
    Object.assign(file.cards[0], { related: [{ collector_number: "24", component: "meld_part" }] });
    expect(validateImportFile(file).errors[0].message).toMatch(/No card aaw #24/);
  });

  it("requires either a collector_number or an id on a related ref", () => {
    const file = baseFile();
    Object.assign(file.cards[0], { related: [{ component: "token" }] });
    expect(validateImportFile(file).errors[0].message).toMatch(/either a collector_number/);
  });

  it("reports missing and unused images when the upload list is known", () => {
    const result = validateImportFile(baseFile(), ["Other.png"]);
    expect(result.errors).toEqual([
      { path: "images", message: 'Missing image file "Dracarys.png"' }
    ]);
    expect(result.warnings[0].message).toMatch(/isn't used/);
  });

  it("warns (not errors) about unsupported fields and missing art", () => {
    const file = baseFile();
    Object.assign(file.cards[0], { artist: "Andrew & Alice", image: undefined });
    const result = validateImportFile(file);
    expect(result.errors).toEqual([]);
    expect(result.warnings.map((w) => w.message)).toEqual([
      "No image: the card will show without art",
      "Ignored unsupported fields: artist"
    ]);
  });

  it("requires every face to have an image once one does", () => {
    const file = baseFile();
    Object.assign(file.cards[0], {
      layout: "transform",
      card_faces: [
        { name: "Front", type_line: "Creature", image: "front.png" },
        { name: "Back", type_line: "Creature" }
      ]
    });
    expect(validateImportFile(file).errors[0].message).toMatch(/every face needs one/);
  });
});

describe("referencedImageNames", () => {
  it("lists card, face and icon images", () => {
    const file = baseFile();
    Object.assign(file.sets[0], { icon: "aaw.svg" });
    file.cards.push({
      ...file.cards[0],
      collector_number: 10,
      layout: "transform",
      card_faces: [
        { name: "A", type_line: "Creature", image: "a.png" },
        { name: "B", type_line: "Creature", image: "b.png" }
      ]
    } as never);
    const { file: parsed } = validateImportFile(file);
    expect(referencedImageNames(parsed!).sort()).toEqual(
      ["Dracarys.png", "a.png", "aaw.svg", "b.png"].sort()
    );
  });
});

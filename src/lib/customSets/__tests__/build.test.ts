import { describe, expect, it } from "vitest";
import { buildCardDocuments, BuildCardsOptions } from "../build";
import { validateImportFile } from "../schema";

const options: BuildCardsOptions = {
  cardIdFor: (set, cn, lang) => `id-${set}-${cn}-${lang}`,
  oracleIdFor: (name) => `oracle-${name}`,
  imageUrisFor: (filename) => ({
    small: `/img/${filename}/small`,
    normal: `/img/${filename}/normal`,
    large: `/img/${filename}/large`,
    png: `/img/${filename}/png`
  }),
  today: "2026-01-01"
};

function build(cards: unknown[], sets: unknown[] = [{ code: "aaw", name: "Alice and Andrew" }]) {
  const result = validateImportFile({ sets, cards });
  if (!result.file) throw new Error(JSON.stringify(result.errors));
  return buildCardDocuments(result.file, options);
}

describe("buildCardDocuments", () => {
  it("builds a normal card with defaults and derived fields", () => {
    const [card] = build([
      {
        set: "aaw",
        collector_number: "13",
        rarity: "uncommon",
        name: "Andrew's Upper Half",
        mana_cost: "{2}{U/P}{B/P}",
        type_line: "Legendary Creature — Human",
        oracle_text: "Do two full push-ups.",
        power: 1,
        toughness: "4",
        image: "Andrews Upper Half.png"
      }
    ]);
    expect(card).toMatchObject({
      id: "id-aaw-13-en",
      oracle_id: "oracle-Andrew's Upper Half",
      custom: true,
      lang: "en",
      layout: "normal",
      cmc: 4,
      colors: ["U", "B"],
      color_identity: ["U", "B"],
      power: "1",
      toughness: "4",
      set: "aaw",
      set_name: "Alice and Andrew",
      released_at: "2026-01-01",
      image_status: "highres_scan",
      border_color: "black",
      finishes: ["nonfoil"],
      image_uris: { normal: "/img/Andrews Upper Half.png/normal" }
    });
    expect(card.all_parts).toBeUndefined();
  });

  it("keeps explicit values over derived ones", () => {
    const [card] = build([
      {
        set: "aaw",
        collector_number: "31",
        id: "11111111-1111-4111-8111-111111111111",
        oracle_id: "b34bb2dc-c1af-4d77-b0b3-a0fb342a5fc6",
        name: "Forest",
        type_line: "Basic Land — Forest",
        oracle_text: "({T}: Add {G}.)",
        colors: [],
        cmc: 0
      }
    ]);
    expect(card.id).toBe("11111111-1111-4111-8111-111111111111");
    expect(card.oracle_id).toBe("b34bb2dc-c1af-4d77-b0b3-a0fb342a5fc6");
    expect(card.colors).toEqual([]);
    expect(card.color_identity).toEqual(["G"]);
    expect(card.produced_mana).toEqual(["G"]);
    expect(card.image_status).toBe("missing");
  });

  it("handles a card with no cost and a color indicator", () => {
    const [card] = build([
      {
        set: "aaw",
        collector_number: "39",
        name: "Delusions of Charizard",
        type_line: "Enchantment — ?",
        color_indicator: ["R", "W"],
        oracle_text: "Seething Rage"
      }
    ]);
    expect(card.cmc).toBe(0);
    expect(card.colors).toEqual(["W", "R"]);
    expect(card.color_indicator).toEqual(["W", "R"]);
    expect(card.mana_cost).toBeUndefined();
  });

  it("builds an adventure with one image and per-face text", () => {
    const [card] = build(
      [
        {
          set: "cats",
          collector_number: "3",
          layout: "adventure",
          name: "Forever Home // Well-Travelled",
          image: "Forever Home.png",
          card_faces: [
            { name: "Forever Home", mana_cost: "{2}{W}", type_line: "Enchantment" },
            {
              name: "Well-Travelled",
              mana_cost: "{2}{G}",
              type_line: "Instant — Adventure",
              oracle_text: "Search your library."
            }
          ]
        }
      ],
      [{ code: "cats", name: "Cats", released_at: "2026-09-15" }]
    );
    expect(card.type_line).toBe("Enchantment // Instant — Adventure");
    expect(card.cmc).toBe(3);
    expect(card.colors).toEqual(["W", "G"]);
    expect(card.color_identity).toEqual(["W", "G"]);
    expect(card.released_at).toBe("2026-09-15");
    expect(card.image_uris?.normal).toBe("/img/Forever Home.png/normal");
    expect(card.card_faces?.[0]).toMatchObject({ oracle_text: "", colors: ["W"] });
    expect(card.card_faces?.[0].image_uris).toBeUndefined();
  });

  it("puts images on faces for double-sided cards", () => {
    const [card] = build([
      {
        set: "aaw",
        collector_number: "50",
        layout: "transform",
        name: "Front // Back",
        card_faces: [
          { name: "Front", type_line: "Creature", mana_cost: "{1}{G}", image: "front.png" },
          { name: "Back", type_line: "Creature", color_indicator: ["G"], image: "back.png" }
        ]
      }
    ]);
    expect(card.image_uris).toBeUndefined();
    expect(card.card_faces?.map((f) => f.image_uris?.normal)).toEqual([
      "/img/front.png/normal",
      "/img/back.png/normal"
    ]);
    expect(card.cmc).toBe(2);
  });

  it("resolves a meld trio declared once into symmetric all_parts", () => {
    const cards = build([
      {
        set: "aaw",
        collector_number: "13",
        name: "Andrew's Upper Half",
        type_line: "Legendary Creature — Human",
        related: [
          { collector_number: "13", component: "meld_part" },
          { collector_number: "24", component: "meld_part" },
          { collector_number: "2", component: "meld_result" }
        ]
      },
      {
        set: "aaw",
        collector_number: "24",
        name: "Andrew's Lower Half",
        type_line: "Legendary Artifact — Equipment"
      },
      {
        set: "aaw",
        collector_number: "2",
        name: "Andrew, the Un-Worthy",
        type_line: "Legendary Planeswalker — Andrew"
      }
    ]);
    const expected = [
      { id: "id-aaw-13-en", component: "meld_part", name: "Andrew's Upper Half" },
      { id: "id-aaw-24-en", component: "meld_part", name: "Andrew's Lower Half" },
      { id: "id-aaw-2-en", component: "meld_result", name: "Andrew, the Un-Worthy" }
    ];
    for (const card of cards) {
      expect(card.all_parts?.map(({ id, component, name }) => ({ id, component, name }))).toEqual(
        expected
      );
      expect(card.all_parts?.every((p) => p.uri === `/api/cards/${p.id}`)).toBe(true);
    }
  });

  it("links tokens pairwise without merging the cards that make them", () => {
    const cards = build([
      {
        set: "aaw",
        collector_number: "1",
        name: "Maker A",
        type_line: "Creature",
        related: [{ collector_number: "t1", component: "token" }]
      },
      {
        set: "aaw",
        collector_number: "2",
        name: "Maker B",
        type_line: "Creature",
        related: [{ collector_number: "t1", component: "token" }]
      },
      { set: "aaw", collector_number: "t1", name: "Food", type_line: "Token Artifact — Food" }
    ]);
    const [a, b, food] = cards;
    expect(a.all_parts?.map((p) => p.name)).toEqual(["Maker A", "Food"]);
    expect(b.all_parts?.map((p) => p.name)).toEqual(["Maker B", "Food"]);
    expect(food.all_parts?.map((p) => [p.name, p.component])).toEqual([
      ["Food", "token"],
      ["Maker A", "combo_piece"],
      ["Maker B", "combo_piece"]
    ]);
  });

  it("links existing cards by id using the supplied names", () => {
    const result = validateImportFile({
      sets: [{ code: "aaw", name: "Alice and Andrew" }],
      cards: [
        {
          set: "aaw",
          collector_number: "1",
          name: "Maker",
          type_line: "Creature",
          related: [{ id: "22222222-2222-4222-8222-222222222222", component: "token" }]
        }
      ]
    });
    const [card] = buildCardDocuments(result.file!, {
      ...options,
      externalCards: new Map([
        ["22222222-2222-4222-8222-222222222222", { name: "Food", type_line: "Token Artifact" }]
      ])
    });
    expect(card.all_parts?.map((p) => p.name)).toEqual(["Maker", "Food"]);
  });
});

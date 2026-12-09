import { describe, it, expect, beforeEach } from "vitest";
import { POST as ephemeralize } from "@/app/api/decks/[id]/cards/ephemeralize/route";
import { GET as getDeck } from "@/app/api/decks/[id]/route";
import { DeckModel, PhysicalCardModel } from "@/db/schema";
import {
  ctx,
  jsonRequest,
  seedCard,
  seedCollection,
  seedDeck,
  seedEphemeralCard,
  seedPhysicalCard,
  seedUser,
  setTestUser
} from "./helpers";

let owner: string;
let cardId: string;
let collectionId: string;

beforeEach(async () => {
  owner = await seedUser();
  setTestUser(owner);
  cardId = (await seedCard()).id;
  collectionId = await seedCollection(owner);
});

function post(deckId: string, body: unknown) {
  return ephemeralize(
    jsonRequest(`/api/decks/${deckId}/cards/ephemeralize`, "POST", body as Record<string, unknown>),
    ctx({ id: deckId })
  );
}

/** A deck whose first column holds [before, target, after] (real copies), plus a second section. */
async function seedArrangedDeck(targetFields: Parameters<typeof seedPhysicalCard>[3] = {}) {
  const deck = await seedDeck(owner);
  const deckId = deck._id.toString();
  const before = await seedPhysicalCard(owner, cardId, collectionId, { deckId });
  const target = await seedPhysicalCard(owner, cardId, collectionId, { deckId, ...targetFields });
  const after = await seedPhysicalCard(owner, cardId, collectionId, { deckId });
  deck.sections[0].columns[0].cards.push(...([before, target, after] as never[]));
  deck.sections.push({ name: "Side", columns: [{ cards: [] }] } as never);
  deck.markModified("sections");
  await deck.save();
  return { deckId, before, target, after };
}

describe("POST /api/decks/[id]/cards/ephemeralize", () => {
  it("swaps a real card for an ephemeral copy in the same spot", async () => {
    const { deckId, before, target, after } = await seedArrangedDeck();

    const res = await post(deckId, { physicalCardId: target });
    expect(res.status).toBe(200);
    const { ephemeralCardId } = await res.json();

    const fresh = await DeckModel.findById(deckId).lean();
    expect(fresh!.sections[0].columns[0].cards.map(String)).toEqual([
      before,
      ephemeralCardId,
      after
    ]);

    const eph = await PhysicalCardModel.findById(ephemeralCardId).lean();
    expect(eph!.collectionId).toBeNull();
    expect(String(eph!.deckId)).toBe(deckId);
    expect(eph!.cardId).toBe(cardId);
    expect(String(eph!.owner)).toBe(owner);

    // The real copy stays in its collection, out of the deck.
    const real = await PhysicalCardModel.findById(target).lean();
    expect(String(real!.collectionId)).toBe(collectionId);
    expect(real!.deckId).toBeNull();
  });

  it("carries over finish, condition, notes, tags and the stored price", async () => {
    const { deckId, target } = await seedArrangedDeck({
      finish: "foil",
      condition: "LP",
      notes: "signed",
      tags: ["Proxy", "trade"]
    });
    await PhysicalCardModel.updateOne(
      { _id: target },
      {
        $set: {
          price: {
            usd: "4.25",
            source: "scryfall",
            finish: "foil",
            condition: "LP",
            conditionMatched: true,
            updatedAt: new Date("2026-12-01")
          }
        }
      }
    );
    const realBefore = await PhysicalCardModel.findById(target).lean();

    const { ephemeralCardId } = await (await post(deckId, { physicalCardId: target })).json();
    const eph = await PhysicalCardModel.findById(ephemeralCardId).lean();
    expect(eph).toMatchObject({
      finish: "foil",
      condition: "LP",
      notes: "signed",
      tags: ["Proxy", "trade"]
    });
    expect(eph!.price).toEqual(realBefore!.price);
    expect(eph!.price).toMatchObject({ usd: "4.25", finish: "foil" });

    // The real copy keeps its own fields.
    const real = await PhysicalCardModel.findById(target).lean();
    expect(real).toMatchObject({ finish: "foil", condition: "LP", notes: "signed" });
  });

  it("leaves sparse fields absent when the real copy has none", async () => {
    const { deckId, target } = await seedArrangedDeck();
    const { ephemeralCardId } = await (await post(deckId, { physicalCardId: target })).json();
    const eph = await PhysicalCardModel.findById(ephemeralCardId).lean();
    expect(eph!.finish).toBeUndefined();
    expect(eph!.condition).toBeUndefined();
    expect(eph!.price).toBeUndefined();
  });

  it("the deck still lists the same number of cards, the stand-in ephemeral", async () => {
    const { deckId, target } = await seedArrangedDeck();
    const { ephemeralCardId } = await (await post(deckId, { physicalCardId: target })).json();

    const res = await getDeck(
      jsonRequest(`/api/decks/${deckId}?details=true`, "GET"),
      ctx({ id: deckId })
    );
    const body = await res.json();
    const entries = body.deck.sections[0].columns[0].cards;
    expect(entries).toHaveLength(3);
    expect(entries[1]).toMatchObject({ _id: ephemeralCardId, isEphemeral: true });
  });

  it("409s for a card that is already ephemeral", async () => {
    const deck = await seedDeck(owner);
    const deckId = deck._id.toString();
    const eph = await seedEphemeralCard(owner, cardId, deckId);
    deck.sections[0].columns[0].cards.push(eph as never);
    deck.markModified("sections");
    await deck.save();

    const res = await post(deckId, { physicalCardId: eph });
    expect(res.status).toBe(409);
    expect(await PhysicalCardModel.countDocuments({ owner })).toBe(1);
  });

  it("409s for a card that is not in this deck, writing nothing", async () => {
    const deckId = (await seedDeck(owner))._id.toString();
    const loose = await seedPhysicalCard(owner, cardId, collectionId);

    const res = await post(deckId, { physicalCardId: loose });
    expect(res.status).toBe(409);
    expect(await PhysicalCardModel.countDocuments({ owner })).toBe(1);
  });

  it("404s for another user's card or deck", async () => {
    const { deckId, target } = await seedArrangedDeck();
    const other = await seedUser("other@example.com");
    const theirDeck = (await seedDeck(other))._id.toString();
    const theirCard = await seedPhysicalCard(other, cardId, await seedCollection(other), {
      deckId: deckId
    });

    expect((await post(theirDeck, { physicalCardId: target })).status).toBe(404);
    expect((await post(deckId, { physicalCardId: theirCard })).status).toBe(404);
    expect((await post("not-an-id", { physicalCardId: target })).status).toBe(404);
    const real = await PhysicalCardModel.findById(target).lean();
    expect(String(real!.deckId)).toBe(deckId);
  });

  it("400s on a malformed body", async () => {
    const { deckId } = await seedArrangedDeck();
    for (const body of [{}, { physicalCardId: "nope" }, { physicalCardId: [], extra: 1 }]) {
      expect((await post(deckId, body)).status).toBe(400);
    }
  });
});

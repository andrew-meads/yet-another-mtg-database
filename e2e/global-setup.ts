import { mkdirSync, writeFileSync } from "fs";
import { dirname, join } from "path";
import mongoose, { Types } from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import { encode } from "next-auth/jwt";

const PORT = 27018;
const DB_NAME = "yamtgd-e2e";
const SECRET = "e2e-test-secret-do-not-use-in-prod";
const STORAGE_STATE = join(__dirname, ".auth", "storageState.json");
/** Ids of the seeded deck fixtures, shared with specs (e.g. dragDeck.spec.ts). */
const FIXTURES = join(__dirname, ".auth", "fixtures.json");

/** A couple of minimal-but-complete cards so the search page has results. */
const CARDS: Array<Record<string, unknown>> = [
  {
    id: "e2e-shivan",
    name: "Shivan Dragon",
    lang: "en",
    layout: "normal",
    cmc: 6,
    colors: ["R"],
    color_identity: ["R"],
    keywords: ["Flying"],
    type_line: "Creature — Dragon",
    oracle_text: "Flying. {R}: Shivan Dragon gets +1/+0 until end of turn.",
    power: "5",
    toughness: "5",
    rarity: "rare",
    set: "lea",
    set_name: "Limited Edition Alpha",
    collector_number: "171",
    border_color: "black",
    image_status: "highres_scan",
    finishes: ["nonfoil"]
  },
  {
    id: "e2e-llanowar",
    name: "Llanowar Elves",
    lang: "en",
    layout: "normal",
    cmc: 1,
    colors: ["G"],
    color_identity: ["G"],
    keywords: [],
    type_line: "Creature — Elf Druid",
    oracle_text: "{T}: Add {G}.",
    power: "1",
    toughness: "1",
    rarity: "common",
    set: "lea",
    set_name: "Limited Edition Alpha",
    collector_number: "200",
    border_color: "black",
    image_status: "highres_scan",
    finishes: ["nonfoil"]
  },
  {
    // Only ever held as loose copies in the Main Collection — used by
    // dragCollectionPartial.spec.ts to drag a subset of a row's copies.
    id: "e2e-grizzly",
    name: "Grizzly Bears",
    lang: "en",
    layout: "normal",
    cmc: 2,
    colors: ["G"],
    color_identity: ["G"],
    keywords: [],
    type_line: "Creature — Bear",
    oracle_text: "",
    power: "2",
    toughness: "2",
    rarity: "common",
    set: "lea",
    set_name: "Limited Edition Alpha",
    collector_number: "201",
    border_color: "black",
    image_status: "highres_scan",
    finishes: ["nonfoil"]
  },
  {
    // Only ever held by archiveFillDeck.spec.ts's dedicated deck, so archiving
    // and filling can't perturb the other specs' collection rows.
    id: "e2e-runeclaw",
    name: "Runeclaw Bear",
    lang: "en",
    layout: "normal",
    cmc: 2,
    colors: ["G"],
    color_identity: ["G"],
    keywords: [],
    type_line: "Creature — Bear",
    oracle_text: "",
    power: "2",
    toughness: "2",
    rarity: "common",
    set: "m15",
    set_name: "Magic 2015",
    collector_number: "193",
    border_color: "black",
    image_status: "highres_scan",
    finishes: ["nonfoil"]
  },
  // The five Unhinged basic lands, so the deck-view "Add land" picker resolves
  // (getBasicLands queries set:"unh") and ephemeral-card drag specs have a card.
  ...["Plains", "Island", "Swamp", "Mountain", "Forest"].map((name, i) => ({
    id: `e2e-unh-${name.toLowerCase()}`,
    name,
    lang: "en",
    layout: "normal",
    cmc: 0,
    colors: [] as string[],
    color_identity: [] as string[],
    keywords: [] as string[],
    type_line: `Basic Land — ${name}`,
    oracle_text: "",
    rarity: "common",
    set: "unh",
    set_name: "Unhinged",
    collector_number: String(130 + i),
    border_color: "silver",
    image_status: "highres_scan",
    finishes: ["nonfoil"]
  }))
];

async function globalSetup() {
  const mongod = await MongoMemoryServer.create({ instance: { port: PORT, dbName: DB_NAME } });
  // Keep a reference alive for global-teardown.
  (globalThis as unknown as { __E2E_MONGOD__?: MongoMemoryServer }).__E2E_MONGOD__ = mongod;

  await mongoose.connect(mongod.getUri(DB_NAME));
  const db = mongoose.connection.db!;

  const userId = new Types.ObjectId();
  const collectionId = new Types.ObjectId();
  const sideCollectionId = new Types.ObjectId();
  await db.collection("users").insertOne({ _id: userId, emailAddress: "e2e@example.com" });
  await db.collection("collections").insertMany([
    {
      _id: collectionId,
      name: "Main Collection",
      description: "",
      isActive: true,
      owner: userId,
      createdAt: new Date(),
      updatedAt: new Date()
    },
    {
      // A second, non-active collection used by appbarPins.spec.ts for pin/unpin
      // and search → pinned-collection drop tests.
      _id: sideCollectionId,
      name: "Side Binder",
      description: "",
      isActive: false,
      owner: userId,
      createdAt: new Date(),
      updatedAt: new Date()
    }
  ] as never);
  // Every seeded card gets a FRESH price stamp so the price route never reaches
  // out to Scryfall during e2e; only Shivan Dragon and Grizzly Bears carry a price.
  const PRICES: Record<string, { usd: string; usd_foil?: string }> = {
    "e2e-shivan": { usd: "12.50" },
    "e2e-grizzly": { usd: "0.25", usd_foil: "1.75" }
  };
  await db.collection("cards").insertMany(
    CARDS.map((card) => ({
      ...card,
      prices: {
        usd: PRICES[card.id as string]?.usd ?? null,
        usd_foil: PRICES[card.id as string]?.usd_foil ?? null,
        usd_etched: null,
        eur: null,
        eur_foil: null,
        tix: null
      },
      prices_updated_at: new Date()
    })) as never
  );

  // A custom set (docs/custom-sets.md) with one card, as an import would write it
  // (no image, so no GridFS seeding needed). Used by customSets.spec.ts.
  await db.collection("cards").insertOne({
    id: "e2e-apple-pie",
    name: "Apple Pie",
    lang: "en",
    layout: "normal",
    cmc: 2,
    colors: [],
    color_identity: [],
    mana_cost: "{2}",
    type_line: "Artifact — Food",
    oracle_text: "When Apple Pie enters, create a copy of it for each opponent.",
    flavor_text: "Does this even count as pie?",
    rarity: "common",
    set: "aaw",
    set_name: "Alice and Andrew",
    collector_number: "25",
    border_color: "black",
    image_status: "missing",
    finishes: ["nonfoil"],
    released_at: "2026-09-15",
    custom: true
  } as never);
  await db.collection("customsets").insertOne({
    code: "aaw",
    name: "Alice and Andrew",
    released_at: "2026-09-15",
    owner: userId,
    card_count: 1,
    createdAt: new Date(),
    updatedAt: new Date()
  });
  await db.collection("setsvgs").insertOne({
    setCode: "aaw",
    svgContent:
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><text x="16" y="16">AAW</text></svg>'
  });

  // A deck with one "Main" section, two columns: column A holds an ordered run of
  // three physical cards; column B is empty. Used by dragDeck.spec.ts to verify
  // that grabbing a card drags it plus every card on top of it.
  const deckId = new Types.ObjectId();
  const sectionId = new Types.ObjectId();
  const colAId = new Types.ObjectId();
  const colBId = new Types.ObjectId();
  const pcIds = [new Types.ObjectId(), new Types.ObjectId(), new Types.ObjectId()];
  const cardIds = ["e2e-shivan", "e2e-llanowar", "e2e-shivan"];

  await db.collection("physicalcards").insertMany(
    pcIds.map((_id, i) => ({
      _id,
      owner: userId,
      cardId: cardIds[i],
      collectionId,
      deckId,
      createdAt: new Date(),
      updatedAt: new Date()
    })) as never
  );

  // Two loose (no-deck) copies of Grizzly Bears in the Main Collection so a partial-drag
  // test can split one copy off via the drag-count control.
  // Both copies carry a copy-level price record, so their collection row shows a
  // real (fresh) copy price rather than the printing's estimate.
  await db.collection("physicalcards").insertMany(
    [new Types.ObjectId(), new Types.ObjectId()].map((_id) => ({
      _id,
      owner: userId,
      cardId: "e2e-grizzly",
      collectionId,
      price: {
        usd: "0.30",
        source: "scryfall",
        finish: "nonfoil",
        condition: "NM",
        conditionMatched: true,
        updatedAt: new Date()
      },
      createdAt: new Date(),
      updatedAt: new Date()
    })) as never
  );

  await db.collection("decks").insertOne({
    _id: deckId,
    name: "Drag Test Deck",
    description: "",
    owner: userId,
    sections: [
      {
        _id: sectionId,
        name: "Main",
        columns: [
          { _id: colAId, cards: pcIds },
          { _id: colBId, cards: [] }
        ]
      }
    ],
    createdAt: new Date(),
    updatedAt: new Date()
  });

  // --- Dedicated fixtures for the cross-kind drag specs (dragCrossKind.spec.ts).
  // These entities are touched ONLY by that spec so they don't perturb the others.
  const ckTargetCollId = new Types.ObjectId(); // deck→collection target (starts empty)
  await db.collection("collections").insertOne({
    _id: ckTargetCollId,
    name: "CrossKind Target",
    description: "",
    isActive: false,
    owner: userId,
    createdAt: new Date(),
    updatedAt: new Date()
  } as never);

  // A loose Llanowar copy in the Main Collection — source for collection→deck.
  const ckLooseCardId = new Types.ObjectId();
  await db.collection("physicalcards").insertOne({
    _id: ckLooseCardId,
    owner: userId,
    cardId: "e2e-llanowar",
    collectionId,
    createdAt: new Date(),
    updatedAt: new Date()
  } as never);

  // Empty deck that receives search→deck and collection→deck drops (additive).
  const ckDeckId = new Types.ObjectId();
  await db.collection("decks").insertOne({
    _id: ckDeckId,
    name: "CrossKind Deck",
    description: "",
    owner: userId,
    sections: [{ name: "Main", columns: [{ cards: [] }] }],
    createdAt: new Date(),
    updatedAt: new Date()
  });

  // Deck holding one collection-backed card — source for deck→collection.
  const ckSourceDeckId = new Types.ObjectId();
  const ckDeckCardId = new Types.ObjectId();
  await db.collection("physicalcards").insertOne({
    _id: ckDeckCardId,
    owner: userId,
    cardId: "e2e-shivan",
    collectionId,
    deckId: ckSourceDeckId,
    createdAt: new Date(),
    updatedAt: new Date()
  } as never);
  await db.collection("decks").insertOne({
    _id: ckSourceDeckId,
    name: "CrossKind Source Deck",
    description: "",
    owner: userId,
    sections: [{ name: "Main", columns: [{ cards: [ckDeckCardId] }] }],
    createdAt: new Date(),
    updatedAt: new Date()
  });

  // --- Dedicated fixtures for the ephemeral drag specs (dragEphemeral.spec.ts).
  // An ephemeral (no-collection) basic land in its own deck, plus an empty "other"
  // deck used only as a no-op drop target.
  const ephDeckId = new Types.ObjectId();
  const ephSectionId = new Types.ObjectId();
  const ephSourceColId = new Types.ObjectId();
  const ephEmptyColId = new Types.ObjectId();
  const ephemeralCardId = new Types.ObjectId();
  await db.collection("physicalcards").insertOne({
    _id: ephemeralCardId,
    owner: userId,
    cardId: "e2e-unh-forest",
    collectionId: null,
    deckId: ephDeckId,
    createdAt: new Date(),
    updatedAt: new Date()
  } as never);
  await db.collection("decks").insertOne({
    _id: ephDeckId,
    name: "Ephemeral Deck",
    description: "",
    owner: userId,
    sections: [
      {
        _id: ephSectionId,
        name: "Main",
        columns: [
          { _id: ephSourceColId, cards: [ephemeralCardId] },
          { _id: ephEmptyColId, cards: [] }
        ]
      }
    ],
    createdAt: new Date(),
    updatedAt: new Date()
  });

  // Empty "other" deck — drop target proving ephemeral cards can't change decks.
  const otherDeckId = new Types.ObjectId();
  await db.collection("decks").insertOne({
    _id: otherDeckId,
    name: "Other Deck",
    description: "",
    owner: userId,
    sections: [{ name: "Main", columns: [{ cards: [] }] }],
    createdAt: new Date(),
    updatedAt: new Date()
  });

  // --- Dedicated fixtures for archiveFillDeck.spec.ts: a deck holding one
  // collection-backed Runeclaw Bear from the Main Collection. The spec archives
  // the deck (card goes loose) and fills it back, ending where it started.
  const afDeckId = new Types.ObjectId();
  const afRealCardId = new Types.ObjectId();
  await db.collection("physicalcards").insertOne({
    _id: afRealCardId,
    owner: userId,
    cardId: "e2e-runeclaw",
    collectionId,
    deckId: afDeckId,
    createdAt: new Date(),
    updatedAt: new Date()
  } as never);
  await db.collection("decks").insertOne({
    _id: afDeckId,
    name: "Archive Fill Deck",
    description: "",
    owner: userId,
    sections: [{ name: "Main", columns: [{ cards: [afRealCardId] }] }],
    createdAt: new Date(),
    updatedAt: new Date()
  });

  // Empty deck owned by activeDeck.spec.ts — it is the only spec that makes a deck
  // active, so it needs a deck no other spec reads from.
  const activeDeckId = new Types.ObjectId();
  await db.collection("decks").insertOne({
    _id: activeDeckId,
    name: "Active Deck Target",
    description: "",
    owner: userId,
    sections: [{ name: "Main", columns: [{ cards: [] }] }],
    createdAt: new Date(),
    updatedAt: new Date()
  });

  // Dedicated deck for sectionKinds.spec.ts: three normal sections of ephemeral
  // (deck-only) cards, so flipping section kinds can't perturb other specs.
  // Main = 2x Shivan Dragon, Side = 1x Llanowar Elves, Maybe = 1x Llanowar Elves.
  const skDeckId = new Types.ObjectId();
  const skSideSectionId = new Types.ObjectId();
  const skMaybeSectionId = new Types.ObjectId();
  const skCards = [
    { _id: new Types.ObjectId(), cardId: "e2e-shivan" },
    { _id: new Types.ObjectId(), cardId: "e2e-shivan" },
    { _id: new Types.ObjectId(), cardId: "e2e-llanowar" },
    { _id: new Types.ObjectId(), cardId: "e2e-llanowar" }
  ];
  await db.collection("physicalcards").insertMany(
    skCards.map((c) => ({
      ...c,
      owner: userId,
      collectionId: null,
      deckId: skDeckId,
      createdAt: new Date(),
      updatedAt: new Date()
    })) as never
  );
  await db.collection("decks").insertOne({
    _id: skDeckId,
    name: "Section Kinds Deck",
    description: "",
    owner: userId,
    sections: [
      { name: "Main", columns: [{ cards: [skCards[0]._id, skCards[1]._id] }] },
      { _id: skSideSectionId, name: "Side", columns: [{ cards: [skCards[2]._id] }] },
      { _id: skMaybeSectionId, name: "Maybe", columns: [{ cards: [skCards[3]._id] }] }
    ],
    createdAt: new Date(),
    updatedAt: new Date()
  });

  // Dedicated deck for sectionSort.spec.ts: one section of ephemeral cards, deliberately
  // out of order. Sorting is idempotent, so the spec is repeatable.
  const ssDeckId = new Types.ObjectId();
  const ssSectionId = new Types.ObjectId();
  const ssCards = {
    island: { _id: new Types.ObjectId(), cardId: "e2e-unh-island" },
    shivan: { _id: new Types.ObjectId(), cardId: "e2e-shivan" },
    llanowar: { _id: new Types.ObjectId(), cardId: "e2e-llanowar" }
  };
  await db.collection("physicalcards").insertMany(
    Object.values(ssCards).map((c) => ({
      ...c,
      owner: userId,
      collectionId: null,
      deckId: ssDeckId,
      createdAt: new Date(),
      updatedAt: new Date()
    })) as never
  );
  await db.collection("decks").insertOne({
    _id: ssDeckId,
    name: "Section Sort Deck",
    description: "",
    owner: userId,
    sections: [
      {
        _id: ssSectionId,
        name: "Main",
        columns: [{ cards: [ssCards.island._id, ssCards.shivan._id, ssCards.llanowar._id] }]
      }
    ],
    createdAt: new Date(),
    updatedAt: new Date()
  });

  // Dedicated deck for sectionReorder.spec.ts: three sections (one holding an
  // ephemeral card) that the spec drags into a new order and back again.
  const srDeckId = new Types.ObjectId();
  const srSectionIds = [new Types.ObjectId(), new Types.ObjectId(), new Types.ObjectId()];
  const srCardId = new Types.ObjectId();
  await db.collection("physicalcards").insertOne({
    _id: srCardId,
    cardId: "e2e-shivan",
    owner: userId,
    collectionId: null,
    deckId: srDeckId,
    createdAt: new Date(),
    updatedAt: new Date()
  } as never);
  await db.collection("decks").insertOne({
    _id: srDeckId,
    name: "Section Reorder Deck",
    description: "",
    owner: userId,
    sections: [
      { _id: srSectionIds[0], name: "Creatures", columns: [{ cards: [srCardId] }] },
      { _id: srSectionIds[1], name: "Spells", columns: [{ cards: [] }] },
      { _id: srSectionIds[2], name: "Lands", columns: [{ cards: [] }] }
    ],
    createdAt: new Date(),
    updatedAt: new Date()
  });

  // Dedicated deck for moveToSection.spec.ts: one Main card to move, and a sideboard
  // with two columns (cards go to the bottom of the last one). The spec moves the card
  // there and back, so it is repeatable.
  const mtsDeckId = new Types.ObjectId();
  const mtsMainSectionId = new Types.ObjectId();
  const mtsSideSectionId = new Types.ObjectId();
  const mtsMainColId = new Types.ObjectId();
  const mtsSideLastColId = new Types.ObjectId();
  const mtsCards = {
    mover: { _id: new Types.ObjectId(), cardId: "e2e-shivan" },
    sideFirst: { _id: new Types.ObjectId(), cardId: "e2e-llanowar" },
    sideLast: { _id: new Types.ObjectId(), cardId: "e2e-llanowar" }
  };
  await db.collection("physicalcards").insertMany(
    Object.values(mtsCards).map((c) => ({
      ...c,
      owner: userId,
      collectionId: null,
      deckId: mtsDeckId,
      createdAt: new Date(),
      updatedAt: new Date()
    })) as never
  );
  await db.collection("decks").insertOne({
    _id: mtsDeckId,
    name: "Move To Section Deck",
    description: "",
    owner: userId,
    sections: [
      {
        _id: mtsMainSectionId,
        name: "Main",
        columns: [{ _id: mtsMainColId, cards: [mtsCards.mover._id] }]
      },
      {
        _id: mtsSideSectionId,
        name: "Side",
        kind: "sideboard",
        columns: [
          { cards: [mtsCards.sideFirst._id] },
          { _id: mtsSideLastColId, cards: [mtsCards.sideLast._id] }
        ]
      }
    ],
    createdAt: new Date(),
    updatedAt: new Date()
  });

  // Dedicated deck + source collection for ephemeralConversion.spec.ts: one real copy
  // (from its own collection, so no other spec's counts move) and one ephemeral copy.
  const ecCollectionId = new Types.ObjectId();
  const ecDeckId = new Types.ObjectId();
  const ecColumnId = new Types.ObjectId();
  const ecRealId = new Types.ObjectId();
  const ecEphemeralId = new Types.ObjectId();
  await db.collection("collections").insertOne({
    _id: ecCollectionId,
    name: "Conversion Source",
    description: "",
    owner: userId,
    createdAt: new Date(),
    updatedAt: new Date()
  } as never);
  await db.collection("physicalcards").insertMany([
    {
      _id: ecRealId,
      cardId: "e2e-shivan",
      owner: userId,
      collectionId: ecCollectionId,
      deckId: ecDeckId,
      finish: "foil",
      notes: "keep me",
      createdAt: new Date(),
      updatedAt: new Date()
    },
    {
      _id: ecEphemeralId,
      cardId: "e2e-llanowar",
      owner: userId,
      collectionId: null,
      deckId: ecDeckId,
      createdAt: new Date(),
      updatedAt: new Date()
    }
  ] as never);
  await db.collection("decks").insertOne({
    _id: ecDeckId,
    name: "Ephemeral Conversion Deck",
    description: "",
    owner: userId,
    sections: [{ name: "Main", columns: [{ _id: ecColumnId, cards: [ecRealId, ecEphemeralId] }] }],
    createdAt: new Date(),
    updatedAt: new Date()
  });

  await mongoose.disconnect();

  mkdirSync(dirname(FIXTURES), { recursive: true });
  writeFileSync(
    FIXTURES,
    JSON.stringify(
      {
        deckId: deckId.toString(),
        sectionId: sectionId.toString(),
        columnA: colAId.toString(),
        columnB: colBId.toString(),
        physicalCardIds: pcIds.map((id) => id.toString()),
        mainCollectionId: collectionId.toString(),
        sideCollectionId: sideCollectionId.toString(),
        // Cross-kind spec fixtures.
        ckDeckId: ckDeckId.toString(),
        ckSourceDeckId: ckSourceDeckId.toString(),
        ckDeckCardId: ckDeckCardId.toString(),
        ckTargetCollId: ckTargetCollId.toString(),
        // Ephemeral spec fixtures.
        ephDeckId: ephDeckId.toString(),
        ephSourceColId: ephSourceColId.toString(),
        ephEmptyColId: ephEmptyColId.toString(),
        ephemeralCardId: ephemeralCardId.toString(),
        otherDeckId: otherDeckId.toString(),
        // Archive/fill spec fixtures.
        afDeckId: afDeckId.toString(),
        afRealCardId: afRealCardId.toString(),
        // Active-deck spec fixture.
        activeDeckId: activeDeckId.toString(),
        // Section-kinds spec fixtures.
        skDeckId: skDeckId.toString(),
        skSideSectionId: skSideSectionId.toString(),
        skMaybeSectionId: skMaybeSectionId.toString(),
        skMaybeCardId: skCards[3]._id.toString(),
        // Section-sort spec fixtures.
        ssDeckId: ssDeckId.toString(),
        ssSectionId: ssSectionId.toString(),
        ssIslandId: ssCards.island._id.toString(),
        ssShivanId: ssCards.shivan._id.toString(),
        ssLlanowarId: ssCards.llanowar._id.toString(),
        // Section-reorder spec fixtures.
        srDeckId: srDeckId.toString(),
        srSectionIds: srSectionIds.map((id) => id.toString()),
        // Move-to-section spec fixtures.
        mtsDeckId: mtsDeckId.toString(),
        mtsMainColId: mtsMainColId.toString(),
        mtsSideLastColId: mtsSideLastColId.toString(),
        mtsMoverId: mtsCards.mover._id.toString(),
        mtsSideLastId: mtsCards.sideLast._id.toString(),
        // Ephemeral-conversion spec fixtures.
        ecCollectionId: ecCollectionId.toString(),
        ecDeckId: ecDeckId.toString(),
        ecColumnId: ecColumnId.toString(),
        ecRealId: ecRealId.toString(),
        ecEphemeralId: ecEphemeralId.toString()
      },
      null,
      2
    )
  );

  // Mint a NextAuth session cookie. getToken (proxy.ts) and the session callback
  // (auth.ts) read AUTH_SECRET and token._id, so this satisfies the auth gate.
  const token = await encode({
    token: {
      name: "E2E User",
      email: "e2e@example.com",
      sub: userId.toString(),
      _id: userId.toString()
    },
    secret: SECRET
  });

  mkdirSync(dirname(STORAGE_STATE), { recursive: true });
  writeFileSync(
    STORAGE_STATE,
    JSON.stringify(
      {
        cookies: [
          {
            name: "next-auth.session-token",
            value: token,
            domain: "localhost",
            path: "/",
            httpOnly: true,
            secure: false,
            sameSite: "Lax",
            expires: Math.floor(Date.now() / 1000) + 60 * 60 * 24
          }
        ],
        origins: []
      },
      null,
      2
    )
  );
}

export default globalSetup;

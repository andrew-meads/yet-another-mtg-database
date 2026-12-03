import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from "vitest";
import { NextRequest } from "next/server";
import mongoose from "mongoose";
import sharp from "sharp";
import { GET as listSets } from "@/app/api/custom-sets/route";
import { DELETE as deleteSetRoute } from "@/app/api/custom-sets/[code]/route";
import { POST as uploadImageRoute } from "@/app/api/custom-sets/images/route";
import { POST as importRoute } from "@/app/api/custom-sets/import/route";
import { GET as customImageRoute } from "@/app/api/custom-images/[id]/route";
import { GET as setSvgRoute } from "@/app/api/sets/[code]/svg/route";
import { CardData, CustomSetModel, PhysicalCardModel, SetSvgModel } from "@/db/schema";
import {
  CUSTOM_IMAGE_BUCKET,
  STAGED_UPLOAD_TTL_MS,
  cleanupStagedUploads,
  fileIdFromUrl,
  storeCustomImage
} from "@/lib/server/customSets/customImages";
import { customCardId } from "@/lib/server/customSets/ids";
import { clearScryfallCards } from "@/lib/server/clearScryfallCards";
import { getCardPriceQuotes, EMPTY_PRICES } from "@/lib/server/cardPrices";
import { fetchScryfallImage } from "@/lib/server/deckExport";
import { findCardByName } from "@/lib/ai/tools/shared";
import { MtgCard } from "@/types/MtgCard";
import {
  ctx,
  jsonRequest,
  seedCard,
  seedCollection,
  seedPhysicalCard,
  seedUser,
  setTestUser
} from "./helpers";
import "./setup";

/** A small PNG (card-shaped), optionally carrying EXIF metadata. */
async function pngBytes(color = "#c33", withExif = false): Promise<Buffer> {
  const img = sharp({ create: { width: 75, height: 104, channels: 3, background: color } });
  return withExif
    ? img
        .jpeg()
        .withExif({ IFD0: { Copyright: "secret location" } })
        .toBuffer()
    : img.png().toBuffer();
}

function uploadRequest(bytes: Buffer | null, name = "card.png"): NextRequest {
  const fd = new FormData();
  if (bytes) fd.append("image", new Blob([new Uint8Array(bytes)], { type: "image/png" }), name);
  return new NextRequest("http://localhost/api/custom-sets/images", {
    method: "POST",
    body: fd
  } as ConstructorParameters<typeof NextRequest>[1]);
}

/** Upload one image through the route; returns its uploadId. */
async function upload(color = "#c33", name = "card.png"): Promise<string> {
  const res = await uploadImageRoute(uploadRequest(await pngBytes(color), name));
  expect(res.status).toBe(201);
  return (await res.json()).uploadId;
}

const MELD_FILE = () => ({
  format: "yamtgd-custom-sets/1",
  sets: [{ code: "aaw", name: "Alice and Andrew", released_at: "2026-09-15" }],
  cards: [
    {
      set: "aaw",
      collector_number: "13",
      rarity: "uncommon",
      name: "Andrew's Upper Half",
      mana_cost: "{2}{U/P}{B/P}",
      type_line: "Legendary Creature — Human",
      oracle_text: "Do two full push-ups: Andrew's Upper Half gets +1/+1 until end of turn.",
      power: "1",
      toughness: "4",
      image: "upper.png",
      related: [
        { collector_number: "13", component: "meld_part" },
        { collector_number: "24", component: "meld_part" },
        { collector_number: "2", component: "meld_result" }
      ]
    },
    {
      set: "aaw",
      collector_number: "24",
      rarity: "uncommon",
      name: "Andrew's Lower Half",
      mana_cost: "{3}",
      type_line: "Legendary Artifact — Equipment",
      oracle_text: "Equip {2}",
      image: "lower.png"
    },
    {
      set: "aaw",
      collector_number: "2",
      rarity: "uncommon",
      name: "Andrew, the Un-Worthy",
      type_line: "Legendary Planeswalker — Andrew",
      loyalty: "5",
      image: "unworthy.png"
    }
  ]
});

async function importFile(
  data: unknown,
  images: Record<string, string>,
  extra: { icons?: Record<string, string>; dryRun?: boolean } = {}
) {
  const res = await importRoute(
    jsonRequest("/api/custom-sets/import", "POST", { data, images, ...extra })
  );
  return { status: res.status, body: await res.json() };
}

async function importMeld() {
  const images = {
    "upper.png": await upload("#36c", "upper.png"),
    "lower.png": await upload("#999", "lower.png"),
    "unworthy.png": await upload("#eee", "unworthy.png")
  };
  const result = await importFile(MELD_FILE(), images);
  expect(result.status).toBe(200);
  return result;
}

let userId: string;
let fetchMock: ReturnType<typeof vi.spyOn>;

beforeAll(() => {
  process.env.SCRYFALL_API_BASE_URL = "https://api.scryfall.test";
});

beforeEach(async () => {
  userId = await seedUser();
  setTestUser(userId);
  // Scryfall knows set "lea" and nothing else; any other request is a 404.
  fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (url.endsWith("/sets/lea"))
      return Response.json({ code: "lea", name: "Limited Edition Alpha" });
    return new Response(JSON.stringify({ details: "not found" }), { status: 404 });
  });
});

afterEach(() => {
  fetchMock.mockRestore();
  setTestUser(null);
});

describe("POST /api/custom-sets/images", () => {
  it("stores every size variant in GridFS, staged", async () => {
    const uploadId = await upload();
    const files = await mongoose.connection
      .db!.collection(`${CUSTOM_IMAGE_BUCKET}.files`)
      .find({ "metadata.uploadId": uploadId })
      .toArray();
    expect(files.map((f) => f.metadata!.variant).sort()).toEqual([
      "large",
      "normal",
      "png",
      "small"
    ]);
    expect(files.every((f) => f.metadata!.staged === true)).toBe(true);
  });

  it("reuses the stored upload for identical bytes", async () => {
    expect(await upload("#123")).toBe(await upload("#123"));
  });

  it("strips EXIF metadata", async () => {
    const res = await uploadImageRoute(uploadRequest(await pngBytes("#c33", true), "photo.jpg"));
    const { uploadId } = await res.json();
    const png = await mongoose.connection
      .db!.collection(`${CUSTOM_IMAGE_BUCKET}.files`)
      .findOne({ "metadata.uploadId": uploadId, "metadata.variant": "png" });
    const stored = await customImageRoute(
      new NextRequest("http://localhost/x"),
      ctx({ id: png!._id.toString() })
    );
    const meta = await sharp(Buffer.from(await stored.arrayBuffer())).metadata();
    expect(meta.exif).toBeUndefined();
  });

  it("rejects a missing field and non-images", async () => {
    expect((await uploadImageRoute(uploadRequest(null))).status).toBe(400);
    const res = await uploadImageRoute(uploadRequest(Buffer.from("not an image")));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/isn't an image/);
  });

  it("sweeps staged uploads nobody committed after the TTL", async () => {
    await upload();
    expect(await cleanupStagedUploads(Date.now())).toBe(0);
    expect(await cleanupStagedUploads(Date.now() + STAGED_UPLOAD_TTL_MS + 60_000)).toBe(4);
  });
});

describe("POST /api/custom-sets/import", () => {
  it("dry run returns the plan and writes nothing", async () => {
    const { status, body } = await importFile(
      MELD_FILE(),
      { "upper.png": "x", "lower.png": "x", "unworthy.png": "x" },
      { dryRun: true }
    );
    expect(status).toBe(200);
    expect(body.plan.errors).toEqual([]);
    expect(body.plan.sets).toEqual([{ code: "aaw", name: "Alice and Andrew", status: "new" }]);
    expect(body.plan.added.map((c: { collector_number: string }) => c.collector_number)).toEqual([
      "2",
      "13",
      "24"
    ]);
    expect(await CardData.countDocuments()).toBe(0);
    expect(await CustomSetModel.countDocuments()).toBe(0);
  });

  it("dry run reports validation errors and missing images", async () => {
    const { body } = await importFile(MELD_FILE(), { "upper.png": "x" }, { dryRun: true });
    expect(body.plan.errors.map((e: { message: string }) => e.message)).toEqual([
      'Missing image file "lower.png"',
      'Missing image file "unworthy.png"'
    ]);
  });

  it("imports the cards, set, monogram icon and committed images", async () => {
    await importMeld();

    const cards = (await CardData.find({ set: "aaw" }).lean()) as MtgCard[];
    expect(cards).toHaveLength(3);
    const upper = cards.find((c) => c.collector_number === "13")!;
    expect(upper).toMatchObject({
      id: customCardId("aaw", "13", "en"),
      custom: true,
      set_name: "Alice and Andrew",
      cmc: 4,
      colors: ["U", "B"],
      released_at: "2026-09-15"
    });
    expect(upper.all_parts).toHaveLength(3);
    expect(upper.image_uris?.normal).toMatch(/^\/api\/custom-images\/[0-9a-f]{24}$/);

    const set = await CustomSetModel.findOne({ code: "aaw" }).lean();
    expect(set).toMatchObject({ name: "Alice and Andrew", card_count: 3 });
    expect(set!.owner.toString()).toBe(userId);

    const svg = await SetSvgModel.findOne({ setCode: "aaw" }).lean();
    expect(svg!.svgContent).toContain(">AAW</text>");

    const staged = await mongoose.connection
      .db!.collection(`${CUSTOM_IMAGE_BUCKET}.files`)
      .countDocuments({ "metadata.staged": true });
    expect(staged).toBe(0);

    const image = await customImageRoute(
      new NextRequest("http://localhost/x"),
      ctx({ id: fileIdFromUrl(upper.image_uris!.normal)! })
    );
    expect(image.status).toBe(200);
    expect(image.headers.get("Content-Type")).toBe("image/webp");
    expect(image.headers.get("Cache-Control")).toContain("immutable");
  });

  it("stores a sanitized uploaded set icon and rejects unsafe ones", async () => {
    const data = MELD_FILE();
    Object.assign(data.sets[0], { icon: "aaw.svg" });
    const images = {
      "upper.png": await upload("#36c"),
      "lower.png": await upload("#999"),
      "unworthy.png": await upload("#eee")
    };
    const bad = await importFile(data, images, {
      icons: { "aaw.svg": '<svg onload="alert(1)"><path d="M0 0"/></svg>' }
    });
    expect(bad.status).toBe(422);
    expect(bad.body.plan.errors[0].message).toMatch(/event handlers/);

    const good = await importFile(data, images, {
      icons: { "aaw.svg": '<?xml version="1.0"?><svg viewBox="0 0 1 1"><path d="M0 0"/></svg>' }
    });
    expect(good.status).toBe(200);
    expect((await SetSvgModel.findOne({ setCode: "aaw" }))!.svgContent).toBe(
      '<svg viewBox="0 0 1 1"><path d="M0 0"/></svg>'
    );
  });

  it("re-importing updates cards in place, keeping physical copies valid", async () => {
    await importMeld();
    const collectionId = await seedCollection(userId);
    const upperId = customCardId("aaw", "13", "en");
    await seedPhysicalCard(userId, upperId, collectionId);
    const oldUri = ((await CardData.findOne({ id: upperId }).lean()) as MtgCard).image_uris!.normal;

    const data = MELD_FILE();
    data.cards[0].oracle_text = "Do three full push-ups.";
    const { status, body } = await importFile(data, {
      "upper.png": await upload("#0f0"),
      "lower.png": await upload("#999"),
      "unworthy.png": await upload("#eee")
    });
    expect(status).toBe(200);
    expect(body.plan.updated).toHaveLength(3);
    expect(body.plan.sets[0].status).toBe("updated");

    const upper = (await CardData.findOne({ id: upperId }).lean()) as MtgCard;
    expect(upper.oracle_text).toBe("Do three full push-ups.");
    expect(upper.image_uris!.normal).not.toBe(oldUri);
    expect(await PhysicalCardModel.countDocuments({ cardId: upperId })).toBe(1);

    // The replaced image is gone; the unchanged ones are kept.
    const old = await customImageRoute(
      new NextRequest("http://localhost/x"),
      ctx({ id: fileIdFromUrl(oldUri)! })
    );
    expect(old.status).toBe(404);
  });

  it("removes cards dropped from the file, unless copies exist", async () => {
    await importMeld();
    const data = MELD_FILE();
    data.cards = data.cards.filter((c) => c.collector_number !== "24");
    data.cards[0].related = data.cards[0].related!.filter((r) => r.collector_number !== "24");
    const images = { "upper.png": await upload("#36c"), "unworthy.png": await upload("#eee") };

    const lowerId = customCardId("aaw", "24", "en");
    const collectionId = await seedCollection(userId);
    await seedPhysicalCard(userId, lowerId, collectionId);
    const blocked = await importFile(data, images);
    expect(blocked.status).toBe(422);
    expect(blocked.body.plan.errors[0].message).toMatch(/1 copy is in collections or decks/);
    expect(await CardData.exists({ id: lowerId })).toBeTruthy();

    await PhysicalCardModel.deleteMany({});
    const ok = await importFile(data, images);
    expect(ok.status).toBe(200);
    expect(ok.body.plan.removed.map((c: { name: string }) => c.name)).toEqual([
      "Andrew's Lower Half"
    ]);
    expect(await CardData.exists({ id: lowerId })).toBeNull();
    expect(await CustomSetModel.findOne({ code: "aaw" }).lean()).toMatchObject({ card_count: 2 });
  });

  it("only the owner can re-import a set", async () => {
    await importMeld();
    setTestUser(await seedUser("someone@example.com"));
    const { status, body } = await importFile(
      MELD_FILE(),
      { "upper.png": "x", "lower.png": "x", "unworthy.png": "x" },
      { dryRun: true }
    );
    expect(status).toBe(200);
    expect(body.plan.errors[0].message).toMatch(/imported by another user/);
  });

  it("refuses set codes Scryfall or the card database already use", async () => {
    await seedCard({ id: "scryfall-1", set: "tst" });
    const data = {
      sets: [
        { code: "tst", name: "Clash" },
        { code: "lea", name: "Also a clash" }
      ],
      cards: []
    };
    const { body } = await importFile(data, {}, { dryRun: true });
    expect(body.plan.errors.map((e: { message: string }) => e.message)).toEqual([
      expect.stringMatching(/"tst" is a Scryfall set code already in the database/),
      expect.stringMatching(/Scryfall already has a set "lea" \(Limited Edition Alpha\)/)
    ]);
  });

  it("rejects a malformed body", async () => {
    const res = await importRoute(jsonRequest("/api/custom-sets/import", "POST", { nope: 1 }));
    expect(res.status).toBe(400);
  });
});

describe("GET /api/custom-sets and DELETE /api/custom-sets/[code]", () => {
  it("lists sets, flagging the caller's own", async () => {
    await importMeld();
    const mine = await (await listSets()).json();
    expect(mine.sets).toMatchObject([{ code: "aaw", card_count: 3, isOwner: true }]);
    setTestUser(await seedUser("someone@example.com"));
    expect((await (await listSets()).json()).sets[0].isOwner).toBe(false);
  });

  it("deletes a set with its cards, images and icon (owner only, no copies)", async () => {
    await importMeld();
    const req = new NextRequest("http://localhost/api/custom-sets/aaw", { method: "DELETE" });

    setTestUser(await seedUser("someone@example.com"));
    expect((await deleteSetRoute(req, ctx({ code: "aaw" }))).status).toBe(403);
    setTestUser(userId);

    const collectionId = await seedCollection(userId);
    await seedPhysicalCard(userId, customCardId("aaw", "2", "en"), collectionId);
    const blocked = await deleteSetRoute(req, ctx({ code: "aaw" }));
    expect(blocked.status).toBe(409);

    await PhysicalCardModel.deleteMany({});
    const res = await deleteSetRoute(req, ctx({ code: "AAW" }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ deleted: "aaw", cards: 3 });
    expect(await CardData.countDocuments({ set: "aaw" })).toBe(0);
    expect(await CustomSetModel.countDocuments()).toBe(0);
    expect(await SetSvgModel.countDocuments({ setCode: "aaw" })).toBe(0);
    expect(
      await mongoose.connection.db!.collection(`${CUSTOM_IMAGE_BUCKET}.files`).countDocuments()
    ).toBe(0);
  });

  it("404s for an unknown set", async () => {
    const req = new NextRequest("http://localhost/api/custom-sets/zzz", { method: "DELETE" });
    expect((await deleteSetRoute(req, ctx({ code: "zzz" }))).status).toBe(404);
  });
});

describe("custom cards elsewhere in the app", () => {
  it("GET /api/sets/[code]/svg serves a custom set's icon without calling Scryfall", async () => {
    await importMeld();
    fetchMock.mockClear();
    const res = await setSvgRoute(new NextRequest("http://localhost/x"), ctx({ code: "aaw" }));
    expect(res.status).toBe(200);
    expect(await res.text()).toContain("AAW");

    await SetSvgModel.deleteMany({});
    const missing = await setSvgRoute(new NextRequest("http://localhost/x"), ctx({ code: "aaw" }));
    expect(missing.status).toBe(404);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("GET /api/sets/[code]/svg 404s for a code Scryfall doesn't know", async () => {
    const res = await setSvgRoute(new NextRequest("http://localhost/x"), ctx({ code: "nope" }));
    expect(res.status).toBe(404);
  });

  it("init-db --clear (clearScryfallCards) keeps custom cards", async () => {
    await importMeld();
    await seedCard({ id: "scryfall-1" });
    expect(await clearScryfallCards()).toBe(1);
    expect(await CardData.countDocuments({ custom: true })).toBe(3);
  });

  it("price lookups never fetch for custom cards", async () => {
    await importMeld();
    fetchMock.mockClear();
    const id = customCardId("aaw", "13", "en");
    const quotes = await getCardPriceQuotes([id]);
    expect(quotes[id]).toEqual({ prices: EMPTY_PRICES, updatedAt: null });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("deck PDF export reads custom images from GridFS as JPEG", async () => {
    await importMeld();
    const card = (await CardData.findOne({ collector_number: "13" }).lean()) as MtgCard;
    const bytes = await fetchScryfallImage(card.image_uris!.normal!);
    expect(bytes).toBeDefined();
    expect((await sharp(Buffer.from(bytes!)).metadata()).format).toBe("jpeg");
  });

  it("AI name lookups prefer the Scryfall printing over a custom card of the same name", async () => {
    await seedCard({ id: "real-forest", name: "Forest", released_at: "2020-01-01" });
    await seedCard({
      id: "custom-forest",
      name: "Forest",
      released_at: "2026-09-15",
      custom: true
    });
    expect((await findCardByName("Forest"))!.id).toBe("real-forest");
  });

  it("storeCustomImage rejects oversized buffers", async () => {
    await expect(storeCustomImage(Buffer.alloc(10 * 1024 * 1024))).rejects.toThrow(/9 MB/);
  });
});

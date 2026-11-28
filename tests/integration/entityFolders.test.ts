import { describe, it, expect, beforeEach } from "vitest";
import { POST as createCollection } from "@/app/api/collections/route";
import { GET as listCollectionSummaries } from "@/app/api/collections/summaries/route";
import { GET as getCollection, PATCH as patchCollection } from "@/app/api/collections/[id]/route";
import { GET as listDecks, POST as createDeck } from "@/app/api/decks/route";
import { GET as getDeck, PATCH as patchDeck } from "@/app/api/decks/[id]/route";
import { Types } from "mongoose";
import { CollectionModel, DeckModel } from "@/db/schema";
import { ctx, jsonRequest, seedCollection, seedDeck, seedUser, setTestUser } from "./helpers";

let owner: string;

beforeEach(async () => {
  owner = await seedUser();
  setTestUser(owner);
});

/** The raw stored `folder` field, or "absent" when the document has none (it is sparse). */
async function storedFolder(model: typeof CollectionModel | typeof DeckModel, id: string) {
  const doc = await model.collection.findOne({ _id: new Types.ObjectId(id) });
  return doc && "folder" in doc ? doc.folder : "absent";
}

describe("collection folders", () => {
  it("creates a collection in a folder (names trimmed), returned by every read", async () => {
    const res = await createCollection(
      jsonRequest("/api/collections", "POST", {
        name: "Staples",
        folder: [" Commander ", "Shared"]
      })
    );
    expect(res.status).toBe(201);
    const { collection } = await res.json();
    expect(collection.folder).toEqual(["Commander", "Shared"]);

    const one = await getCollection(
      jsonRequest(`/api/collections/${collection._id}`, "GET"),
      ctx({ id: collection._id })
    );
    expect((await one.json()).collection.folder).toEqual(["Commander", "Shared"]);

    const details = await getCollection(
      jsonRequest(`/api/collections/${collection._id}?details=true`, "GET"),
      ctx({ id: collection._id })
    );
    expect((await details.json()).collection.folder).toEqual(["Commander", "Shared"]);

    const list = await listCollectionSummaries(jsonRequest("/api/collections/summaries", "GET"));
    const summary = (await list.json()).collections.find((c: any) => c._id === collection._id);
    expect(summary.folder).toEqual(["Commander", "Shared"]);
  });

  it("stores nothing for a root-level collection (folder absent, null, or [])", async () => {
    for (const folder of [undefined, null, []]) {
      const res = await createCollection(
        jsonRequest("/api/collections", "POST", { name: "Root", folder })
      );
      expect(res.status).toBe(201);
      const { collection } = await res.json();
      expect(collection.folder).toBeUndefined();
      expect(await storedFolder(CollectionModel, collection._id)).toBe("absent");
    }
  });

  it("400s on an invalid folder, creating nothing", async () => {
    for (const folder of [["  "], "Commander", [42]]) {
      const res = await createCollection(
        jsonRequest("/api/collections", "POST", { name: "Bad", folder })
      );
      expect(res.status).toBe(400);
    }
    expect(await CollectionModel.countDocuments({ owner })).toBe(0);
  });

  it("PATCH moves a collection between folders and back to the root", async () => {
    const id = await seedCollection(owner, { name: "Binder", folder: ["Old"] });

    const moved = await patchCollection(
      jsonRequest(`/api/collections/${id}`, "PATCH", { folder: ["Trade", "Bulk"] }),
      ctx({ id })
    );
    expect(moved.status).toBe(200);
    expect((await moved.json()).collection.folder).toEqual(["Trade", "Bulk"]);

    const root = await patchCollection(
      jsonRequest(`/api/collections/${id}`, "PATCH", { folder: [] }),
      ctx({ id })
    );
    expect(root.status).toBe(200);
    expect((await root.json()).collection.folder).toBeUndefined();
    expect(await storedFolder(CollectionModel, id)).toBe("absent");
  });

  it("PATCH leaves the folder alone when only the name changes, and 400s a bad folder", async () => {
    const id = await seedCollection(owner, { name: "Binder", folder: ["Keep"] });

    await patchCollection(
      jsonRequest(`/api/collections/${id}`, "PATCH", { name: "Renamed" }),
      ctx({ id })
    );
    const doc = await CollectionModel.findById(id).lean();
    expect(doc!.name).toBe("Renamed");
    expect(doc!.folder).toEqual(["Keep"]);

    const bad = await patchCollection(
      jsonRequest(`/api/collections/${id}`, "PATCH", { name: "Nope", folder: [""] }),
      ctx({ id })
    );
    expect(bad.status).toBe(400);
    expect((await CollectionModel.findById(id).lean())!.name).toBe("Renamed");
  });
});

describe("deck folders", () => {
  it("creates a deck in a folder, returned by every read", async () => {
    const res = await createDeck(
      jsonRequest("/api/decks", "POST", { name: "Atraxa", folder: ["Commander"] })
    );
    expect(res.status).toBe(201);
    const { deck } = await res.json();
    expect(deck.folder).toEqual(["Commander"]);

    const one = await getDeck(jsonRequest(`/api/decks/${deck._id}`, "GET"), ctx({ id: deck._id }));
    expect((await one.json()).deck.folder).toEqual(["Commander"]);

    const details = await getDeck(
      jsonRequest(`/api/decks/${deck._id}?details=true`, "GET"),
      ctx({ id: deck._id })
    );
    expect((await details.json()).deck.folder).toEqual(["Commander"]);

    const list = await listDecks(jsonRequest("/api/decks", "GET"));
    expect((await list.json()).decks.find((d: any) => d._id === deck._id).folder).toEqual([
      "Commander"
    ]);
  });

  it("omits the folder for root-level (and pre-folder) decks", async () => {
    const legacy = await seedDeck(owner, "Legacy");
    const id = legacy._id.toString();
    expect(await storedFolder(DeckModel, id)).toBe("absent");

    const details = await getDeck(jsonRequest(`/api/decks/${id}?details=true`, "GET"), ctx({ id }));
    expect((await details.json()).deck.folder).toBeUndefined();
  });

  it("400s on an invalid folder", async () => {
    const res = await createDeck(jsonRequest("/api/decks", "POST", { name: "Bad", folder: [""] }));
    expect(res.status).toBe(400);
    expect(await DeckModel.countDocuments({ owner })).toBe(0);
  });

  it("PATCH moves a deck into a folder and back to the root (null)", async () => {
    const deck = await seedDeck(owner, "Burn");
    const id = deck._id.toString();

    const moved = await patchDeck(
      jsonRequest(`/api/decks/${id}`, "PATCH", { folder: ["Modern", "Retired"] }),
      ctx({ id })
    );
    expect(moved.status).toBe(200);
    expect((await moved.json()).deck.folder).toEqual(["Modern", "Retired"]);

    const root = await patchDeck(
      jsonRequest(`/api/decks/${id}`, "PATCH", { folder: null }),
      ctx({ id })
    );
    expect(root.status).toBe(200);
    expect(await storedFolder(DeckModel, id)).toBe("absent");
  });

  it("PATCH 404s for someone else's deck", async () => {
    const other = await seedUser("other@example.com");
    const theirs = await seedDeck(other, "Theirs");
    const id = theirs._id.toString();

    const res = await patchDeck(
      jsonRequest(`/api/decks/${id}`, "PATCH", { folder: ["Mine now"] }),
      ctx({ id })
    );
    expect(res.status).toBe(404);
    expect(await storedFolder(DeckModel, id)).toBe("absent");
  });
});

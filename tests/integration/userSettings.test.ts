import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { GET as getSettings, PATCH as patchSettings } from "@/app/api/settings/route";
import { PUT as putAiSettings } from "@/app/api/settings/ai/route";
import { GET as getAiStatus } from "@/app/api/ai/status/route";
import { UserSettingsModel } from "@/db/schema";
import { getUserAppTheme } from "@/lib/server/userSettings";
import { Types } from "mongoose";
import { jsonRequest, seedUser, setTestUser } from "./helpers";

const originalKey = process.env.SETTINGS_ENCRYPTION_KEY;
afterEach(() => {
  if (originalKey === undefined) delete process.env.SETTINGS_ENCRYPTION_KEY;
  else process.env.SETTINGS_ENCRYPTION_KEY = originalKey;
});

let userId: string;

beforeEach(async () => {
  userId = await seedUser();
  setTestUser(userId);
});

describe("GET /api/settings", () => {
  it("returns an empty settings object for a new user", async () => {
    const res = await getSettings(jsonRequest("/api/settings", "GET"));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ settings: {} });
  });
});

describe("PATCH /api/settings", () => {
  it("persists the cardPreview section", async () => {
    const cardPreview = { enabled: false, size: "large", delayMs: 1200 };
    const res = await patchSettings(jsonRequest("/api/settings", "PATCH", { cardPreview }));
    expect(res.status).toBe(200);
    expect((await res.json()).settings.cardPreview).toEqual(cardPreview);

    const readBack = await getSettings(jsonRequest("/api/settings", "GET"));
    expect((await readBack.json()).settings.cardPreview).toEqual(cardPreview);
  });

  it("persists the pinnedEntities section and leaves other sections untouched", async () => {
    const cardPreview = { enabled: true, size: "small", delayMs: 500 };
    await patchSettings(jsonRequest("/api/settings", "PATCH", { cardPreview }));

    const pinnedEntities = [
      { id: new Types.ObjectId().toString(), kind: "collection" },
      { id: new Types.ObjectId().toString(), kind: "deck" }
    ];
    const res = await patchSettings(jsonRequest("/api/settings", "PATCH", { pinnedEntities }));
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body.settings.pinnedEntities).toEqual(pinnedEntities);
    expect(body.settings.cardPreview).toEqual(cardPreview);
  });

  it("returns the legacy openEntities section for migration and drops it on the first pinned write", async () => {
    const legacy = [{ id: new Types.ObjectId().toString(), kind: "collection", pinned: true }];
    await UserSettingsModel.create({ owner: new Types.ObjectId(userId), openEntities: legacy });

    const before = await (await getSettings(jsonRequest("/api/settings", "GET"))).json();
    expect(before.settings.openEntities).toEqual(legacy);
    expect(before.settings.pinnedEntities).toBeUndefined();

    const pinnedEntities = [{ id: legacy[0].id, kind: "collection" }];
    const res = await patchSettings(jsonRequest("/api/settings", "PATCH", { pinnedEntities }));
    const body = await res.json();
    expect(body.settings.pinnedEntities).toEqual(pinnedEntities);
    expect(body.settings.openEntities).toBeUndefined();
  });

  it("persists the pricing section and rejects unsupported currencies", async () => {
    const res = await patchSettings(
      jsonRequest("/api/settings", "PATCH", { pricing: { currency: "NZD" } })
    );
    expect(res.status).toBe(200);
    expect((await res.json()).settings.pricing).toEqual({ currency: "NZD" });
    const readBack = await getSettings(jsonRequest("/api/settings", "GET"));
    expect((await readBack.json()).settings.pricing).toEqual({ currency: "NZD" });

    for (const currency of ["XXX", "usd", "", 3]) {
      const bad = await patchSettings(
        jsonRequest("/api/settings", "PATCH", { pricing: { currency } })
      );
      expect(bad.status).toBe(400);
    }
  });

  it("persists an ordered price-source list and rejects unknown or repeated sources", async () => {
    const sources = [
      { id: "tcgplayer", enabled: true },
      { id: "scryfall", enabled: false }
    ];
    const res = await patchSettings(
      jsonRequest("/api/settings", "PATCH", { pricing: { currency: "USD", sources } })
    );
    expect(res.status).toBe(200);
    expect((await res.json()).settings.pricing).toEqual({ currency: "USD", sources });

    for (const bad of [
      [{ id: "cardkingdom", enabled: true }],
      [
        { id: "scryfall", enabled: true },
        { id: "scryfall", enabled: false }
      ],
      [{ id: "scryfall" }]
    ]) {
      const r = await patchSettings(
        jsonRequest("/api/settings", "PATCH", { pricing: { currency: "USD", sources: bad } })
      );
      expect(r.status).toBe(400);
    }
  });

  it("persists the appearance section and rejects unknown themes", async () => {
    const res = await patchSettings(
      jsonRequest("/api/settings", "PATCH", { appearance: { theme: "green" } })
    );
    expect(res.status).toBe(200);
    expect((await res.json()).settings.appearance).toEqual({ theme: "green" });
    const readBack = await getSettings(jsonRequest("/api/settings", "GET"));
    expect((await readBack.json()).settings.appearance).toEqual({ theme: "green" });

    for (const appearance of [{ theme: "playmat" }, { theme: "" }, {}, { theme: "red", x: 1 }]) {
      const bad = await patchSettings(jsonRequest("/api/settings", "PATCH", { appearance }));
      expect(bad.status).toBe(400);
    }
  });

  it("rejects an empty patch", async () => {
    const res = await patchSettings(jsonRequest("/api/settings", "PATCH", {}));
    expect(res.status).toBe(400);
  });

  it("rejects invalid section payloads", async () => {
    const badPreview = await patchSettings(
      jsonRequest("/api/settings", "PATCH", {
        cardPreview: { enabled: true, size: "gigantic", delayMs: 500 }
      })
    );
    expect(badPreview.status).toBe(400);

    const badEntities = await patchSettings(
      jsonRequest("/api/settings", "PATCH", {
        pinnedEntities: [{ id: "not-an-objectid", kind: "collection" }]
      })
    );
    expect(badEntities.status).toBe(400);

    const badKind = await patchSettings(
      jsonRequest("/api/settings", "PATCH", {
        pinnedEntities: [{ id: new Types.ObjectId().toString(), kind: "binder" }]
      })
    );
    expect(badKind.status).toBe(400);

    // The legacy section is read-only now.
    const legacyWrite = await patchSettings(
      jsonRequest("/api/settings", "PATCH", {
        openEntities: [{ id: new Types.ObjectId().toString(), kind: "deck" }]
      })
    );
    expect(legacyWrite.status).toBe(400);
  });

  it("scopes settings to the requesting user", async () => {
    await patchSettings(
      jsonRequest("/api/settings", "PATCH", {
        cardPreview: { enabled: false, size: "small", delayMs: 700 }
      })
    );

    const otherUser = await seedUser("other@example.com");
    setTestUser(otherUser);
    const res = await getSettings(jsonRequest("/api/settings", "GET"));
    expect(await res.json()).toEqual({ settings: {} });
  });
});

describe("getUserAppTheme", () => {
  it("reads the default theme for a user with no settings", async () => {
    expect(await getUserAppTheme(userId)).toBe("default");
  });

  it("reads the stored theme", async () => {
    await patchSettings(jsonRequest("/api/settings", "PATCH", { appearance: { theme: "black" } }));
    expect(await getUserAppTheme(userId)).toBe("black");
  });

  it("degrades a theme that no longer exists to the default", async () => {
    await UserSettingsModel.create({
      owner: new Types.ObjectId(userId),
      appearance: { theme: "grimoire" }
    });
    expect(await getUserAppTheme(userId)).toBe("default");
  });

  it("degrades a failed read to the default", async () => {
    expect(await getUserAppTheme("not-an-object-id")).toBe("default");
  });
});

describe("PUT /api/settings/ai", () => {
  it("stores the AI settings and masks the key in the response", async () => {
    const res = await putAiSettings(
      jsonRequest("/api/settings/ai", "PUT", {
        baseUrl: "https://openrouter.ai/api/v1",
        model: "gpt-4o-mini",
        apiKey: "sk-secret-abcd"
      })
    );
    expect(res.status).toBe(200);

    const { settings } = await res.json();
    expect(settings.ai).toEqual({
      baseUrl: "https://openrouter.ai/api/v1",
      model: "gpt-4o-mini",
      hasApiKey: true,
      apiKeyHint: "…abcd"
    });
    expect(JSON.stringify(settings)).not.toContain("sk-secret-abcd");

    // The key is stored sealed (plain.* without an encryption key configured).
    const doc = await UserSettingsModel.findOne({ owner: new Types.ObjectId(userId) }).lean();
    expect(doc?.ai?.apiKeySealed).toBe("plain.sk-secret-abcd");
  });

  it("encrypts the key at rest when SETTINGS_ENCRYPTION_KEY is set", async () => {
    process.env.SETTINGS_ENCRYPTION_KEY = "b".repeat(64);
    await putAiSettings(
      jsonRequest("/api/settings/ai", "PUT", { model: "gpt-4o-mini", apiKey: "sk-secret-abcd" })
    );

    const doc = await UserSettingsModel.findOne({ owner: new Types.ObjectId(userId) }).lean();
    expect(doc?.ai?.apiKeySealed).toMatch(/^enc\.v1\./);
    expect(doc?.ai?.apiKeySealed).not.toContain("sk-secret-abcd");
  });

  it("keeps the stored key when apiKey is omitted and clears it on empty string", async () => {
    await putAiSettings(
      jsonRequest("/api/settings/ai", "PUT", { model: "gpt-4o-mini", apiKey: "sk-secret-abcd" })
    );

    // Update the model only — key must survive.
    const kept = await putAiSettings(jsonRequest("/api/settings/ai", "PUT", { model: "gpt-4o" }));
    const keptBody = await kept.json();
    expect(keptBody.settings.ai).toMatchObject({ model: "gpt-4o", hasApiKey: true });

    // Empty string clears the key.
    const cleared = await putAiSettings(jsonRequest("/api/settings/ai", "PUT", { apiKey: "" }));
    const clearedBody = await cleared.json();
    expect(clearedBody.settings.ai).toMatchObject({ hasApiKey: false });
    expect(clearedBody.settings.ai.apiKeyHint).toBeUndefined();
  });

  it("rejects an invalid base URL", async () => {
    const res = await putAiSettings(
      jsonRequest("/api/settings/ai", "PUT", { baseUrl: "not a url" })
    );
    expect(res.status).toBe(400);
  });
});

describe("GET /api/ai/status", () => {
  it("reports unconfigured when model or key is missing", async () => {
    const initial = await getAiStatus(jsonRequest("/api/ai/status", "GET"));
    expect(await initial.json()).toEqual({ configured: false });

    // Model without key is still unconfigured.
    await putAiSettings(jsonRequest("/api/settings/ai", "PUT", { model: "gpt-4o-mini" }));
    const modelOnly = await getAiStatus(jsonRequest("/api/ai/status", "GET"));
    expect(await modelOnly.json()).toEqual({ configured: false });
  });

  it("reports configured with model and base URL host once complete", async () => {
    await putAiSettings(
      jsonRequest("/api/settings/ai", "PUT", { model: "gpt-4o-mini", apiKey: "sk-x" })
    );

    const res = await getAiStatus(jsonRequest("/api/ai/status", "GET"));
    expect(await res.json()).toEqual({
      configured: true,
      model: "gpt-4o-mini",
      baseUrlHost: "api.openai.com" // default base URL when unset
    });
  });
});

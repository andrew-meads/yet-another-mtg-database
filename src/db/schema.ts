import mongoose, { Model, Schema, Types } from "mongoose";
import { MtgCard } from "@/types/MtgCard";
import { Tag } from "@/types/Tag";
import { User } from "@/types/User";
import { SetSvg } from "@/types/SetSvg";
import { CustomSet } from "@/types/CustomSet";
import { CARD_CONDITIONS, CARD_FINISHES, CardCondition, CardFinish } from "@/lib/cardAttributes";
import { DECK_SECTION_KINDS, DeckSectionKind } from "@/types/Deck";

// ---------------------------------------------------------------------------
// Mongoose document shapes (ObjectId-typed; the plain TS interfaces in
// src/types use string ids and are the DTO source of truth).
// ---------------------------------------------------------------------------

interface PhysicalCardDoc {
  owner: Types.ObjectId;
  cardId: string;
  /** Owning collection, or null for an ephemeral (deck-only) card. */
  collectionId?: Types.ObjectId | null;
  deckId?: Types.ObjectId | null;
  notes?: string;
  tags?: string[];
  /** Absent = non-foil (see src/lib/cardAttributes.ts). */
  finish?: CardFinish;
  /** Absent = Near Mint (see src/lib/cardAttributes.ts). */
  condition?: CardCondition;
  /** Last price fetched for this copy's finish + condition; absent = never fetched. */
  price?: {
    usd: string | null;
    source?: string;
    finish: string;
    condition: string;
    conditionMatched: boolean;
    updatedAt: Date;
  };
}

interface CollectionDoc {
  name: string;
  description: string;
  isActive?: boolean;
  owner: Types.ObjectId;
  /** Folder path from the root; absent means the root. */
  folder?: string[];
}

interface DeckColumnDoc {
  _id?: Types.ObjectId;
  cards: Types.ObjectId[];
}

interface DeckSectionDoc {
  _id?: Types.ObjectId;
  name: string;
  /** "sideboard" | "scratch"; absent means a normal (main-deck) section. */
  kind?: DeckSectionKind;
  columns: DeckColumnDoc[];
}

interface DeckDoc {
  name: string;
  description: string;
  isActive?: boolean;
  owner: Types.ObjectId;
  /** Folder path from the root; absent means the root. */
  folder?: string[];
  sections: DeckSectionDoc[];
}

// Cached Scryfall rulings for a single card (keyed by Scryfall card id).
// `updatedAt` drives staleness (~7 days — rulings change only when new sets
// release).
interface CardRulingDoc {
  cardId: string;
  rulings: { source: string; published_at: string; comment: string }[];
  createdAt?: Date;
  updatedAt?: Date;
}

// Cached Academy Ruins rules-lookup responses, keyed by endpoint+query. Payload
// is the (slimmed) JSON body; `updatedAt` drives staleness (24h).
interface RulesCacheDoc {
  key: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  payload: any;
  createdAt?: Date;
  updatedAt?: Date;
}

// Cached currency exchange rate (base is always "USD").
interface ExchangeRateDoc {
  base: string;
  target: string;
  rate: number;
  createdAt?: Date;
  updatedAt?: Date;
}

// Per-user settings synced to the server (one document per user). Sections are
// optional; an absent section means "never customized" and clients fall back to
// their defaults. The AI API key is stored sealed (see src/lib/server/secretBox.ts)
// alongside a display hint so reads never need to decrypt it.
export interface UserSettingsDoc {
  owner: Types.ObjectId;
  ai?: {
    baseUrl?: string;
    model?: string;
    apiKeySealed?: string;
    apiKeyHint?: string;
  };
  cardPreview?: {
    enabled: boolean;
    size: string;
    delayMs: number;
  };
  pinnedEntities?: {
    id: string;
    kind: string;
  }[];
  /** Legacy section, superseded by `pinnedEntities` and unset on its first write. */
  openEntities?: {
    id: string;
    kind: string;
    pinned?: boolean;
  }[];
  pricing?: {
    currency: string;
    sources?: { id: string; enabled: boolean }[];
  };
  appearance?: {
    theme: string;
  };
  createdAt?: Date;
  updatedAt?: Date;
}

const userSchema = new Schema<User>(
  {
    emailAddress: { type: String, required: true, unique: true }
  },
  { strict: true }
);

// Each document in the "cards" collection represents a Magic: The Gathering card
// (Scryfall reference data). The model is named CardData to disambiguate it from
// PhysicalCard (physical copies), but the underlying collection stays "cards".
const cardSchema = new Schema<MtgCard>(
  {
    id: { type: String, required: true, unique: true },
    lang: { type: String, required: true },
    tcgplayer_id: Number,
    tcgplayer_etched_id: Number,
    layout: { type: String, required: true },
    oracle_id: String,

    all_parts: [
      {
        id: { type: String, required: true },
        component: { type: String, required: true },
        name: { type: String, required: true },
        type_line: { type: String, required: true },
        uri: { type: String, required: true }
      }
    ],

    card_faces: [
      {
        layout: String,
        oracle_id: String,

        cmc: Number,
        color_indicator: [String],
        colors: [String],
        loyalty: String,
        defense: String,
        mana_cost: String,
        name: { type: String, required: true },
        oracle_text: String,
        power: String,
        toughness: String,
        type_line: String,

        flavor_text: String,
        image_uris: {
          png: String,
          border_crop: String,
          art_crop: String,
          large: String,
          normal: String,
          small: String
        }
      }
    ],

    cmc: { type: Number, required: true },
    colors: [String],
    color_indicator: [String],
    color_identity: [String],
    keywords: [String],
    loyalty: String,
    defense: String,
    mana_cost: String,
    name: { type: String, required: true },
    oracle_text: String,
    power: String,
    produced_mana: [String],
    toughness: String,
    type_line: { type: String, required: true },

    attraction_lights: [String],
    border_color: { type: String, required: true },
    collector_number: { type: String, required: true },
    finishes: [String],
    flavor_name: String,
    flavor_text: String,
    illustration_id: String,
    image_status: { type: String, required: true },
    image_uris: {
      png: String,
      border_crop: String,
      art_crop: String,
      large: String,
      normal: String,
      small: String
    },
    rarity: { type: String, required: true },
    set_name: { type: String, required: true },
    set: { type: String, required: true },
    // "YYYY-MM-DD"; optional so docs imported before this field existed remain
    // valid (backfill with `npm run backfill-release-dates`).
    released_at: String,
    // Scryfall's price object, kept as delivered by the bulk data (no defaults,
    // so docs imported before prices were kept simply lack it) and refreshed in
    // place by getCardPrices; prices_updated_at drives the 24h staleness check.
    prices: {
      usd: String,
      usd_foil: String,
      usd_etched: String,
      eur: String,
      eur_foil: String,
      tix: String,
      // Which price source wrote these (absent = Scryfall; never backfilled).
      source: String
    },
    prices_updated_at: Date,
    // Sparse: true only on cards imported from a custom set (absent = Scryfall).
    // Indexed (sparse) so the custom-card queries stay cheap on a 100k+ collection.
    custom: { type: Boolean, index: { sparse: true } }
  },
  { strict: true, collection: "cards" }
);

const copyPriceSchema = new Schema(
  {
    usd: { type: String, default: null },
    source: String,
    finish: { type: String, required: true },
    condition: { type: String, required: true },
    conditionMatched: { type: Boolean, required: true },
    updatedAt: { type: Date, required: true }
  },
  { _id: false }
);

// A single physical card copy. Belongs to at most one collection and optionally
// one deck. These back-references are the source of truth for membership. A card
// with collectionId === null is "ephemeral": it lives only inside its deck and is
// deleted when removed from it.
const physicalCardSchema = new Schema<PhysicalCardDoc>(
  {
    owner: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    // Indexed: the owned-filter $lookup in cardSearch joins cards.id -> cardId
    // per matched card; without this index that scan hangs broad searches.
    cardId: { type: String, required: true, index: true },
    collectionId: {
      type: Schema.Types.ObjectId,
      ref: "Collection",
      required: false,
      default: null,
      index: true
    },
    deckId: { type: Schema.Types.ObjectId, ref: "Deck", default: null, index: true },
    notes: String,
    tags: [String],
    // Finish/condition are deliberately default-less: an absent value IS the
    // default (nonfoil / NM), so documents written before these fields existed
    // need no backfill. The enum only validates values that are present.
    finish: { type: String, enum: CARD_FINISHES, required: false },
    condition: { type: String, enum: CARD_CONDITIONS, required: false },
    // Per-copy price (see CopyPrice in src/types/CardPrice.ts); absent = never fetched.
    price: { type: copyPriceSchema, default: undefined }
  },
  { strict: true, timestamps: true }
);

// A collection holds physical cards. Membership is purely PhysicalCard.collectionId;
// the collection table groups + sorts deterministically, so there is no stored order.
const collectionSchema = new Schema<CollectionDoc>(
  {
    name: { type: String, required: true },
    description: { type: String, required: false, default: "" },
    isActive: Boolean,
    owner: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    // Sparse folder path (see src/lib/folders.ts): `default: undefined` stops
    // Mongoose storing an empty array, so root-level collections store nothing.
    folder: { type: [String], default: undefined }
  },
  { strict: true, timestamps: true }
);

// A deck arranges physical cards into named sections, each with any number of
// (unnamed) columns. Columns are ordered lists of PhysicalCard ids; the deckId
// back-reference is kept in sync with these arrays.
const deckColumnSchema = new Schema<DeckColumnDoc>({
  cards: [{ type: Schema.Types.ObjectId, ref: "PhysicalCard" }]
});

// `kind` is sparse like a copy's finish/condition: only non-normal kinds are
// stored, so existing sections need no backfill.
const deckSectionSchema = new Schema<DeckSectionDoc>({
  name: { type: String, required: true },
  kind: { type: String, enum: DECK_SECTION_KINDS, required: false },
  columns: [deckColumnSchema]
});

const deckSchema = new Schema<DeckDoc>(
  {
    name: { type: String, required: true },
    description: { type: String, required: false, default: "" },
    isActive: Boolean,
    owner: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    // Sparse folder path, as on collections.
    folder: { type: [String], default: undefined },
    sections: [deckSectionSchema]
  },
  { strict: true, timestamps: true }
);

// Tag schema: each tag is just a string
export const TagSchema = new Schema<Tag>({
  label: { type: String, required: true, unique: true }
});

export const SetSvgSchema = new Schema<SetSvg>({
  setCode: { type: String, required: true, unique: true },
  svgContent: { type: String, required: true }
});

// A user-imported custom set's metadata (the cards are `custom: true` docs in
// `cards` whose `set` is this code). See docs/custom-sets.md.
interface CustomSetDoc extends Omit<CustomSet, "_id" | "owner"> {
  owner: Types.ObjectId;
}

const customSetSchema = new Schema<CustomSetDoc>(
  {
    code: { type: String, required: true, unique: true, lowercase: true },
    name: { type: String, required: true },
    released_at: { type: String, required: true },
    owner: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    card_count: { type: Number, required: true, default: 0 }
  },
  { strict: true, timestamps: true }
);

// Rulings cache, one document per card (refreshed wholesale on staleness).
export const CardRulingSchema = new Schema<CardRulingDoc>(
  {
    cardId: { type: String, required: true, unique: true },
    rulings: [
      {
        _id: false,
        source: { type: String, default: "" },
        published_at: { type: String, default: "" },
        comment: { type: String, required: true }
      }
    ]
  },
  { timestamps: true }
);

// Rules-lookup cache, one document per Academy Ruins endpoint+query key.
export const RulesCacheSchema = new Schema<RulesCacheDoc>(
  {
    key: { type: String, required: true, unique: true },
    payload: { type: Schema.Types.Mixed }
  },
  { timestamps: true }
);

// Exchange-rate cache, one document per (base, target) pair.
export const ExchangeRateSchema = new Schema<ExchangeRateDoc>(
  {
    base: { type: String, required: true },
    target: { type: String, required: true },
    rate: { type: Number, required: true }
  },
  { timestamps: true }
);
ExchangeRateSchema.index({ base: 1, target: 1 }, { unique: true });

// Sub-schemas are declared with `default: undefined` so a section a user never
// touched stays absent (rather than materializing as an empty object/array).
const aiSettingsSchema = new Schema(
  {
    baseUrl: String,
    model: String,
    apiKeySealed: String,
    apiKeyHint: String
  },
  { _id: false }
);

const cardPreviewSettingsSchema = new Schema(
  {
    enabled: Boolean,
    size: String,
    delayMs: Number
  },
  { _id: false }
);

const priceSourcePreferenceSchema = new Schema(
  {
    id: { type: String, required: true },
    enabled: { type: Boolean, required: true }
  },
  { _id: false }
);

const pricingSettingsSchema = new Schema(
  {
    currency: { type: String, required: true },
    sources: { type: [priceSourcePreferenceSchema], default: undefined }
  },
  { _id: false }
);

// No enum on `theme`: a theme removed later must not make old documents invalid; clients
// normalize unknown ids to the default theme.
const appearanceSettingsSchema = new Schema(
  {
    theme: { type: String, required: true }
  },
  { _id: false }
);

const pinnedEntityRefSchema = new Schema(
  {
    id: { type: String, required: true },
    kind: { type: String, required: true, enum: ["collection", "deck"] }
  },
  { _id: false }
);

const openEntityRefSchema = new Schema(
  {
    id: { type: String, required: true },
    kind: { type: String, required: true, enum: ["collection", "deck"] },
    pinned: Boolean
  },
  { _id: false }
);

const userSettingsSchema = new Schema<UserSettingsDoc>(
  {
    owner: { type: Schema.Types.ObjectId, ref: "User", required: true, unique: true },
    ai: { type: aiSettingsSchema, default: undefined },
    cardPreview: { type: cardPreviewSettingsSchema, default: undefined },
    pinnedEntities: { type: [pinnedEntityRefSchema], default: undefined },
    openEntities: { type: [openEntityRefSchema], default: undefined },
    pricing: { type: pricingSettingsSchema, default: undefined },
    appearance: { type: appearanceSettingsSchema, default: undefined }
  },
  { strict: true, timestamps: true }
);

export const UserModel = (mongoose.models.User ||
  mongoose.model<User>("User", userSchema)) as Model<User>;

export const TagModel = (mongoose.models.Tag ||
  mongoose.model<Tag>("Tag", TagSchema)) as Model<Tag>;

export const CardData = (mongoose.models.CardData ||
  mongoose.model<MtgCard>("CardData", cardSchema)) as Model<MtgCard>;

export const PhysicalCardModel = (mongoose.models.PhysicalCard ||
  mongoose.model<PhysicalCardDoc>("PhysicalCard", physicalCardSchema)) as Model<PhysicalCardDoc>;

export const CollectionModel = (mongoose.models.Collection ||
  mongoose.model<CollectionDoc>("Collection", collectionSchema)) as Model<CollectionDoc>;

export const DeckModel = (mongoose.models.Deck ||
  mongoose.model<DeckDoc>("Deck", deckSchema)) as Model<DeckDoc>;

export const SetSvgModel = (mongoose.models.SetSvg ||
  mongoose.model<SetSvg>("SetSvg", SetSvgSchema)) as Model<SetSvg>;

export const CustomSetModel = (mongoose.models.CustomSet ||
  mongoose.model<CustomSetDoc>("CustomSet", customSetSchema)) as Model<CustomSetDoc>;

export const CardRulingModel = (mongoose.models.CardRuling ||
  mongoose.model<CardRulingDoc>("CardRuling", CardRulingSchema)) as Model<CardRulingDoc>;

export const RulesCacheModel = (mongoose.models.RulesCache ||
  mongoose.model<RulesCacheDoc>("RulesCache", RulesCacheSchema)) as Model<RulesCacheDoc>;

export const ExchangeRateModel = (mongoose.models.ExchangeRate ||
  mongoose.model<ExchangeRateDoc>("ExchangeRate", ExchangeRateSchema)) as Model<ExchangeRateDoc>;

export const UserSettingsModel = (mongoose.models.UserSettings ||
  mongoose.model<UserSettingsDoc>("UserSettings", userSettingsSchema)) as Model<UserSettingsDoc>;

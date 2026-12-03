/**
 * Custom-card image storage in MongoDB GridFS (bucket `customimages`).
 *
 * Every upload is re-encoded with sharp (which also drops EXIF/GPS metadata)
 * into Scryfall's size ladder — `small`/`normal`/`large` WebP plus a `png` —
 * each stored as its own GridFS file and served immutably by
 * `GET /api/custom-images/[id]`. Uploads start "staged" and are committed by an
 * import; staged files nobody committed are swept after 24 hours.
 */
import { createHash, randomUUID } from "node:crypto";
import mongoose from "mongoose";
import sharp from "sharp";
import { MtgCard } from "@/types/MtgCard";
import { CardData } from "@/db/schema";

export const CUSTOM_IMAGE_BUCKET = "customimages";
export const CUSTOM_IMAGE_URL_PREFIX = "/api/custom-images/";

/** Largest accepted upload (Next's proxy caps request bodies at 10 MB). */
export const MAX_CUSTOM_IMAGE_BYTES = 9 * 1024 * 1024;

/** Staged uploads older than this are deleted on the next upload or import. */
export const STAGED_UPLOAD_TTL_MS = 24 * 60 * 60 * 1000;

type ImageUris = NonNullable<MtgCard["image_uris"]>;
export type CustomImageVariant = "small" | "normal" | "large" | "png";

/** Target widths, matching Scryfall's image sizes (png keeps up to 1000 px). */
const VARIANT_WIDTHS: Record<CustomImageVariant, number> = {
  small: 146,
  normal: 488,
  large: 672,
  png: 1000
};

export class InvalidCustomImageError extends Error {}

interface CustomImageMetadata {
  uploadId: string;
  variant: CustomImageVariant;
  sha256: string;
  staged: boolean;
  uploadedBy?: string;
  originalName?: string;
}

function bucket() {
  const db = mongoose.connection.db;
  if (!db) throw new Error("MongoDB is not connected");
  return new mongoose.mongo.GridFSBucket(db, { bucketName: CUSTOM_IMAGE_BUCKET });
}

function filesCollection() {
  return mongoose.connection.db!.collection(`${CUSTOM_IMAGE_BUCKET}.files`);
}

/** The URL a stored GridFS file is served from. */
export function customImageUrl(fileId: string): string {
  return `${CUSTOM_IMAGE_URL_PREFIX}${fileId}`;
}

/** The GridFS file id in a custom-image URL, or undefined for any other URL. */
export function fileIdFromUrl(url: string | undefined): string | undefined {
  if (!url?.startsWith(CUSTOM_IMAGE_URL_PREFIX)) return undefined;
  const id = url.slice(CUSTOM_IMAGE_URL_PREFIX.length).split(/[?#]/)[0];
  return /^[0-9a-f]{24}$/i.test(id) ? id : undefined;
}

/** Every custom-image file id a card's image_uris (top-level and per face) reference. */
export function fileIdsFromCard(card: Pick<MtgCard, "image_uris" | "card_faces">): string[] {
  const uris = [card.image_uris, ...(card.card_faces ?? []).map((f) => f.image_uris)];
  return uris
    .flatMap((u) => (u ? Object.values(u) : []))
    .map((url) => fileIdFromUrl(url as string))
    .filter((id): id is string => !!id);
}

async function writeFile(
  data: Buffer,
  filename: string,
  contentType: string,
  metadata: CustomImageMetadata
): Promise<string> {
  return new Promise((resolve, reject) => {
    const stream = bucket().openUploadStream(filename, { metadata: { ...metadata, contentType } });
    stream.once("error", reject);
    stream.once("finish", () => resolve(stream.id.toString()));
    stream.end(data);
  });
}

/** Image URLs for every variant of an upload, or undefined when the upload doesn't exist. */
export async function imageUrisForUpload(uploadId: string): Promise<ImageUris | undefined> {
  const files = await filesCollection()
    .find({ "metadata.uploadId": uploadId }, { projection: { _id: 1, "metadata.variant": 1 } })
    .toArray();
  if (files.length === 0) return undefined;
  const uris: ImageUris = {};
  for (const f of files) {
    uris[(f.metadata as CustomImageMetadata).variant] = customImageUrl(f._id.toString());
  }
  return uris;
}

/**
 * Stores one uploaded card image: validates it is a decodable image,
 * auto-orients it, strips metadata, and writes every size variant. An image
 * identical to one already stored (same bytes) reuses that upload.
 */
export async function storeCustomImage(
  buffer: Buffer,
  meta: { originalName?: string; uploadedBy?: string } = {}
): Promise<{ uploadId: string; uris: ImageUris }> {
  if (buffer.length > MAX_CUSTOM_IMAGE_BYTES) {
    throw new InvalidCustomImageError("Images must be 9 MB or smaller");
  }
  await cleanupStagedUploads();

  const sha256 = createHash("sha256").update(buffer).digest("hex");
  const existing = await filesCollection().findOne({
    "metadata.sha256": sha256,
    "metadata.variant": "png"
  });
  if (existing) {
    const uploadId = (existing.metadata as CustomImageMetadata).uploadId;
    const uris = await imageUrisForUpload(uploadId);
    if (uris?.small && uris.normal && uris.large && uris.png) return { uploadId, uris };
  }

  let source: ReturnType<typeof sharp>;
  try {
    source = sharp(buffer, { failOn: "error" }).rotate();
    const info = await source.metadata();
    if (!info.width || !info.height) throw new Error("no dimensions");
  } catch {
    throw new InvalidCustomImageError("That file isn't an image this app can read");
  }

  const uploadId = randomUUID();
  const base: Omit<CustomImageMetadata, "variant"> = {
    uploadId,
    sha256,
    staged: true,
    uploadedBy: meta.uploadedBy,
    originalName: meta.originalName
  };
  const uris: ImageUris = {};
  for (const variant of Object.keys(VARIANT_WIDTHS) as CustomImageVariant[]) {
    const resized = source
      .clone()
      .resize({ width: VARIANT_WIDTHS[variant], withoutEnlargement: true });
    const data =
      variant === "png"
        ? await resized.png({ compressionLevel: 9 }).toBuffer()
        : await resized.webp({ quality: 85 }).toBuffer();
    const contentType = variant === "png" ? "image/png" : "image/webp";
    const id = await writeFile(data, `${uploadId}-${variant}`, contentType, {
      ...base,
      variant
    });
    uris[variant] = customImageUrl(id);
  }
  return { uploadId, uris };
}

/** Marks uploads as used by an import so the staged sweep leaves them alone. */
export async function commitUploads(uploadIds: string[]): Promise<void> {
  if (uploadIds.length === 0) return;
  await filesCollection().updateMany(
    { "metadata.uploadId": { $in: uploadIds } },
    { $set: { "metadata.staged": false } }
  );
}

/** Deletes staged uploads older than the TTL (abandoned imports). */
export async function cleanupStagedUploads(now = Date.now()): Promise<number> {
  const stale = await filesCollection()
    .find(
      { "metadata.staged": true, uploadDate: { $lt: new Date(now - STAGED_UPLOAD_TTL_MS) } },
      { projection: { _id: 1 } }
    )
    .toArray();
  for (const f of stale) await bucket().delete(f._id);
  return stale.length;
}

/** A stored image's metadata and a stream of its bytes, or null when it doesn't exist. */
export async function openCustomImage(fileId: string) {
  if (!/^[0-9a-f]{24}$/i.test(fileId)) return null;
  const _id = new mongoose.Types.ObjectId(fileId);
  const file = await filesCollection().findOne({ _id });
  if (!file) return null;
  return {
    length: file.length as number,
    contentType: (file.metadata?.contentType as string) ?? "application/octet-stream",
    stream: bucket().openDownloadStream(_id)
  };
}

/** A stored image's bytes, or undefined when it doesn't exist. */
export async function readCustomImage(fileId: string): Promise<Buffer | undefined> {
  const opened = await openCustomImage(fileId);
  if (!opened) return undefined;
  const chunks: Buffer[] = [];
  for await (const chunk of opened.stream) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks);
}

/**
 * A stored image re-encoded as JPEG (on white), for consumers that can't read
 * WebP — the deck PDF export embeds only PNG/JPEG.
 */
export async function readCustomImageAsJpeg(fileId: string): Promise<Buffer | undefined> {
  const bytes = await readCustomImage(fileId);
  if (!bytes) return undefined;
  return sharp(bytes).flatten({ background: "#ffffff" }).jpeg({ quality: 88 }).toBuffer();
}

/**
 * Deletes the given image files that no custom card references any more.
 * Uploads are shared between cards when their bytes match, so references are
 * checked across every custom card, not just one set.
 */
export async function deleteUnreferencedImages(
  candidateFileIds: Iterable<string>
): Promise<number> {
  const candidates = new Set(candidateFileIds);
  if (candidates.size === 0) return 0;
  const cards = await CardData.find(
    { custom: true },
    { _id: 0, image_uris: 1, "card_faces.image_uris": 1 }
  ).lean();
  for (const card of cards) fileIdsFromCard(card).forEach((id) => candidates.delete(id));
  for (const id of candidates) {
    try {
      await bucket().delete(new mongoose.Types.ObjectId(id));
    } catch {
      // Already gone — nothing to do.
    }
  }
  return candidates.size;
}

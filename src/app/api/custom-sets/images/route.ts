import { NextRequest } from "next/server";
import connectDB from "@/db/mongoose";
import { getAuthSession } from "@/auth";
import {
  InvalidCustomImageError,
  MAX_CUSTOM_IMAGE_BYTES,
  storeCustomImage
} from "@/lib/server/customSets/customImages";

/**
 * POST /api/custom-sets/images
 * Uploads ONE card image (multipart field `image`) for a custom-set import.
 * One image per request keeps each body under Next's 10 MB proxy limit. The
 * image is resized into Scryfall's sizes and stored staged; pass the returned
 * `uploadId` to POST /api/custom-sets/import, which commits it. Unused uploads
 * are swept after 24 hours.
 *
 * Responses: 201 { uploadId }, 400 not an image, 413 too large.
 */
export async function POST(request: NextRequest) {
  try {
    await connectDB();
    const session = await getAuthSession();

    const formData = await request.formData().catch(() => null);
    const image = formData?.get("image");
    if (!(image instanceof Blob)) {
      return Response.json({ error: 'Send the image as multipart field "image"' }, { status: 400 });
    }
    if (image.size > MAX_CUSTOM_IMAGE_BYTES) {
      return Response.json({ error: "Images must be 9 MB or smaller" }, { status: 413 });
    }
    const name = image instanceof File ? image.name : undefined;
    const { uploadId } = await storeCustomImage(Buffer.from(await image.arrayBuffer()), {
      originalName: name,
      uploadedBy: session!.user._id
    });
    return Response.json({ uploadId }, { status: 201 });
  } catch (error) {
    if (error instanceof InvalidCustomImageError) {
      return Response.json({ error: error.message }, { status: 400 });
    }
    console.error("Error storing custom image:", error);
    return Response.json({ error: "Internal server error" }, { status: 500 });
  }
}

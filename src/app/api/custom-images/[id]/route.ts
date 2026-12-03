import { Readable } from "node:stream";
import { NextRequest, NextResponse } from "next/server";
import connectDB from "@/db/mongoose";
import { openCustomImage } from "@/lib/server/customSets/customImages";

/**
 * GET /api/custom-images/[id]
 * Streams one stored custom-card image (a GridFS file id). Auth-guarded by
 * src/proxy.ts, so pages render these with `unoptimized` images (the Next
 * optimizer can't carry the auth cookie). Each id is immutable — a changed
 * image gets a new id — so responses cache for a year.
 */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await connectDB();
    const { id } = await params;
    const image = await openCustomImage(id);
    if (!image) return NextResponse.json({ error: "Image not found" }, { status: 404 });

    return new NextResponse(Readable.toWeb(image.stream) as ReadableStream, {
      headers: {
        "Content-Type": image.contentType,
        "Content-Length": String(image.length),
        "Cache-Control": "private, max-age=31536000, immutable"
      }
    });
  } catch (error) {
    console.error("Error serving custom image:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

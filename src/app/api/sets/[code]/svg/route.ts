import { NextRequest, NextResponse } from "next/server";
import connectDB from "@/db/mongoose";
import { CustomSetModel, SetSvgModel } from "@/db/schema";
import { scryfallFetch } from "@/lib/scryfall";

/**
 * GET handler for retrieving set icon SVGs by set code.
 *
 * Checks the database cache first, and if not found, fetches from Scryfall API
 * and caches the result for future requests. Custom sets store their icon in
 * the same cache at import time and are never looked up on Scryfall. An
 * unknown set code is a 404.
 *
 * @param request - The incoming request object
 * @param params - Route parameters containing the set code
 * @returns NextResponse with the SVG content or an error
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  try {
    await connectDB();

    const { code } = await params;
    const setCode = code.toLowerCase();

    // Check if SVG is already cached in database
    let setSvg = (await SetSvgModel.findOne({ setCode }))?.svgContent;

    if (!setSvg) {
      // A custom set's icon is written at import; if it's missing there is nothing to fetch.
      if (await CustomSetModel.exists({ code: setCode })) {
        return NextResponse.json({ error: "Set SVG not found" }, { status: 404 });
      }

      // Fetch from Scryfall if not in DB
      setSvg = await fetchSetSvgFromScryfall(setCode);

      // If still not found, return 404
      if (!setSvg) {
        return NextResponse.json({ error: "Set SVG not found" }, { status: 404 });
      }

      // Save to DB for future requests (upsert handles concurrent requests for the same set)
      await SetSvgModel.findOneAndUpdate({ setCode }, { svgContent: setSvg }, { upsert: true });
    }

    return new NextResponse(setSvg, {
      headers: {
        "Content-Type": "image/svg+xml",
        "Cache-Control": "public, max-age=31536000, immutable"
      }
    });
  } catch (error) {
    if (error instanceof SetNotFoundError) {
      return NextResponse.json({ error: "Set SVG not found" }, { status: 404 });
    }
    console.error("Error fetching set SVG:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

/**
 * Fetches a set's SVG icon from the Scryfall API.
 *
 * Makes two API calls: first to get the set information (including icon_svg_uri),
 * then to fetch the actual SVG content from that URI.
 *
 * @param setCode - The set code to fetch (should be lowercase)
 * @returns Promise resolving to the SVG content as a string
 * @throws Error if the set is not found, has no SVG available, or fetch fails
 */
async function fetchSetSvgFromScryfall(setCode: string): Promise<string> {
  // Fetch set info from Scryfall
  const setResponse = await scryfallFetch(`${process.env.SCRYFALL_API_BASE_URL}/sets/${setCode}`);

  // console.log(`Fetching set info for code: ${setCode} - Status: ${setResponse.status}`);

  if (setResponse.status === 404) {
    throw new SetNotFoundError(setCode);
  }
  if (!setResponse.ok) {
    const errorData = await setResponse.json().catch(() => ({}));
    console.error(`Scryfall API error: ${errorData.details}`);
    throw new Error("Set lookup failed");
  }

  const setData = await setResponse.json();
  if (!setData.icon_svg_uri) {
    throw new Error("Set SVG not available");
  }

  // Fetch the SVG content
  const svgResponse = await scryfallFetch(setData.icon_svg_uri);

  // console.log(`Fetching SVG for set: ${setCode} - Status: ${svgResponse.status}`);

  if (!svgResponse.ok) {
    throw new Error("Failed to fetch SVG");
  }

  const svgContent = await svgResponse.text();
  return svgContent;
}

/** Scryfall has no set with this code. */
class SetNotFoundError extends Error {
  constructor(code: string) {
    super(`Set "${code}" not found`);
  }
}

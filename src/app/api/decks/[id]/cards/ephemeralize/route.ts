import connectDB from "@/db/mongoose";
import { NextRequest } from "next/server";
import { getAuthSession } from "@/auth";
import { ephemeralizeDeckCard, ephemeralizeDeckCardSchema } from "@/lib/server/deckEphemeral";

const FAILURE_STATUS = {
  "deck-not-found": { status: 404, error: "Deck not found" },
  "card-not-found": { status: 404, error: "Physical card not found" },
  "not-in-deck": { status: 409, error: "That card is not in this deck" },
  "already-ephemeral": { status: 409, error: "That card is already ephemeral" }
} as const;

/**
 * POST /api/decks/[id]/cards/ephemeralize
 * Body: { physicalCardId }. Replaces a real (collection-backed) card in this deck with
 * an ephemeral copy in the same spot; the real copy stays in its collection, no longer
 * in the deck. Responds `{ ephemeralCardId }`. See `ephemeralizeDeckCard`.
 */
export async function POST(
  request: NextRequest,
  ctx: RouteContext<"/api/decks/[id]/cards/ephemeralize">
) {
  try {
    await connectDB();

    const session = await getAuthSession();
    const userId = session!.user._id;

    const { id } = await ctx.params;
    const parsed = ephemeralizeDeckCardSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return Response.json(
        { error: `Invalid request: ${parsed.error.issues[0]?.message ?? "bad request"}` },
        { status: 400 }
      );
    }

    const result = await ephemeralizeDeckCard(userId, id, parsed.data.physicalCardId);
    if (!result.ok) {
      const { status, error } = FAILURE_STATUS[result.reason];
      return Response.json({ error }, { status });
    }
    return Response.json({ ephemeralCardId: result.ephemeralCardId });
  } catch (error) {
    console.error("Error making deck card ephemeral:", error);
    return Response.json({ error: "Internal server error" }, { status: 500 });
  }
}

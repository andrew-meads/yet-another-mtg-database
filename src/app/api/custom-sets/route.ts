import connectDB from "@/db/mongoose";
import { CustomSetModel } from "@/db/schema";
import { getAuthSession } from "@/auth";
import { CustomSetSummary } from "@/types/CustomSet";

/**
 * GET /api/custom-sets
 * Lists every custom set (custom sets are global), newest first, flagging the
 * ones the caller owns.
 */
export async function GET() {
  try {
    await connectDB();
    const session = await getAuthSession();
    const userId = session!.user._id;

    const sets = await CustomSetModel.find().sort({ createdAt: -1 }).lean();
    const result: CustomSetSummary[] = sets.map((s) => ({
      _id: s._id.toString(),
      code: s.code,
      name: s.name,
      released_at: s.released_at,
      owner: s.owner.toString(),
      card_count: s.card_count,
      createdAt: s.createdAt ? new Date(s.createdAt).toISOString() : undefined,
      updatedAt: s.updatedAt ? new Date(s.updatedAt).toISOString() : undefined,
      isOwner: s.owner.toString() === userId
    }));
    return Response.json({ sets: result });
  } catch (error) {
    console.error("Error listing custom sets:", error);
    return Response.json({ error: "Internal server error" }, { status: 500 });
  }
}

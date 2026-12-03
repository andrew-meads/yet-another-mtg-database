import { NextRequest } from "next/server";
import connectDB from "@/db/mongoose";
import { getAuthSession } from "@/auth";
import { CustomSetError, deleteCustomSet } from "@/lib/server/customSets/importCustomSets";

/**
 * DELETE /api/custom-sets/[code]
 * Deletes a custom set with its cards, images and icon. Owner only (403), and
 * refused (409) while any physical copy references one of its cards.
 */
export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ code: string }> }
) {
  try {
    await connectDB();
    const session = await getAuthSession();
    const { code } = await params;
    const { cards } = await deleteCustomSet(code, session!.user._id);
    return Response.json({ deleted: code.toLowerCase(), cards });
  } catch (error) {
    if (error instanceof CustomSetError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    console.error("Error deleting custom set:", error);
    return Response.json({ error: "Internal server error" }, { status: 500 });
  }
}

import { NextRequest } from "next/server";
import { z } from "zod";
import connectDB from "@/db/mongoose";
import { getAuthSession } from "@/auth";
import { applyImport, planImport } from "@/lib/server/customSets/importCustomSets";

const importBodySchema = z.strictObject({
  /** The parsed import file (validated by the import itself). */
  data: z.unknown(),
  /** Card image filename → uploadId from POST /api/custom-sets/images. */
  images: z.record(z.string(), z.string()).default({}),
  /** Set icon filename → SVG text. */
  icons: z.record(z.string(), z.string()).default({}),
  /** True = only validate and diff (nothing is written). */
  dryRun: z.boolean().default(false)
});

/**
 * POST /api/custom-sets/import
 * Imports (or re-imports) the custom sets in an import file.
 *
 * - dryRun: returns 200 { plan } with the diff and every validation issue.
 * - otherwise: 200 { plan, applied: true } once written, or 422
 *   { plan, applied: false } when the plan has errors (nothing written).
 */
export async function POST(request: NextRequest) {
  try {
    await connectDB();
    const session = await getAuthSession();
    const ownerId = session!.user._id;

    const parsed = importBodySchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return Response.json({ error: parsed.error.issues[0].message }, { status: 400 });
    }
    const { data, images, icons, dryRun } = parsed.data;

    if (dryRun) {
      const plan = await planImport(data, {
        ownerId,
        fileNames: [...Object.keys(images), ...Object.keys(icons)]
      });
      return Response.json({ plan });
    }

    const result = await applyImport(data, { ownerId, images, icons });
    return Response.json(result, { status: result.applied ? 200 : 422 });
  } catch (error) {
    console.error("Error importing custom sets:", error);
    return Response.json({ error: "Internal server error" }, { status: 500 });
  }
}

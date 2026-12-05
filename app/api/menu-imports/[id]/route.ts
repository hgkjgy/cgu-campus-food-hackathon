import { NextResponse, type NextRequest } from "next/server";
import { readMenuImport, withMenuImportVendor } from "../../../../backend/features/menu/menu-imports";

export const runtime = "nodejs";

export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  return withMenuImportVendor(request, async (db, vendorId) => {
    const { id } = await context.params;
    return NextResponse.json({ data: await readMenuImport(db, vendorId, id) });
  });
}

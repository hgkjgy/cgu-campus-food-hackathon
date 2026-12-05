import type { NextRequest } from "next/server";
import { withMenuImportVendor } from "../../../../../backend/features/menu/menu-imports";
import { publishMenuImport } from "../../../../../backend/features/menu/publish-menu";
import { jsonBody, requireSameOrigin, success } from "../../../../../backend/shared/http";

export const runtime = "nodejs";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return withMenuImportVendor(request, async (db, vendorId) => {
    requireSameOrigin(request);
    const { id } = await params;
    return success(await publishMenuImport(db, vendorId, id, await jsonBody(request)));
  });
}

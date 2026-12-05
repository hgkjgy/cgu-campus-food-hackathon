import { NextResponse, type NextRequest } from "next/server";
import { recognizeMenuImage } from "../../../backend/features/menu/air-menu-recognition";
import { readMenuImage } from "../../../backend/features/menu/menu-image";
import {
  MenuImportError,
  saveMenuImportDraft,
  withMenuImportVendor,
} from "../../../backend/features/menu/menu-imports";
import { requireTrustedOrigin } from "../../../backend/shared/http";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  return withMenuImportVendor(request, async (db, vendorId) => {
    requireTrustedOrigin(request);
    const image = await readMenuImage(request);
    const items = await recognizeMenuImage(image).catch(() => {
      throw new MenuImportError(502, "MENU_RECOGNITION_FAILED", "菜單辨識失敗，請重試或改用手動新增。");
    });
    if (items.length === 0) {
      throw new MenuImportError(400, "NO_MENU_ITEMS", "照片中找不到可辨識的商品，請重新拍攝或手動新增。");
    }
    return NextResponse.json({ data: await saveMenuImportDraft(db, vendorId, items) }, { status: 201 });
  });
}

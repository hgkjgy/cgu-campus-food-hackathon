import { randomUUID } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { menuImportStatusSchema, type DraftItem, type MenuImport } from "../../../contract";
import { developmentAuthProvider } from "../../shared/auth";
import { getDb, type Db } from "../../shared/db";
import { failure, HttpError } from "../../shared/http";

export type MenuImportResource = Pick<MenuImport, "id" | "status" | "draft_items" | "published_item_ids">;

export class MenuImportError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "MenuImportError";
  }
}

export async function withMenuImportVendor(
  request: NextRequest,
  operation: (db: Db, vendorId: string) => Promise<NextResponse>,
): Promise<NextResponse> {
  try {
    const user = await developmentAuthProvider.getCurrentUser(request);
    if (!user) throw new MenuImportError(401, "UNAUTHENTICATED", "請先登入。");
    if (user.role !== "vendor") throw new MenuImportError(403, "FORBIDDEN", "只有廠商可以使用菜單草稿。");

    const db = await getDb();
    const { rows: [vendor] } = await db.query<{ id: string }>(
      "SELECT id FROM vendors WHERE user_id = $1",
      [user.id],
    );
    if (!vendor) throw new MenuImportError(404, "NOT_FOUND", "找不到目前登入者的廠商資料。");

    return await operation(db, vendor.id);
  } catch (error) {
    if (error instanceof MenuImportError) {
      return NextResponse.json({ error: { code: error.code, message: error.message } }, { status: error.status });
    }
    if (error instanceof HttpError) return failure(error);
    console.error("處理菜單草稿時發生錯誤", error);
    return NextResponse.json({ error: { code: "INTERNAL_ERROR", message: "目前無法處理菜單草稿。" } }, { status: 500 });
  }
}

export async function saveMenuImportDraft(
  db: Db,
  vendorId: string,
  items: DraftItem[],
): Promise<MenuImportResource> {
  const { rows: [draft] } = await db.query<MenuImportResource>(
    `INSERT INTO menu_imports (id, vendor_id, status, draft_items, published_item_ids, created_at)
     VALUES ($1, $2, $3, $4::text::jsonb, '[]'::jsonb, CURRENT_TIMESTAMP)
     RETURNING id, status, draft_items, published_item_ids`,
    [`menu_import_${randomUUID()}`, vendorId, menuImportStatusSchema.enum.draft, JSON.stringify(items)],
  );
  if (!draft) throw new Error("菜單草稿寫入後未傳回資料。");
  return draft;
}

export async function readMenuImport(db: Db, vendorId: string, id: string): Promise<MenuImportResource> {
  const { rows: [record] } = await db.query<MenuImportResource & { vendor_id: string }>(
    "SELECT id, vendor_id, status, draft_items, published_item_ids FROM menu_imports WHERE id = $1",
    [id],
  );
  if (!record) throw new MenuImportError(404, "NOT_FOUND", "找不到菜單草稿。");
  if (record.vendor_id !== vendorId) throw new MenuImportError(403, "FORBIDDEN", "只能讀取自家菜單草稿。");

  const { status, draft_items, published_item_ids } = record;
  return { id: record.id, status, draft_items, published_item_ids };
}

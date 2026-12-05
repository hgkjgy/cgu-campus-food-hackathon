import { randomUUID } from "node:crypto";
import { z } from "zod";
import { menuImportStatusSchema, menuItemSchema, type MenuImport } from "../../../contract";
import type { Db } from "../../shared/db";
import { MenuImportError, type MenuImportResource } from "./menu-imports";

const { draft, published } = menuImportStatusSchema.enum;
const maxMenuItemPrice = 2_147_483_647; // menu_items.unit_price 是 PostgreSQL integer。
const publishSchema = z.strictObject({
  items: z.array(z.strictObject({
    name: z.string().trim().min(1),
    unit_price: menuItemSchema.shape.unit_price.max(maxMenuItemPrice),
  })).min(1),
});

export async function publishMenuImport(
  db: Db,
  vendorId: string,
  id: string,
  input: unknown,
): Promise<MenuImportResource> {
  const parsed = publishSchema.safeParse(input);
  if (!parsed.success) {
    throw new MenuImportError(400, "VALIDATION_ERROR", "請提供至少一項商品，每項須有品名及正整數價格。");
  }
  const { items } = parsed.data;

  return db.transaction(async (tx) => {
    const { rows: [record] } = await tx.query<Pick<MenuImport, "vendor_id" | "status">>(
      "SELECT vendor_id, status FROM menu_imports WHERE id = $1 FOR UPDATE",
      [id],
    );
    if (!record) throw new MenuImportError(404, "NOT_FOUND", "找不到菜單草稿。");
    if (record.vendor_id !== vendorId) throw new MenuImportError(403, "FORBIDDEN", "只能發布自家菜單草稿。");
    if (record.status !== draft) {
      throw new MenuImportError(409, "MENU_IMPORT_ALREADY_PUBLISHED", "這份菜單草稿已經上架。");
    }

    const menuItems = items.map((item) => ({ id: `item_${randomUUID()}`, ...item }));
    await tx.query(
      `INSERT INTO menu_items (id, vendor_id, name, unit_price)
       SELECT item.id, $1, item.name, item.unit_price
       FROM jsonb_to_recordset($2::text::jsonb) AS item(id text, name text, unit_price integer)`,
      [vendorId, JSON.stringify(menuItems)],
    );

    const draftItems = items.map((item) => ({ ...item, warnings: [] }));
    const publishedItemIds = menuItems.map((item) => item.id);
    const { rows: [updated] } = await tx.query<MenuImportResource>(
      `UPDATE menu_imports
       SET status = $2, draft_items = $3::text::jsonb, published_item_ids = $4::text::jsonb
       WHERE id = $1
       RETURNING id, status, draft_items, published_item_ids`,
      [id, published, JSON.stringify(draftItems), JSON.stringify(publishedItemIds)],
    );
    if (!updated) throw new Error("更新菜單草稿後未傳回資料。");
    return updated;
  });
}

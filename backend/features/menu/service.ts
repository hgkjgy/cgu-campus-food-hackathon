import { randomUUID } from "node:crypto";
import { z } from "zod";
import { eventSchema, menuItemSchema, type MenuItem } from "../../../contract";
import type { Db } from "../../shared/db";
import { HttpError } from "../../shared/http";
import type { AuthenticatedUser } from "../vendors/profile";

const menuItemInputSchema = z.strictObject({
  name: menuItemSchema.shape.name.trim().min(1),
  unit_price: menuItemSchema.shape.unit_price.max(2_147_483_647),
});
const menuItemPatchSchema = menuItemInputSchema.partial().refine(
  ({ name, unit_price }) => name !== undefined || unit_price !== undefined,
);

export async function listMenuItems(db: Db, user: AuthenticatedUser, eventId: string | null) {
  if (eventId === null) {
    if (user.role !== "vendor") throw new HttpError(400, "VALIDATION_ERROR", "請指定場次。");
    const { rows } = await db.query<MenuItem>(`
      SELECT m.id, m.vendor_id, m.name, m.unit_price
      FROM menu_items m JOIN vendors v ON v.id = m.vendor_id
      WHERE v.user_id = $1 ORDER BY m.id
    `, [user.id]);
    return rows;
  }

  if (!eventSchema.shape.id.safeParse(eventId).success) {
    throw new HttpError(400, "VALIDATION_ERROR", "請指定有效的場次。");
  }
  const { rows: [event] } = await db.query<{ vendor_id: string }>(
    "SELECT vendor_id FROM events WHERE id = $1", [eventId],
  );
  if (!event) throw new HttpError(404, "NOT_FOUND", "找不到指定場次。");

  const { rows } = await db.query<MenuItem>(`
    SELECT id, vendor_id, name, unit_price FROM menu_items WHERE vendor_id = $1 ORDER BY id
  `, [event.vendor_id]);
  return rows;
}

export async function createMenuItem(db: Db, userId: string, input: unknown) {
  const parsed = menuItemInputSchema.safeParse(input);
  if (!parsed.success) {
    throw new HttpError(400, "VALIDATION_ERROR", "請輸入商品名稱及有效的正整數價格。");
  }
  const { name, unit_price } = parsed.data;
  const { rows: [item] } = await db.query<MenuItem>(`
    INSERT INTO menu_items (id, vendor_id, name, unit_price)
    SELECT $1, id, $2, $3 FROM vendors WHERE user_id = $4
    RETURNING id, vendor_id, name, unit_price
  `, [`item_${randomUUID()}`, name, unit_price, userId]);
  if (!item) throw new HttpError(404, "NOT_FOUND", "找不到廠商資料。");
  return item;
}

export async function updateMenuItem(db: Db, userId: string, id: string, input: unknown) {
  if (!menuItemSchema.shape.id.safeParse(id).success) {
    throw new HttpError(400, "VALIDATION_ERROR", "請指定有效的商品。");
  }
  const parsed = menuItemPatchSchema.safeParse(input);
  if (!parsed.success) {
    throw new HttpError(400, "VALIDATION_ERROR", "請輸入要修改的商品名稱或有效的正整數價格。");
  }
  const { name, unit_price } = parsed.data;
  const { rows: [item] } = await db.query<MenuItem>(`
    UPDATE menu_items AS m
    SET name = COALESCE($1, m.name), unit_price = COALESCE($2, m.unit_price)
    FROM vendors AS v
    WHERE m.id = $3 AND m.vendor_id = v.id AND v.user_id = $4
    RETURNING m.id, m.vendor_id, m.name, m.unit_price
  `, [name ?? null, unit_price ?? null, id, userId]);
  if (item) return item;

  const { rows } = await db.query<{ id: string }>("SELECT id FROM menu_items WHERE id = $1", [id]);
  if (rows.length > 0) throw new HttpError(403, "FORBIDDEN", "只能修改自家商品。");
  throw new HttpError(404, "NOT_FOUND", "找不到指定商品。");
}

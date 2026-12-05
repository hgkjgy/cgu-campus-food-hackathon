import { randomUUID } from "node:crypto";
import { z } from "zod";
import { eventSchema, menuItemSchema, type MenuItem } from "../../../contract";
import type { Db } from "../../shared/db";
import { HttpError } from "../../shared/http";
import type { AuthenticatedUser } from "../vendors/profile";

// 圖片接受站內路徑（/images/...）或前端縮圖後的 data:image URL；data URL 上限約 400KB
const maxPhotoUrlLength = 560_000;
const photoUrlSchema = z.string().max(maxPhotoUrlLength).refine(
  (value) => /^\/(?!\/)[\w\-./]+$/.test(value) || /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(value),
);
// 備註去頭尾空白後最多 60 字；空字串視為 null
const descriptionSchema = z.string().trim().max(60).transform((value) => value || null);

const menuItemInputSchema = z.strictObject({
  name: menuItemSchema.shape.name.trim().min(1),
  unit_price: menuItemSchema.shape.unit_price.max(2_147_483_647),
  description: descriptionSchema.nullable().optional(),
  photo_url: photoUrlSchema.nullable().optional(),
});
const menuItemPatchSchema = menuItemInputSchema.partial().refine(
  (input) => Object.values(input).some((value) => value !== undefined),
);
const menuItemColumns = "id, vendor_id, name, unit_price, description, photo_url";

export async function listMenuItems(db: Db, user: AuthenticatedUser, eventId: string | null) {
  if (eventId === null) {
    if (user.role !== "vendor") throw new HttpError(400, "VALIDATION_ERROR", "請指定場次。");
    const { rows } = await db.query<MenuItem>(`
      SELECT m.id, m.vendor_id, m.name, m.unit_price, m.description, m.photo_url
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
    SELECT ${menuItemColumns} FROM menu_items WHERE vendor_id = $1 ORDER BY id
  `, [event.vendor_id]);
  return rows;
}

export async function createMenuItem(db: Db, userId: string, input: unknown) {
  const parsed = menuItemInputSchema.safeParse(input);
  if (!parsed.success) {
    throw new HttpError(400, "VALIDATION_ERROR", "請輸入商品名稱、有效的正整數價格、60 字內備註及有效圖片。");
  }
  const { name, unit_price, description, photo_url } = parsed.data;
  const { rows: [item] } = await db.query<MenuItem>(`
    INSERT INTO menu_items (id, vendor_id, name, unit_price, description, photo_url)
    SELECT $1, id, $2, $3, $5, $6 FROM vendors WHERE user_id = $4
    RETURNING ${menuItemColumns}
  `, [`item_${randomUUID()}`, name, unit_price, userId, description ?? null, photo_url ?? null]);
  if (!item) throw new HttpError(404, "NOT_FOUND", "找不到廠商資料。");
  return item;
}

export async function updateMenuItem(db: Db, userId: string, id: string, input: unknown) {
  if (!menuItemSchema.shape.id.safeParse(id).success) {
    throw new HttpError(400, "VALIDATION_ERROR", "請指定有效的商品。");
  }
  const parsed = menuItemPatchSchema.safeParse(input);
  if (!parsed.success) {
    throw new HttpError(400, "VALIDATION_ERROR", "請輸入要修改的商品名稱、有效的正整數價格、60 字內備註或有效圖片。");
  }
  const { name, unit_price, description, photo_url } = parsed.data;
  // description / photo_url：未提供（undefined）保留原值，明確給 null 則清除
  const { rows: [item] } = await db.query<MenuItem>(`
    UPDATE menu_items AS m
    SET name = COALESCE($1, m.name), unit_price = COALESCE($2, m.unit_price),
      description = CASE WHEN $5::boolean THEN $6 ELSE m.description END,
      photo_url = CASE WHEN $7::boolean THEN $8 ELSE m.photo_url END
    FROM vendors AS v
    WHERE m.id = $3 AND m.vendor_id = v.id AND v.user_id = $4
    RETURNING m.id, m.vendor_id, m.name, m.unit_price, m.description, m.photo_url
  `, [
    name ?? null, unit_price ?? null, id, userId,
    description !== undefined, description ?? null, photo_url !== undefined, photo_url ?? null,
  ]);
  if (item) return item;

  const { rows } = await db.query<{ id: string }>("SELECT id FROM menu_items WHERE id = $1", [id]);
  if (rows.length > 0) throw new HttpError(403, "FORBIDDEN", "只能修改自家商品。");
  throw new HttpError(404, "NOT_FOUND", "找不到指定商品。");
}

import { eventSchema, type MenuItem } from "../../../contract";
import type { AuthenticatedUser } from "../vendors/profile";
import type { Db } from "../../shared/db";
import { HttpError } from "../../shared/http";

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

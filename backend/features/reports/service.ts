import type { ExpectedReport } from "../../../contract";
import type { Db } from "../../shared/db";
import { HttpError } from "../../shared/http";
import type { AuthenticatedUser } from "../vendors/profile";

/**
 * 場次統計只讀訂單與訂單明細（下單當時保存的名稱與單價），不讀菜單現價。
 * reserved 與 collected 都算預訂，所以不以狀態過濾。
 */
export async function getEventReport(db: Db, user: AuthenticatedUser, eventId: string): Promise<ExpectedReport> {
  if (user.role !== "vendor" && user.role !== "admin") {
    throw new HttpError(403, "FORBIDDEN", "只有場次所屬廠商或校方可以查看統計。");
  }
  const { rows: [event] } = await db.query<{ owner_user_id: string }>(
    "SELECT v.user_id AS owner_user_id FROM events e JOIN vendors v ON v.id = e.vendor_id WHERE e.id = $1",
    [eventId],
  );
  if (!event) throw new HttpError(404, "NOT_FOUND", "找不到指定場次。");
  if (user.role === "vendor" && event.owner_user_id !== user.id) {
    throw new HttpError(403, "FORBIDDEN", "只能查看自家場次的統計。");
  }

  const { rows: [totals] } = await db.query<{ order_count: number; total_amount: number }>(
    "SELECT count(*)::int AS order_count, COALESCE(sum(total_amount), 0)::int AS total_amount FROM orders WHERE event_id = $1",
    [eventId],
  );
  const { rows: items } = await db.query<ExpectedReport["items"][number]>(`
    SELECT oi.menu_item_id, oi.item_name, oi.unit_price,
      sum(oi.quantity)::int AS quantity, sum(oi.unit_price * oi.quantity)::int AS total_amount
    FROM order_items oi JOIN orders o ON o.id = oi.order_id
    WHERE o.event_id = $1
    GROUP BY oi.menu_item_id, oi.item_name, oi.unit_price
    ORDER BY oi.menu_item_id, oi.item_name, oi.unit_price
  `, [eventId]);

  return {
    event_id: eventId,
    order_count: totals?.order_count ?? 0,
    portion_count: items.reduce((sum, item) => sum + item.quantity, 0),
    total_amount: totals?.total_amount ?? 0,
    items,
  };
}

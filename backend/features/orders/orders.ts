import { randomUUID } from "node:crypto";
import { z } from "zod";
import { orderItemSchema, orderSchema, type MenuItem, type Order, type OrderItem, type StudentOrderCard } from "../../../contract";
import { pickupNumber, pickupStage } from "./pickup-stage";
import type { Db } from "../../shared/db/client";
import type { AuthenticatedUser } from "../vendors/profile";

const maxDatabaseInteger = 2_147_483_647;
const createOrderSchema = z.strictObject({
  event_id: orderSchema.shape.event_id,
  items: z.array(z.strictObject({
    menu_item_id: orderItemSchema.shape.menu_item_id,
    quantity: orderItemSchema.shape.quantity.max(maxDatabaseInteger),
  })).min(1),
});
const pickupInputSchema = z.strictObject({});

type OrderLine = Omit<OrderItem, "id" | "order_id">;
type OrderDetails = Order & {
  review_id: string | null;
  can_review: boolean;
  items: OrderLine[];
};

export class OrderError extends Error {
  constructor(
    readonly code: "VALIDATION_ERROR" | "FORBIDDEN" | "NOT_FOUND" | "ORDERING_CLOSED"
      | "PICKUP_NOT_STARTED" | "INVALID_ORDER_STATUS",
    message: string,
  ) {
    super(message);
    this.name = "OrderError";
  }
}

export async function listOrders(db: Db, user: AuthenticatedUser, eventId: string | null): Promise<OrderDetails[]> {
  if (eventId !== null && !orderSchema.shape.event_id.safeParse(eventId).success) {
    throw new OrderError("VALIDATION_ERROR", "場次識別碼格式不正確。");
  }
  if (user.role === "vendor") {
    if (!eventId) throw new OrderError("VALIDATION_ERROR", "請指定要查詢的場次。");
    const { rows: [event] } = await db.query<{ user_id: string }>(`
      SELECT v.user_id
      FROM events e JOIN vendors v ON v.id = e.vendor_id
      WHERE e.id = $1
    `, [eventId]);
    if (!event) throw new OrderError("NOT_FOUND", "找不到指定場次。");
    if (event.user_id !== user.id) throw new OrderError("FORBIDDEN", "只能查詢自家場次的訂單。");
  }

  return queryOrderDetails(db, {
    eventId,
    studentId: user.role === "student" ? user.id : null,
    vendorUserId: user.role === "vendor" ? user.id : null,
  });
}

async function queryOrderDetails(
  db: Pick<Db, "query">,
  { eventId = null, studentId = null, vendorUserId = null, orderId = null }: {
    eventId?: string | null;
    studentId?: string | null;
    vendorUserId?: string | null;
    orderId?: string | null;
  },
): Promise<OrderDetails[]> {
  const { rows } = await db.query<OrderDetails>(`
    SELECT o.id, o.event_id, o.student_id, o.status, o.collected_at, o.total_amount, o.created_at,
      r.id AS review_id,
      (o.student_id = $2::text AND o.status = 'collected' AND r.id IS NULL)
        IS TRUE AS can_review,
      COALESCE((
        SELECT jsonb_agg(jsonb_build_object(
          'menu_item_id', i.menu_item_id, 'item_name', i.item_name,
          'unit_price', i.unit_price, 'quantity', i.quantity
        ) ORDER BY i.id)
        FROM order_items i WHERE i.order_id = o.id
      ), '[]'::jsonb) AS items
    FROM orders o
    JOIN events e ON e.id = o.event_id
    JOIN vendors v ON v.id = e.vendor_id
    LEFT JOIN reviews r ON r.order_id = o.id
    WHERE ($1::text IS NULL OR o.event_id = $1)
      AND ($2::text IS NULL OR o.student_id = $2)
      AND ($3::text IS NULL OR v.user_id = $3)
      AND ($4::text IS NULL OR o.id = $4)
    ORDER BY o.created_at DESC, o.id
  `, [eventId, studentId, vendorUserId, orderId]);
  return rows;
}

export async function confirmPickup(
  db: Db, user: AuthenticatedUser, orderId: string, input: unknown,
): Promise<OrderDetails> {
  if (user.role !== "vendor") throw new OrderError("FORBIDDEN", "只有場次所屬廠商可以確認取餐。");
  if (!orderSchema.shape.id.safeParse(orderId).success || !pickupInputSchema.safeParse(input).success) {
    throw new OrderError("VALIDATION_ERROR", "請提供有效的訂單識別碼及空的 JSON 物件。");
  }

  return db.transaction(async tx => {
    const { rows: [order] } = await tx.query<{ user_id: string; status: Order["status"]; starts_at: string }>(`
      SELECT v.user_id, o.status,
        (e.service_date + s.start_time::time) AT TIME ZONE 'Asia/Taipei' AS starts_at
      FROM orders o
      JOIN events e ON e.id = o.event_id
      JOIN vendors v ON v.id = e.vendor_id
      JOIN slots s ON s.id = e.slot
      WHERE o.id = $1
      FOR UPDATE OF o
    `, [orderId]);
    if (!order) throw new OrderError("NOT_FOUND", "找不到指定訂單。");
    if (order.user_id !== user.id) throw new OrderError("FORBIDDEN", "只能確認自家場次的訂單取餐。");
    if (order.status !== "reserved") throw new OrderError("INVALID_ORDER_STATUS", "此訂單已確認取餐。");

    const collectedAt = new Date();
    if (collectedAt.getTime() < Date.parse(order.starts_at)) {
      throw new OrderError("PICKUP_NOT_STARTED", "此場次尚未開始取餐。");
    }

    await tx.query(`
      UPDATE orders SET status = 'collected', collected_at = $2 WHERE id = $1
    `, [orderId, collectedAt.toISOString()]);
    const [updatedOrder] = await queryOrderDetails(tx, { orderId, vendorUserId: user.id });
    if (!updatedOrder) throw new Error("確認取餐後未收到訂單資料。");
    return updatedOrder;
  });
}

type StudentOrderCardRow = Omit<StudentOrderCard, "pickup_number" | "stage" | "review"> & {
  status: Order["status"];
  sequence: number;
  starts_at: string | Date;
  rating: number | null;
  comment: string | null;
};

/** 學生訂單卡片要用的場次、取餐號碼、進度階段與本人評論；只回傳登入學生自己的訂單。 */
export async function listStudentOrderCards(
  db: Db, user: AuthenticatedUser | null, now: Date = new Date(),
): Promise<StudentOrderCard[]> {
  if (user?.role !== "student") return [];
  // 序號要算在該場次所有學生的訂單上，所以先編號、再篩出本人。
  const { rows } = await db.query<StudentOrderCardRow>(`
    WITH numbered AS (
      SELECT o.id, o.event_id, o.student_id, o.status, o.created_at,
        (row_number() OVER (PARTITION BY o.event_id ORDER BY o.created_at, o.id))::int AS sequence
      FROM orders o
    )
    SELECT n.id AS order_id, n.event_id, n.status, n.sequence,
      v.name AS vendor_name, l.name AS location_name,
      e.service_date, e.slot, s.start_time, s.end_time,
      (e.service_date + s.start_time::time) AT TIME ZONE 'Asia/Taipei' AS starts_at,
      r.rating, r.comment
    FROM numbered n
    JOIN events e ON e.id = n.event_id
    JOIN vendors v ON v.id = e.vendor_id
    JOIN slots s ON s.id = e.slot
    JOIN locations l ON l.id = e.location_id
    LEFT JOIN reviews r ON r.order_id = n.id
    WHERE n.student_id = $1
    ORDER BY n.created_at DESC, n.id
  `, [user.id]);
  return rows.map(({ status, sequence, starts_at, rating, comment, ...card }) => ({
    ...card,
    pickup_number: pickupNumber(card.slot, sequence),
    stage: pickupStage(status, new Date(starts_at), now),
    review: rating === null ? null : { rating, comment: comment ?? "" },
  }));
}

export async function createOrder(db: Db, user: AuthenticatedUser, input: unknown, now?: Date): Promise<OrderDetails> {
  if (user.role !== "student") {
    throw new OrderError("FORBIDDEN", "只有學生可以預訂餐點。");
  }
  const parsed = createOrderSchema.safeParse(input);
  if (!parsed.success) throw new OrderError("VALIDATION_ERROR", "請提供場次及有效的餐點份數。");

  const { event_id, items } = parsed.data;
  const itemIds = new Set(items.map(item => item.menu_item_id));
  if (itemIds.size !== items.length) {
    throw new OrderError("VALIDATION_ERROR", "同一餐點只能出現一次。");
  }

  return db.transaction(async tx => {
    const { rows: [event] } = await tx.query<{ vendor_id: string; closes_at: string }>(`
      SELECT e.vendor_id,
        (e.service_date + s.end_time::time) AT TIME ZONE 'Asia/Taipei' AS closes_at
      FROM events e JOIN slots s ON s.id = e.slot
      WHERE e.id = $1
    `, [event_id]);
    if (!event) throw new OrderError("NOT_FOUND", "找不到指定場次。");

    const { rows: menu } = await tx.query<MenuItem>(`
      SELECT id, vendor_id, name, unit_price FROM menu_items
      WHERE vendor_id = $1 AND id IN (SELECT jsonb_array_elements_text($2::jsonb))
    `, [event.vendor_id, JSON.stringify([...itemIds])]);
    const menuById = new Map(menu.map(item => [item.id, item]));
    const lines: OrderLine[] = items.map(item => {
      const product = menuById.get(item.menu_item_id);
      if (!product) throw new OrderError("VALIDATION_ERROR", "請選擇此場次供應的餐點。");
      return { ...item, item_name: product.name, unit_price: product.unit_price };
    });
    const total = lines.reduce((amount, line) => amount + line.unit_price * line.quantity, 0);
    if (total > maxDatabaseInteger) {
      throw new OrderError("VALIDATION_ERROR", "預訂金額超過可接受範圍。");
    }

    const submittedAt = now ?? new Date();
    if (submittedAt.getTime() >= Date.parse(event.closes_at)) {
      throw new OrderError("ORDERING_CLOSED", "此場次已結束預訂。");
    }
    const { rows: [order] } = await tx.query<Order>(`
      INSERT INTO orders (id, event_id, student_id, status, total_amount, created_at)
      VALUES ($1, $2, $3, 'reserved', $4, $5)
      RETURNING id, event_id, student_id, status, collected_at, total_amount, created_at
    `, [randomUUID(), event_id, user.id, total, submittedAt.toISOString()]);
    if (!order) throw new Error("建立訂單後未收到訂單資料。");

    await tx.query(`
      INSERT INTO order_items (id, order_id, menu_item_id, item_name, unit_price, quantity)
      SELECT line.id, $1, line.menu_item_id, line.item_name, line.unit_price, line.quantity
      FROM jsonb_to_recordset($2::jsonb)
        AS line(id text, menu_item_id text, item_name text, unit_price integer, quantity integer)
    `, [order.id, JSON.stringify(lines.map(line => ({ id: randomUUID(), ...line })))]);

    return { ...order, review_id: null, can_review: false, items: lines };
  });
}

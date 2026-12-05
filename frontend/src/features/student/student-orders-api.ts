import { z } from "zod";
import { menuItemSchema, orderItemSchema, orderSchema, reviewSchema, type OrderItem } from "../../../../contract";

const studentOrderSchema = orderSchema.extend({
  review_id: orderSchema.shape.id.nullable(),
  can_review: z.boolean(),
  items: z.array(orderItemSchema.omit({ id: true, order_id: true })).min(1),
});

const errorResponseSchema = z.object({
  error: z.object({ code: z.string(), message: z.string() }),
});

export type StudentApiOrder = z.infer<typeof studentOrderSchema>;

export class StudentOrdersApiError extends Error {
  constructor(message: string, readonly status: number, readonly code: string | null = null) {
    super(message);
    this.name = "StudentOrdersApiError";
  }
}

export async function fetchStudentOrders(signal: AbortSignal): Promise<StudentApiOrder[]> {
  return requestOrderData("/api/orders", z.array(studentOrderSchema), { signal });
}

export function fetchEventMenu(eventId: string, signal: AbortSignal) {
  return requestOrderData(`/api/menu-items?event_id=${encodeURIComponent(eventId)}`, z.array(menuItemSchema), {
    signal,
    service: "菜單",
  });
}

export function fetchVendorOrders(eventId: string, signal: AbortSignal) {
  return requestOrderData(`/api/orders?event_id=${encodeURIComponent(eventId)}`, z.array(studentOrderSchema), { signal });
}

export function createStudentOrder(eventId: string, items: Pick<OrderItem, "menu_item_id" | "quantity">[]) {
  return requestOrderData("/api/orders", studentOrderSchema, { method: "POST", body: { event_id: eventId, items } });
}

export function confirmVendorPickup(orderId: string) {
  return requestOrderData(`/api/orders/${encodeURIComponent(orderId)}/pickup`, studentOrderSchema, { method: "PATCH", body: {} });
}

export function submitOrderReview(orderId: string, rating: number, comment: string) {
  return requestOrderData("/api/reviews", reviewSchema, { method: "POST", body: { order_id: orderId, rating, comment } });
}

async function requestOrderData<T>(url: string, schema: z.ZodType<T>, {
  signal, method = "GET", body, service = "訂單",
}: { signal?: AbortSignal; method?: "GET" | "POST" | "PATCH"; body?: object; service?: string }): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, {
      method,
      credentials: "same-origin",
      cache: "no-store",
      headers: body ? { Accept: "application/json", "Content-Type": "application/json" } : { Accept: "application/json" },
      body: body ? JSON.stringify(body) : undefined,
      signal,
    });
  } catch {
    throw new StudentOrdersApiError(`${service}服務目前無法連線。`, 0, "NETWORK_ERROR");
  }

  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const envelope = errorResponseSchema.safeParse(payload);
    const error = envelope.success ? envelope.data.error : undefined;
    throw new StudentOrdersApiError(error?.message || `${service}操作失敗，請重試。`, response.status, error?.code);
  }

  const parsed = z.strictObject({ data: schema }).safeParse(payload);
  if (!parsed.success) throw new StudentOrdersApiError(`${service}服務回傳格式不符合約定。`, response.status, "INVALID_RESPONSE");
  return parsed.data.data;
}

const taipeiDate = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Taipei",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function mondayOfOrderDate(value: Date) {
  const parts = taipeiDate.formatToParts(value);
  const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
  const date = new Date(`${values.year}-${values.month}-${values.day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
  return date.toISOString().slice(0, 10);
}

export function groupStudentOrders(orders: readonly StudentApiOrder[], now: Date) {
  const weekStart = mondayOfOrderDate(now);
  const currentOrders: StudentApiOrder[] = [];
  const pastOrders = new Map<string, StudentApiOrder[]>();
  const sorted = [...orders].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));

  for (const order of sorted) {
    const week = mondayOfOrderDate(new Date(order.created_at));
    if (week === weekStart) currentOrders.push(order);
    if (week < weekStart) {
      const previous = pastOrders.get(week);
      if (previous) previous.push(order);
      else pastOrders.set(week, [order]);
    }
  }

  return { weekStart, currentOrders, pastOrderWeeks: [...pastOrders] };
}

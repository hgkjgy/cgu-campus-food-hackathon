import { z } from "zod";
import { orderItemSchema, orderSchema } from "../../../../contract";

const studentOrderSchema = orderSchema.extend({
  review_id: orderSchema.shape.id.nullable(),
  can_review: z.boolean(),
  items: z.array(orderItemSchema.omit({ id: true, order_id: true })).min(1),
});

const studentOrdersResponseSchema = z.strictObject({
  data: z.array(studentOrderSchema),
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
  let response: Response;
  try {
    response = await fetch("/api/orders", {
      method: "GET",
      credentials: "same-origin",
      cache: "no-store",
      headers: { Accept: "application/json" },
      signal,
    });
  } catch {
    throw new StudentOrdersApiError("訂單服務目前無法連線。", 0, "NETWORK_ERROR");
  }

  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const envelope = errorResponseSchema.safeParse(payload);
    const error = envelope.success ? envelope.data.error : undefined;
    throw new StudentOrdersApiError(error?.message || "訂單載入失敗，請重試。", response.status, error?.code);
  }

  const parsed = studentOrdersResponseSchema.safeParse(payload);
  if (!parsed.success) throw new StudentOrdersApiError("訂單服務回傳格式不符合約定。", response.status, "INVALID_RESPONSE");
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

import { NextResponse } from "next/server";
import { OrderError } from "../../../backend/features/orders/orders";

const errorStatuses = {
  VALIDATION_ERROR: 400,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  ORDERING_CLOSED: 409,
  PICKUP_NOT_STARTED: 409,
  INVALID_ORDER_STATUS: 409,
} satisfies Record<OrderError["code"], number>;

const headers = { "Cache-Control": "no-store" };

export function orderDataResponse(data: unknown, status = 200) {
  return NextResponse.json({ data }, { status, headers });
}

export function orderErrorResponse(code: string, message: string, status: number) {
  return NextResponse.json({ error: { code, message } }, { status, headers });
}

export function handleOrderError(error: unknown) {
  if (error instanceof OrderError) {
    return orderErrorResponse(error.code, error.message, errorStatuses[error.code]);
  }
  console.error("訂單處理失敗", error);
  return orderErrorResponse("INTERNAL_ERROR", "目前無法處理訂單，請稍後再試。", 500);
}

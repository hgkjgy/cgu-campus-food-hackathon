import { NextRequest, NextResponse } from "next/server";
import { createOrder, listOrders, OrderError } from "../../../backend/features/orders/orders";
import { getOrderDevelopmentUser } from "../../../backend/shared/auth";
import { getDb } from "../../../backend/shared/db/client";

const errorStatuses = {
  VALIDATION_ERROR: 400,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  ORDERING_CLOSED: 409,
} as const;

function errorResponse(code: string, message: string, status: number) {
  return NextResponse.json({ error: { code, message } }, { status, headers: { "Cache-Control": "no-store" } });
}

function handleError(error: unknown) {
  if (error instanceof OrderError) {
    return errorResponse(error.code, error.message, errorStatuses[error.code]);
  }
  console.error("訂單處理失敗", error);
  return errorResponse("INTERNAL_ERROR", "目前無法處理訂單，請稍後再試。", 500);
}

export async function GET(request: NextRequest) {
  try {
    const user = getOrderDevelopmentUser(request.cookies);
    if (!user) return errorResponse("UNAUTHENTICATED", "請先登入。", 401);

    const data = await listOrders(await getDb(), user, request.nextUrl.searchParams.get("event_id"));
    return NextResponse.json({ data }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = getOrderDevelopmentUser(request.cookies);
    if (!user) return errorResponse("UNAUTHENTICATED", "請先登入。", 401);
    if (user.role !== "student") return errorResponse("FORBIDDEN", "只有學生可以預訂餐點。", 403);

    const input: unknown = await request.json().catch(() => null);
    const data = await createOrder(await getDb(), user, input);
    return NextResponse.json({ data }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleError(error);
  }
}

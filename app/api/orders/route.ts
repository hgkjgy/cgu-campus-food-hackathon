import type { NextRequest } from "next/server";
import { createOrder, listOrders } from "../../../backend/features/orders/orders";
import { developmentAuthProvider } from "../../../backend/shared/auth";
import { getDb } from "../../../backend/shared/db/client";
import { requireSameOrigin } from "../../../backend/shared/http";
import { orderDataResponse, orderErrorResponse, handleOrderError } from "./responses";

export async function GET(request: NextRequest) {
  try {
    const user = await developmentAuthProvider.getCurrentUser(request);
    if (!user) return orderErrorResponse("UNAUTHENTICATED", "請先登入。", 401);

    const data = await listOrders(await getDb(), user, request.nextUrl.searchParams.get("event_id"));
    return orderDataResponse(data);
  } catch (error) {
    return handleOrderError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await developmentAuthProvider.getCurrentUser(request);
    if (!user) return orderErrorResponse("UNAUTHENTICATED", "請先登入。", 401);
    if (user.role !== "student") return orderErrorResponse("FORBIDDEN", "只有學生可以預訂餐點。", 403);

    requireSameOrigin(request);
    const input: unknown = await request.json().catch(() => null);
    const data = await createOrder(await getDb(), user, input);
    return orderDataResponse(data, 201);
  } catch (error) {
    return handleOrderError(error);
  }
}

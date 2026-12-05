import type { NextRequest } from "next/server";
import { confirmPickup } from "../../../../../backend/features/orders/orders";
import { developmentAuthProvider } from "../../../../../backend/shared/auth";
import { getDb } from "../../../../../backend/shared/db/client";
import { requireSameOrigin } from "../../../../../backend/shared/http";
import { orderDataResponse, orderErrorResponse, handleOrderError } from "../../responses";

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await developmentAuthProvider.getCurrentUser(request);
    if (!user) return orderErrorResponse("UNAUTHENTICATED", "請先登入。", 401);
    if (user.role !== "vendor") return orderErrorResponse("FORBIDDEN", "只有場次所屬廠商可以確認取餐。", 403);

    requireSameOrigin(request);
    const { id } = await params;
    const input: unknown = await request.json().catch(() => null);
    return orderDataResponse(await confirmPickup(await getDb(), user, id, input));
  } catch (error) {
    return handleOrderError(error);
  }
}

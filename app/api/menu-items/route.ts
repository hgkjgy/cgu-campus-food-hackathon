import type { NextRequest } from "next/server";
import { listMenuItems } from "../../../backend/features/menu/service";
import { getOrderDevelopmentUser } from "../../../backend/shared/auth";
import { getDb } from "../../../backend/shared/db";
import { failure, HttpError, success } from "../../../backend/shared/http";

export async function GET(request: NextRequest) {
  try {
    const user = getOrderDevelopmentUser(request.cookies);
    if (!user) throw new HttpError(401, "UNAUTHENTICATED", "請先登入。");
    return success(await listMenuItems(await getDb(), user, request.nextUrl.searchParams.get("event_id")));
  } catch (error) {
    return failure(error);
  }
}
